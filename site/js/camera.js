// A slow camera. It follows, it never snaps, and it can cross 250 million cells without losing you.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const ease = t => t * t * t * (t * (t * 6 - 15) + 10)

export class Camera {
  constructor() {
    Object.assign(this, { x: 0, y: 0, zoom: 10, vx: 0, vy: 0, vz: 0, slide: [0, 0], smear: 0, trip: null })
    this.goal = { x: 0, y: 0, zoom: 10 }
  }

  jump(x, y, zoom) { Object.assign(this, { x, y, zoom, vx: 0, vy: 0, vz: 0, trip: null }); this.goal = { x, y, zoom } }

  /** Critically damped springs; `calm` is roughly the seconds it takes to arrive. */
  follow(dt, calm) {
    const k = 4 / calm, spring = (p, v, g) => { const e = Math.exp(-k * dt), d = p - g, t = (v + k * d) * dt; return [g + (d + t) * e, (v - k * t) * e] }
    const before = [this.x, this.y]
    ;[this.x, this.vx] = spring(this.x, this.vx, this.goal.x)
    ;[this.y, this.vy] = spring(this.y, this.vy, this.goal.y)
    const [z, vz] = spring(Math.log(this.zoom), this.vz, Math.log(this.goal.zoom))
    this.zoom = Math.exp(z); this.vz = vz
    this.#paper(before, dt)
  }

  /** The smoothest path between two views (van Wijk and Nuij, 2003): rise, cross, come down. */
  travel(x, y, zoom, seconds, width) {
    const w0 = width / this.zoom, w1 = width / zoom, x0 = this.x, y0 = this.y
    const dx = x - x0, dy = y - y0, d = Math.hypot(dx, dy), r = 1.25
    let at, S
    if (d < 1e-6) { S = Math.log(w1 / w0) / r; at = s => [0, w0 * Math.exp(r * s)] }
    else {
      const b0 = (w1 * w1 - w0 * w0 + r ** 4 * d * d) / (2 * w0 * r * r * d), b1 = (w1 * w1 - w0 * w0 - r ** 4 * d * d) / (2 * w1 * r * r * d)
      const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1)
      S = (r1 - r0) / r
      at = s => [w0 / (r * r) * (Math.cosh(r0) * Math.tanh(r * s + r0) - Math.sinh(r0)) / d, w0 * Math.cosh(r0) / Math.cosh(r * s + r0)]
    }
    return new Promise(done => { this.trip = { t: 0, seconds, S, at, x0, y0, dx, dy, x, y, zoom, width, done } })
  }

  step(dt, calm = 1.6) {
    const trip = this.trip
    if (!trip) return this.follow(dt, calm)
    const before = [this.x, this.y]
    trip.t = Math.min(1, trip.t + dt / trip.seconds)
    if (trip.t === 1) {
      this.jump(trip.x, trip.y, trip.zoom)
      trip.done()
    } else {
      const [u, w] = trip.at(trip.S * ease(trip.t))
      this.x = trip.x0 + trip.dx * u; this.y = trip.y0 + trip.dy * u; this.zoom = trip.width / w
    }
    this.#paper(before, dt)
  }

  /** The sheet slides under the lens. Beyond a readable speed its fibers blur instead of flickering. */
  #paper([x, y], dt) {
    const px = (this.x - x) * this.zoom, py = (this.y - y) * this.zoom, speed = Math.hypot(px, py)
    const f = speed > 46 ? 46 / speed : 1
    this.slide = [(this.slide[0] + px * f) % 1048576, (this.slide[1] + py * f) % 1048576]
    this.smear += (clamp(Math.log2(1 + speed / 9), 0, 4) - this.smear) * Math.min(1, dt * 6)
  }
}
