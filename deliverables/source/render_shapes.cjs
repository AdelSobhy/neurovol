// Draws shapes.html into transparent PNG files, one set for the dark slides and one for the white report.
const path = require('path')
const root = path.resolve(__dirname, '../..')
const { chromium } = require('module').createRequire(root + '/packages/niivue/package.json')('@playwright/test')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  for (const theme of ['dark', 'light']) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1200 }, deviceScaleFactor: 2 })
    p.on('pageerror', (e) => console.log(e.message))
    await p.goto('file:///' + __dirname.replace(/\\/g, '/') + '/shapes.html?theme=' + theme)
    await p.waitForTimeout(800)
    for (const id of ['stack', 'voxels', 'trilinear', 'corners', 'ray', 'unet', 'silhouette', 'focus']) await p.locator('#' + id).screenshot({ path: path.join(__dirname, 'figures', `shape_${id}_${theme}.png`), omitBackground: true })
  }
  await b.close()
})()
