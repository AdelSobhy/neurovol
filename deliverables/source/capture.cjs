// Takes the NeuroVol pictures for the slides and the report. Needs the running app (npx vite in packages/niivue).
const path = require('path')
const root = path.resolve(__dirname, '../..')
const { chromium } = require('module').createRequire(root + '/packages/niivue/package.json')('@playwright/test')
const out = (n) => path.join(__dirname, 'figures', n + '.png')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const p = await b.newPage({ viewport: { width: 1400, height: 860 }, deviceScaleFactor: 2 })
  const set = async (values) => {
    await p.evaluate((v) => {
      for (const [id, value] of Object.entries(v)) {
        const e = document.getElementById(id)
        if (e.type === 'checkbox') { e.checked = value; e.onchange() } else { e.value = value; e.oninput() }
      }
    }, values)
    await p.waitForTimeout(700)
  }
  const view = async (n) => { await p.mouse.move(700, 20); await p.locator('.viewport').screenshot({ path: out(n) }) }
  const open = async (who) => { await p.click('text=Patient ' + who); await p.waitForFunction(() => !document.getElementById('tumorFind').disabled); await p.waitForTimeout(900) }
  const find = async () => { await p.click('#tumorFind'); await p.waitForFunction(() => !document.getElementById('tumorResult').hidden && !document.getElementById('tumorStatus').textContent, null, { timeout: 60000 }); await p.waitForTimeout(1000) }
  await p.goto('http://localhost:5173/src/neurovol.html')
  for (const who of ['B', 'A']) {
    await open(who)
    await set({ clipOn: false, grad: 0, sil: 0, illum: 0.7 }); await view(`${who}_before`)
    for (const g of [0.2, 0.5]) { await set({ grad: g }); await view(`${who}_grad_${g}`) }
    await set({ grad: 0 })
    for (const s of [0.3, 0.6, 0.85]) { await set({ sil: s }); await view(`${who}_sil_${s}`) }
    await set({ sil: 0 }); await find()
    for (const f of [0, 0.5, 0.9]) { await set({ tumorFocus: f }); await view(`${who}_focus_${f}`) }
    await set({ sil: 0.6 }); await view(`${who}_tumor_sil`)
    await set({ sil: 0, grad: 0.3 }); await view(`${who}_tumor_grad`); await set({ grad: 0 })
    await p.evaluate(() => document.querySelector('.panel').scrollTo(0, 0)); await p.screenshot({ path: out(`${who}_app`) })
    await p.click('[data-view=multiplanar]'); await p.waitForTimeout(700); await view(`${who}_multi`); await p.click('[data-view=render]'); await p.waitForTimeout(400)
    for (const [i, dx] of [[1, 220], [2, 220]]) { await p.mouse.move(800, 450); await p.mouse.down(); await p.mouse.move(800 + dx, 450, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(600); await view(`${who}_turn_${i}`) }
    await p.mouse.move(800, 450); await p.mouse.down(); await p.mouse.move(800 - 440, 450, { steps: 24 }); await p.mouse.up()
  }
  await b.close()
})()
