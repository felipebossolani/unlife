// Test only. Runs the page on its own clock and draws only when a frame is wanted, so a 45 second
// life can be checked in a few seconds on a machine without a graphics card.
export const fastClock = () => {
  let now = 0, id = 0, frames = [], timers = []
  const channel = new MessageChannel(), native = window.setTimeout.bind(window)
  window.__draw = true
  window.__speed = 1
  performance.now = () => now
  window.requestAnimationFrame = f => { frames.push(f); return ++id }
  window.setTimeout = (f, ms = 0, ...a) => { timers.push({ id: ++id, at: now + ms, f, a }); return id }
  window.clearTimeout = i => { timers = timers.filter(t => t.id !== i) }
  for (const k of ['drawArrays', 'drawArraysInstanced']) {
    const f = WebGL2RenderingContext.prototype[k]
    WebGL2RenderingContext.prototype[k] = function (...a) { if (window.__draw || !this.canvas.isConnected) f.apply(this, a) }
  }
  const pump = () => {
    if (window.__hold) { native(pump, 15); return }
    now += 1000 / 30
    const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now)
    for (const t of due) t.f(...t.a)
    const run = frames; frames = []
    for (const f of run) f(now)
    if (window.__until && window.__until(now)) { window.__until = null; window.__hold = true; window.__reached = true }
    if (window.__once) { window.__once = false; window.__hold = true }
    window.__speed > 1 ? channel.port2.postMessage(0) : native(pump, 1000 / 30)
  }
  channel.port1.onmessage = pump
  native(pump, 0)
}
// Polled from outside: the page's own timers are stopped while a frame is held.
const poll = async (page, flag) => {
  for (const end = Date.now() + 40000; Date.now() < end;) { if (await page.evaluate(f => window[f], flag)) return; await new Promise(r => setTimeout(r, 15)) }
  throw new Error(`the page never reached ${flag}: ${await page.evaluate(() => document.body.dataset.stage)}`)
}
/** Run at full speed until `when(now, start)` holds, then stop the world on that very frame. */
export const run = async (page, when, arg) => {
  await page.evaluate(([f, arg]) => {
    const start = performance.now(), test = new Function('return ' + f)()
    window.__draw = false; window.__speed = 9; window.__reached = false; window.__hold = false
    window.__until = now => test((now - start) / 1000, arg)
  }, [when.toString(), arg])
  await poll(page, '__reached')
}
export const seconds = (page, s) => run(page, (t, s) => t >= s, s)
export const stage = (page, s) => run(page, (t, s) => document.body.dataset.stage === s, s)
/** Draw one frame and hold it. */
export const draw = async page => {
  await page.evaluate(() => { window.__draw = true; window.__speed = 1; window.__once = true; window.__hold = false })
  await poll(page, '__hold')
}
