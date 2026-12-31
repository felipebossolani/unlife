import { tidy, letters, layout, ROWS } from './font.js'
import { Life, pace, seconds, tracks, ink } from './life.js'
import { Renderer } from './renderer.js'
import { Camera } from './camera.js'
import { print, toFile } from './print.js'
import { link, read, channels, PATHS } from './share.js'

const $ = id => document.getElementById(id)
const { root, page } = document.body.dataset
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = s => new Promise(r => setTimeout(r, s * 1000))
const JUMPS = [1e3, 1e6, 1e9]

// ── the engine's thread ──────────────────────────────────────────────────────────────────────
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
const waiting = new Map()
let asks = 0
worker.onmessage = ({ data }) => { const [ok, no] = waiting.get(data.id); waiting.delete(data.id); data.error ? no(new Error(data.error)) : ok(data.value) }
const ask = (what, more = {}) => new Promise((ok, no) => { waiting.set(++asks, [ok, no]); worker.postMessage({ id: asks, ask: what, ...more }) })

// ── words ────────────────────────────────────────────────────────────────────────────────────
const LOCALE = { en: 'en', pt: 'pt-BR', es: 'es' }
let lang = 'en', words
const store = { get: () => { try { return localStorage.getItem('unlife.lang') } catch { return null } }, set: v => { try { localStorage.setItem('unlife.lang', v) } catch { /* private window */ } } }
const known = l => { const s = (l ?? '').toLowerCase().slice(0, 2); return Object.hasOwn(PATHS, s) ? s : null }
const say = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k])
const number = n => new Intl.NumberFormat(LOCALE[lang], { useGrouping: 'always' }).format(n)
const plural = (forms, n, values) => say(n === 1 ? forms.one : forms.other, { n: number(n), ...values })

