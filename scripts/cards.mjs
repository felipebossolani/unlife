// Draw the three link previews (1200x630) with a real fossil: the name CONWAY, lived to its end.
import fs from 'node:fs'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

const s = await serve()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
page.on('pageerror', e => { console.error(e); process.exit(1) })
await page.goto(s.url)
fs.mkdirSync('site/cards', { recursive: true })
for (const lang of ['en', 'pt', 'es']) {
  const words = JSON.parse(fs.readFileSync(`site/i18n/${lang}.json`, 'utf8'))
  const data = await page.evaluate(async ({ title }) => {
    const base = new URL('js/', location.href)
    const [{ Life, tracks }, { layout }, { paint }] = await Promise.all(['life.js', 'font.js', 'print.js'].map(f => import(new URL(f, base).href)))
    const worker = new Worker(new URL('worker.js', base), { type: 'module' }), waiting = new Map(); let id = 0
    worker.onmessage = ({ data }) => { waiting.get(data.id)(data.value); waiting.delete(data.id) }
    const ask = (what, more) => new Promise(ok => { waiting.set(++id, ok); worker.postMessage({ id, ask: what, ...more }) })
    const { cells } = layout('CONWAY'), life = new Life(ask, cells), report = await ask('life', { cells })
    life.stain.reset(report.generations); life.travellers = report.travellers; life.proof = report.proof
    await life.begin()
    while (life.advance(report.generations) < report.generations) await new Promise(r => setTimeout(r, 5))
    life.settle(10)
    life.stain.flush(() => {})
    const w = 1200, h = 630, box = life.bounds(tracks(report)(life.gen))
    const out = paint(life, box, w, h, { x: 850, y: 300, w: 500, h: 400 }), c = out.getContext('2d')
    const font = '"Newsreader Display"'
    await document.fonts.load(`500 80px ${font}`); await document.fonts.load('400 30px "Newsreader"')
    c.fillStyle = '#2a1a16'
    const size = 76, lines = []
    c.font = `500 ${size}px ${font}`
    for (const word of title.split(' ')) { const last = lines[lines.length - 1]; if (last && c.measureText(`${last} ${word}`).width < 440) lines[lines.length - 1] += ` ${word}`; else lines.push(word) }
    lines.forEach((l, i) => c.fillText(l, 64, 500 - (lines.length - 1 - i) * size * 1.04))
    c.globalAlpha = 0.8
    c.font = '400 29px "Newsreader"'
    c.fillText('felipebossolani.github.io/unlife', 66, 566)
    return [out.toDataURL('image/jpeg', 0.88), report.generations]
  }, { title: words.card.cardTitle })
  const jpg = Buffer.from(data[0].split(',')[1], 'base64')
  fs.writeFileSync(`site/cards/${lang}.jpg`, jpg)
  console.log(lang, Math.round(jpg.length / 1024) + ' KB', 'CONWAY lived', data[1])
}
await browser.close(); s.close()
