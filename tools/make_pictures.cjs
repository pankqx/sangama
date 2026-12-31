// Makes the icons, the share picture and the README pictures from the drawings and the running app.
// Start `python3 -m http.server 8790 --directory docs` first, then: node tools/make_pictures.cjs   (needs Playwright)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path')
const docs = path.join(__dirname, '..', 'docs'), art = path.join(docs, 'art')
;(async () => {
  const b = await chromium.launch(), icon = fs.readFileSync(art + '/icon.svg', 'utf8'), hero = fs.readFileSync(art + '/hero.svg', 'utf8')
  for (const size of [180, 192, 512]) {
    const p = await b.newPage({ viewport: { width: size, height: size } })
    // Phones round the corners themselves, so the picture is square
    await p.setContent(`<body style="margin:0">${icon.replaceAll('rx="112"', 'rx="0"')}</body>`); await p.screenshot({ path: `${art}/icon-${size}.png` }); await p.close()
  }
  const s = await b.newPage({ viewport: { width: 1200, height: 630 } })
  await s.goto('http://127.0.0.1:8790/')
  await s.evaluate(svg => {
    document.body.innerHTML = '<div id="share"><div><b>Sangama</b><h1>Two rivers, one answer.</h1><p>Ask any two AI models at once. Read them side by side, let them check each other, keep it all on a map.</p></div></div>'
    const box = document.getElementById('share'), css = (e, o) => Object.assign(e.style, o)
    css(box, { display: 'grid', gridTemplateColumns: '1fr 560px', alignItems: 'center', width: '1200px', height: '630px', padding: '0 30px 0 66px', gap: '20px' })
    css(box.querySelector('b'), { font: '700 34px Bricolage' }); css(box.querySelector('h1'), { font: '700 82px/1 Bricolage', letterSpacing: '-.025em', margin: '20px 0 22px' }); css(box.querySelector('p'), { font: '400 26px/1.4 Hanken' })
    const d = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement; css(d, { width: '560px', height: '590px', animation: 'none' }); d.style.setProperty('--paper', '#fbfdfd'); d.style.setProperty('--line', '#10242e'); box.append(d)
  }, hero)
  await s.waitForTimeout(1900); await s.screenshot({ path: art + '/share.png' }); await s.close()
  for (const [name, scheme, view] of [['welcome', 'light', ''], ['read', 'light', 'Read'], ['map', 'dark', 'Map']]) {
    const p = await b.newPage({ viewport: { width: 1360, height: 820 }, colorScheme: scheme })
    await p.goto('http://127.0.0.1:8790/'); await p.waitForTimeout(1900)
    if (view) { await p.click('text=Look at a sample'); await p.click('.top >> text=' + view); if (view === 'Read') await p.locator('.tile').count(); await p.waitForTimeout(700) }
    if (view === 'Map') { await p.keyboard.press('f'); await p.waitForTimeout(500) }
    if (view === 'Read') { await p.evaluate(() => document.querySelector('.read').scrollTo(0, 0)); await p.waitForTimeout(600) }
    await p.screenshot({ path: `${art}/${name}.png` }); await p.close()
  }
  await b.close()
})()