function sentence() {
  const { name, report } = now
  return report.settled ? plural(words.lived, report.generations, { name }) : say(words.endless, { name, n: number(report.generations) })
}
function remains({ report }) {
  if (!report.settled) return ''
  const moving = ['glider', 'spaceship']
  const part = keep => Object.entries(report.left).filter(([k]) => moving.includes(k) === keep).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${number(n)} ${words.kinds[k][n === 1 ? 0 : 1]}`)
  const still = part(false).join(', '), away = part(true).join(', ')
  if (!still && !away) return words.nothing
  return [still && (away ? still + ', ' : still + '.'), away && say(words.running, { list: away })].join('')
}

async function speak(next, save) {
  words = await (await fetch(new URL(`../i18n/${next}.json`, import.meta.url))).json()
  lang = next
  document.documentElement.lang = LOCALE[lang]
  document.title = words.title
  if (save) store.set(lang)
  $('hint').textContent = words.ask; $('go').textContent = words.go; $('again').textContent = words.again
  $('name').setAttribute('aria-label', words.ask)
  $('credit').textContent = words.credit; $('source').textContent = words.source
  $('languages').setAttribute('aria-label', words.language)
  for (const b of $('languages').querySelectorAll('button')) b.dataset.lang === lang ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')
  if (stage === 'birth') typed()
  if (now?.done) { label(); if (now.report.settled) prepare() }
}
for (const b of $('languages').querySelectorAll('button')) b.addEventListener('click', () => speak(b.dataset.lang, true))

// ── the paper ────────────────────────────────────────────────────────────────────────────────
const canvas = $('paper'), camera = new Camera()
let renderer, stage = 'birth', now = null, life = new Life(ask, []), away = null, marks = [], inkLeft = 0, dry = 0, clock = null, dpr = 1, W = 0, H = 0, lowest = 0
const show = s => { stage = document.body.dataset.stage = s }

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2)
  W = innerWidth; H = innerHeight
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
  // The part of the page a phone keyboard leaves free.
  const seen = visualViewport ? visualViewport.height : H
  lowest = Math.max(0, H - seen - (visualViewport?.offsetTop ?? 0))
  document.body.style.setProperty('--foot', `${lowest}px`)
  document.body.classList.toggle('typing', lowest > 120)
}

/** Aim so that a box fills part of the free paper, a little above the middle to leave room for words. */
function frame(box, fill, tight, room, aside = 0) {
  const free = (H - lowest - room) * dpr, wide = canvas.width
  const zoom = Math.min(wide * fill / (box.x1 - box.x0), free * fill / (box.y1 - box.y0), tight * dpr)
  return { x: (box.x0 + box.x1) / 2 - aside * wide / zoom, y: (box.y0 + box.y1) / 2 + (canvas.height / 2 - free / 2) / zoom, zoom }
}
const aim = (goal, at) => at ? camera.jump(goal.x, goal.y, goal.zoom) : (camera.goal = goal)

function resting() {
  const box = now?.box ?? life.bounds(now?.track?.(life.gen)) ?? { x0: -20, y0: -20, x1: 20, y1: 20 }
  // Death is mostly empty paper: the fossil is small and the trails run out of sight.
  // On a wide page it sits up and to the right of its label, on a phone above it.
  return W <= 640 ? frame(box, 0.66, 9, 380) : frame(box, 0.5, 9, Math.min(230, H * 0.25), 0.09)
}

let last = performance.now(), speed = 0
function tick(t) {
  requestAnimationFrame(tick)
  const dt = Math.min(0.1, Math.max(0.001, (t - last) / 1000)); last = t
  if (clock) clock(dt)
  life.settle(dt, stage === 'birth' ? 0.09 : speed > 14 ? 0.11 : 0.05)
  if (away) away.settle(dt)
  camera.step(dt, stage === 'birth' ? 0.7 : stage === 'life' ? 2.2 : 3.2)
  if (stage === 'birth') place()
  let n = 0
  if (inkLeft > 0.004) for (const [x, y] of marks) n = life.put(n, x - camera.x, y - camera.y, 0, inkLeft, 0.72, 1)
  n = life.collect(camera, canvas.width, canvas.height, n)
  if (away) { away.array = life.array; n = away.collect(camera, canvas.width, canvas.height, n); life.array = away.array }
  renderer.upload(life.stain)
  renderer.draw({ x: camera.x, y: camera.y, zoom: camera.zoom, slide: camera.slide, grain: 1 / Math.max(1, dpr * 0.75), smear: camera.smear }, life.array, n, life.stain, dry)
}

// ── birth ────────────────────────────────────────────────────────────────────────────────────
let spoken = '', caret = { x: 0, y: 0 }, early = null
function typed() {
  const name = tidy($('name').value), { unknown } = letters(name), l = layout(name)
  life.retype(l.cells)
  marks = ink(l.marks); inkLeft = 1
  caret = l.cursor
  const ready = l.cells.length > 0
  $('go').hidden = !ready || unknown.length > 0
  $('hint').hidden = !$('go').hidden
  $('hint').textContent = unknown.length ? say(words.unknown, { letters: [...new Set(unknown)].join(' ') }) : words.ask
  const b = life.bounds() ?? { x0: 0, y0: -6, x1: 1, y1: 6 }
  aim(frame({ x0: Math.min(b.x0, -20), y0: b.y0, x1: Math.max(b.x1, 20), y1: b.y1 }, W <= 640 ? 0.84 : 0.6, 13, 120), !spoken && !name)
  if (name !== spoken) {
    spoken = name
    clearTimeout(early?.timer)
    // Work the life out while the visitor is still looking at the name.
    if (ready) early = { name: name.trim(), timer: setTimeout(() => { early.report = ask('life', { cells: layout(name.trim()).cells }) }, 350) }
  }
}
function place() {
  const z = camera.zoom / dpr, x = (caret.x + 0.6 - camera.x) * z + W / 2, y = (caret.y + 0.4 - camera.y) * z + H / 2, s = $('cursor').style
  s.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; s.height = `${((ROWS - 1) * z).toFixed(1)}px`
}
function blank(message) {
  now?.life?.stain.reset(400)
  now = null; clock = null; away = null; dry = 0; speed = 0
  life.ended = true
  life = Object.assign(new Life(ask, [], { stain: life.stain }), { array: life.array })
  life.stain.reset(400)
  $('death').hidden = true; $('birth').hidden = false
  $('name').value = ''; spoken = ''
  show('birth'); typed()
  if (message) $('hint').textContent = message
  $('name').focus({ preventScroll: true })
}
$('name').addEventListener('input', typed)
$('birth').addEventListener('submit', e => { e.preventDefault(); const name = tidy($('name').value).trim(); if (name && !$('go').hidden) live(name) })

// ── life ─────────────────────────────────────────────────────────────────────────────────────
async function live(name, shared = false) {
  const { cells, marks: accents } = layout(name)
  $('name').blur()
  show('life'); $('birth').hidden = true
  const me = now = { name, cells, shared }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  life.retype(cells); marks = ink(accents); inkLeft = 1
  const guess = early?.name === name && early.report
  clearTimeout(early?.timer)
  const started = performance.now()
  me.report = await (guess || ask('life', { cells }))
  me.track = tracks(me.report)
  life.travellers = me.report.travellers.map(t => ({ ...t })); life.proof = me.report.proof
  life.stain.reset(me.report.generations)
  await life.begin()
  if (now !== me) return
  if (calm.matches) return still(me)

  // The name holds for a beat.
  await wait(Math.max(0, 1.5 - (performance.now() - started) / 1000))
  const at = pace(me.report.generations), length = seconds(me.report.generations)
  let time = 0, box = null
  clock = dt => {
    const before = life.gen, target = Math.min(me.report.generations, at(time + dt))
    // If the engine has not arrived yet, time waits for it.
    life.advance(Math.floor(target))
    if (life.gen >= Math.floor(target)) time += dt
    speed += ((life.gen - before) / dt - speed) * 0.1
    inkLeft *= Math.exp(-dt * 0.9)
    dry = Math.min(1, time / length) ** 2 * 0.8
    const b = life.bounds(me.track(life.gen))
    if (b) {
      // Never tighten quickly: the frame remembers where life has been.
      box = box ? { x0: Math.min(b.x0, box.x0 + (b.x0 - box.x0) * dt * 0.4), y0: Math.min(b.y0, box.y0 + (b.y0 - box.y0) * dt * 0.4), x1: Math.max(b.x1, box.x1 + (b.x1 - box.x1) * dt * 0.4), y1: Math.max(b.y1, box.y1 + (b.y1 - box.y1) * dt * 0.4) } : b
      aim(frame(box, W <= 640 ? 0.8 : 0.58, 13, 60))
    }
    if (time >= length && life.gen >= me.report.generations) { clock = null; death(me) }
  }
}

/** The calm version: no chase, no acceleration. The paper simply shows what the life left. */
async function still(me) {
  await wait(1.2)
  while (life.gen < me.report.generations) { life.advance(me.report.generations); await wait(0.01) }
  if (now !== me) return
  inkLeft = 0; dry = 0.8
  death(me)
}

// ── death ────────────────────────────────────────────────────────────────────────────────────
function linger(home) {
  // What still moves keeps moving, slowly.
  let time = home.gen
  return dt => { time = Math.min(time + dt * (calm.matches ? 0 : 1.6), home.gen + 1); home.advance(Math.floor(time)); dry = Math.min(1, dry + dt * 0.05); inkLeft *= Math.exp(-dt) }
}
async function death(me) {
  speed = 0
  me.box = life.bounds(me.track(life.gen)) ?? { x0: -16, y0: -8, x1: 16, y1: 8 }
  aim(resting(), calm.matches)
  clock = linger(life)
  prepare()
  await wait(calm.matches ? 0 : 2.4)
  if (now !== me) return
  me.done = true; me.jumps = 0
  $('death').hidden = false
  $('death').classList.add('arriving')
  label()
  show('death')
  void $('death').offsetHeight
  $('death').classList.remove('arriving')
  $('sentence').focus({ preventScroll: true })
  if (me.shared) {
    // A friend sent this one. When it is over, the paper is theirs.
    await wait(9)
    if (now === me && stage === 'death' && !me.touched) blank(say(words.yours, { name: me.name }))
  }
}
$('again').addEventListener('click', () => blank())
$('death').addEventListener('pointerdown', () => { if (now) now.touched = true })
$('death').addEventListener('keydown', () => { if (now) now.touched = true })

const button = (text, act) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', act); return b }
const anchor = (text, href, act) => { const a = document.createElement('a'); a.textContent = text; a.href = href; a.rel = 'noopener'; if (href.startsWith('http')) a.target = '_blank'; a.addEventListener('click', act); return a }

function label() {
  $('sentence').textContent = sentence()
  $('left').textContent = remains(now)
  const more = now.report.settled && now.report.population > 0 && now.jumps < JUMPS.length
  $('jump').hidden = !more
  if (more) $('jump').textContent = words.jump[now.jumps]
  ways()
}

// ── afterlife ────────────────────────────────────────────────────────────────────────────────
$('jump').addEventListener('click', async () => {
  const me = now, { report } = me, step = me.jumps++, after = JUMPS[step], generation = report.generations + after
  me.touched = true
  const traveller = report.travellers.find(t => t.kind === 'glider') ?? report.travellers[0]
  // The fossil and everything near it; and, if something escaped, a small window where it must be.
  const b = me.box, windows = [[b.x0 - 8, b.y0 - 8, b.x1 + 8, b.y1 + 8].map(Math.round)]
  let spot = null
  if (traveller) {
    const k = Math.round((generation - report.proof) / traveller.period)
    spot = [traveller.x + k * traveller.dx, traveller.y + k * traveller.dy]
    windows.push([spot[0] - 12, spot[1] - 12, spot[0] + 12, spot[1] + 12])
  }
  $('far').textContent = words.jump[step] + '.'
  show('travel')
  const found = await ask('jump', { start: me.cells, generation, windows })
  if (found.population !== report.population && !Object.keys(report.left).some(k => !['still', 'block', 'beehive', 'loaf', 'boat', 'tub', 'ship', 'pond', 'blinker', 'toad', 'glider'].includes(k))) throw new Error('the board changed')
  const move = async (goal, s) => { if (calm.matches) { camera.jump(goal.x, goal.y, goal.zoom); return wait(0.2) } await camera.travel(goal.x, goal.y, goal.zoom, s, canvas.width) }
  const home = resting(), reach = 3.4 + step * 2.3
  const [x0, y0] = windows[0], fossil = found.views[0].map((v, i) => v + (i % 2 ? y0 : x0))
  await wait(calm.matches ? 0 : 1.2)

  // Home now shows the board the engine found there, not a copy of what was on screen.
  clock = null
  const settle = async () => {
    life.ended = true
    const next = new Life(ask, fossil, { stain: life.stain, staining: false, age: 1e4 })
    next.array = life.array
    for (const b of next.bodies.values()) b.a = 1
    life = next
    await life.begin()
  }
  if (spot) {
    const [fx, fy] = windows[1]
    away = new Life(ask, found.views[1], { origin: [fx, fy], staining: false, age: 0 })
    away.array = life.array
    for (const b of away.bodies.values()) b.a = 1
    await away.begin()
    const goal = { x: spot[0] + 1.5, y: spot[1] + 1.5, zoom: Math.min(W, H) * dpr / 64 }
    await move(goal, reach)
    clock = linger(away)
    $('far').textContent = say(words.far[traveller.kind], { d: number(Math.max(Math.abs(spot[0]), Math.abs(spot[1]))) })
    await wait(5.2)
    clock = null; away.ended = true
    await settle()
    camera.goal = { ...home }
    await move(home, reach)
    away = null
  } else {
    await settle()
    await move({ x: home.x, y: home.y, zoom: home.zoom / (60 * 12 ** (step + 1)) }, reach * 0.8)
    $('far').textContent = words.alone
    await wait(3.4)
    await move(home, reach * 0.8)
  }
  clock = linger(life)
  $('far').textContent = words.same
  await wait(3)
  aim(home); label(); show('death')
  ;($('jump').hidden ? $('sentence') : $('jump')).focus({ preventScroll: true })
})

// ── sharing ──────────────────────────────────────────────────────────────────────────────────
/** The image is drawn before anyone asks for it: phones only open the share sheet on the tap itself. */
function prepare() {
  const me = now
  const line = me.report.settled ? plural(words.line, me.report.generations) : say(words.endlessLine, { n: number(me.report.generations) })
  me.file = null
  me.drawing = print(life, me.box, me.name, line).then(c => toFile(c, `unlife-${letters(me.name).known.map(l => l.glyphs).join('').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`))
    .then(f => { me.file = f; if (now === me && me.done) ways() })
  me.drawing.catch(() => {})
}
const texts = () => {
  const v = { name: now.name, sentence: sentence(), link: link(now.name, lang) }
  return { ...v, x: say(words.xText, v), whatsapp: say(words.waText, v), subject: say(words.mailSubject, v), body: say(words.mailBody, v) }
}
let quiet
const note = (text, keep) => { $('note').textContent = text; clearTimeout(quiet); if (!keep) quiet = setTimeout(() => { $('note').textContent = '' }, 5000) }
const copy = make => { Promise.resolve().then(make).then(() => note(words.copied), () => note(words.failed)) }

function save() {
  const a = document.createElement('a'), url = URL.createObjectURL(now.file)
  a.href = url; a.download = now.file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function ways() {
  const t = texts(), file = now.file, touch = matchMedia('(pointer: coarse)').matches
  const list = []
  if (touch && navigator.share) {
    const files = file && navigator.canShare?.({ files: [file] })
    const b = button(words.share, async () => {
      try { await navigator.share(files ? { files: [file], text: t.whatsapp } : { text: t.whatsapp }) } catch (e) { if (e.name !== 'AbortError') note(words.failed, true) }
    })
    b.disabled = !file
    list.push(b)
    if (file && !files) list.push(button(words.saveImage, save))
  } else {
    const alone = () => note(words.attach, true)
    list.push(anchor(words.x, channels.x(t.x), alone), anchor(words.whatsapp, channels.whatsapp(t.whatsapp), alone), anchor(words.email, channels.email(t.subject, t.body), alone))
    if (file) {
      if (window.ClipboardItem && navigator.clipboard?.write) list.push(button(words.copyImage, () => copy(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]))))
      list.push(button(words.saveImage, save))
    }
    list.push(button(words.copyLink, () => copy(() => navigator.clipboard.writeText(t.link))))
  }
  $('ways').replaceChildren(...list)
}

// ── begin ────────────────────────────────────────────────────────────────────────────────────
try {
  renderer = new Renderer(canvas)
} catch { renderer = null }
const wanted = known(new URLSearchParams(location.search).get('lang'))
await speak(wanted ?? (page !== 'en' ? page : null) ?? known(store.get()) ?? navigator.languages?.map(known).find(Boolean) ?? 'en', false)
if (!renderer) { $('hint').textContent = words.broken; $('name').disabled = true; $('cursor').hidden = true } else {
  resize()
  const again = () => { resize(); if (stage === 'birth') typed(); else if (stage === 'death') aim(resting()) }
  addEventListener('resize', again); visualViewport?.addEventListener('resize', again)
  canvas.addEventListener('webglcontextlost', e => e.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  life.stain.reset(400)
  typed()
  requestAnimationFrame(tick)
  const arrive = () => { const name = read(location.hash); if (name && !letters(name).unknown.length && layout(name).cells.length) { $('name').value = name; typed(); live(name, true) } }
  addEventListener('hashchange', () => { if (stage === 'birth' || stage === 'death') { if (read(location.hash)) { blank(); arrive() } } })
  arrive()
}
document.body.dataset.ready = 'true'
