// Builds ../NeuroVol_Presentation.pptx with the team's template (same theme, layouts and cards as the first presentation).
const fs = require('fs')
const path = require('path')
const pptxgen = require('pptxgenjs')
const React = require('react')
const ReactDOMServer = require('react-dom/server')
const sharp = require('sharp')
const fa = require('react-icons/fa')
// Optional helper that writes THEME colors into the .pptx theme (not included in this repo, see presentation/README.md).
let applyTheme = null
try {
  ;({ applyTheme } = require('./apply_theme.js'))
} catch {}
const { nativeEquations } = require('./native_equations.js')

const OUT = path.resolve(__dirname, '..', 'NeuroVol_Presentation.pptx')
const RESULTS = path.resolve(__dirname, '../../ml/results')
const fig = (n) => path.join(__dirname, 'figures', n + '.png')
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const csv = (n) => {
  const [head, ...rows] = fs.readFileSync(path.join(RESULTS, n + '.csv'), 'utf8').trim().split(/\r?\n/).map((r) => r.match(/("[^"]*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/"/g, '')))
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}
const measured = json(path.join(__dirname, 'figures/measured.json'))

const THEME = {
  name: 'NeuroVol Dark',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: { dk1: '0B0E13', lt1: 'E6EDF3', dk2: '151B24', lt2: '8B98A8', accent1: '37E0C8', accent2: 'E2579A', accent3: 'F5B14C', accent4: '2A3442', accent5: '4ADE80', accent6: 'F87171', hlink: '37E0C8', folHlink: 'E2579A' },
}
const H = THEME.colors
const LINK = 'http://medicaldecathlon.com/'
const DOWNLOAD = 'https://msd-for-monai-eu.s3.amazonaws.com/Task01_BrainTumour.tar'

async function icon(Comp, hex, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: '#' + hex, size }))
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64')
}

