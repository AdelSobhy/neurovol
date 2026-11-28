// Captures NeuroVol screenshots for the deck. Profile + output stay on D:.
const puppeteer = require('puppeteer-core')
const path = require('path')

const OUT = path.resolve(__dirname, '..', 'assets')
const URL = 'http://localhost:5173/src/neurovol.html'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  require('fs').mkdirSync(OUT, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    userDataDir: path.resolve(__dirname, '..', '..', '.cache', 'chrome-profile'),
    headless: 'new',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disk-cache-dir=D:/3d project/.cache/chrome-cache'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1600, height: 950, deviceScaleFactor: 2 })
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await wait(3000)

  const shot = (name) => page.screenshot({ path: path.join(OUT, name) })
  const canvasShot = async (name) => {
    const el = await page.$('main.viewport')
    await el.screenshot({ path: path.join(OUT, name) })
  }
  const click = async (sel) => {
    await page.click(sel)
    await wait(1500)
  }

  await shot('ui-full.png')
  await canvasShot('render-default.png')

  await click('[data-preset="boundaries"]')
  await canvasShot('preset-boundaries.png')
  await click('[data-preset="tissue"]')
  await canvasShot('preset-tissue.png')
  await click('[data-preset="solid"]')
  await canvasShot('preset-solid.png')

  // FreeSurfer brain with tissue glow, full UI
  await click('[data-preset="tissue"]')
  const scans = await page.$$('.scan')
  await scans[2].click()
  await wait(3000)
  await shot('ui-freesurfer-tissue.png')

  // Multiplanar view on MNI152 with surface preset
  await scans[0].click()
  await wait(3000)
  await click('[data-preset="boundaries"]')
  await click('[data-view="multiplanar"]')
  await canvasShot('multiplanar.png')

  await browser.close()
  console.log('saved to', OUT)
})()
