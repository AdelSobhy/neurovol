/** The "Tumor finder" section of the NeuroVol side panel. */
import { type Niivue, NVImage } from '../niivue/index'
import type { TumorReply, TumorRequest } from './tumorWorker'

// Test patients from the Medical Segmentation Decathlon: the model was not trained on them.
const PATIENTS = [
    { name: 'Patient A', detail: 'Tumor with a bright ring', file: 'patient_a' },
    { name: 'Patient B', detail: 'Large tumor', file: 'patient_b' },
    { name: 'Patient C', detail: 'Hard case: the model marks too much', file: 'patient_c' }
]
const MODEL_URL = new URL('../../demos/models/tumor.onnx', import.meta.url).href
const scanUrl = (file: string): string => new URL(`../../demos/images/tumor/${file}.nii.gz`, import.meta.url).href

/** Label numbers are the same as in toLabels(). Colors are the same as in the notebooks. */
const REGIONS = [
    { label: 1, id: 'Swelling', name: 'Swelling', color: [0, 184, 148] },
    { label: 2, id: 'Core', name: 'Tumor core', color: [37, 125, 224] },
    { label: 3, id: 'Enhancing', name: 'Enhancing tumor', color: [244, 114, 48] }
]
/** The swelling is a separate, see-through overlay, so the tumor inside it can be seen. */
const OVERLAYS = [
    { labels: [1], opacity: 0.25 },
    { labels: [2, 3], opacity: 0.95 }
]

interface Patient {
    flair: NVImage
    t1c: NVImage
}

export interface TumorPanelHooks {
    /** Shows or hides the "Loading scan…" message. */
    setLoading: (on: boolean) => void
    /** Marks this button as the open scan, or none. */
    select: (button: HTMLElement | null) => void
    /** Called when a tumor was found, before it is drawn. */
    onFound: () => void
}

/** Voxel values in RAS order, in the units of the scan. */
function valuesRAS(image: NVImage): Float32Array {
    const slope = image.hdr!.scl_slope || 1
    const offset = image.hdr!.scl_inter || 0
    const [, nx, ny, nz] = image.dimsRAS!
    return Float32Array.from(image.img2RAS().subarray(0, nx * ny * nz), (v) => v * slope + offset)
}

function checkPair({ flair, t1c }: Patient): void {
    const sameGrid = [1, 2, 3].every((i) => flair.dimsRAS![i] === t1c.dimsRAS![i]) && Array.from(flair.matRAS!).every((v, i) => Math.abs(v - t1c.matRAS![i]) < 0.01)
    if (!sameGrid) {
        throw new Error('The two scans do not line up. Use FLAIR and T1c of the same patient, aligned to each other.')
    }
    if (flair.pixDimsRAS!.slice(1, 4).some((size) => Math.abs(size - 1) > 0.1)) {
        throw new Error('The model needs voxels of 1 mm. Resample the scans first.')
    }
}

