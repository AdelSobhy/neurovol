// Builds ../NeuroVol_Report.docx: the same parts as a research paper, in a normal report layout.
const fs = require('fs')
const path = require('path')
const JSZip = require('jszip')
const sharp = require('sharp')
const D = require('docx')
const { formula } = require('./native_equations.js')

const OUT = path.resolve(__dirname, '..', 'NeuroVol_Report.docx')
const fig = (n) => path.join(__dirname, 'figures', n + '.png')
const { Paragraph, TextRun, AlignmentType, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType } = D
const TEAL = '0B7F70', MUTED = '555555', WIDTH = 9360 // text width in twentieths of a point
const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

// **bold** and *italic* inside plain strings
const runs = (s, o = {}) => s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((t) => (t.startsWith('**') ? new TextRun({ text: t.slice(2, -2), bold: true, ...o }) : t.startsWith('*') ? new TextRun({ text: t.slice(1, -1), italics: true, ...o }) : new TextRun({ text: t, ...o })))
const p = (s) => new Paragraph({ children: runs(s), alignment: AlignmentType.LEFT, keepNext: s.endsWith(':'), spacing: { after: 140, line: 288 } })
const h1 = (s) => new Paragraph({ text: s, heading: HeadingLevel.HEADING_1 })
const h2 = (s) => new Paragraph({ text: s, heading: HeadingLevel.HEADING_2 })
const list = (items, reference = 'bullets') => items.map((s) => new Paragraph({ children: runs(s), numbering: { reference, level: 0 }, spacing: { after: 70, line: 276 } }))
const link = (text, url) => new D.ExternalHyperlink({ link: url, children: [new TextRun({ text, style: 'Hyperlink' })] })

const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none }
let equations = 0
const eq = (key) => {
  equations++
  const cell = (child, width, alignment) => new TableCell({ width: { size: width, type: WidthType.DXA }, verticalAlign: D.VerticalAlign.CENTER, borders: noBorders, children: [new Paragraph({ alignment, spacing: { before: 60, after: 60 }, children: [child] })] })
  return new Table({ width: { size: WIDTH, type: WidthType.DXA }, columnWidths: [WIDTH - 800, 800], borders: noBorders, rows: [new TableRow({ cantSplit: true, children: [cell(new TextRun('EQ:' + key), WIDTH - 800, AlignmentType.CENTER), cell(new TextRun(`(${equations})`), 800, AlignmentType.RIGHT)] })] })
}
const gap = (after = 120) => new Paragraph({ children: [], spacing: { before: 0, after, line: 120, lineRule: D.LineRuleType.EXACT } })

let figures = 0
const picture = async (names, caption, inches) => {
  figures++
  const children = []
  for (const name of [names].flat()) {
    const { width, height } = await sharp(fig(name)).metadata()
    const w = Math.round(inches * 96)
    children.push(new D.ImageRun({ type: 'png', data: fs.readFileSync(fig(name)), transformation: { width: w, height: Math.round((w * height) / width) }, altText: { title: caption, description: caption, name } }))
    children.push(new TextRun(' '))
  }
  return [new Paragraph({ children, alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 } }), new Paragraph({ children: runs(`**Figure ${figures}.** ${caption}`, { size: 19, color: MUTED }), alignment: AlignmentType.LEFT, spacing: { after: 220 } })]
}
let tables = 0
const table = (caption, widths, rows, { numbers = [], strong = [] } = {}) => {
  tables++
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'C9D1D8' }
  const body = rows.map((row, i) => new TableRow({ tableHeader: i === 0, cantSplit: true, children: row.map((t, j) => new TableCell({ width: { size: widths[j], type: WidthType.DXA }, verticalAlign: D.VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 100, right: 100 }, borders: { top: line, bottom: line, left: none, right: none }, shading: i === 0 ? { type: ShadingType.CLEAR, color: 'auto', fill: 'E6F3F1' } : undefined, children: [new Paragraph({ keepNext: i < rows.length - 1, alignment: numbers.includes(j) ? AlignmentType.CENTER : AlignmentType.LEFT, children: runs(t, { size: 20, ...(i === 0 || strong.includes(i) ? { bold: true } : {}) }) })] })) }))
  return [new Paragraph({ children: runs(`**Table ${tables}.** ${caption}`, { size: 19, color: MUTED }), keepNext: true, spacing: { before: 160, after: 80 } }), new Table({ width: { size: WIDTH, type: WidthType.DXA }, columnWidths: widths, rows: body }), gap(200)]
}

