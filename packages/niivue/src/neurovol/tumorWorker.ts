/** Runs the tumor model away from the page, so the 3D view stays responsive. Used for one scan, then thrown away. */
import * as ort from 'onnxruntime-web/wasm'
import { BOX, prepareScan, toLabels } from './preprocess'

export interface TumorRequest {
    flair: Float32Array
    t1c: Float32Array
    dims: number[]
    modelUrl: string
}
export type TumorReply = { labels: Uint8Array } | { error: string }

const reply = (message: TumorReply, transfer: Transferable[] = []): void => (self as unknown as Worker).postMessage(message, transfer)

self.onmessage = async (event: MessageEvent<TumorRequest>): Promise<void> => {
    try {
        const { flair, t1c, dims, modelUrl } = event.data
        const { input, corner } = prepareScan(flair, t1c, dims)
        // several threads need the two Cross-Origin headers from vite.config.js; without them this is slow but works
        ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, Math.max(1, Math.floor(navigator.hardwareConcurrency / 2))) : 1
        const session = await ort.InferenceSession.create(modelUrl, { executionProviders: ['wasm'] })
        const { logits } = await session.run({ image: new ort.Tensor('float32', input, [1, 2, ...BOX]) })
        const labels = toLabels(logits.data as Float32Array, corner, dims)
        reply({ labels }, [labels.buffer])
    } catch (error) {
        reply({ error: error instanceof Error ? error.message : String(error) })
    }
}
