// Builds NeuroVol_Presentation.pptx (structured deck: theme, layouts, sections, notes).
const path = require('path')
const pptxgen = require('pptxgenjs')
const React = require('react')
const ReactDOMServer = require('react-dom/server')
const sharp = require('sharp')
const fa = require('react-icons/fa')
// Optional helper that writes THEME colors into the .pptx theme (not included in this repo).
let applyTheme = null
try {
  ;({ applyTheme } = require('./apply_theme.js'))
} catch {}

const ASSETS = path.resolve(__dirname, '..', 'assets')
const OUT = path.resolve(__dirname, '..', 'NeuroVol_Presentation.pptx')
const img = (n) => path.join(ASSETS, n)

const THEME = {
  name: 'NeuroVol Dark',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '0B0E13', // slide background
    lt1: 'E6EDF3', // main text
    dk2: '151B24', // card fill
    lt2: '8B98A8', // muted text
    accent1: '37E0C8', // teal (brand)
    accent2: 'E2579A', // magenta (plasma)
    accent3: 'F5B14C', // amber (gaps / planned)
    accent4: '2A3442', // card outline
    accent5: '4ADE80', // green
    accent6: 'F87171', // red
    hlink: '37E0C8',
    folHlink: 'E2579A',
  },
}
const H = THEME.colors // hex, only where scheme colors are not accepted (icons, backgrounds)

async function icon(Comp, hex, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: '#' + hex, size }))
  const buf = await sharp(Buffer.from(svg)).png().toBuffer()
  return 'image/png;base64,' + buf.toString('base64')
}