export function setupTumorPanel(nv: Niivue, hooks: TumorPanelHooks): { baseChanged: (volume: NVImage) => void } {
    const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T
    const findButton = $<HTMLButtonElement>('tumorFind')
    const status = $('tumorStatus')
    const focus = $<HTMLInputElement>('tumorFocus')
    const pickers = { flair: $<HTMLInputElement>('tumorFlair'), t1c: $<HTMLInputElement>('tumorT1c') }
    let patient: Patient | null = null
    let overlays: NVImage[] = []
    let worker: Worker | null = null
    let timer = 0
    let job = 0 // raised whenever another scan is opened, so late answers are ignored

    const say = (text: string, isError = false): void => {
        status.textContent = text
        status.classList.toggle('error', isError)
    }

    function stopSearch(): void {
        worker?.terminate()
        worker = null
        window.clearInterval(timer)
        findButton.textContent = 'Find tumor'
    }

    function removeOverlays(): void {
        const old = overlays
        overlays = []
        nv.setFocusVolume(null)
        old.filter((volume) => nv.volumes.includes(volume)).forEach((volume) => nv.removeVolume(volume))
    }

    function forget(): void {
        job++
        stopSearch()
        patient = null
        removeOverlays()
        $('tumorResult').hidden = true
        findButton.disabled = true
        say('Pick a patient, or open two scans of your own.')
    }

    async function open(load: () => Promise<Patient>, button: HTMLElement | null): Promise<void> {
        forget()
        const mine = job
        hooks.select(button)
        hooks.setLoading(true)
        say('')
        try {
            const loaded = await load().catch(() => {
                throw new Error('This scan could not be opened. Use NIfTI, MGZ or NRRD files.')
            })
            if (mine !== job) {
                return
            }
            checkPair(loaded)
            patient = loaded
            for (const volume of [...nv.volumes].reverse()) {
                nv.removeVolume(volume)
            }
            nv.addVolume(loaded.flair)
            findButton.disabled = false
            say('Ready. The search takes about 10 seconds.')
        } catch (error) {
            if (mine === job) {
                hooks.select(null)
                say(error instanceof Error ? error.message : String(error), true)
            }
        } finally {
            if (mine === job) {
                hooks.setLoading(false)
            }
        }
    }

    function applyFocus(): void {
        const amount = parseFloat(focus.value)
        $('tumorFocusOut').textContent = amount.toFixed(2)
        nv.setFocusAmount(amount)
    }

    function colorRegions(): void {
        const shown = (id: string): boolean => $<HTMLInputElement>(`tumorShow${id}`).checked
        for (const overlay of overlays) {
            overlay.setColormapLabel({
                R: [0, ...REGIONS.map((r) => r.color[0])],
                G: [0, ...REGIONS.map((r) => r.color[1])],
                B: [0, ...REGIONS.map((r) => r.color[2])],
                A: [0, ...REGIONS.map((r) => (shown(r.id) ? 255 : 0))],
                I: [0, ...REGIONS.map((r) => r.label)],
                labels: ['', ...REGIONS.map((r) => r.name)]
            })
        }
        nv.updateGLVolume()
    }

    async function show(labels: Uint8Array, flair: NVImage): Promise<void> {
        const mine = job
        const dims = flair.dimsRAS!.slice(1, 4)
        const spacing = flair.pixDimsRAS!.slice(1, 4)
        const counts = [0, 0, 0, 0]
        for (const label of labels) {
            counts[label]++
        }
        const cm3 = (voxels: number): string => `${((voxels * spacing[0] * spacing[1] * spacing[2]) / 1000).toFixed(1)} cm³`
        REGIONS.forEach((r) => ($(`tumor${r.id}`).textContent = cm3(counts[r.label])))
        $('tumorTotal').textContent = cm3(counts[1] + counts[2] + counts[3])
        $('tumorResult').hidden = false
        if (counts[1] + counts[2] + counts[3] === 0) {
            say('The model found no tumor. This does not prove that there is none.')
            return
        }
        const toVolume = async (values: Uint8Array, name: string, opacity = 1): Promise<NVImage> => {
            const nifti = NVImage.createNiftiArray(dims, spacing, Array.from(flair.matRAS!), 2, values)
            return await NVImage.loadFromFile({ file: new File([nifti as BlobPart], `${name}.nii`), name, opacity })
        }
        const whole = await toVolume(labels, 'tumor')
        const parts = await Promise.all(
            OVERLAYS.map(async (o, i) =>
                toVolume(
                    labels.map((label) => (o.labels.includes(label) ? label : 0)),
                    `tumor part ${i + 1}`,
                    o.opacity
                )
            )
        )
        if (mine !== job) {
            return
        }
        overlays = parts
        hooks.onFound()
        overlays.forEach((volume) => nv.addVolume(volume))
        colorRegions()
        nv.setOverlayLighting(1)
        nv.setFocusVolume(whole)
        applyFocus()
        say('')
    }

    function find(): void {
        if (worker) {
            stopSearch()
            say('Search stopped.')
            return
        }
        if (!patient) {
            return
        }
        const { flair, t1c } = patient
        removeOverlays()
        $('tumorResult').hidden = true
        findButton.textContent = 'Stop'
        const start = Date.now()
        const tick = (): void => say(`Looking for a tumor… ${Math.round((Date.now() - start) / 1000)} s`)
        tick()
        timer = window.setInterval(tick, 1000)
        worker = new Worker(new URL('./tumorWorker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (event: MessageEvent<TumorReply>): void => {
            stopSearch()
            const answer = event.data
            if ('error' in answer) {
                say(answer.error, true)
            } else {
                show(answer.labels, flair).catch((error) => say(String(error), true))
            }
        }
        worker.onerror = (event): void => {
            stopSearch()
            say(`The model could not start. ${event.message ?? ''}`, true)
        }
        const request: TumorRequest = { flair: valuesRAS(flair), t1c: valuesRAS(t1c), dims: flair.dimsRAS!.slice(1, 4), modelUrl: MODEL_URL }
        worker.postMessage(request, [request.flair.buffer, request.t1c.buffer])
    }

    /** Forget chosen files, so a new scan is never paired with an old one of another patient. */
    function clearPickers(...which: Array<keyof typeof pickers>): void {
        for (const scan of which) {
            pickers[scan].value = ''
            $(`${pickers[scan].id}Name`).textContent = 'Choose file…'
        }
    }

    for (const p of PATIENTS) {
        const button = document.createElement('button')
        button.className = 'scan'
        button.append(Object.assign(document.createElement('strong'), { textContent: p.name }), Object.assign(document.createElement('small'), { textContent: p.detail }))
        button.onclick = async (): Promise<void> => {
            clearPickers('flair', 't1c')
            const load = (scan: string): Promise<NVImage> => NVImage.loadFromUrl({ url: scanUrl(`${p.file}_${scan}`), name: `${p.name} ${scan === 'flair' ? 'FLAIR' : 'T1c'}.nii.gz` })
            await open(async () => ({ flair: await load('flair'), t1c: await load('t1c') }), button)
        }
        $('tumorPatients').append(button)
    }
    let pairOpened = false
    for (const [scan, other] of [
        ['flair', 't1c'],
        ['t1c', 'flair']
    ] as const) {
        const picker = pickers[scan]
        picker.onchange = async (): Promise<void> => {
            if (pairOpened) {
                clearPickers(other)
                pairOpened = false
            }
            $(`${picker.id}Name`).textContent = picker.files?.[0]?.name ?? 'Choose file…'
            const flair = pickers.flair.files?.[0]
            const t1c = pickers.t1c.files?.[0]
            if (!flair || !t1c) {
                return
            }
            const load = async (file: File): Promise<NVImage> => await NVImage.loadFromFile({ file, name: file.name })
            await open(async () => ({ flair: await load(flair), t1c: await load(t1c) }), null)
            pairOpened = patient !== null // after an error, only the wrong file has to be replaced
        }
    }
    REGIONS.forEach((r) => ($(`tumorShow${r.id}`).onchange = colorRegions))
    focus.oninput = applyFocus
    findButton.onclick = find
    forget()

    return {
        /** Call this for every new background volume: results of the previous patient must not stay on screen. */
        baseChanged: (volume: NVImage): void => {
            if (volume !== patient?.flair) {
                forget()
            }
        }
    }
}