;(async () => {
  const content = [
    // ------------------------------------------------------------------ title block
    new Paragraph({ children: [new TextRun('NeuroVol: Finding Brain Tumors in 3D MRI with a Small Neural Network and Tumor-Focused Volume Rendering')], heading: HeadingLevel.TITLE }),
    new Paragraph({ children: runs('**Eyad Magdy Kamal** (245479)   ·   **Adel Ahmed Sobhy** (240095)   ·   **Hana Ayman** (240245)'), spacing: { after: 60 } }),
    new Paragraph({ children: runs('Volume Rendering (Medical / Scientific Visualization) · Project report · December 2026', { color: MUTED }), spacing: { after: 280 } }),

    h1('Abstract'),
    p('Magnetic resonance imaging (MRI) shows the brain as a pile of flat slices, but a tumor is a three-dimensional object. The reader must imagine its depth, and a single slice cannot show its volume. We present NeuroVol, a viewer that runs in a web browser. It builds a 3D volume from the slices, finds the tumor with a neural network that we trained, and opens the 3D view so that the tumor can be seen inside the brain.'),
    p('The network is a residual 3D U-Net with 2.7 million weights (10.8 MB) that needs only two MRI types, FLAIR and contrast-enhanced T1. We trained it on the public Medical Segmentation Decathlon. The 484 scans of this dataset come from only about 293 patients, so we split the data by patient. On 31 unseen patients the network reaches an average Dice score of **0.90** for the whole tumor, 0.77 for the tumor core and 0.68 for the enhancing tumor. This is similar to SegResNet, a 1.8 times larger network that we trained in the same way, and much better than a rule without learning (0.69 for the whole tumor).'),
    p('We also extended the ray caster with a focus step that fades only the tissue between the viewer and the tumor. It costs about 1 ms per image. Finally, we show that gradient and silhouette controls have a measurable basis: in all 31 test patients, the image changes more strongly at the tumor border than in healthy brain, on average 2.3 times.'),
    p('**Keywords:** volume rendering, ray casting, transfer function, brain tumor segmentation, 3D U-Net, WebGL, MRI'),

    new Paragraph({ children: [new TextRun({ text: 'Contents', bold: true, size: 28, color: TEAL, font: 'Cambria' })], pageBreakBefore: true, spacing: { after: 120 } }),
    new D.TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }),

    // ------------------------------------------------------------------ 1
    new Paragraph({ text: '1. Introduction', heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
    p('A brain MRI scan in our data consists of 155 flat slices. Readers usually look at them one by one (Figure 1). This causes three problems:'),
    ...list(['**Depth must be imagined.** The shape of a tumor and its position next to other structures are spread over many images.', '**Size is hard to judge.** One slice shows an area, while the volume is what describes the size of a tumor.', '**Healthy tissue hides the tumor in 3D.** A simple 3D picture of the brain shows its surface, and the tumor is usually inside.']),
    ...(await picture('slices', 'Six of the 155 flat FLAIR slices of one patient. The bright area is the tumor. Each slice shows only one cut through it.', 3.9)),
    p('Our goal is to turn flat slices into a 3D view in which the tumor is found, measured and visible. Our contributions are:'),
    ...list(['A small 3D network that finds three tumor regions from two MRI types and runs inside a web browser, so scans never leave the computer.', 'A focus step in the ray casting shader that opens the brain around the tumor and follows the camera.', 'An honest evaluation: a split by patient, a comparison with a rival network trained with the same recipe, and a description of the cases that fail.', 'A measurement that explains why gradient-based controls show tissue boundaries.'], 'contributions'),

    // ------------------------------------------------------------------ 2
    h1('2. Related work'),
    h2('2.1 Volume rendering'),
    p('Levoy [1] introduced the display of surfaces directly from volume data, and Max [2] described the optical models behind it. Kniss et al. [3] added gradient information to transfer functions, and Krüger and Westermann [4] moved ray casting to the graphics card. Viola et al. [5] proposed importance-driven volume rendering, in which less important parts are removed when they hide important ones. Our focus step follows this idea and uses the output of a neural network as the importance.'),
    p('In the first phase of this project we reviewed five recent papers. Beckley [6] renders brain MRI in the browser, but with a fixed transfer function. Huang et al. [7] render hand MRI with one transfer function per tissue, at about four seconds per frame on the processor. Jung et al. [8] derive transfer functions from a database of labeled volumes. Wang et al. [9] let a language model rank transfer functions. Eckstein et al. [10] describe the ecosystem of NiiVue, the open source viewer on which we build.'),
    h2('2.2 Networks for tumor segmentation'),
    p('U-Net [11] shrinks an image to understand it and grows it back to find exact positions, with shortcuts between both sides. Attention U-Net [12] adds gates to these shortcuts. TransBTS [13] places a transformer in the middle of a convolutional network, and UNETR [14] uses a transformer as the whole encoder. SegResNet [15] is a residual convolutional network with a large encoder. Table 1 lists their weak points for our purpose, a model that must run in a web page.'),
    ...table('Earlier architectures that score lower than our model, and their weak points for use in a browser. Dice scores for the whole tumor (WT), tumor core (TC) and enhancing tumor (ET).', [1850, 4510, 1000, 1000, 1000], [
      ['Architecture', 'Weak point for our purpose', 'WT', 'TC', 'ET'],
      ['U-Net [11]', 'Plain blocks without residual paths; joining the shortcuts needs more memory', '0.77', '0.67', '0.56'],
      ['Attention U-Net [12]', '6 times larger file than ours, for almost the same score as U-Net', '0.77', '0.68', '0.54'],
      ['TransBTS [13]', 'The transformer only sees the smallest image, where fine details are gone', '0.78', '0.73', '0.57'],
      ['UNETR [14]', 'More than 90 million weights: a 385 MB file', '0.79', '0.76', '0.58'],
      ['SegResNet [15] *', '1.8 times larger than ours; its first training run overflowed 16-bit numbers', '0.88', '0.76', '0.63'],
      ['Ours *', '2.7 million weights, 10.8 MB', '0.90', '0.77', '0.68'],
    ], { numbers: [2, 3, 4], strong: [6] }),
    p('Rows marked with * were measured by us on the same 31 test patients. The other scores were published in [14] for the same 484 scans, but with other test patients and four MRI types. They are a guide, not an exact comparison. The table is limited to networks that score lower than ours. Larger or more heavily tuned systems report higher scores on this dataset: nnU-Net [16] 0.92, nnFormer [17] 0.91 and SegFormer3D [18] 0.90 for the whole tumor, and they are clearly better than our model for the two inner regions.'),

    // ------------------------------------------------------------------ 3
    h1('3. Dataset'),
    new Paragraph({ spacing: { after: 140, line: 288 }, children: [...runs('We use Task 01 (brain tumour) of the **Medical Segmentation Decathlon** [19]. It is available at '), link('medicaldecathlon.com', 'http://medicaldecathlon.com/'), ...runs(' ('), link('direct download, 7.6 GB', 'https://msd-for-monai-eu.s3.amazonaws.com/Task01_BrainTumour.tar'), ...runs(') under the CC BY-SA 4.0 license. It contains 484 labeled scans of patients with glioma. Each scan has 240 × 240 × 155 voxels of 1 mm³, the skull is already removed, and the four MRI types are aligned (Figure 2).')] }),
    ...(await picture('examples_light', 'Two patients from the dataset: the four MRI types and the drawing of the expert. Green: swelling, blue: non-enhancing core, orange: enhancing tumor.', 6.3)),
    p('Experts marked three parts in every scan: swelling (edema), non-enhancing core and enhancing tumor. Following common practice, we report three nested regions: the **whole tumor** (all parts), the **tumor core** (both inner parts) and the **enhancing tumor**.'),
    p('The tumors are very different in size, from 7 to 318 cm³ with a median of 94 cm³ (Figure 3). On average the tumor fills only 1.2% of the image. By volume, 63% of it is swelling, 17% is non-enhancing core and 20% is enhancing tumor.'),
    ...(await picture('report_sizes', 'Whole tumor volume in all 484 scans.', 4.9)),
    h2('3.1 Repeated patients'),
    p('The file names suggest 484 different patients. By comparing the brain outlines and the images, we found that the scans come from only about **293 patients**; 125 of them appear more than once, up to ten times. With a random split, on average 56% of the test scans would show a patient that is also in the training data, and the result would look better than it is. We therefore split by patient (Table 2). The patient count is an estimate, because the dataset has no patient numbers.'),
    ...table('Our split of the data. No patient appears in two parts.', [3120, 2080, 2080, 2080], [['Part', 'Patients', 'Scans', 'Use'], ['Training', '230', '392', 'Learning the weights'], ['Validation', '32', '49', 'Choosing the best checkpoint'], ['Test', '31', '43', 'Final result, used once per model']], { numbers: [1, 2] }),
    h2('3.2 Choice of MRI types'),
    p('FLAIR shows the whole tumor, and contrast-enhanced T1 (T1c) shows the active part. These two separate all three regions in our data, so the network uses only them. A published study [20] also found that FLAIR and T1c are enough. This makes the tool easier to use, because fewer scans are needed.'),

    // ------------------------------------------------------------------ 4
    h1('4. From flat slices to a 3D image'),
    h2('4.1 Building the volume'),
    p('Slice *k* is a table of brightness values Sₖ. Stacking all slices gives a volume *V*, whose cells are called voxels (Figure 4):'),
    eq('stack'), gap(),
    p('The scan file also stores a matrix *A*. It turns voxel numbers into positions in millimeters, so that distances and volumes are correct:'),
    eq('affine'), gap(),
    ...(await picture(['shape_stack_light', 'shape_voxels_light'], 'Left: real slices stacked in space. Right: the resulting grid of voxels, with one voxel pulled out.', 2.95)),
    p('A ray almost never passes through the center of a voxel. The value at any point **p** is therefore mixed from its eight neighbors (trilinear interpolation, Figure 5), where *u*, *v* and *w* are the distances from the first corner:'),
    eq('trilinear'), gap(60), eq('weights'), gap(),
    ...(await picture('shape_trilinear_light', 'The value at a sample point is mixed from the eight voxels around it.', 3.3)),
    h2('4.2 Ray casting'),
    p('For every pixel of the screen, one ray goes from the eye **e** in direction **r** through the volume (Figure 6):'),
    eq('ray'), gap(),
    ...(await picture('shape_ray_light', 'One ray per pixel. Samples are taken along the ray and blended from front to back.', 5.2)),
    p('The physical model [2] adds the light of every point and weakens it by everything in front of it. Here *c* is the color, *τ* the density and *D* the length of the ray:'),
    eq('integral'), gap(),
    p('The graphics card calculates it step by step, from front to back. *C* and *α* are the color and opacity collected so far. The ray stops when *α* passes 0.95, because nothing behind this point can be seen:'),
    eq('color'), gap(60), eq('alpha'), gap(),

    // ------------------------------------------------------------------ 5
    h1('5. Tumor detection'),
    h2('5.1 Architecture'),
    p('Our network is a 3D U-Net with residual blocks (Figure 7). The left side shrinks the image three times and sees a larger and larger area. The right side grows it back to full size. Dashed shortcuts bring back fine details. We **add** the shortcuts instead of joining them, which needs less memory. Each block adds its input to its output, which makes training stable [21]:'),
    eq('resblock'), gap(),
    ...(await picture('shape_unet_light', 'Our network. The height of a block shows the image size, the width shows the number of channels.', 6.0)),
    p('Here *W* are learned 3 × 3 × 3 filters (the shortcut *Wₛ* is a 1 × 1 × 1 filter, used only when the size changes), *σ* is the ReLU function, and *N* is instance normalization, which keeps the values in a stable range:'),
    eq('norm'), gap(),
    h2('5.2 Preparing the scans'),
    p('Every scanner gives different brightness values. We subtract the average of the brain and divide by its standard deviation, separately for each scan:'),
    eq('zscore'), gap(),
    p('After this step, 0 means average brain tissue. In FLAIR, the tumor voxels of our test patients have an average value of +1.7. We then cut out a box of 160 × 192 × 160 voxels around the brain. All 484 brains fit into it, and no tumor voxel is lost.'),
    h2('5.3 Training'),
    p('The network is trained to make an error *L* smaller. It has two parts:'),
    eq('loss'), gap(60), eq('dice'), gap(60), eq('bce'), gap(),
    p('*p* is the answer of the network between 0 and 1, *y* is the expert’s label, *r* counts the three regions and *i* the *N* voxels. The Dice loss [22] measures the overlap. It is needed because the tumor is only about 1% of the image: a network that never marks anything would already be right for 99% of the voxels. Cross-entropy checks every single voxel.'),
    p('We used the AdamW optimizer [23] for 20,000 steps with one whole brain per step. The learning rate η₀ = 0.001 warms up for 500 steps and then falls to zero:'),
    eq('lr'), gap(),
    p('In each step the brain is randomly flipped and shifted, and its brightness, contrast and noise are changed, so the network does not learn the scans by heart. Patients are drawn first and then one of their scans, so patients with many scans do not dominate. One training run took about three hours on an NVIDIA RTX 3060 with 8 GB.'),
    h2('5.4 From network output to a tumor'),
    p('For every voxel, the network gives one number *ℓ* per region. The sigmoid function turns it into a probability, and a voxel belongs to the region when this probability is above one half:'),
    eq('sigmoid'), gap(60), eq('threshold'), gap(),
    p('The three answers are combined into one label per voxel: swelling, core or enhancing tumor. The volume of a part is the number of its voxels times the size of one voxel:'),
    eq('volume'), gap(),
    p('For example, the app finds 56,790 tumor voxels of 1 mm³ in demo Patient A, which is 56.8 cm³.'),

    // ------------------------------------------------------------------ 6
    h1('6. Making the tumor visible'),
    p('The network marks the tumor, but a person must be able to see and check the result. The controls in this section do **not** change the answer of the network. They change the opacity of each sample before it is blended (Table 3).'),
    ...table('The controls in NeuroVol, in the order in which the shader applies them.', [2100, 3930, 3330], [
      ['Control', 'What it does', 'How it helps'],
      ['Window low / high', 'Selects the brightness range that is shown', 'Bright tumor and swelling stand out in FLAIR'],
      ['Gradient opacity *k*', 'Keeps places where the brightness changes', 'Hides even tissue, shows borders'],
      ['Silhouette *s*', 'Keeps surfaces seen from the side', 'Turns the brain into an outline'],
      ['Focus on tumor *a*', 'Fades tissue between the eye and the tumor', 'Opens a window that follows the camera'],
      ['Clip plane', 'Cuts the volume at a plane', 'Shows a flat cut at any angle'],
    ]),
    h2('6.1 Window and gradient opacity'),
    p('The window maps the chosen brightness range to values from 0 to 1. The colormap turns these into color and opacity:'),
    eq('window'), gap(),
    p('The gradient ∇*V* tells how fast the brightness changes. The shader uses its strength *g* on a logarithmic scale from 0 to 1, and multiplies the opacity:'),
    eq('gradient'), gap(60), eq('gradop'), gap(),
    p('Inside even tissue *g* is small, so a higher *k* makes it transparent. At borders *g* is large, so they stay. Figure 8 shows this on a patient before any detection: with *k* = 0.5 the tumor shines through the brain.'),
    ...(await picture(['crop_B_before', 'crop_B_grad_0.2', 'crop_B_grad_0.5'], 'Patient B without any detection. Gradient opacity k = 0, 0.2 and 0.5.', 2.0)),
    h2('6.2 Silhouette'),
    p('Let **n** be the direction of the surface at a sample. If the surface faces the viewer, **n** and the ray **r** are parallel. At the edge of an object they are perpendicular (Figure 9). The silhouette control *s* keeps the edge and hides the rest:'),
    eq('silhouette'), gap(),
    ...(await picture(['shape_silhouette_light'], 'At the edge of an object the surface direction n is across the ray r, so the edge is kept.', 4.4)),
    ...(await picture(['crop_B_before', 'crop_B_sil_0.85'], 'Patient B without any detection. Silhouette s = 0 and s = 0.85: the brain becomes an outline, and the dense tumor can be seen inside.', 2.4)),
    h2('6.3 Why these controls show tissue boundaries'),
    p('Figure 11 follows a straight line from the tumor of Patient B into healthy brain. The brightness drops at the border, and the change of brightness has a clear peak exactly where the expert drew the border.'),
    ...(await picture('report_boundary', 'Brightness and its change along a line through the tumor border of Patient B. The dashed line is the border drawn by the expert.', 6.2)),
    p('We measured the strength of the gradient in FLAIR for all 43 test scans, after light smoothing. At the tumor border it is on average **2.3 times** as strong as in healthy brain, and it is stronger in **all 31 patients** (the smallest ratio is 1.2). Places with a strong gradient are exactly the places that the two controls keep. A reader can therefore compare the border drawn by the network with the real edge in the scan.'),
    h2('6.4 Focus on the tumor'),
    p('This is our extension of the ray caster. First we calculate the distance *d* from every voxel to the tumor with an exact distance transform [24]. From it we build a field *f* that is 1 inside the tumor and falls to 0 at *R* = 12 mm:'),
    eq('field'), gap(),
    p('Each ray first searches for the depth *t*∗ where this field is largest, which is where the ray comes closest to the tumor. The strength of fading *F* depends on the control *a* and on a smooth step function *S*(*x*) = 3*x*² − 2*x*³. Only samples in front of *t*∗ are faded:'),
    eq('strength'), gap(60), eq('fade'), gap(),
    ...(await picture(['shape_focus_light'], 'Only tissue between the eye and the tumor is faded. Tissue beside and behind the tumor stays.', 4.0)),
    p('Because this is calculated for every ray, the opening follows the camera, and the smooth field gives it a soft edge (Figure 13). We also shade the surfaces of the tumor regions and make their inside transparent, so the core can be seen through the swelling.'),
    ...(await picture(['crop_A_focus_0', 'crop_A_focus_0.9', 'crop_A_turn_1'], 'Patient A with the detected tumor. Focus off, focus 0.9, and the same setting after rotating the brain.', 2.0)),

    // ------------------------------------------------------------------ 7
    h1('7. Implementation'),
    p('NeuroVol is built on NiiVue [10], which loads medical images and renders them with WebGL2. We added three components:'),
    ...list(['**Tumor finder.** A background worker prepares the two scans and runs the network with ONNX Runtime Web on up to eight processor threads. The page stays usable during the search.', '**Focus field.** The distance transform is calculated only in a box around the tumor and stored as a 3D texture.', '**Extended shader.** The focus step and the region shading were added to the ray casting shader. Scans without a focus look the same as before.']),
    p('The network runs on the processor and not on the graphics card. In our tests this was faster for this network, and a larger version crashed the graphics driver. The app checks its input and explains problems, for example when the two scans do not line up, when the voxels are not 1 mm, or when the skull was not removed.'),
    ...(await picture('A_app', 'The NeuroVol app with the result for Patient A.', 5.9)),

    // ------------------------------------------------------------------ 8
    h1('8. Results'),
    h2('8.1 Training'),
    p('The training loss of our model fell from 0.47 (average of the first 1,000 steps) to 0.17 (Figure 15). The average validation Dice rose from 0.72 to 0.82 and became flat, so more steps with the same recipe would probably not help much. We kept the checkpoint of step 16,000, which had the best validation score.'),
    ...(await picture('report_training', 'Training loss and validation Dice of our model and SegResNet.', 6.2)),
    h2('8.2 Accuracy on unseen patients'),
    p('We compare with the Dice score, the overlap between the result *A* and the expert’s drawing *B*. A score of 1 is a perfect match:'),
    eq('score'), gap(),
    p('Scores are averaged per patient, so patients with several scans do not count more. The 95% ranges come from drawing the patients again at random 10,000 times (bootstrap). As a baseline without learning we use a simple rule: mark everything bright in FLAIR and keep the largest piece.'),
    ...table('Average Dice on 31 unseen patients (95% range in brackets).', [2760, 2200, 2200, 2200], [
      ['Method', 'Whole tumor', 'Tumor core', 'Enhancing tumor'],
      ['Our model', '0.897 (0.879–0.914)', '0.768 (0.703–0.827)', '0.684 (0.573–0.781)'],
      ['SegResNet', '0.882 (0.853–0.907)', '0.755 (0.688–0.817)', '0.632 (0.530–0.725)'],
      ['Simple rule, no learning', '0.690 (0.585–0.784)', 'not possible', 'not possible'],
    ], { numbers: [1, 2, 3], strong: [1] }),
    ...(await picture('report_results', 'Average Dice with 95% ranges.', 5.6)),
    ...list(['**Against the simple rule:** our model is better in 27 of 31 patients. No test scan falls below 0.5 for the whole tumor, while the rule falls below 0.5 in 10 of 43 scans.', '**Against SegResNet:** our averages are higher in all regions, but the two models are close. The difference is +0.015 for the whole tumor (95% range +0.001 to +0.036). For the other two regions the range reaches zero, so the lead could be luck. For the enhancing tumor, +0.052 falls to +0.020 without one patient who has no enhancing tumor.']),
    ...(await picture('report_models', 'Left: whole tumor Dice. Models marked with * were measured by us on the same patients; the others are published results on other test patients. Right: size of the model file.', 6.2)),
    h2('8.3 Examples'),
    p('Figure 18 shows the best, the middle and the worst test patient by whole tumor Dice, so the choice is not limited to good cases. In the worst case the position is right, but the marked area is too large, and part of the swelling is marked as tumor core.'),
    ...(await picture('predictions_light', 'Expert (top) and our model (bottom) for the best, middle and worst test patient.', 4.5)),
    h2('8.4 Volume'),
    ...table('Volumes in the 43 test scans (medians).', [3360, 2000, 2000, 2000], [['Region', 'True volume', 'Absolute error', 'Correlation'], ['Whole tumor', '95.6 cm³', '6.6 cm³', '0.98'], ['Tumor core', '28.5 cm³', '3.9 cm³', '0.94'], ['Enhancing tumor', '9.9 cm³', '0.9 cm³', '0.96']], { numbers: [1, 2, 3] }),
    ...(await picture('report_volumes', 'Left: volume measured by our model against the expert. Right: Dice of the enhancing tumor against its size.', 6.2)),
    p('The right side of Figure 19 shows the main weakness. Six test scans have an enhancing tumor smaller than 1 cm³, and our model misses all or nearly all of it in five of them. SegResNet has the same problem. For larger enhancing tumors the average Dice is 0.76 (1 to 10 cm³) and 0.81 (above 10 cm³).'),
    h2('8.5 Browser and speed'),
    ...table('Speed, measured in Chrome on an Intel i9-11900K and an NVIDIA RTX 3060.', [5760, 3600], [['Measurement', 'Result'], ['Our network, one brain, 8 threads', '8.5 s (SegResNet: 6.6 s)'], ['Complete search in the app', 'about 11 s'], ['One 3D image at 1920 × 1080, focus off / on', '10.3 ms / 11.3 ms'], ['Voxels that differ from Python, three demo patients', 'at most 8 of 49,000 to 177,000']]),
    p('At first, the browser gave slightly different answers than Python: our model lost up to 0.013 Dice. The cause was the normalization, which adds up millions of 32-bit numbers, so rounding errors grow. Averaging along one axis after the other removed the difference.'),

    // ------------------------------------------------------------------ 9
    h1('9. Discussion'),
    h2('9.1 What we learned'),
    ...list(['**Training on whole brains matters.** In an early test, a network trained on small blocks marked up to twice too much tumor when it saw a whole brain, because normalization uses averages over the input.', '**Check the rival, too.** The first training of SegResNet failed because its internal values most likely became too large for the 16-bit number format. Without checking, we would have reported a false win. It was trained again with a format that has a larger range (bfloat16). This is the only difference between the two recipes.', '**Detection and rendering help each other.** The network tells the renderer what is important, and the renderer lets a person check the network.']),
    h2('9.2 Limits'),
    ...list(['The test has 31 patients from one dataset. We did not test scans from another hospital, and each network was trained only once.', 'The network knows only gliomas, and every training scan contains a tumor. It may mark something in a healthy brain.', 'Small enhancing tumors are often missed. If the app shows none, this does not prove that there is none.', 'The input must be aligned, have 1 mm voxels and have the skull removed.', 'We did not do a usability study, and no doctor has evaluated the tool. **NeuroVol is a student project, not a medical device.**']),

    h1('10. Conclusion and future work'),
    p('NeuroVol turns flat MRI slices into a 3D view in which a brain tumor is found, measured and visible. A network of only 10.8 MB reaches a Dice score of 0.90 for the whole tumor on unseen patients and runs in a web browser. The extended ray caster uses its result to open the brain around the tumor without losing the context.'),
    p('Next, we want to improve the detection of small tumors, test scans from other hospitals, add skull removal and alignment to the app, and measure in a usability study whether the focus view helps people to understand a tumor faster than flat slices.'),

    h1('References'),
    ...list([
      'Levoy, M. (1988). Display of surfaces from volume data. *IEEE Computer Graphics and Applications*, 8(3).',
      'Max, N. (1995). Optical models for direct volume rendering. *IEEE Transactions on Visualization and Computer Graphics*, 1(2).',
      'Kniss, J., Kindlmann, G., & Hansen, C. (2002). Multidimensional transfer functions for interactive volume rendering. *IEEE TVCG*, 8(3).',
      'Krüger, J., & Westermann, R. (2003). Acceleration techniques for GPU-based volume rendering. *IEEE Visualization 2003*.',
      'Viola, I., Kanitsar, A., & Gröller, M. E. (2004). Importance-driven volume rendering. *IEEE Visualization 2004*.',
      'Beckley (2026). Decentralized direct volume rendering: A browser-native GPU architecture for MRI digital twins. arXiv:2605.19737.',
      'Huang et al. (2024). Volume rendering of human hand anatomy. arXiv:2411.18630.',
      'Jung, Kong, Sheng, & Kim (2024). A transfer function design for medical volume data using a knowledge database. *JCST*, 39(2).',
      'Wang et al. (2025). IntuiTF: MLLM-guided transfer function optimization for direct volume rendering. arXiv:2506.18407.',
      'Eckstein et al. (2026). Seamless neuroimaging visualization: The NiiVue wrapper ecosystem. *Aperture Neuro*, 6.',
      'Ronneberger, O., Fischer, P., & Brox, T. (2015). U-Net: Convolutional networks for biomedical image segmentation. *MICCAI 2015*.',
      'Oktay, O., et al. (2018). Attention U-Net: Learning where to look for the pancreas. arXiv:1804.03999.',
      'Wang, W., et al. (2021). TransBTS: Multimodal brain tumor segmentation using transformer. *MICCAI 2021*.',
      'Hatamizadeh, A., et al. (2022). UNETR: Transformers for 3D medical image segmentation. *WACV 2022*. arXiv:2103.10504.',
      'Myronenko, A. (2018). 3D MRI brain tumor segmentation using autoencoder regularization. arXiv:1810.11654.',
      'Isensee, F., et al. (2021). nnU-Net: A self-configuring method for deep learning-based biomedical image segmentation. *Nature Methods*, 18. Score taken from [17].',
      'Zhou, H.-Y., et al. (2021). nnFormer: Interleaved transformer for volumetric segmentation. arXiv:2109.03201.',
      'Perera, S., et al. (2024). SegFormer3D: An efficient transformer for 3D medical image segmentation. arXiv:2404.10156.',
      'Antonelli, M., et al. (2022). The Medical Segmentation Decathlon. *Nature Communications*, 13.',
      'Huang et al. (2025). Brain tumor segmentation using deep learning: high performance with minimized MRI data. *Frontiers in Radiology*.',
      'He, K., Zhang, X., Ren, S., & Sun, J. (2016). Deep residual learning for image recognition. *CVPR 2016*.',
      'Milletari, F., Navab, N., & Ahmadi, S.-A. (2016). V-Net: Fully convolutional neural networks for volumetric medical image segmentation. *3DV 2016*.',
      'Loshchilov, I., & Hutter, F. (2019). Decoupled weight decay regularization. *ICLR 2019*.',
      'Felzenszwalb, P., & Huttenlocher, D. (2012). Distance transforms of sampled functions. *Theory of Computing*, 8.',
    ], 'references'),
  ]

  const heading = (size, before, after) => ({ run: { font: 'Cambria', size, bold: true, color: TEAL }, paragraph: { spacing: { before, after }, keepNext: true } })
  const numbered = (reference, text, indent) => ({ reference, levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text, alignment: AlignmentType.LEFT, style: { paragraph: { indent } } }] })
  const doc = new D.Document({
    title: 'NeuroVol: Finding Brain Tumors in 3D MRI',
    creator: 'Eyad Magdy Kamal, Adel Ahmed Sobhy, Hana Ayman',
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22 } },
        title: { run: { font: 'Cambria', size: 44, bold: true, color: '14212B' }, paragraph: { spacing: { before: 0, after: 200 }, keepNext: true } },
        heading1: heading(32, 360, 140),
        heading2: heading(25, 260, 100),
      },
    },
    numbering: {
      config: [
        { reference: 'bullets', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 260 } } } }] },
        numbered('contributions', '%1.', { left: 420, hanging: 300 }),
        numbered('references', '[%1]', { left: 560, hanging: 560 }),
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1273, bottom: 1273, left: 1273, right: 1273 } } },
      footers: { default: new D.Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'NeuroVol · ', color: MUTED, size: 18 }), new TextRun({ children: [D.PageNumber.CURRENT], color: MUTED, size: 18 })] })] }) },
      children: content,
    }],
  })

  // put real Word equations where the text says "EQ:name"
  const zip = await JSZip.loadAsync(await D.Packer.toBuffer(doc))
  let count = 0
  const xml = (await zip.file('word/document.xml').async('string')).replace(/<w:r>(?:(?!<\/w:r>)[\s\S])*?EQ:(\w+)<\/w:t><\/w:r>/g, (_, key) => {
    count++
    const style = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:sz w:val="23"/></w:rPr>'
    return `<m:oMathPara xmlns:m="${M}">${formula(key).replace(/<m:r>(<m:rPr>[\s\S]*?<\/m:rPr>)?/g, (_, r = '') => `<m:r>${r}${style}`)}</m:oMathPara>`
  })
  zip.file('word/document.xml', xml)
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name]
  fs.writeFileSync(OUT, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
  console.log(`${count} equations, ${figures} figures, ${tables} tables, wrote ${OUT}`)
})()
