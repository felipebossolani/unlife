// One life on screen: which cells are there, how old they are, and how fast time runs.
import { Stain } from './stain.js'

const REACH = 1 << 15
const CHUNK = 128
export const key = (x, y) => (y + REACH) * 65536 + (x + REACH)
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Seconds a life takes on screen: longer lives take longer, up to about 45 seconds. */
export const seconds = generations => 6 + 39 * (1 - Math.exp(-generations / 800))

/** Generation reached at every moment: slow enough to follow, then faster, then slowing into death. */
export function pace(generations) {
  const T = seconds(generations), N = 1200, start = 3.2, end = 5
  const base = u => start + (end - start) * u
  const rush = u => smooth(0.10, 0.55, u) ** 2 * (1 - smooth(0.78, 1, u))
  let a = 0, b = 0
  for (let i = 0; i < N; i++) { a += base((i + 0.5) / N) * T / N; b += rush((i + 0.5) / N) * T / N }
  const gain = Math.max(0, (generations - a) / b), scale = generations < a ? generations / a : 1
  const at = new Float64Array(N + 1)
  for (let i = 0; i < N; i++) at[i + 1] = at[i] + (base((i + 0.5) / N) * scale + gain * rush((i + 0.5) / N)) * T / N
  return t => { if (t >= T) return generations; const p = t / T * N, i = p | 0; return at[i] + (at[i + 1] - at[i]) * (p - i) }
}

export class Life {
  /** `origin` places the board far from home; coordinates inside stay small. */
  constructor(ask, cells, { origin = [0, 0], age = 0, stain = new Stain(), staining = true } = {}) {
    Object.assign(this, { ask, origin, stain, staining, gen: 0, chunks: [], asked: false, ended: false })
    this.bodies = new Map()
    this.array = new Float32Array(6 * 1024)
    for (let i = 0; i < cells.length; i += 2) this.bodies.set(key(cells[i], cells[i + 1]), { x: cells[i], y: cells[i + 1], born: -age, a: 0, on: true })
    this.start = cells
  }

  /** While a name is being typed: cells come and go, nothing has lived or died yet. */
  retype(cells) {
    const keep = new Set()
    for (let i = 0; i < cells.length; i += 2) {
      const k = key(cells[i], cells[i + 1]), b = this.bodies.get(k)
      keep.add(k)
      if (b) b.on = true
      else this.bodies.set(k, { x: cells[i], y: cells[i + 1], born: 0, a: 0, on: true })
    }
    for (const [k, b] of this.bodies) if (!keep.has(k)) b.on = false
    this.start = cells
  }

  async begin() { this.chunks = []; this.gen = 0; await this.ask('begin', { cells: this.start }); this.ready = true; this.#fetch() }

  #fetch() {
    if (this.asked || this.ended || this.chunks.length > 2) return
    this.asked = true
    this.ask('advance', { count: CHUNK }).then(c => {
      this.asked = false
      if (this.ended) return
      this.chunks.push({ ...c, at: 0, next: c.from })
      this.#fetch()
    }, () => { this.asked = false })
  }

  /** Move to generation `to`, or as far as the engine has gone. Every generation is applied. */
  advance(to) {
    if (!this.ready) return this.gen
    while (this.gen < to && this.chunks.length) {
      const c = this.chunks[0], v = c.changes, g = this.gen + 1
      const born = v[c.at], died = v[c.at + 1]
      let i = c.at + 2
      if (this.staining && this.travellers && died) this.#alone(g)
      for (let n = 0; n < born; n++, i++) this.#on(v[i], g)
      for (let n = 0; n < died; n++, i++) this.#off(v[i], g)
      c.at = i
      this.gen = g
      if (++c.next === c.from + c.count) this.chunks.shift()
    }
    if (this.staining) this.stain.gen = this.gen
    this.#fetch()
    return this.gen
  }

