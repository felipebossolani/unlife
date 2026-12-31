// The whole experience in real browser engines: node tests/browser.mjs [chromium|firefox|webkit]
import assert from 'node:assert/strict'
import * as playwright from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { fastClock, run, seconds, stage } from './clock.js'

const kind = process.argv[2] ?? 'chromium'
const s = await serve()
const browser = await playwright[kind].launch(kind === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : kind === 'firefox' ? { headless: !process.env.HEADED, firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false, 'webgl.out-of-process': false } } : { executablePath: process.env.WEBKIT })
const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, ...(kind === 'firefox' ? {} : { isMobile: true }) }

async function open(path = '', options = {}, before) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1200, height: 800 }, acceptDownloads: true, ...options })
  context.setDefaultTimeout(10000)
  const page = await context.newPage(), problems = [], asked = []
  page.on('pageerror', e => problems.push(e.message))
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('request', r => asked.push(r.url()))
  await page.addInitScript(fastClock)
  if (before) await page.addInitScript(before)
  await page.goto(s.url + path)
  await page.waitForSelector('[data-ready]', { state: 'attached' })
  return { page, problems, asked, close: () => context.close() }
}
const text = (page, id) => page.evaluate(i => document.getElementById(i).textContent, id)
const type = async (page, name) => { await page.locator('#name').fill(name); await page.locator('#name').press('Enter') }
const size = file => { const b = Buffer.from(file); return [b.readUInt32BE(16), b.readUInt32BE(20)] }