;(async () => {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE' // 13.333 x 7.5
  pres.title = 'NeuroVol: Interactive Brain MRI Volume Rendering'
  pres.author = 'Eyad Magdy, Hana Ayman, Adel Ahmed'
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
  const C = pres.SchemeColor

  // ---------- layouts ----------
  pres.defineSlideMaster({
    title: 'TITLE',
    background: { color: H.dk1 },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', align: 'left', x: 0.7, y: 2.0, w: 6.6, h: 1.4, fontSize: 54, bold: true, color: C.background1, valign: 'bottom', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: 0.7, y: 3.5, w: 6.4, h: 1.0, fontSize: 20, color: C.accent1, valign: 'top', margin: 0 }, text: '' } },
    ],
  })
  pres.defineSlideMaster({
    title: 'CONTENT',
    background: { color: H.dk1 },
    margin: [0.5, 0.5, 0.7, 0.5],
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', align: 'left', x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 32, bold: true, color: C.background1, valign: 'middle', margin: 0 }, text: '' } },
      { text: { text: 'NeuroVol · Volume Rendering for Brain MRI', options: { x: 0.6, y: 6.98, w: 6, h: 0.3, fontSize: 10, color: C.background2, margin: 0 } } },
    ],
    slideNumber: { x: 12.2, y: 6.98, w: 0.5, h: 0.3, fontSize: 10, color: C.background2, align: 'right' },
  })
  pres.defineSlideMaster({
    title: 'SECTION',
    background: { color: H.dk1 },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', align: 'left', x: 0.7, y: 2.6, w: 11.9, h: 1.2, fontSize: 44, bold: true, color: C.background1, valign: 'bottom', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: 0.7, y: 3.95, w: 11.9, h: 0.8, fontSize: 20, color: C.accent1, valign: 'top', margin: 0 }, text: '' } },
    ],
  })

  // ---------- helpers ----------
  const card = (s, x, y, w, h, name, fill = C.text2) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: C.accent4, width: 1 }, objectName: name })
  const text = (s, t, o) => s.addText(t, { isTextBox: true, margin: 0, color: C.background1, fontSize: 14, valign: 'top', ...o })
  const badge = async (s, Comp, x, y, d, name, ring = C.accent1, glyph = H.dk1) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: ring }, line: { color: ring, width: 0 }, objectName: name })
    s.addImage({ data: await icon(Comp, glyph), x: x + d * 0.25, y: y + d * 0.25, w: d * 0.5, h: d * 0.5, objectName: name + ' icon' })
  }
  const numDot = (s, n, x, y, d = 0.42, name = 'marker ' + n) =>
    s.addText(String(n), { shape: pres.shapes.OVAL, x, y, w: d, h: d, fill: { color: C.accent1 }, color: C.text1, bold: true, fontSize: 14, align: 'center', valign: 'middle', margin: 0, objectName: name })

  // =====================================================================
  // 1. Title
  pres.addSection({ title: 'Introduction' })
  let s = pres.addSlide({ masterName: 'TITLE', sectionTitle: 'Introduction' })
  s.addImage({ path: img('render-default-crop.png'), x: 7.35, y: 0.9, w: 5.6, h: 4.98, objectName: 'hero render' })
  s.addImage({ data: await icon(fa.FaWaveSquare, H.accent1), x: 0.7, y: 1.25, w: 0.55, h: 0.55, objectName: 'logo' })
  text(s, 'VOLUME RENDERING · MEDICAL / SCIENTIFIC VISUALIZATION', { x: 1.4, y: 1.3, w: 5.8, h: 0.45, fontSize: 12, bold: true, color: C.background2, charSpacing: 2, valign: 'middle' })
  s.addText('NeuroVol', { placeholder: 'title' })
  s.addText('Interactive brain MRI volume rendering', { placeholder: 'body' })
  text(
    s,
    [
      { text: 'Eyad Magdy', options: { bold: true, breakLine: true } },
      { text: 'Hana Ayman', options: { bold: true, breakLine: true } },
      { text: 'Adel Ahmed', options: { bold: true } },
    ],
    { x: 0.7, y: 4.75, w: 3, h: 1.1, fontSize: 16, paraSpaceAfter: 4 }
  )
  text(s, 'IDs 245479 · 240245 · 240095', { x: 0.7, y: 5.95, w: 5, h: 0.35, fontSize: 12, color: C.background2 })
  s.addNotes(
    'Welcome. We are presenting NeuroVol, our project on volume rendering for medical visualization. It is an interactive viewer that turns a brain MRI scan into a 3D image you can explore and tune live in the browser. We will cover the idea, the recent research we reviewed, what we built so far, the demo video plan, and how we will evaluate it.'
  )

  // 2. The idea
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Introduction' })
  s.addText('Slices hide 3D anatomy; volume rendering shows it', { placeholder: 'title' })
  const ideas = [
    [fa.FaCubes, 'A brain MRI is a 3D grid', 'About 256 × 256 × 256 voxels, each one an intensity value.'],
    [fa.FaLayerGroup, 'We usually read it slice by slice', 'Shape, depth and how structures connect must be pictured mentally.'],
    [fa.FaLightbulb, 'Direct volume rendering', 'Map every voxel to color and opacity, then ray-cast the whole volume on the GPU.'],
  ]
  for (let i = 0; i < ideas.length; i++) {
    const y = 1.65 + i * 1.6
    await badge(s, ideas[i][0], 0.6, y, 0.7, 'idea ' + (i + 1))
    text(s, ideas[i][1], { x: 1.55, y: y - 0.02, w: 3.9, h: 0.4, fontSize: 18, bold: true })
    text(s, ideas[i][2], { x: 1.55, y: y + 0.42, w: 3.9, h: 0.8, fontSize: 14, color: C.background2 })
  }
  card(s, 5.85, 1.6, 6.85, 4.9, 'image card')
  s.addImage({ path: img('multiplanar-crop.png'), x: 6.05, y: 2.75, w: 6.45, h: 1.99, objectName: 'slices vs render' })
  text(s, 'Axial · Coronal · Sagittal slices', { x: 6.05, y: 2.2, w: 4.6, h: 0.4, fontSize: 14, color: C.background2 })
  text(s, '3D render', { x: 11.0, y: 2.2, w: 1.5, h: 0.4, fontSize: 14, color: C.accent1, bold: true, align: 'right' })
  text(s, 'The quality of the 3D view depends on the transfer function: which intensities and edges become visible, in which colors.', { x: 6.05, y: 5.15, w: 6.45, h: 1.0, fontSize: 15, italic: true })
  s.addNotes(
    'An MRI scan is a 3D grid of numbers. Radiologists and students normally look at it one slice at a time, so the 3D shape has to be imagined. Direct volume rendering instead assigns each voxel a color and an opacity through a transfer function, and casts rays through the volume to build a 3D image. The left part of the image shows the usual three slices, the right part shows the same scan rendered in 3D. Everything depends on choosing a good transfer function, and that is the core problem of our project.'
  )

  // 3. Pipeline
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Introduction' })
  s.addText('How direct volume rendering works', { placeholder: 'title' })
  const steps = [
    [fa.FaFileMedical, 'Load', 'Read the NIfTI scan and keep voxel spacing'],
    [fa.FaSlidersH, 'Classify', 'Transfer function: intensity and gradient → color, opacity'],
    [fa.FaBolt, 'Ray march', 'One ray per pixel through a 3D texture on the GPU'],
    [fa.FaAdjust, 'Composite', 'Front-to-back blending, stop when the ray is opaque'],
    [fa.FaHandPointer, 'Interact', 'Rotate, clip and tune the transfer function live'],
  ]
  for (let i = 0; i < steps.length; i++) {
    const x = 0.75 + i * 2.5
    await badge(s, steps[i][0], x + 0.55, 1.75, 1.0, 'step ' + (i + 1))
    if (i < steps.length - 1) s.addShape(pres.shapes.LINE, { x: x + 1.7, y: 2.25, w: 1.25, h: 0, line: { color: C.accent4, width: 2, endArrowType: 'triangle' }, objectName: 'arrow ' + (i + 1) })
    text(s, steps[i][1], { x, y: 2.95, w: 2.1, h: 0.45, fontSize: 18, bold: true, align: 'center' })
    text(s, steps[i][2], { x, y: 3.42, w: 2.1, h: 1.0, fontSize: 14, color: C.background2, align: 'center' })
  }
  card(s, 0.6, 4.75, 5.9, 1.85, 'formula card')
  text(s, 'Front-to-back compositing', { x: 0.85, y: 4.95, w: 5.4, h: 0.4, fontSize: 16, bold: true, color: C.accent1 })
  text(s, 'C ← C + (1 − α)·αᵢ·cᵢ      α ← α + (1 − α)·αᵢ', { x: 0.85, y: 5.45, w: 5.4, h: 0.5, fontSize: 18, fontFace: 'Cambria' })
  text(s, 'Early ray termination once α ≈ 1', { x: 0.85, y: 6.0, w: 5.4, h: 0.4, fontSize: 14, color: C.background2 })
  card(s, 6.85, 4.75, 5.85, 1.85, 'foundations card')
  text(s, 'Foundations we build on', { x: 7.1, y: 4.95, w: 5.4, h: 0.4, fontSize: 16, bold: true, color: C.accent1 })
  text(
    s,
    [
      { text: 'Levoy 1988: volume rendering from voxels', options: { bullet: true, breakLine: true } },
      { text: 'Kniss et al. 2002: 2D transfer functions', options: { bullet: true, breakLine: true } },
      { text: 'Krüger & Westermann 2003: GPU ray casting', options: { bullet: true } },
    ],
    { x: 7.1, y: 5.4, w: 5.4, h: 1.1, fontSize: 14, paraSpaceAfter: 3 }
  )
  s.addNotes(
    'The pipeline has five steps. We load the scan with its voxel spacing. The transfer function classifies each sample using its intensity and its gradient magnitude, which is high at tissue boundaries. The GPU marches one ray per pixel through the volume, stored as a 3D texture. Samples are blended front to back, and a ray stops early once it is opaque. Finally the user interacts: rotate, clip and tune. These ideas come from Levoy, Kniss and Kruger and Westermann.'
  )

  // =====================================================================
  // 4. Related work cards
  pres.addSection({ title: 'Related work' })
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Related work' })
  s.addText('Five recent papers (2024–2026) we evaluated', { placeholder: 'title' })
  const papers = [
    ['P1 · 2026', 'Beckley', 'Browser WebGPU rendering of brain MRI', 'Fixed transfer function, no denoising'],
    ['P2 · 2024', 'Huang et al.', 'Hand MRI with per-tissue transfer functions', 'CPU only, ~4 s per frame'],
    ['P3 · 2024', 'Jung et al.', 'Transfer functions from a labeled database', 'Needs expert-labeled volumes'],
    ['P4 · 2025', 'Wang et al.', 'IntuiTF: an LLM ranks evolved transfer functions', 'Paid API calls, intensity only'],
    ['P5 · 2026', 'Eckstein et al.', 'NiiVue: browser neuroimaging viewer', 'No speed tests or user study'],
  ]
  for (let i = 0; i < papers.length; i++) {
    const x = 0.6 + i * 2.48
    const [tag, who, what, gap] = papers[i]
    card(s, x, 1.6, 2.3, 4.95, 'paper ' + (i + 1))
    text(s, tag, { x: x + 0.2, y: 1.8, w: 1.9, h: 0.35, fontSize: 13, bold: true, color: C.accent1 })
    text(s, who, { x: x + 0.2, y: 2.2, w: 1.9, h: 0.45, fontSize: 18, bold: true, fontFace: 'Cambria' })
    text(s, what, { x: x + 0.2, y: 2.75, w: 1.9, h: 1.55, fontSize: 14 })
    s.addShape(pres.shapes.LINE, { x: x + 0.2, y: 4.45, w: 1.9, h: 0, line: { color: C.accent4, width: 1 }, objectName: 'divider ' + (i + 1) })
    text(s, 'GAP', { x: x + 0.2, y: 4.6, w: 1.9, h: 0.3, fontSize: 11, bold: true, color: C.accent3, charSpacing: 2 })
    text(s, gap, { x: x + 0.2, y: 4.92, w: 1.9, h: 1.4, fontSize: 14, color: C.background2 })
  }
  s.addNotes(
    'We chose five papers from 2024 to 2026 that work on the same problem. P1 renders brain MRI in the browser with WebGPU, but its transfer function is fixed and it does not clean noisy scans. P2 renders hand MRI with a transfer function per tissue, but on the CPU at about four seconds per frame. P3 builds transfer functions automatically from a database of labeled volumes, which is expensive to create. P4 lets a multimodal LLM rank candidate transfer functions, at the cost of paid API calls. P5 is NiiVue, a widely used browser viewer, but it reports no speed measurements or user study.'
  )

  // 5. Comparison table
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Related work' })
  s.addText('No paper combines all four things we need', { placeholder: 'title' })
  const YES = C.accent1, NO = C.accent6, MID = C.accent3
  const head = (t, hl) => ({ text: t, options: { bold: true, color: hl ? C.text1 : C.background1, fill: { color: hl ? C.accent1 : C.text2 }, align: 'center' } })
  const cell = (t, col, ital) => ({ text: t, options: { color: col, italic: !!ital, align: 'center' } })
  const rowLabel = (t) => ({ text: t, options: { bold: true, color: C.background1, align: 'left' } })
  const rows = [
    [head(''), head('P1'), head('P2'), head('P3'), head('P4'), head('P5'), head('NeuroVol', true)],
    [rowLabel('Interactive rendering'), cell('Yes', YES), cell('No', NO), cell('Not reported', MID), cell('Not reported', MID), cell('Yes', YES), cell('Yes', YES)],
    [rowLabel('User-adjustable transfer function'), cell('No', NO), cell('No', NO), cell('Fine-tune', MID), cell('Via prompts', MID), cell('Thresholds', MID), cell('Yes', YES)],
    [rowLabel('Gradient-aware opacity'), cell('Yes', YES), cell('No', NO), cell('No', NO), cell('No', NO), cell('Not described', MID), cell('Yes', YES)],
    [rowLabel('Handles noise and artifacts'), cell('No', NO), cell('No', NO), cell('No', NO), cell('No', NO), cell('No', NO), cell('Planned', MID, true)],
    [rowLabel('Tested on brain MRI'), cell('Yes', YES), cell('No', NO), cell('Not stated', MID), cell('No', NO), cell('Yes', YES), cell('Yes', YES)],
    [rowLabel('Quantitative evaluation'), cell('Speed only', MID), cell('Runtime only', MID), cell('None', NO), cell('Expert agreement', MID), cell('None', NO), cell('Planned', MID, true)],
  ]
  s.addTable(rows, {
    x: 0.6, y: 1.6, w: 12.1, colW: [3.4, 1.4, 1.4, 1.45, 1.6, 1.45, 1.4], rowH: 0.62,
    fontSize: 14, fontFace: 'Calibri', valign: 'middle', color: C.background1,
    fill: { color: C.text1 }, border: { type: 'solid', pt: 1, color: C.accent4 }, objectName: 'comparison table',
  })
  text(s, 'Source: Phase 1 papers evaluation, Section 4. “Planned” items are the next phase of NeuroVol.', { x: 0.6, y: 6.2, w: 12.1, h: 0.35, fontSize: 11, color: C.background2 })
  s.addNotes(
    'This table summarizes the comparison from our Phase 1 report. Each paper covers part of the problem: some render fast but give the user no control, others automate the transfer function but need costly resources. None of them combines interactive rendering, a user-adjustable gradient-aware transfer function, testing on brain MRI and a quantitative evaluation. NeuroVol already covers the first three. Noise handling and the quantitative evaluation are planned for the next phase, so we mark them as planned rather than done.'
  )

  // 6. Gaps -> our answers
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Related work' })
  s.addText('Each gap maps to a concrete fix', { placeholder: 'title' })
  const fixes = [
    [fa.FaSlidersH, 'Fixed or hand-picked transfer function · P1, P2', 'Live sliders and one-click presets', 'Done'],
    [fa.FaWaveSquare, 'Intensity-only transfer function · P2, P4', 'Gradient opacity and silhouette', 'Done'],
    [fa.FaBolt, 'Slow CPU rendering · P2', 'GPU ray casting with early termination', 'Done'],
    [fa.FaBroom, 'Noise breaks gradients · P1', 'Denoise and N4 bias correction first', 'Planned'],
    [fa.FaBrain, 'Needs labeled data · P2, P3', 'Tissue presets from automatic segmentation', 'Planned'],
    [fa.FaChartBar, 'No benchmarks or user study · P1, P5', 'FPS, SSIM and SUS evaluation', 'Planned'],
  ]
  for (let i = 0; i < fixes.length; i++) {
    const col = i % 3, row = Math.floor(i / 3)
    const x = 0.6 + col * 4.1, y = 1.6 + row * 2.55
    const [Ic, gap, fix, status] = fixes[i]
    const done = status === 'Done'
    card(s, x, y, 3.9, 2.3, 'fix ' + (i + 1))
    await badge(s, Ic, x + 0.25, y + 0.25, 0.6, 'fix icon ' + (i + 1), done ? C.accent1 : C.accent3)
    s.addText(status, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.15, x: x + 2.6, y: y + 0.35, w: 1.05, h: 0.38, fill: { color: done ? C.accent1 : C.accent3 }, color: C.text1, bold: true, fontSize: 12, align: 'center', valign: 'middle', margin: 0, objectName: 'status ' + (i + 1) })
    text(s, gap, { x: x + 0.25, y: y + 1.0, w: 3.4, h: 0.5, fontSize: 12, color: C.background2 })
    text(s, fix, { x: x + 0.25, y: y + 1.45, w: 3.4, h: 0.7, fontSize: 16, bold: true })
  }
  s.addNotes(
    'Here is how each gap becomes a feature. Three are already in NeuroVol: live transfer function sliders and presets, gradient opacity and silhouette shading, and GPU ray casting. Three are planned for the next phase: denoising and bias-field correction before gradients are computed, tissue presets built from automatic segmentation with FSL FAST or SynthSeg, and a quantitative evaluation with frame rate, image similarity and a usability questionnaire.'
  )

  // =====================================================================
  // 7. Section divider
  pres.addSection({ title: 'What we built' })
  s = pres.addSlide({ masterName: 'SECTION', sectionTitle: 'What we built' })
  s.addText('What we built', { placeholder: 'title' })
  s.addText('From the closest open-source work to our own viewer', { placeholder: 'body' })
  s.addNotes('Now to the practical part: what we have built so far.')

  // 8. Base: NiiVue -> NeuroVol
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'What we built' })
  s.addText('We built on NiiVue (P5) and made it our own', { placeholder: 'title' })
  const stats = [
    ['BSD-2', 'open license: free to fork and extend'],
    ['WebGL2', 'GPU ray casting in any modern browser'],
    ['10+', 'volume formats: NIfTI, MGZ, NRRD, …'],
    ['500+', 'GitHub stars; widely used in neuroimaging'],
  ]
  for (let i = 0; i < stats.length; i++) {
    const x = 0.6 + (i % 2) * 3.15, y = 1.6 + Math.floor(i / 2) * 2.25
    card(s, x, y, 2.95, 2.05, 'stat ' + (i + 1))
    text(s, stats[i][0], { x: x + 0.25, y: y + 0.2, w: 2.5, h: 0.9, fontSize: 40, bold: true, color: C.accent1, fontFace: 'Cambria' })
    text(s, stats[i][1], { x: x + 0.25, y: y + 1.15, w: 2.5, h: 0.75, fontSize: 14, color: C.background2 })
  }
  // git diagram
  card(s, 7.1, 1.6, 5.6, 4.3, 'git card')
  text(s, 'Our repository', { x: 7.35, y: 1.8, w: 5, h: 0.4, fontSize: 16, bold: true, color: C.accent1 })
  s.addShape(pres.shapes.LINE, { x: 7.75, y: 2.75, w: 4.3, h: 0, line: { color: C.background2, width: 3 }, objectName: 'upstream line' })
  s.addShape(pres.shapes.OVAL, { x: 7.6, y: 2.6, w: 0.3, h: 0.3, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: 'upstream commit' })
  text(s, 'niivue/niivue · main (upstream)', { x: 8.1, y: 2.3, w: 4.4, h: 0.35, fontSize: 13, color: C.background2 })
  s.addShape(pres.shapes.LINE, { x: 7.75, y: 2.9, w: 0.6, h: 1.0, line: { color: C.accent1, width: 3 }, objectName: 'branch line' })
  s.addShape(pres.shapes.LINE, { x: 8.35, y: 3.9, w: 3.7, h: 0, line: { color: C.accent1, width: 3 }, objectName: 'neurovol line' })
  for (const [cx, label] of [[8.9, 'New NeuroVol viewer page'], [10.6, 'Presets renamed']]) {
    s.addShape(pres.shapes.OVAL, { x: cx, y: 3.75, w: 0.3, h: 0.3, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'commit ' + label })
    text(s, label, { x: cx - 0.55, y: 4.15, w: 1.5, h: 0.6, fontSize: 12, align: 'center' })
  }
  text(s, 'neurovol branch', { x: 11.0, y: 3.45, w: 1.6, h: 0.35, fontSize: 13, bold: true, color: C.accent1, align: 'right' })
  text(s, 'Upstream stays linked, so we can rebase on NiiVue’s fixes. The rendering engine is unchanged; NeuroVol adds the interface and presets.', { x: 7.35, y: 4.85, w: 5.1, h: 0.95, fontSize: 13, color: C.background2 })
  text(s, 'Phase 1 planned PyVista/VTK; the prototype runs in the browser on NiiVue’s WebGL2 engine.', { x: 0.6, y: 6.15, w: 12.1, h: 0.4, fontSize: 13, italic: true, color: C.background2 })
  s.addNotes(
    'From the five papers, NiiVue was the closest work with open-source code. It is BSD licensed, runs GPU ray casting with WebGL2 in any browser, reads more than ten neuroimaging formats and is widely used. We cloned it, ran it locally, and forked it into our own repository called NeuroVol. We kept the original as an upstream remote, so we can pull in their fixes later. The rendering engine itself is unchanged; our work so far is the new interface and the presets. Note that our Phase 1 report planned a PyVista desktop app; the current prototype is browser-based instead.'
  )

  // 9. UI tour
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'What we built' })
  s.addText('The NeuroVol viewer', { placeholder: 'title' })
  const uiX = 0.6, uiY = 1.55, uiW = 8.3, uiH = 8.3 * (1900 / 3200)
  s.addImage({ path: img('ui-freesurfer-tissue.png'), x: uiX, y: uiY, w: uiW, h: uiH, objectName: 'viewer screenshot' })
  s.addShape(pres.shapes.RECTANGLE, { x: uiX, y: uiY, w: uiW, h: uiH, fill: { type: 'none' }, line: { color: C.accent4, width: 1 }, objectName: 'screenshot frame' })
  const mark = (n, px, py) => numDot(s, n, uiX + (px / 2000) * uiW - 0.17, uiY + (py / 1188) * uiH - 0.17, 0.34)
  mark(1, 300, 118); mark(2, 850, 37); mark(3, 320, 602); mark(4, 330, 767); mark(5, 330, 1113); mark(6, 1700, 300)
  const feats = [
    ['Scan library', '5 bundled brain scans, or drop your own file'],
    ['View modes', '3D, multiplanar, axial, coronal, sagittal'],
    ['Presets', 'One click: boundaries, glow, solid'],
    ['Transfer function', 'Colormap, intensity window, opacity'],
    ['Gradient & lighting', 'Gradient opacity, silhouette, illumination'],
    ['3D view + clip plane', 'GPU ray casting; cut into the brain'],
  ]
  for (let i = 0; i < feats.length; i++) {
    const y = 1.6 + i * 0.83
    numDot(s, i + 1, 9.25, y + 0.02, 0.38, 'legend ' + (i + 1))
    text(s, feats[i][0], { x: 9.8, y, w: 2.95, h: 0.34, fontSize: 15, bold: true })
    text(s, feats[i][1], { x: 9.8, y: y + 0.34, w: 2.95, h: 0.45, fontSize: 12, color: C.background2 })
  }
  s.addNotes(
    'This is the NeuroVol viewer, showing the FreeSurfer brain with the tissue glow preset. One: the scan library with five bundled brain scans; you can also drop your own NIfTI file. Two: the view modes. Three: one-click presets. Four: the transfer function, with colormap, intensity window and opacity. Five: gradient opacity, silhouette and illumination. Six: the 3D view itself, rendered by GPU ray casting, with a clip plane to look inside.'
  )

  // 10. Presets
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'What we built' })
  s.addText('Same scan, three transfer functions', { placeholder: 'title' })
  const presets = [
    ['preset-boundaries-crop.png', 'Tissue boundaries', 'Gradient 0.9 · silhouette 0.3 · light 0.8', 'Only voxels where intensity changes stay visible'],
    ['preset-tissue-crop.png', 'Tissue glow', 'Plasma colormap · gradient 0.4 · opacity 0.8', 'Color separates gray and white matter'],
    ['preset-solid-crop.png', 'Solid surface', 'Gradient 0 · light 0 · opacity 0.35', 'Intensity only: a smooth, solid brain'],
  ]
  for (let i = 0; i < presets.length; i++) {
    const x = 0.6 + i * 4.1
    card(s, x, 1.55, 3.9, 5.1, 'preset card ' + (i + 1))
    s.addImage({ path: img(presets[i][0]), x: x + 0.15, y: 1.7, w: 3.6, h: 3.6 * (1317 / 1480), objectName: 'preset ' + presets[i][1] })
    text(s, presets[i][1], { x: x + 0.25, y: 4.98, w: 3.4, h: 0.4, fontSize: 18, bold: true, color: C.accent1 })
    text(s, presets[i][3], { x: x + 0.25, y: 5.4, w: 3.4, h: 0.5, fontSize: 14 })
    text(s, presets[i][2], { x: x + 0.25, y: 5.98, w: 3.4, h: 0.5, fontSize: 11, color: C.background2 })
  }
  s.addNotes(
    'These are real captures from NeuroVol of the same MNI152 scan with three presets. On the left, high gradient opacity keeps only voxels where intensity changes, so tissue boundaries and folds stand out. In the middle, a plasma colormap with medium gradient opacity separates gray and white matter. On the right, gradient opacity is off, so we get an intensity-only, solid-looking brain. This shows why a gradient-aware, adjustable transfer function matters: the same data shows very different structures.'
  )

  // =====================================================================
  // 11. Demo video storyboard
  pres.addSection({ title: 'Demo and evaluation' })
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Demo and evaluation' })
  s.addText('Demo video: a 2-minute walkthrough', { placeholder: 'title' })
  const scenes = [
    ['0:00', 'Hook', 'Slices vs. the 3D render of the same brain'],
    ['0:20', 'Load a scan', 'Pick MNI152, then drop our own NIfTI file'],
    ['0:40', 'Explore', 'Rotate, zoom and move the clip plane'],
    ['1:00', 'Transfer function', 'Change window, colormap and opacity live'],
    ['1:25', 'Presets', 'Boundaries vs. glow vs. solid surface'],
    ['1:45', 'Wrap-up', 'Save a PNG; gaps closed; next steps'],
  ]
  s.addShape(pres.shapes.LINE, { x: 1.1, y: 2.25, w: 10.5, h: 0, line: { color: C.accent4, width: 3 }, objectName: 'timeline' })
  for (let i = 0; i < scenes.length; i++) {
    const x = 0.6 + i * 2.05
    s.addShape(pres.shapes.OVAL, { x: x + 0.38, y: 2.05, w: 0.4, h: 0.4, fill: { color: C.accent1 }, line: { color: H.dk1, width: 3 }, objectName: 'scene dot ' + (i + 1) })
    text(s, scenes[i][0], { x, y: 1.55, w: 1.9, h: 0.4, fontSize: 14, bold: true, color: C.accent1, fontFace: 'Cambria' })
    card(s, x, 2.75, 1.9, 2.4, 'scene ' + (i + 1))
    text(s, scenes[i][1], { x: x + 0.15, y: 2.9, w: 1.6, h: 0.65, fontSize: 15, bold: true })
    text(s, scenes[i][2], { x: x + 0.15, y: 3.35, w: 1.6, h: 1.45, fontSize: 13, color: C.background2 })
  }
  await badge(s, fa.FaVideo, 0.6, 5.55, 0.7, 'video icon', C.accent2)
  text(s, 'Screen-record NeuroVol at 1080p (e.g. OBS). The speaker notes of this deck double as the narration script.', { x: 1.55, y: 5.6, w: 11.1, h: 0.65, fontSize: 15, valign: 'middle' })
  s.addNotes(
    'This is the plan for our demo video, about two minutes long. We open with the hook: the same brain as slices and as a 3D render. Then we load a scan, explore it by rotating and clipping, change the transfer function live, compare the three presets, and finish by saving a PNG and summarizing the gaps we close. We will screen-record at 1080p, and the speaker notes in this deck can be used as the narration.'
  )

  // 12. Evaluation plan
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Demo and evaluation' })
  s.addText('How we will measure it', { placeholder: 'title' })
  const evals = [
    [fa.FaTachometerAlt, 'FPS', 'Speed', 'Frame rate and load time on at least two laptops'],
    [fa.FaImages, 'SSIM', 'Image similarity', 'Same scans and view in 3D Slicer and MRIcroGL'],
    [fa.FaUsers, 'SUS', 'Usability', 'System Usability Scale with 5–8 participants'],
  ]
  for (let i = 0; i < evals.length; i++) {
    const x = 0.6 + i * 4.1
    card(s, x, 1.6, 3.9, 3.7, 'eval ' + (i + 1))
    await badge(s, evals[i][0], x + 0.3, 1.85, 0.75, 'eval icon ' + (i + 1))
    text(s, evals[i][1], { x: x + 0.3, y: 2.8, w: 3.3, h: 0.95, fontSize: 48, bold: true, color: C.accent1, fontFace: 'Cambria' })
    text(s, evals[i][2], { x: x + 0.3, y: 3.75, w: 3.3, h: 0.4, fontSize: 18, bold: true })
    text(s, evals[i][3], { x: x + 0.3, y: 4.2, w: 3.3, h: 0.9, fontSize: 14, color: C.background2 })
  }
  card(s, 0.6, 5.55, 12.1, 0.95, 'data card')
  text(
    s,
    [
      { text: 'Test data:  ', options: { bold: true, color: C.accent1 } },
      { text: 'BrainWeb simulated T1 phantoms and real T1 scans from the IXI dataset, before and after denoising.' },
    ],
    { x: 0.85, y: 5.55, w: 11.6, h: 0.95, fontSize: 15, valign: 'middle' }
  )
  s.addNotes(
    'Several of the papers stop at qualitative results, so we plan three measurements. Speed: frame rate and load time on at least two laptops. Image similarity: we render the same scans from the same view in 3D Slicer and MRIcroGL and compare with SSIM. Usability: five to eight participants use NeuroVol and fill in the System Usability Scale. We will test on simulated BrainWeb scans and real IXI scans, before and after denoising.'
  )

  // 13. Status and next steps
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Demo and evaluation' })
  s.addText('Where we are and what comes next', { placeholder: 'title' })
  const done = [
    'Reviewed 5 recent papers (2024–2026)',
    'Found and ran the closest open-source work, NiiVue',
    'Forked it as NeuroVol with a new viewer interface',
    'Live transfer function, gradient opacity, presets, clip plane',
  ]
  const next = [
    'Preprocessing: skull strip (SynthStrip), denoise, N4 bias correction',
    'Tissue presets from FSL FAST or SynthSeg segmentation',
    'Benchmarks: FPS and SSIM against 3D Slicer and MRIcroGL',
    'Usability study (SUS) and the demo video',
  ]
  const column = async (x, title, items, Ic, col, nm) => {
    card(s, x, 1.6, 5.9, 4.95, nm)
    text(s, title, { x: x + 0.3, y: 1.8, w: 5.3, h: 0.5, fontSize: 20, bold: true, color: col })
    for (let i = 0; i < items.length; i++) {
      const y = 2.5 + i * 0.98
      s.addImage({ data: await icon(Ic, col === C.accent1 ? H.accent1 : H.accent3), x: x + 0.3, y: y + 0.05, w: 0.32, h: 0.32, objectName: nm + ' icon ' + (i + 1) })
      text(s, items[i], { x: x + 0.8, y, w: 4.8, h: 0.85, fontSize: 15 })
    }
  }
  await column(0.6, 'Done', done, fa.FaCheckCircle, C.accent1, 'done column')
  await column(6.8, 'Next phase', next, fa.FaArrowCircleRight, C.accent3, 'next column')
  s.addNotes(
    'To sum up our status. Done: the literature review of five recent papers, finding and running the closest open-source work, forking it into NeuroVol with a new interface, and live transfer function controls with gradient opacity, presets and a clip plane. Next phase: preprocessing so gradients are not broken by noise, tissue presets from automatic segmentation, the benchmarks against 3D Slicer and MRIcroGL, and the usability study plus the demo video.'
  )

  // 14. Thank you
  s = pres.addSlide({ masterName: 'TITLE', sectionTitle: 'Demo and evaluation' })
  s.addImage({ path: img('preset-tissue-crop.png'), x: 7.35, y: 0.9, w: 5.6, h: 4.98, objectName: 'closing render' })
  s.addText('Thank you', { placeholder: 'title' })
  s.addText('Questions and live demo', { placeholder: 'body' })
  text(s, 'NeuroVol · Eyad Magdy · Hana Ayman · Adel Ahmed', { x: 0.7, y: 4.75, w: 6.4, h: 0.4, fontSize: 16, bold: true })
  text(s, 'Built on NiiVue (BSD-2-Clause) · github.com/niivue/niivue', { x: 0.7, y: 5.25, w: 6.4, h: 0.4, fontSize: 12, color: C.background2 })
  s.addNotes('Thank you for listening. We are happy to take questions, and we can show NeuroVol live.')

  // 15. References
  pres.addSection({ title: 'Appendix' })
  s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Appendix' })
  s.addText('References', { placeholder: 'title' })
  const refs = [
    '[P1] Beckley (2026). Decentralized Direct Volume Rendering: A Browser-Native GPU Architecture for MRI Digital Twins. arXiv 2605.19737.',
    '[P2] Huang, Wang, Gao, Zheng, Matcuk & Barbič (2024). Volume Rendering of Human Hand Anatomy. arXiv 2411.18630.',
    '[P3] Jung, Kong, Sheng & Kim (2024). A Transfer Function Design for Medical Volume Data Using a Knowledge Database… JCST 39(2).',
    '[P4] Wang et al. (2025). IntuiTF: MLLM-Guided Transfer Function Optimization for Direct Volume Rendering. arXiv 2506.18407.',
    '[P5] Eckstein et al. (2026). Seamless Neuroimaging Visualization: The NiiVue Wrapper Ecosystem. Aperture Neuro 6.',
    'Levoy (1988). Display of Surfaces from Volume Data. IEEE CG&A 8(3).',
    'Kniss, Kindlmann & Hansen (2002). Multidimensional Transfer Functions for Interactive Volume Rendering. IEEE TVCG 8(3).',
    'Krüger & Westermann (2003). Acceleration Techniques for GPU-based Volume Rendering. IEEE Visualization 2003.',
    'Ljung et al. (2016). State of the Art in Transfer Functions for Direct Volume Rendering. Computer Graphics Forum 35(3).',
  ]
  text(
    s,
    refs.map((r, i) => ({ text: r, options: { breakLine: i < refs.length - 1 } })),
    { x: 0.6, y: 1.55, w: 12.1, h: 5.1, fontSize: 14, paraSpaceAfter: 8, color: C.background1 }
  )
  s.addNotes('Full references for the papers and foundations mentioned in this presentation.')

  await pres.writeFile({ fileName: OUT })
  if (applyTheme) await applyTheme(OUT, THEME)
  else console.warn('apply_theme.js not found: theme colors fall back to the Office palette')
  console.log('wrote', OUT)
})()