  #on(k, g) {
    const b = this.bodies.get(k)
    if (b) { b.on = true; b.born = g } else this.bodies.set(k, { x: k % 65536 - REACH, y: Math.floor(k / 65536) - REACH, born: g, a: 0, on: true })
  }

  #off(k, g) {
    const b = this.bodies.get(k)
    if (!b) return
    b.on = false
    if (this.staining) this.stain.deposit(b.x, b.y, g, this.#thread(b.x, b.y))
  }

  /** Which final travellers already fly alone in this generation. */
  #alone(g) {
    this.flying = this.travellers.map(t => { const k = (g - this.proof) / t.period; return { t, x: t.x + k * t.dx, y: t.y + k * t.dy, near: 0 } })
    for (const b of this.bodies.values()) if (b.on) for (const f of this.flying) if (Math.abs(b.x - f.x) < 7 && Math.abs(b.y - f.y) < 7) f.near++
  }

  /** A glider drags one thin thread of blood: what dies on its axis marks the paper, its flanks barely do. */
  #thread(x, y) {
    for (const { t, x: fx, y: fy, near } of this.flying ?? []) {
      if (near > 7 || Math.abs(x - fx) > 6 || Math.abs(y - fy) > 6) continue
      const across = (x * t.dy - y * t.dx) / Math.hypot(t.dx, t.dy)
      t.n = Math.min(60, (t.n ?? 0) + 1); t.axis = (t.axis ?? across) + (across - (t.axis ?? across)) / t.n
      return Math.abs(across - t.axis) < 0.8 ? 1.3 : 0.05
    }
    return 1
  }

  /** Presence eases in and out, so a fast life blurs like ink instead of flashing. */
  settle(dt, quick = 0.07) {
    const k = 1 - Math.exp(-dt / quick)
    for (const [id, b] of this.bodies) {
      b.a += ((b.on ? 1 : 0) - b.a) * k
      if (!b.on && b.a < 0.02) this.bodies.delete(id)
    }
  }

  /** Box around the living, leaving out the gliders already on their way (`escaped`). */
  bounds(escaped) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const b of this.bodies.values()) {
      if (!b.on || escaped?.(b.x, b.y)) continue
      if (b.x < x0) x0 = b.x; if (b.x > x1) x1 = b.x
      if (b.y < y0) y0 = b.y; if (b.y > y1) y1 = b.y
    }
    return x0 === Infinity ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 }
  }

  /** Write the visible cells after `n` bodies already in `array`. */
  collect(view, w, h, n = 0) {
    const rx = w / 2 / view.zoom + 2, ry = h / 2 / view.zoom + 2
    const ox = this.origin[0] - view.x, oy = this.origin[1] - view.y
    for (const b of this.bodies.values()) {
      const x = ox + b.x, y = oy + b.y
      if (x < -rx || x > rx || y < -ry || y > ry) continue
      n = this.put(n, x, y, this.gen - b.born, b.a, 1, 0)
    }
    return n
  }

  put(n, x, y, age, presence, radius, ink) {
    if ((n + 1) * 6 > this.array.length) { const a = new Float32Array(this.array.length * 2); a.set(this.array); this.array = a }
    this.array.set([x, y, age, presence, radius, ink], n * 6)
    return n + 1
  }

  living() { const out = []; for (const b of this.bodies.values()) if (b.on) out.push(b.x, b.y); return Int32Array.from(out) }
}

/** Where the final travellers were at any generation: a line, backwards and forwards. */
export function tracks(report) {
  return generation => {
    const at = report.travellers.map(t => { const k = (generation - report.proof) / t.period; return [t.x + k * t.dx, t.y + k * t.dy] })
    return (x, y) => at.some(([a, b]) => Math.abs(x - a) < 6 && Math.abs(y - b) < 6)
  }
}

const MARKS = {
  768: [[-1.4, -3.4, 0.6, -1.9]], 769: [[1.4, -3.4, -0.6, -1.9]],
  770: [[-1.8, -1.9, 0, -3.4], [0, -3.4, 1.8, -1.9]], 780: [[-1.8, -3.4, 0, -1.9], [0, -1.9, 1.8, -3.4]],
  771: Array.from({ length: 12 }, (_, i) => [i, i + 1].flatMap(k => [-2.3 + k * 4.6 / 12, -2.7 - 0.62 * Math.sin(k / 12 * Math.PI * 2)])),
  772: [[-2, -2.6, 2, -2.6]], 774: [[-1.8, -3.3, -0.9, -2.1], [-0.9, -2.1, 0.9, -2.1], [0.9, -2.1, 1.8, -3.3]],
  775: [[0, -2.7, 0.01, -2.7]], 776: [[-1.5, -2.7, -1.49, -2.7], [1.5, -2.7, 1.51, -2.7]],
  778: [[-1, -2.7, 0, -3.7], [0, -3.7, 1, -2.7], [1, -2.7, 0, -1.7], [0, -1.7, -1, -2.7]],
  779: [[-0.4, -3.4, -1.6, -1.9], [1.8, -3.4, 0.6, -1.9]],
  807: [[0, 11.4, 0.3, 12.4], [0.3, 12.4, -0.9, 13.4]], 808: [[0.6, 11.4, 0, 12.6], [0, 12.6, 1.4, 13.2]],
  806: [[0, 12, -0.4, 13.4]], 803: [[0, 12.6, 0.01, 12.6]],
}
/** Accents are ink, not cells: they are written on the paper and never live. */
export function ink(marks) {
  const dots = []
  for (const m of marks) for (const [x0, y0, x1, y1] of MARKS[m.code] ?? []) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.16))
    for (let i = 0; i <= n; i++) dots.push([m.x - 0.5 + x0 + (x1 - x0) * i / n, m.y + 0.6 + y0 + (y1 - y0) * i / n])
  }
  return dots
}