const checks = {
  async Should_LiveDieAndPrint_When_NameIsTyped() {
    const { page, problems, asked, close } = await open()
    await type(page, 'João')
    await stage(page, 'death'); await seconds(page, 2)
    assert.equal(await text(page, 'sentence'), 'JOÃO lived 312 generations.')
    assert.equal(await text(page, 'left'), '4 blocks, 3 beehives, 3 blinkers, 1 ship, 1 glider still running.')
    await run(page, () => [...document.querySelectorAll('#ways button')].some(b => b.textContent === 'Save image'))
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => [...document.querySelectorAll('#ways button')].find(b => b.textContent === 'Save image').click())])
    const chunks = []; for await (const c of await d.createReadStream()) chunks.push(c)
    assert.equal(d.suggestedFilename(), 'unlife-joao.png')
    assert.deepEqual(size(Buffer.concat(chunks)), [1080, 1350])
    const links = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ways a')].map(a => [a.textContent, a.href])))
    assert.equal(new URL(links.X).searchParams.get('text'), 'JOÃO lived 312 generations. How long will your name last?\nhttps://felipebossolani.github.io/unlife/#1/JO%C3%83O\nby @felipebossolani')
    assert.match(new URL(links.WhatsApp).searchParams.get('text'), /#1\/JO%C3%83O$/)
    assert.match(links.Email, /^mailto:\?subject=I%20watched/)
    assert.ok(asked.every(u => u.startsWith(s.url) || u.startsWith('blob:')), 'nothing leaves the page')
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_FindTheGliderAndComeBack_When_ABillionGenerationsPass() {
    const { page, problems, close } = await open()
    await type(page, 'Felipe'); await stage(page, 'death'); await seconds(page, 1)
    for (const far of ['291', '250,041', '250,000,041']) {
      await page.evaluate(() => document.getElementById('jump').click())
      await run(page, () => /home/.test(document.getElementById('far').textContent))
      assert.equal(await text(page, 'far'), `One of its gliders, ${far} cells from home.`)
      await stage(page, 'death'); await seconds(page, 0.5)
      assert.equal(await text(page, 'far'), 'The fossil has not moved.')
    }
    assert.equal(await page.evaluate(() => document.getElementById('jump').hidden), true)
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_FindNobody_When_NothingEscaped() {
    const { page, problems, close } = await open('?lang=pt')
    await type(page, 'Ana'); await stage(page, 'death'); await seconds(page, 1)
    assert.equal(await text(page, 'sentence'), 'ANA viveu 106 gerações.')
    await page.evaluate(() => document.getElementById('jump').click())
    await run(page, () => /Nada/.test(document.getElementById('far').textContent))
    await stage(page, 'death')
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_ReplayThenInvite_When_AFriendOpensTheLink() {
    const { page, asked, problems, close } = await open('pt/#1/JO%C3%83O')
    await stage(page, 'death')
    assert.equal(await text(page, 'sentence'), 'JOÃO viveu 312 gerações.')
    await stage(page, 'birth')
    assert.equal(await text(page, 'hint'), 'Esse foi JOÃO. Agora escreva o seu.')
    assert.equal(await page.inputValue('#name'), '')
    assert.ok(asked.every(u => !/JO/.test(u)), 'the name never reaches a server')
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_TreatNamesAsText_When_TheyLookLikeMarkup() {
    const { page, problems, close } = await open('#1/%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E')
    await seconds(page, 1)
    assert.equal(await page.evaluate(() => document.body.dataset.stage), 'birth')
    await type(page, '<b>'); await seconds(page, 1)
    assert.equal(await page.evaluate(() => document.body.dataset.stage), 'birth')
    assert.equal(await text(page, 'hint'), 'The paper cannot read < B > yet.'.replace(' B', ''))
    assert.equal(await page.locator('main img, main b').count(), 0)
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_SpeakTheRightLanguage_When_AskedInEveryWay() {
    for (const [path, locale, words] of [['', 'en-US', 'Write a name.'], ['', 'pt-BR', 'Escreva um nome.'], ['', 'fr-FR', 'Write a name.'], ['?lang=es', 'en-US', 'Escribe un nombre.'], ['es/', 'en-US', 'Escribe un nombre.'], ['es/?lang=pt', 'en-US', 'Escreva um nome.']]) {
      const { page, close } = await open(path, { locale })
      assert.equal(await text(page, 'hint'), words, `${path} ${locale}`)
      await close()
    }
    const { page, close } = await open()
    await page.evaluate(() => document.querySelector('[data-lang=pt]').click())
    await page.waitForFunction(() => document.documentElement.lang === 'pt-BR')
    await page.reload(); await page.waitForSelector('[data-ready]', { state: 'attached' })
    assert.equal(await text(page, 'hint'), 'Escreva um nome.', 'the choice is remembered')
    await close()
  },
  async Should_ShareOnTheTapItself_When_OnAPhone() {
    const { page, problems, close } = await open('', PHONE, () => {
      const real = window.matchMedia.bind(window)
      window.matchMedia = q => q.includes('coarse') ? { matches: true, addEventListener() {} } : real(q)
      navigator.canShare = () => true
      navigator.share = d => { window.__shared = { files: d.files?.map(f => [f.name, f.type, f.size]), text: d.text, synchronous: window.__tap === true }; return Promise.reject(Object.assign(new Error('no'), { name: 'AbortError' })) }
    })
    await type(page, 'Oi'); await stage(page, 'death'); await seconds(page, 1)
    await run(page, () => document.querySelector('#ways button')?.disabled === false)
    await page.evaluate(() => { window.__tap = true; document.querySelector('#ways button').click(); window.__tap = false })
    const d = await page.evaluate(() => window.__shared)
    assert.equal(d.synchronous, true)
    assert.equal(d.files[0][0], 'unlife-oi.png')
    assert.match(d.text, /OI lived 386 generations[\s\S]*#1\/OI$/)
    assert.equal(await text(page, 'note'), '', 'cancelling does nothing')
    assert.deepEqual(problems, [])
    await close()
  },
  async Should_FitTheScreen_When_ItIs360PixelsWide() {
    const { page, close } = await open('pt/', PHONE)
    await type(page, 'Maria Fernanda Oliveira'); await stage(page, 'death'); await seconds(page, 2)
    const boxes = await page.evaluate(() => [...document.querySelectorAll('#sentence, #left, #after button, #ways > *, footer nav, footer p')].filter(e => e.offsetParent !== null || e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.textContent, r.left, r.right, r.top, r.bottom] }))
    for (const [name, l, r, t, b] of boxes) assert.ok(l >= 0 && r <= 360.5 && t >= 0 && b <= 740, `${name} ${[l, r, t, b]}`)
    const label = await page.evaluate(() => [document.getElementById('death').getBoundingClientRect().bottom, document.querySelector('footer').getBoundingClientRect().top])
    assert.ok(label[0] <= label[1] + 1, `label ${label}`)
    await close()
  },
  async Should_StayCalm_When_MotionIsReduced() {
    const { page, problems, close } = await open('', { reducedMotion: 'reduce' }, () => { const g = WebGL2RenderingContext.prototype.getUniformLocation; WebGL2RenderingContext.prototype.getUniformLocation = function (p, n) { const l = g.call(this, p, n); if (n === 'zoom' && this.canvas.isConnected) window.__zoom = l; return l } })
    await seconds(page, 4)
    await type(page, 'Maria')
    // Count distinct zooms drawn between the last key and the end.
    await page.evaluate(() => { window.__moves = 0; let last; const f = WebGL2RenderingContext.prototype.uniform1f; WebGL2RenderingContext.prototype.uniform1f = function (at, v) { if (this.canvas.isConnected && at === window.__zoom && v !== last) { if (last !== undefined) window.__moves++; last = v } f.call(this, at, v) } })
    await stage(page, 'death')
    assert.equal(await text(page, 'sentence'), 'MARIA lived 1,361 generations.')
    assert.equal(await page.evaluate(() => window.__moves), 1, 'the view changes once, without a chase')
    assert.deepEqual(problems, [])
    await close()
  },
}

let failed = 0
const results = await Promise.allSettled(Object.entries(checks).map(async ([name, check]) => { try { await check(); console.log('ok    ', kind, name) } catch (e) { failed++; console.log('not ok', kind, name, '\n   ', String(e.message).split('\n').slice(0, 12).join('\n    ')) } }))
void results
await browser.close(); s.close()
process.exit(failed ? 1 : 0)