;(async () => {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE' // 13.333 x 7.5
  pres.title = 'NeuroVol: Finding Brain Tumors in 3D MRI'
  pres.author = 'Eyad Magdy Kamal, Adel Ahmed Sobhy, Hana Ayman'
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
  const C = pres.SchemeColor

  // ---------- layouts: the same as in the template ----------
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

  // ---------- helpers ----------
  let section = ''
  const begin = (title) => { section = title; pres.addSection({ title }) }
  const slide = (title, notes) => {
    const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: section })
    s.addText(title, { placeholder: 'title' })
    s.addNotes(notes)
    return s
  }
  const card = (s, x, y, w, h, name, fill = C.text2) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: C.accent4, width: 1 }, objectName: name })
  const text = (s, t, o) => s.addText(t, { isTextBox: true, margin: 0, color: C.background1, fontSize: 14, valign: 'top', ...o })
  const muted = (s, t, o) => text(s, t, { color: C.background2, ...o })
  const heading = (s, t, x, y, w, o = {}) => text(s, t, { x, y, w, h: 0.4, fontSize: 16, bold: true, color: C.accent1, ...o })
  const equation = (s, key, x, y, w, h, size = 20, o = {}) => s.addText('EQ:' + key, { isTextBox: true, margin: 0, x, y, w, h, fontSize: size, color: C.background1, valign: 'middle', objectName: 'equation ' + key, ...o })
  const image = (s, name, x, y, w, ratio, alt) => s.addImage({ path: fig(name), x, y, w, h: w * ratio, altText: alt, objectName: name })
  const badge = async (s, Comp, x, y, d, name, ring = C.accent1) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: ring }, line: { color: ring, width: 0 }, objectName: name })
    s.addImage({ data: await icon(Comp, H.dk1), x: x + d * 0.25, y: y + d * 0.25, w: d * 0.5, h: d * 0.5, objectName: name + ' icon' })
  }
  const numDot = (s, n, x, y, d = 0.38) => s.addText(String(n), { shape: pres.shapes.OVAL, x, y, w: d, h: d, fill: { color: C.accent1 }, color: C.text1, bold: true, fontSize: 14, align: 'center', valign: 'middle', margin: 0, objectName: 'marker ' + n })
  const arrow = (s, x, y, w) => s.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color: C.accent1, width: 2.5, endArrowType: 'triangle' }, objectName: 'arrow' })
  const AXIS = { catAxisLabelColor: H.lt2, valAxisLabelColor: H.lt2, catAxisLabelFontSize: 12, valAxisLabelFontSize: 12, catAxisLabelFontFace: '+mn-lt', valAxisLabelFontFace: '+mn-lt', valGridLine: { color: H.accent4, size: 0.75 }, catGridLine: { style: 'none' }, dataLabelColor: H.lt1, dataLabelFontSize: 12, dataLabelFontFace: '+mn-lt', legendColor: H.lt1, legendFontSize: 13, legendFontFace: '+mn-lt', catAxisTitleColor: H.lt2, valAxisTitleColor: H.lt2, catAxisTitleFontSize: 12, valAxisTitleFontSize: 12, catAxisTitleFontFace: '+mn-lt', valAxisTitleFontFace: '+mn-lt' }
  const cell = (t, o = {}) => ({ text: t, options: { color: C.background1, ...o } })
  const head = (t, o = {}) => cell(t, { bold: true, fill: { color: C.text2 }, ...o })
  const TABLE = { fontSize: 14, fontFace: 'Calibri', valign: 'middle', fill: { color: C.text1 }, border: { type: 'solid', pt: 1, color: C.accent4 } }
  const CROP = 840 / 1000 // height / width of the app pictures

  // ===================================================================== 1
  begin('The problem')
  let s = pres.addSlide({ masterName: 'TITLE', sectionTitle: section })
  image(s, 'crop_A_focus_0.9', 7.0, 0.95, 5.9, CROP, 'Brain in 3D with the tumor found by our model in color')
  s.addImage({ data: await icon(fa.FaWaveSquare, H.accent1), x: 0.7, y: 1.25, w: 0.55, h: 0.55, objectName: 'logo' })
  muted(s, 'VOLUME RENDERING · MEDICAL / SCIENTIFIC VISUALIZATION', { x: 1.4, y: 1.3, w: 5.6, h: 0.45, fontSize: 12, bold: true, charSpacing: 1, valign: 'middle' })
  s.addText('NeuroVol', { placeholder: 'title' })
  s.addText('Finding brain tumors in 3D MRI', { placeholder: 'body' })
  ;[['Eyad Magdy Kamal', '245479'], ['Adel Ahmed Sobhy', '240095'], ['Hana Ayman', '240245']].forEach(([name, id], i) => {
    text(s, name, { x: 0.7, y: 4.75 + i * 0.42, w: 2.6, h: 0.36, fontSize: 16, bold: true })
    muted(s, id, { x: 3.3, y: 4.75 + i * 0.42, w: 1.5, h: 0.36, fontSize: 16 })
  })
  s.addNotes('Welcome. We are presenting NeuroVol. It turns flat MRI slices into a 3D brain, finds the tumor with our own neural network, and opens the 3D view so the tumor can be seen. Everything runs in the browser. The picture on the right is a real result from our app.')

  // ===================================================================== 2
  s = slide('MRI is flat, but a tumor is not', 'An MRI scanner gives a pile of flat pictures. For one patient in our data that is 155 slices. On the left are six of them. The bright area is the tumor, but every slice shows only one cut through it. So depth must be imagined, one slice cannot show the volume, and in a normal 3D picture the tumor is hidden inside the brain. On the right is our goal, and it is a real result from our app for the same patient: the brain in 3D, the tumor found by our neural network, and the view opened around it.')
  card(s, 0.6, 1.45, 4.75, 4.05, 'slices card', C.text1)
  image(s, 'slices', 0.85, 1.55, 4.25, 0.848, 'Six flat MRI slices of one patient')
  arrow(s, 5.55, 3.3, 1.2)
  text(s, 'NeuroVol', { x: 5.45, y: 2.8, w: 1.4, h: 0.4, fontSize: 16, bold: true, color: C.accent1, align: 'center' })
  card(s, 6.95, 1.45, 5.75, 4.05, 'goal card', C.text1)
  image(s, 'crop_B_focus_0.9', 7.6, 1.5, 4.45, CROP, 'The same patient in 3D with the tumor in color')
  text(s, 'Today: 155 flat slices', { x: 0.85, y: 5.15, w: 4.3, h: 0.32, fontSize: 14, bold: true })
  text(s, 'Our goal: see, find and measure it in 3D', { x: 7.15, y: 5.15, w: 5.4, h: 0.32, fontSize: 14, bold: true, color: C.accent1 })
  const problems = [
    [fa.FaEyeSlash, 'Depth must be imagined', 'We render a real 3D view'],
    [fa.FaRulerCombined, 'A slice shows no volume', 'We measure it in cm³'],
    [fa.FaSearch, 'The tumor hides inside', 'Our model finds it, the view opens'],
  ]
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 4.1
    await badge(s, problems[i][0], x, 5.85, 0.7, 'problem ' + (i + 1))
    text(s, problems[i][1], { x: x + 0.9, y: 5.83, w: 3.1, h: 0.36, fontSize: 16, bold: true })
    muted(s, problems[i][2], { x: x + 0.9, y: 6.2, w: 3.1, h: 0.36, fontSize: 14 })
  }

  // ===================================================================== 3
  begin('From 2D to 3D')
  s = slide('Step 1: stack the slices into a volume', 'Each slice is a table of brightness values. If we put slice k at height k, we get a 3D table V. One cell of this table is called a voxel, a 3D pixel. In our data a voxel is one cubic millimeter, and one scan has about 8.9 million voxels. The matrix A is stored in the scan file. It tells us where each voxel lies in real millimeters, so distances and volumes are correct.')
  s.addImage({ path: fig('shape_stack_dark'), x: 0.4, y: 1.08, w: 3.8, h: 3.8, altText: 'Nine MRI slices stacked in space', objectName: 'stack' })
  arrow(s, 4.3, 3.2, 0.6)
  image(s, 'shape_voxels_dark', 5.0, 1.45, 4.95, 590 / 890, 'A block of voxels with one voxel pulled out')
  muted(s, 'slices S₁, S₂, … S₁₅₅', { x: 0.9, y: 5.05, w: 2.9, h: 0.35, align: 'center' })
  muted(s, 'volume V', { x: 5.3, y: 5.05, w: 2.6, h: 0.35, align: 'center' })
  card(s, 10.1, 1.5, 2.6, 3.85, 'size card')
  text(s, '8.9 M', { x: 10.3, y: 1.65, w: 2.2, h: 0.75, fontSize: 36, bold: true, color: C.accent1, fontFace: 'Cambria' })
  muted(s, [{ text: 'voxels in one scan', options: { breakLine: true } }, { text: '240 × 240 × 155' }], { x: 10.3, y: 2.42, w: 2.25, h: 0.75 })
  text(s, '1 mm³', { x: 10.3, y: 3.4, w: 2.2, h: 0.75, fontSize: 36, bold: true, color: C.accent1, fontFace: 'Cambria' })
  muted(s, 'per voxel, so counting voxels measures volume', { x: 10.3, y: 4.17, w: 2.25, h: 0.95 })
  card(s, 0.6, 5.5, 5.1, 1.3, 'equation card 1')
  equation(s, 'stack', 0.85, 5.62, 2.5, 1.05, 20)
  muted(s, 'slice k becomes layer k of the volume', { x: 3.45, y: 5.62, w: 2.1, h: 1.05, fontSize: 13, valign: 'middle' })
  card(s, 5.95, 5.5, 6.75, 1.3, 'equation card 2')
  equation(s, 'affine', 6.2, 5.52, 2.9, 1.26, 14)
  muted(s, 'A comes with the scan file: voxel number → real position in mm', { x: 8.3, y: 5.62, w: 4.2, h: 1.05, fontSize: 13, valign: 'middle' })

  // ===================================================================== 4
  s = slide('Step 2: send one ray through the volume for every pixel', 'Now we make the picture. For every pixel on the screen we send one ray from the eye through the volume, and we take samples along the ray. A sample almost never hits the center of a voxel. So we mix the eight voxels around it, and the closer ones count more. This is trilinear interpolation. Each sample gets a color and an opacity, and we blend them from front to back. C is the color collected so far, and alpha is how opaque the ray already is. When alpha passes 0.95 we stop, because nothing behind can be seen.')
  image(s, 'shape_ray_dark', 0.5, 1.25, 6.9, 560 / 1130, 'A ray goes from the eye through a pixel and through the volume')
  card(s, 7.75, 1.45, 4.95, 3.2, 'ray equations')
  heading(s, 'A point on the ray', 8.0, 1.57, 4.4)
  equation(s, 'ray', 8.0, 1.92, 4.4, 0.45, 20)
  heading(s, 'Blend the samples, front to back', 8.0, 2.5, 4.5)
  equation(s, 'color', 8.0, 2.87, 4.4, 0.42, 19)
  equation(s, 'alpha', 8.0, 3.3, 4.4, 0.42, 19)
  muted(s, [{ text: 'C, α: collected so far. cᵢ, αᵢ: sample i.', options: { breakLine: true } }, { text: 'The ray stops when α passes 0.95.' }], { x: 8.0, y: 3.85, w: 4.5, h: 0.65, fontSize: 13 })
  card(s, 0.6, 4.9, 12.1, 1.9, 'interpolation card')
  s.addImage({ path: fig('shape_corners_dark'), x: 0.8, y: 4.97, w: 2.25, h: 1.76, altText: 'A sample point between eight voxels', objectName: 'eight voxels' })
  heading(s, 'A sample between voxels: mix the 8 neighbors', 3.35, 5.0, 5.2)
  equation(s, 'trilinear', 3.35, 5.4, 4.0, 0.85, 19)
  equation(s, 'weights', 3.35, 6.28, 4.0, 0.42, 15)
  muted(s, 'Closer voxels count more. u, v and w are the distances from the first corner, from 0 to 1. This gives smooth surfaces instead of blocks, and the graphics card does it in hardware.', { x: 8.0, y: 5.35, w: 4.5, h: 1.2, fontSize: 14, valign: 'middle' })

  // ===================================================================== 5
  begin('Dataset')
  s = slide('Our dataset: Medical Segmentation Decathlon, Task 01', 'We train on a public dataset, the Medical Segmentation Decathlon, task one, brain tumours. The link is on the slide. It has 484 labeled scans of glioma patients, each with four MRI types. Experts marked three parts: the swelling, the non-enhancing core, and the enhancing tumor, which is the active part. Tumors are very different in size, from 7 to 318 cubic centimeters. We also found a trap: the 484 scans come from only about 293 patients. With a random split, 56 percent of the test scans would show a patient the model already knows. So we split by patient, and our test is honest.')
  card(s, 0.6, 1.4, 12.1, 1.0, 'link card')
  await badge(s, fa.FaLink, 0.82, 1.57, 0.66, 'link badge')
  text(s, [{ text: 'medicaldecathlon.com', options: { hyperlink: { url: LINK }, bold: true, fontSize: 21, color: C.accent1, breakLine: true } }, { text: 'Direct download (7.6 GB): ', options: { fontSize: 12, color: C.background2 } }, { text: DOWNLOAD, options: { hyperlink: { url: DOWNLOAD }, fontSize: 12, color: C.accent1 } }], { x: 1.7, y: 1.4, w: 10.8, h: 1.0, valign: 'middle' })
  ;[['484', 'labeled 3D scans of gliomas'], ['4', 'MRI types in every scan'], ['155', 'slices of 240 × 240 pixels'], ['1 mm', 'voxel size, skull removed']].forEach(([big, small], i) => {
    const x = 0.6 + i * 3.07
    card(s, x, 2.6, 2.89, 1.15, 'stat ' + (i + 1))
    text(s, big, { x: x + 0.2, y: 2.63, w: 2.5, h: 0.62, fontSize: 28, bold: true, color: C.accent1, fontFace: 'Cambria' })
    muted(s, small, { x: x + 0.2, y: 3.28, w: 2.6, h: 0.35, fontSize: 13 })
  })
  const scans = csv('scans').map((r) => +r.WT_cm3)
  const bins = [0, 50, 100, 150, 200, 250, 350]
  card(s, 0.6, 3.95, 4.3, 2.85, 'size chart card')
  s.addChart(pres.charts.BAR, [{ name: 'Scans', labels: bins.slice(1).map((b, i) => (i === 5 ? '250+' : `${bins[i]}–${b}`)), values: bins.slice(1).map((b, i) => scans.filter((v) => v >= bins[i] && v < b).length) }], { x: 0.65, y: 3.98, w: 4.2, h: 2.8, ...AXIS, catAxisLabelFontSize: 10, dataLabelFontSize: 11, showTitle: true, title: 'Tumor size (cm³), number of scans', titleColor: H.lt1, titleFontSize: 14, titleFontFace: '+mn-lt', chartColors: [H.accent1], barGapWidthPct: 35, showValue: true, dataLabelPosition: 'outEnd', valAxisHidden: true, valGridLine: { style: 'none' }, altText: 'Histogram of tumor sizes' })
  card(s, 5.1, 3.95, 3.55, 2.85, 'parts card')
  heading(s, 'Three parts, marked by experts', 5.3, 4.05, 3.25, { fontSize: 14.5 })
  ;[['00B894', 'Swelling', '63%', 'fluid around the tumor'], ['257DE0', 'Non-enhancing core', '17%', 'solid or dead tissue'], ['F47230', 'Enhancing tumor', '20%', 'the active part']].forEach(([c, name, share, what], i) => {
    const y = 4.55 + i * 0.72
    s.addShape(pres.shapes.RECTANGLE, { x: 5.3, y: y + 0.06, w: 0.2, h: 0.2, fill: { color: c }, line: { color: c, width: 0 }, objectName: 'part ' + name })
    text(s, name, { x: 5.6, y, w: 2.2, h: 0.32, fontSize: 14, bold: true })
    text(s, share, { x: 7.75, y, w: 0.7, h: 0.32, fontSize: 14, bold: true, color: C.accent1, align: 'right' })
    muted(s, what, { x: 5.6, y: y + 0.31, w: 2.8, h: 0.3, fontSize: 12.5 })
  })
  card(s, 8.85, 3.95, 3.85, 2.85, 'split card')
  heading(s, 'Only about 293 patients', 9.05, 4.05, 3.5, { color: C.accent3, fontSize: 14.5 })
  muted(s, 'Many were scanned several times. We split by patient, so the test is fair:', { x: 9.05, y: 4.42, w: 3.5, h: 0.6, fontSize: 13 })
  ;[['Training', '230 patients', '392 scans'], ['Validation', '32 patients', '49 scans'], ['Test', '31 patients', '43 scans']].forEach(([a, b, c], i) => {
    const y = 5.2 + i * 0.48
    text(s, a, { x: 9.05, y, w: 1.15, h: 0.36, fontSize: 14, bold: true, color: C.accent1, valign: 'middle' })
    text(s, b, { x: 10.2, y, w: 1.25, h: 0.36, fontSize: 14, bold: true, valign: 'middle' })
    muted(s, c, { x: 11.5, y, w: 1.1, h: 0.36, fontSize: 14, valign: 'middle' })
  })

  // ===================================================================== 6
  s = slide('What one patient looks like', 'These are two real patients from the dataset. Each row is one patient, and the columns are the four MRI types. FLAIR shows the whole tumor with the swelling in white. T1 with contrast, called T1c, lights up the active ring. The last column is the drawing of the expert. Because FLAIR and T1c together show everything we need, our model uses only these two. So a patient needs fewer scans.')
  image(s, 'examples_dark', 0.6, 1.4, 9.7, 0.4834, 'Four MRI types and the expert drawing for two patients')
  ;[['FLAIR', 'shows the whole tumor and the swelling'], ['T1c', 'shows the active part as a bright ring']].forEach(([a, b], i) => {
    card(s, 10.55, 1.5 + i * 1.55, 2.15, 1.4, 'use ' + a)
    text(s, a, { x: 10.72, y: 1.6 + i * 1.55, w: 1.9, h: 0.4, fontSize: 18, bold: true, color: C.accent1 })
    muted(s, b, { x: 10.72, y: 2.0 + i * 1.55, w: 1.85, h: 0.85, fontSize: 13 })
  })
  text(s, 'Our model needs only these two', { x: 10.55, y: 4.7, w: 2.15, h: 0.9, fontSize: 15, bold: true })
  ;[['00B894', 'Swelling'], ['257DE0', 'Non-enhancing core'], ['F47230', 'Enhancing tumor']].forEach(([c, t], i) => {
    s.addShape(pres.shapes.RECTANGLE, { x: 0.95 + i * 2.6, y: 6.38, w: 0.22, h: 0.22, fill: { color: c }, line: { color: c, width: 0 }, objectName: 'legend ' + t })
    text(s, t, { x: 1.27 + i * 2.6, y: 6.32, w: 2.2, h: 0.34, fontSize: 14, valign: 'middle' })
  })

  // ===================================================================== 7
  begin('The engine')
  s = slide('The engine: NiiVue plus our tumor tools', 'Our engine starts from NiiVue, an open source brain viewer. It gives us scan loading and ray casting on the graphics card. We added three parts. The tumor finder prepares the scans and runs our network in a background worker, so the page does not freeze. The focus field tells the renderer how close every voxel is to the tumor. And we changed the ray casting shader itself, so it can open the brain around the tumor. Everything runs inside the browser, and the scans never leave the computer.')
  const block = (x, y, w, h, title, body, ours) => {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.1, fill: { color: C.text2 }, line: { color: ours ? C.accent1 : C.accent4, width: ours ? 2 : 1 }, objectName: title })
    text(s, title, { x: x + 0.18, y: y + 0.12, w: w - 0.36, h: 0.35, fontSize: 15, bold: true, color: ours ? C.accent1 : C.background1 })
    muted(s, body, { x: x + 0.18, y: y + 0.48, w: w - 0.36, h: h - 0.55, fontSize: 12.5 })
  }
  block(0.6, 1.75, 2.35, 1.5, 'Scan files', 'FLAIR + T1c in NIfTI, MGZ or NRRD format', false)
  block(3.65, 1.75, 2.6, 1.5, 'Loader (NiiVue)', 'Reads voxels, voxel size and the matrix A', false)
  block(6.95, 1.75, 2.6, 1.5, '3D textures', 'Brain, gradient and tumor labels on the graphics card', false)
  block(10.25, 1.75, 2.45, 1.5, 'Ray caster', 'WebGL2 shader, extended by us: focus and region lighting', true)
  block(3.65, 4.05, 2.6, 1.6, 'Tumor finder', 'Background worker: prepares the scans and runs our network (ONNX, 8 threads)', true)
  block(6.95, 4.05, 2.6, 1.6, 'Focus field', 'Distance to the tumor for every voxel', true)
  block(10.25, 4.05, 2.45, 1.6, 'Panel and sliders', 'Volumes in cm³, regions on or off, focus, silhouette, gradient', true)
  arrow(s, 2.98, 2.5, 0.63); arrow(s, 6.28, 2.5, 0.63); arrow(s, 9.58, 2.5, 0.63); arrow(s, 6.28, 4.85, 0.63)
  const down = (x, y, h, up) => s.addShape(pres.shapes.LINE, { x, y, w: 0, h, line: { color: C.accent1, width: 2.5, ...(up ? { beginArrowType: 'triangle' } : { endArrowType: 'triangle' }) }, objectName: 'arrow' })
  down(4.95, 3.29, 0.72); down(8.25, 3.29, 0.72, true); down(11.45, 3.29, 0.72, true)
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 4.25, w: 0.3, h: 0.22, rectRadius: 0.04, fill: { color: C.text2 }, line: { color: C.accent1, width: 2 }, objectName: 'legend ours' })
  text(s, 'made by us', { x: 1.0, y: 4.18, w: 1.9, h: 0.36, fontSize: 13, valign: 'middle' })
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 4.68, w: 0.3, h: 0.22, rectRadius: 0.04, fill: { color: C.text2 }, line: { color: C.background2, width: 1 }, objectName: 'legend niivue' })
  text(s, 'from NiiVue', { x: 1.0, y: 4.61, w: 1.9, h: 0.36, fontSize: 13, valign: 'middle' })
  ;[['11.3 ms', 'per 3D picture in Full HD on an RTX 3060; the focus adds 1 ms', 0.6, 1.45, 2.6], ['0 servers', 'scans never leave the computer', 5.0, 1.75, 1.9], ['153 tests', 'pass, including 8 for our new code', 9.0, 1.75, 1.95]].forEach(([a, b, x, w, w2]) => {
    text(s, a, { x, y: 5.95, w, h: 0.75, fontSize: 24, bold: true, color: C.accent1, fontFace: 'Cambria', valign: 'middle' })
    muted(s, b, { x: x + w, y: 5.95, w: w2, h: 0.75, fontSize: 12.5, valign: 'middle' })
  })

  // ===================================================================== 8
  begin('The model')
  s = slide('Earlier architectures and their weak points', 'These are the architectures we compared with and scored higher than. U-Net started it all, but the plain version is hard to train well. Attention U-Net adds gates, which makes it six times larger than ours, and its score is almost the same as U-Net. TransBTS and UNETR use transformers. UNETR has more than 90 million weights, far too many for a browser. SegResNet is the strongest of them. To be fair: the first four scores come from published papers with other test patients, so they are a guide. SegResNet we trained ourselves, with exactly the same recipe and the same test patients.')
  const sc = Object.fromEntries(csv('published_same_data').map((r) => [r.model, r]))
  const mean = (file, key) => { const by = {}; csv(file).forEach((r) => (by[r.patient] ??= []).push(+r[key])); const m = Object.values(by).map((v) => v.reduce((a, b) => a + b) / v.length); return m.reduce((a, b) => a + b) / m.length }
  const R = { ours: {}, seg: {} }
  for (const r of ['WT', 'TC', 'ET']) { R.ours[r] = mean('scores_ours_test', r + '_dice'); R.seg[r] = mean('scores_segresnet_test', r + '_dice') }
  R.rule = mean('scores_ours_test', 'baseline_WT_dice')
  const num = (v) => cell((+v).toFixed(2), { align: 'center' })
  const pub = (name) => ['WT', 'TC', 'ET'].map((k) => num(+sc[name][k] / 100))
  const teal = { bold: true, color: C.accent1, align: 'center' }
  s.addTable([
    [head('Architecture'), head('Main idea'), head('Weak point'), head('WT', { align: 'center' }), head('TC', { align: 'center' }), head('ET', { align: 'center' })],
    [cell('U-Net (2015)', { bold: true }), cell('Shrink, then grow back, with shortcuts'), cell('Plain blocks without residual paths; joining shortcuts needs more memory'), ...pub('U-Net (basic training)')],
    [cell('Attention U-Net (2018)', { bold: true }), cell('Gates choose what passes the shortcuts'), cell('6 times larger file than ours, for almost the same score as U-Net'), ...pub('Attention U-Net')],
    [cell('TransBTS (2021)', { bold: true }), cell('A transformer in the middle of a CNN'), cell('The transformer only sees the smallest image, where fine details are gone'), ...pub('TransBTS')],
    [cell('UNETR (2022)', { bold: true }), cell('A transformer reads blocks of 16 × 16 × 16 voxels'), cell('More than 90 M weights: a 385 MB download, too heavy for a web page'), ...pub('UNETR')],
    [cell('SegResNet (2018)', { bold: true }), cell('Residual CNN with a large encoder'), cell('1.8 times larger than ours; its first training run overflowed 16-bit numbers'), num(R.seg.WT), num(R.seg.TC), num(R.seg.ET)],
    [cell('Ours', { ...teal, align: 'left' }), cell('Small residual 3D U-Net', { color: C.accent1 }), cell('2.7 M weights, 10.8 MB', { color: C.accent1 }), ...['WT', 'TC', 'ET'].map((k) => cell(R.ours[k].toFixed(2), teal))],
  ], { x: 0.6, y: 1.45, w: 12.1, colW: [2.15, 3.2, 4.5, 0.75, 0.75, 0.75], rowH: [0.42, 0.66, 0.66, 0.66, 0.66, 0.66, 0.5], ...TABLE, fontSize: 13.5, objectName: 'architecture table' })
  muted(s, 'Dice score, higher is better. WT whole tumor, TC tumor core, ET enhancing tumor. First four rows: published on the same 484 scans, but with other test patients and all four MRI types, so they are a guide. SegResNet and ours: measured by us on the same 31 patients.', { x: 0.6, y: 6.2, w: 12.1, h: 0.6, fontSize: 12 })

  // ===================================================================== 9
  s = slide('Our architecture: a small residual 3D U-Net', 'This is our network. Each block is an image inside the network. The height shows the image size and the width shows the number of channels. On the left side the network shrinks the image, so it sees a larger area. In the middle it knows what is there. On the right side it grows back to the full size to say exactly where. The dashed lines are shortcuts that bring back fine details. We add them instead of joining them, which saves memory. Inside each block there is a residual path: the input is added to the output, which makes training stable.')
  image(s, 'shape_unet_dark', 0.6, 1.3, 8.9, 600 / 1290, 'Our network drawn as 3D blocks')
  card(s, 9.75, 1.5, 2.95, 3.75, 'facts card')
  ;[['2.7 M', 'weights'], ['10.8 MB', 'model file'], ['2 scans', 'in: FLAIR and T1c']].forEach(([a, b], i) => {
    text(s, a, { x: 9.98, y: 1.62 + i * 1.2, w: 2.6, h: 0.65, fontSize: 28, bold: true, color: C.accent1, fontFace: 'Cambria' })
    muted(s, b, { x: 9.98, y: 2.26 + i * 1.2, w: 2.6, h: 0.35, fontSize: 14 })
  })
  card(s, 0.6, 5.6, 6.9, 1.2, 'residual card')
  heading(s, 'Inside each block', 0.85, 5.68, 3)
  equation(s, 'resblock', 0.85, 6.03, 6.4, 0.68, 18)
  card(s, 7.75, 5.6, 4.95, 1.2, 'norm card')
  heading(s, 'Normalization N', 8.0, 5.68, 2.2)
  equation(s, 'norm', 8.0, 6.0, 2.5, 0.75, 15)
  muted(s, 'W: 3×3×3 filters, σ: ReLU. N keeps the values in a stable range', { x: 10.5, y: 5.72, w: 2.1, h: 1.0, fontSize: 12, valign: 'middle' })

  // ===================================================================== 10
  s = slide('Why our architecture is better for this job', 'On the left is the Dice score for the whole tumor. Our model has the highest bar in this group. On the right is the size of the model file, which users must download. Ours is the smallest. The reasons are below: whole brains instead of small blocks, two scans instead of four, and added shortcuts. Two honest notes. SegResNet is about two seconds faster per brain, and its accuracy is close to ours. And very large systems that we did not train, such as nnU-Net, report higher scores: 0.92 for the whole tumor. Our goal was the best result that still fits into a web page.')
  const names = ['SETR (MLA)', 'TransUNet', 'CoTr', 'U-Net (basic training)', 'Attention U-Net', 'TransBTS', 'UNETR']
  const bars = [...names.map((n) => [n.replace(' (MLA)', '').replace(' (basic training)', ''), sc[n].WT / 100]), ['SegResNet *', R.seg.WT], ['Ours *', R.ours.WT]]
  const highlight = (n, i) => Array.from({ length: n }, (_, k) => (k === i ? H.accent1 : H.lt2))
  card(s, 0.6, 1.45, 6.3, 3.75, 'dice chart card')
  s.addChart(pres.charts.BAR, [{ name: 'Whole tumor Dice', labels: bars.map((b) => b[0]), values: bars.map((b) => +b[1].toFixed(3)) }], { x: 0.7, y: 1.5, w: 6.1, h: 3.65, ...AXIS, barDir: 'bar', showTitle: true, title: 'Whole tumor Dice (higher is better)', titleColor: H.lt1, titleFontSize: 15, titleFontFace: '+mn-lt', chartColors: highlight(9, 8), barGapWidthPct: 35, showValue: true, dataLabelFormatCode: '0.00', dataLabelPosition: 'outEnd', valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 1.05, valGridLine: { style: 'none' }, altText: 'Whole tumor Dice of nine architectures' })
  card(s, 7.1, 1.45, 5.6, 3.75, 'size chart card')
  const sizes = [['UNETR', 384.6], ['Attention U-Net', 66.7], ['SegResNet', 18.9], ['Ours', 10.8]]
  s.addChart(pres.charts.BAR, [{ name: 'File size (MB)', labels: sizes.map((b) => b[0]), values: sizes.map((b) => b[1]) }], { x: 7.2, y: 1.5, w: 5.4, h: 3.65, ...AXIS, barDir: 'bar', showTitle: true, title: 'Model file in MB (smaller is better)', titleColor: H.lt1, titleFontSize: 15, titleFontFace: '+mn-lt', chartColors: highlight(4, 3), barGapWidthPct: 45, showValue: true, dataLabelFormatCode: '0', dataLabelPosition: 'outEnd', valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 440, valGridLine: { style: 'none' }, altText: 'File size of four architectures' })
  const why = [[fa.FaBrain, 'Trained on whole brains', 'Small blocks marked up to 2 times too much tumor in our test'], [fa.FaCompressArrowsAlt, 'Added shortcuts', 'Less memory, so a whole brain fits in one pass'], [fa.FaClone, 'Two scans, not four', 'FLAIR and T1c show all three regions']]
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 4.1
    await badge(s, why[i][0], x, 5.45, 0.6, 'why ' + (i + 1))
    text(s, why[i][1], { x: x + 0.78, y: 5.4, w: 3.1, h: 0.35, fontSize: 15, bold: true })
    muted(s, why[i][2], { x: x + 0.78, y: 5.74, w: 3.1, h: 0.5, fontSize: 12.5 })
  }
  muted(s, '* measured by us on the same 31 test patients; the others are published results on other test patients. Larger systems that we did not train, such as nnU-Net (0.92), report higher scores.', { x: 0.6, y: 6.42, w: 12.1, h: 0.45, fontSize: 12 })

  // ===================================================================== 11
  s = slide('How we trained it', 'Training means: show the network a scan, compare its answer with the expert, and change the weights a little so the error gets smaller. We measure the error with two terms. The Dice loss looks at the overlap with the tumor. It is important because the tumor is only about one percent of the image. Cross entropy checks every single voxel. We repeat this 20 thousand times. The learning rate says how big each change is: it warms up, and then it goes down slowly to zero. Training took about three hours on one graphics card.')
  card(s, 0.6, 1.45, 7.4, 3.55, 'loss card')
  heading(s, 'The error we make smaller', 0.85, 1.55, 4)
  equation(s, 'loss', 4.9, 1.5, 2.9, 0.5, 19)
  equation(s, 'dice', 0.85, 2.1, 5.2, 0.95, 16)
  muted(s, 'overlap with the expert', { x: 6.15, y: 2.1, w: 1.7, h: 0.95, fontSize: 13, valign: 'middle' })
  equation(s, 'bce', 0.85, 3.15, 5.25, 0.8, 14)
  muted(s, 'every voxel counts', { x: 6.15, y: 3.15, w: 1.7, h: 0.8, fontSize: 13, valign: 'middle' })
  muted(s, 'p: answer of the model (0 to 1), y: expert (0 or 1), r: the 3 regions, i: the N voxels. Dice is needed because the tumor is only about 1% of the image.', { x: 0.85, y: 4.1, w: 6.9, h: 0.75, fontSize: 13 })
  card(s, 8.25, 1.45, 4.45, 3.55, 'lr card')
  const lrSteps = Array.from({ length: 41 }, (_, i) => i * 500)
  s.addChart(pres.charts.LINE, [{ name: 'Learning rate', labels: lrSteps.map((v) => String(v / 1000)), values: lrSteps.map((v) => 1e-3 * Math.min((v + 1) / 500, 0.5 * (1 + Math.cos((Math.PI * v) / 20000))) * 1000) }], { x: 8.3, y: 1.5, w: 4.35, h: 2.5, ...AXIS, showTitle: true, title: 'Learning rate (× 0.001)', titleColor: H.lt1, titleFontSize: 14, titleFontFace: '+mn-lt', chartColors: [H.accent3], lineSize: 3, lineDataSymbol: 'none', catAxisLabelFrequency: 10, valAxisMinVal: 0, valAxisMaxVal: 1, valAxisMajorUnit: 0.5, showCatAxisTitle: true, catAxisTitle: 'Steps (thousands)', altText: 'Learning rate during training' })
  equation(s, 'lr', 8.45, 4.1, 4.1, 0.8, 12)
  const recipe = [['20,000', 'steps, one whole brain each'], ['3 h', 'on one RTX 3060 (8 GB)'], ['AdamW', 'optimizer, 16-bit numbers'], ['4', 'random changes: flips, shifts, brightness, noise']]
  recipe.forEach(([a, b], i) => {
    const x = 0.6 + i * 3.07
    card(s, x, 5.25, 2.89, 1.45, 'recipe ' + (i + 1))
    text(s, a, { x: x + 0.2, y: 5.33, w: 2.5, h: 0.6, fontSize: 25, bold: true, color: C.accent1, fontFace: 'Cambria' })
    muted(s, b, { x: x + 0.2, y: 5.95, w: 2.55, h: 0.6, fontSize: 13 })
  })

  // ===================================================================== 12
  s = slide('Training curves: the error falls and the score rises', 'On the left is the training loss, measured every thousand steps. It falls quickly at first and then slowly. On the right is the Dice score on the validation patients, who are not used for learning. It rises and becomes flat at the end. So the model learned, and more steps with the same recipe would probably not help much. Our curve is below SegResNet in the loss and starts higher in the score, so our small model learns faster. We kept the checkpoint from step 16 thousand, which had the best validation score.')
  const log = { ours: json(path.join(RESULTS, 'training_ours.json')), seg: json(path.join(RESULTS, 'training_segresnet.json')) }
  const steps = log.ours.map((r) => String(r.step / 1000))
  const curve = (x, title, key, min, max, unit) => {
    card(s, x, 1.45, 5.95, 4.3, title)
    s.addChart(pres.charts.LINE, [{ name: 'Our model', labels: steps, values: log.ours.map(key) }, { name: 'SegResNet', labels: steps, values: log.seg.map(key) }], { x: x + 0.08, y: 1.5, w: 5.8, h: 4.2, ...AXIS, showTitle: true, title, titleColor: H.lt1, titleFontSize: 16, titleFontFace: '+mn-lt', chartColors: [H.accent1, H.accent2], lineSize: 3, lineDataSymbolSize: 6, showLegend: true, legendPos: 'b', valAxisMinVal: min, valAxisMaxVal: max, valAxisMajorUnit: unit, valAxisLabelFormatCode: '0.0', showCatAxisTitle: true, catAxisTitle: 'Training steps (thousands)', altText: title })
  }
  curve(0.6, 'Training loss (Dice + cross-entropy)', (r) => +r.loss.toFixed(4), 0, 1, 0.2)
  curve(6.75, 'Validation Dice (average of WT, TC, ET)', (r) => +((r.WT + r.TC + r.ET) / 3).toFixed(4), 0.5, 0.9, 0.1)
  ;[['0.47 → 0.17', 'our training loss, from step 1,000 to step 20,000'], ['0.72 → 0.82', 'our validation Dice, from step 1,000 to the best step'], ['step 16,000', 'best validation score: the version we use']].forEach(([a, b], i) => {
    const x = 0.6 + i * 4.1
    text(s, a, { x, y: 5.95, w: 1.95, h: 0.7, fontSize: 19, bold: true, color: C.accent1, fontFace: 'Cambria', valign: 'middle' })
    muted(s, b, { x: x + 1.98, y: 5.95, w: 2.0, h: 0.75, fontSize: 12.5, valign: 'middle' })
  })

  // ===================================================================== 13
  s = slide('Results on 31 patients the model never saw', 'This is the final exam, on 31 patients the model never saw. Dice is the overlap between our drawing and the drawing of the expert: one is perfect. For the whole tumor we reach 0.90. A simple rule without AI reaches only 0.69. Our model beats this rule in 27 of 31 patients. Compared with SegResNet we are slightly better in all three regions, but the difference is small. On the right you see the expert on top and our model below, for the best, the middle and the worst test patient. In the best and middle case they are almost the same.')
  card(s, 0.6, 1.45, 5.75, 3.75, 'result chart card')
  const regions = ['Whole tumor', 'Tumor core', 'Enhancing tumor']
  s.addChart(pres.charts.BAR, [{ name: 'Our model', labels: regions, values: ['WT', 'TC', 'ET'].map((k) => +R.ours[k].toFixed(3)) }, { name: 'SegResNet', labels: regions, values: ['WT', 'TC', 'ET'].map((k) => +R.seg[k].toFixed(3)) }, { name: 'Simple rule, no AI', labels: regions, values: [+R.rule.toFixed(3), null, null] }], { x: 0.65, y: 1.5, w: 5.65, h: 3.65, ...AXIS, showTitle: true, title: 'Average Dice per patient', titleColor: H.lt1, titleFontSize: 16, titleFontFace: '+mn-lt', chartColors: [H.accent1, H.accent2, H.lt2], barGapWidthPct: 50, showValue: true, dataLabelFormatCode: '0.00;;', dataLabelPosition: 'outEnd', showLegend: true, legendPos: 'b', valAxisMinVal: 0, valAxisMaxVal: 1, valAxisMajorUnit: 0.25, valAxisLabelFormatCode: '0.00', altText: 'Dice of our model, SegResNet and a simple rule' })
  card(s, 0.6, 5.4, 5.75, 1.4, 'dice formula card')
  equation(s, 'score', 0.85, 5.45, 2.9, 1.3, 17)
  muted(s, 'Overlap of our result A with the expert B. 1 is a perfect match.', { x: 3.9, y: 5.45, w: 2.3, h: 1.3, fontSize: 13.5, valign: 'middle' })
  image(s, 'predictions_dark', 6.6, 1.35, 6.1, 0.795, 'Expert drawings and model drawings for the best, middle and worst patient')
  ;[['00B894', 'Swelling'], ['257DE0', 'Non-enhancing core'], ['F47230', 'Enhancing tumor']].forEach(([c, t], i) => {
    const x = 6.95 + [0, 1.45, 3.75][i]
    s.addShape(pres.shapes.RECTANGLE, { x, y: 6.4, w: 0.2, h: 0.2, fill: { color: c }, line: { color: c, width: 0 }, objectName: 'legend ' + t })
    text(s, t, { x: x + 0.3, y: 6.34, w: 1.9, h: 0.32, fontSize: 13, valign: 'middle' })
  })

  // ===================================================================== 14
  begin('Detection in the app')
  s = slide('How the tumor gets detected and measured', 'This is what happens after you press Find tumor. First, every MRI machine gives different brightness values, so we normalize: we subtract the average of the brain and divide by the spread. Now zero means normal brain. In FLAIR, tumor voxels are on average 1.7 steps brighter. Second, the network reads the whole brain and gives three numbers, called logits, for every voxel. Third, the sigmoid turns each number into a probability, and above 50 percent we say yes. Fourth, the three answers become one label per voxel, which is drawn in color. Then we measure: count the voxels of a part, multiply by the size of one voxel, and divide by one thousand to get cubic centimeters. Patient A has 56,790 tumor voxels, so 56.8 cubic centimeters. On the 43 test scans, the typical error is 6.6 cubic centimeters.')
  const detect = [
    ['Normalize', 'zscore', 'Every scanner has its own brightness. After this, 0 is average brain. Tumor voxels in FLAIR are at +1.7 on average.'],
    ['Network', null, 'Reads the whole brain in one pass: 160 × 192 × 160 voxels, 2 scans. It gives 3 numbers ℓ for every voxel, one per region.'],
    ['Probability', 'sigmoid', 'Turns each number into a probability between 0 and 1.'],
    ['Decision', 'threshold', 'Over 50% means yes. The three answers become one label per voxel: swelling, core or enhancing.'],
  ]
  for (let i = 0; i < 4; i++) {
    const x = 0.6 + i * 3.1
    card(s, x, 1.5, 2.8, 3.25, 'detect ' + (i + 1))
    numDot(s, i + 1, x + 0.2, 1.68)
    text(s, detect[i][0], { x: x + 0.7, y: 1.66, w: 2.0, h: 0.42, fontSize: 18, bold: true, valign: 'middle' })
    if (detect[i][1]) equation(s, detect[i][1], x + 0.2, 2.2, 2.45, 0.85, 18)
    else s.addImage({ path: fig('shape_unet_dark'), x: x + 0.15, y: 2.13, w: 2.5, h: 2.5 * (600 / 1290), altText: 'our network', objectName: 'network' })
    muted(s, detect[i][2], { x: x + 0.2, y: 3.3, w: 2.45, h: 1.45, fontSize: 13 })
    if (i < 3) s.addShape(pres.shapes.LINE, { x: x + 2.82, y: 3.1, w: 0.26, h: 0, line: { color: C.accent1, width: 2.5, endArrowType: 'triangle' }, objectName: 'arrow' })
  }
  heading(s, 'From voxels to cubic centimeters', 0.6, 4.93, 6)
  card(s, 0.6, 5.38, 4.9, 1.4, 'volume formula card')
  equation(s, 'volume', 0.85, 5.4, 4.5, 1.35, 18)
  card(s, 5.7, 5.38, 3.75, 1.4, 'example card')
  muted(s, 'Patient A', { x: 5.92, y: 5.48, w: 3.4, h: 0.32, fontSize: 13 })
  text(s, '56,790 voxels × 1 mm³', { x: 5.92, y: 5.8, w: 3.4, h: 0.36, fontSize: 16 })
  text(s, '= 56.8 cm³ in the app', { x: 5.92, y: 6.2, w: 3.4, h: 0.4, fontSize: 17, bold: true, color: C.accent1 })
  card(s, 9.65, 5.38, 3.05, 1.4, 'error card')
  text(s, '6.6 cm³', { x: 9.87, y: 5.43, w: 2.7, h: 0.6, fontSize: 26, bold: true, color: C.accent1, fontFace: 'Cambria' })
  muted(s, 'typical error; a typical tumor has 95.6 cm³', { x: 9.87, y: 6.05, w: 2.7, h: 0.6, fontSize: 13 })

  // ===================================================================== 15
  s = slide('Gradient opacity shows the tissue boundary', 'Now the sliders. They do not change the answer of the model. They help a person to see and to check it. The gradient tells us how fast the brightness changes. Inside healthy tissue it changes little. At a border it changes fast. We multiply the opacity by g to the power of eight k, so a higher k keeps only the edges. In the pictures the AI is off, and at 0.5 the tumor shines through the brain. On the right is the proof with real numbers. We walk from inside the tumor into healthy brain. The change of brightness has a clear peak exactly where the expert drew the border. We measured all 31 test patients: at the tumor border the change is 2.3 times stronger than in healthy brain, and it was stronger in every patient.')
  ;[['crop_B_before', 'k = 0: solid brain'], ['crop_B_grad_0.5', 'k = 0.5: tumor visible']].forEach(([n, t], i) => {
    const x = 0.6 + i * 2.95
    card(s, x, 1.45, 2.8, 2.65, 'picture ' + t, C.text1)
    image(s, n, x + 0.1, 1.5, 2.6, CROP, 'Patient B, gradient opacity ' + t)
    text(s, t, { x: x + 0.15, y: 3.72, w: 2.6, h: 0.32, fontSize: 14, bold: true, color: i ? C.accent1 : C.background1 })
  })
  card(s, 0.6, 4.3, 5.75, 1.15, 'gradient formula card')
  equation(s, 'gradient', 0.85, 4.35, 3.2, 0.5, 17)
  muted(s, 'how fast brightness changes', { x: 4.1, y: 4.35, w: 2.2, h: 0.5, fontSize: 12.5, valign: 'middle' })
  equation(s, 'gradop', 0.85, 4.88, 3.2, 0.5, 20)
  muted(s, 'k is the slider', { x: 4.1, y: 4.88, w: 2.2, h: 0.5, fontSize: 12.5, valign: 'middle' })
  card(s, 0.6, 5.65, 5.75, 1.15, 'ratio card')
  text(s, '2.3×', { x: 0.85, y: 5.65, w: 1.45, h: 1.15, fontSize: 36, bold: true, color: C.accent1, fontFace: 'Cambria', valign: 'middle' })
  text(s, 'stronger change at the tumor border than in healthy brain, in all 31 test patients', { x: 2.35, y: 5.65, w: 3.85, h: 1.15, fontSize: 14, valign: 'middle' })
  const prof = measured.profiles.find((p) => p.case === 'BRATS_112')
  const from = 100, to = 150
  const xs = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const labels = xs.map((v) => String(v - prof.last))
  const change = xs.map((v) => +(Math.abs(prof.flair[v + 1] - prof.flair[v - 1]) / 2).toFixed(3))
  const plotX = 6.65, plotW = 5.95
  const lineChart = (title, name, values, y, color, axis) => s.addChart(pres.charts.LINE, [{ name, labels, values }], { x: plotX, y, w: plotW, h: 2.6, layout: { x: 0.09, y: 0.16, w: 0.87, h: 0.6 }, ...AXIS, showTitle: true, title, titleColor: H.lt1, titleFontSize: 14, titleFontFace: '+mn-lt', chartColors: [color], lineSize: 3, lineDataSymbol: 'none', catAxisLabelFrequency: 5, catAxisLabelPos: 'low', valAxisLabelFormatCode: '0.0', showCatAxisTitle: true, catAxisTitle: 'Distance from the border (mm)', altText: title, ...axis })
  card(s, 6.55, 1.45, 6.15, 5.35, 'profile card')
  lineChart('Brightness in FLAIR (z)', 'Brightness', xs.map((v) => prof.flair[v]), 1.5, H.lt1, { valAxisMinVal: -2, valAxisMaxVal: 4, valAxisMajorUnit: 2 })
  lineChart('How fast it changes, per mm', 'Change', change, 4.15, H.accent1, { valAxisMinVal: 0, valAxisMaxVal: 1, valAxisMajorUnit: 0.5 })
  const border = plotX + plotW * (0.09 + (0.87 * (prof.last - from + 0.5)) / xs.length)
  for (const y of [1.5, 4.15]) s.addShape(pres.shapes.LINE, { x: border, y: y + 2.6 * 0.16, w: 0, h: 2.6 * 0.6, line: { color: C.accent3, width: 1.75, dashType: 'dash' }, objectName: 'border line' })
  text(s, 'tumor', { x: border - 1.2, y: 1.87, w: 1.05, h: 0.3, fontSize: 13, align: 'right', color: C.accent3, bold: true })
  text(s, 'healthy brain', { x: border + 0.15, y: 1.87, w: 1.6, h: 0.3, fontSize: 13, color: C.accent3, bold: true })

  // ===================================================================== 16
  s = slide('Silhouette: keep only the outline', 'The silhouette slider uses the surface normal n, the arrow that points straight out of a surface, and the view ray r. At the edge of an object the normal is across the ray, so their dot product is near zero, and the voxel stays. In the middle the normal points at the eye, the dot product is near one, and the voxel is hidden. So the brain becomes a thin outline, like glass, and we can look inside. In the pictures the AI is off again, and the tumor appears as a dense bright area inside the outline.')
  card(s, 0.6, 1.45, 6.6, 3.55, 'sphere card')
  image(s, 'shape_silhouette_dark', 0.7, 1.58, 6.4, 490 / 980, 'A sphere with surface normals and view rays')
  card(s, 0.6, 5.2, 6.6, 1.55, 'silhouette formula card')
  equation(s, 'silhouette', 0.85, 5.25, 4.4, 1.0, 16)
  muted(s, 's is the slider. n: direction of the surface, r: direction of the ray', { x: 0.85, y: 6.27, w: 6.1, h: 0.4, fontSize: 13 })
  muted(s, 's = 0.85 hides everything with |n·r| above 0.15', { x: 5.3, y: 5.3, w: 1.75, h: 0.9, fontSize: 12.5, valign: 'middle' })
  ;[['crop_B_before', 's = 0', 'solid brain, the tumor is hidden'], ['crop_B_sil_0.85', 's = 0.85', 'outline of the brain, dense tumor inside']].forEach(([n, t, d], i) => {
    const y = 1.45 + i * 2.68
    card(s, 7.45, y, 5.25, 2.6, 'picture ' + t, C.text1)
    image(s, n, 7.55, y + 0.08, 2.9, CROP, 'Patient B, silhouette ' + t)
    text(s, t, { x: 10.55, y: y + 0.75, w: 2.0, h: 0.4, fontSize: 18, bold: true, color: i ? C.accent1 : C.background1 })
    muted(s, d, { x: 10.55, y: y + 1.17, w: 2.0, h: 0.9, fontSize: 13.5 })
  })

  // ===================================================================== 17
  s = slide('Focus on tumor: open the brain, keep the context', 'This is our own addition to the renderer. The idea is known as importance-driven volume rendering. Normally, healthy tissue hides the tumor. We calculate for every voxel how far it is from the tumor. The field f is one inside the tumor and falls to zero at twelve millimeters. Each ray then finds its closest point to the tumor, at depth t star. Everything before this depth is faded by F. Everything beside and behind the tumor stays, so we still see where the tumor lies. Because it is calculated for every ray, the opening follows when we rotate the brain.')
  card(s, 0.6, 1.45, 6.3, 3.45, 'focus card')
  image(s, 'shape_focus_dark', 0.75, 1.5, 6.0, 500 / 920, 'Tissue between the eye and the tumor is faded')
  card(s, 0.6, 5.1, 6.3, 1.65, 'focus formula card')
  equation(s, 'field', 0.8, 5.13, 2.85, 0.75, 14)
  equation(s, 'fade', 0.8, 5.83, 2.85, 0.4, 14)
  equation(s, 'strength', 3.75, 5.13, 3.1, 0.75, 14)
  muted(s, 'd: distance to the tumor. a: the slider. t*: depth where the ray is closest to it. S: smooth step, 3x² − 2x³', { x: 3.75, y: 5.88, w: 3.05, h: 0.8, fontSize: 12 })
  muted(s, 'in front of the tumor', { x: 0.8, y: 6.27, w: 2.8, h: 0.35, fontSize: 12 })
  const views = [['crop_A_focus_0', 'a = 0: covered'], ['crop_A_focus_0.9', 'a = 0.9: open'], ['crop_A_turn_1', 'rotated: it follows'], ['crop_A_turn_2', 'seen from the front']]
  views.forEach(([n, t], i) => {
    const x = 7.15 + (i % 2) * 2.83, y = 1.45 + Math.floor(i / 2) * 2.7
    card(s, x, y, 2.72, 2.6, 'view ' + (i + 1), C.text1)
    image(s, n, x + 0.08, y + 0.06, 2.56, CROP, 'Patient A, ' + t)
    text(s, t, { x: x + 0.15, y: y + 2.23, w: 2.5, h: 0.3, fontSize: 13, bold: true, color: i === 1 ? C.accent1 : C.background1 })
  })

  // ===================================================================== 18
  s = slide('The NeuroVol app', 'This is the app with a real result. One: choose a patient, or open your own FLAIR and T1c scans. Two: press Find tumor. Three: the volumes, and you can show or hide each part. Four: the focus slider. Five: the presets and the transfer function. Six: the 3D view, and the buttons on top switch to the flat slices. We will show it live after the talk.')
  const uw = 8.35, uh = uw * (860 / 1400)
  s.addImage({ path: fig('A_app'), x: 0.6, y: 1.5, w: uw, h: uh, altText: 'The NeuroVol app with the tumor of Patient A', objectName: 'app screenshot' })
  s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 1.5, w: uw, h: uh, fill: { type: 'none' }, line: { color: C.accent4, width: 1 }, objectName: 'frame' })
  const mark = (n, px, py) => numDot(s, n, 0.6 + (px / 1400) * uw - 0.16, 1.5 + (py / 860) * uh - 0.16, 0.32)
  mark(1, 318, 140); mark(2, 318, 407); mark(3, 318, 487); mark(4, 318, 567); mark(5, 318, 690); mark(6, 1200, 250)
  ;[['Patient', 'Three demo patients, or your own scans'], ['Find tumor', 'Runs our model in about 11 seconds'], ['Volumes', 'cm³ per part; show or hide each one'], ['Focus on tumor', 'Opens the brain around the tumor'], ['Presets and transfer function', 'Window, gradient, silhouette, light'], ['3D and slices', 'Rotate in 3D, or check the flat slices']].forEach(([a, b], i) => {
    const y = 1.5 + i * 0.86
    numDot(s, i + 1, 9.25, y + 0.02)
    text(s, a, { x: 9.8, y, w: 2.95, h: 0.34, fontSize: 15, bold: true })
    muted(s, b, { x: 9.8, y: y + 0.34, w: 2.95, h: 0.45, fontSize: 12.5 })
  })

  // ===================================================================== 19
  begin('Conclusion')
  s = pres.addSlide({ masterName: 'TITLE', sectionTitle: section })
  image(s, 'crop_B_focus_0.9', 7.0, 0.95, 5.9, CROP, 'Patient B with the tumor found by our model')
  s.addText('Thank you', { placeholder: 'title' })
  s.addText('Questions and live demo', { placeholder: 'body' })
  ;[['0.90', 'Dice for the whole tumor'], ['10.8 MB', 'model, runs in the browser'], ['cm³', 'volume of every tumor part']].forEach(([a, b], i) => {
    text(s, a, { x: 0.7 + i * 2.1, y: 4.35, w: 1.95, h: 0.5, fontSize: 24, bold: true, color: C.accent1, fontFace: 'Cambria' })
    muted(s, b, { x: 0.7 + i * 2.1, y: 4.88, w: 1.9, h: 0.55, fontSize: 13 })
  })
  text(s, 'Eyad Magdy Kamal · Adel Ahmed Sobhy · Hana Ayman', { x: 0.7, y: 5.75, w: 6.2, h: 0.4, fontSize: 16, bold: true })
  muted(s, 'Built on NiiVue (BSD-2-Clause). Data: Medical Segmentation Decathlon (CC BY-SA 4.0)', { x: 0.7, y: 6.2, w: 6.0, h: 0.6, fontSize: 12 })
  s.addNotes('To sum up: flat slices become a 3D brain in the browser. A small model finds the tumor with a Dice of 0.90 for the whole tumor, and the app shows the volume of every part. Our ray caster opens the brain around the tumor. Next we want a usability study and scans from other hospitals. Thank you for listening. We are happy to answer questions, and we can show NeuroVol live. Demo order: Patient A, Find tumor, rotate, move the focus slider, then multiplanar. If somebody asks about limits: they are in Section 9.2 of the report.')

  // ===================================================================== 20
  s = slide('References', 'Full references for the data, models and methods in this presentation.')
  const refs = [
    'Antonelli et al. (2022). The Medical Segmentation Decathlon. Nature Communications 13.',
    'Ronneberger, Fischer & Brox (2015). U-Net. MICCAI 2015.',
    'Oktay et al. (2018). Attention U-Net. arXiv 1804.03999.',
    'Wang et al. (2021). TransBTS. MICCAI 2021.',
    'Hatamizadeh et al. (2022). UNETR. WACV 2022. Source of the published scores (Table 2).',
    'Myronenko (2018). 3D MRI brain tumor segmentation using autoencoder regularization (SegResNet). arXiv 1810.11654.',
    'Isensee et al. (2021). nnU-Net. Nature Methods 18. Score taken from the nnFormer paper (Zhou et al., arXiv 2109.03201).',
    'Milletari, Navab & Ahmadi (2016). V-Net (Dice loss). 3DV 2016.',
    'He et al. (2016). Deep residual learning for image recognition. CVPR 2016.',
    'Levoy (1988). Display of surfaces from volume data. IEEE CG&A 8(3).',
    'Max (1995). Optical models for direct volume rendering. IEEE TVCG 1(2).',
    'Viola, Kanitsar & Gröller (2004). Importance-driven volume rendering. IEEE Visualization 2004.',
    'Eckstein et al. (2026). Seamless Neuroimaging Visualization: The NiiVue Wrapper Ecosystem. Aperture Neuro 6.',
  ]
  text(s, refs.map((r, i) => ({ text: r, options: { breakLine: i < refs.length - 1 } })), { x: 0.6, y: 1.4, w: 12.1, h: 5.4, fontSize: 14, paraSpaceAfter: 6 })

  await pres.writeFile({ fileName: OUT })
  if (applyTheme) await applyTheme(OUT, THEME)
  else console.warn('apply_theme.js not found: theme colors fall back to the Office palette')
  console.log((await nativeEquations(OUT)) + ' native equations, wrote', OUT)
})()
