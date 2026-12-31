// Where cells died, on a square of paper around the origin. Kept on the CPU with its own mip chain,
// so the renderer can blur it smoothly without asking the GPU for anything unusual.
//
// The whole stain fades at one rate, so a deposit is stored divided by the fading so far and the
// renderer multiplies everything by the current fading. Only deaths touch memory.
export const SIZE = 2048
export const LEVELS = 9
const HALF = SIZE / 2
const TILE = 64
const TILES = SIZE / TILE
const DEPOSIT = 0.34

export class Stain {
  constructor() {
    this.mips = Array.from({ length: LEVELS }, (_, l) => new Float32Array((SIZE >> l) ** 2))
    this.dirty = new Set()
    this.rate = 0
    this.gen = 0
  }

  /** Start clean. `life` sets the pace of fading, so a short and a long life both leave a record. */
  reset(life) {
    for (const m of this.mips) m.fill(0)
    for (let i = 0; i < TILES * TILES; i++) this.dirty.add(i)
    this.rate = 0.6 / Math.max(life, 260)
    this.gen = 0
  }

  get fading() { return Math.exp(-this.rate * this.gen) }

  deposit(x, y, gen, weight = 1) {
    const px = x + HALF, py = y + HALF
    if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) return
    const f = Math.exp(-this.rate * gen), i = py * SIZE + px, m = this.mips[0]
    m[i] = Math.min(1, m[i] * f + DEPOSIT * weight) / f
    this.dirty.add(((py / TILE) | 0) * TILES + ((px / TILE) | 0))
  }

  /** Refresh the mip chain under every changed tile and hand each rectangle to `upload`. */
  flush(upload) {
    if (!this.dirty.size) return
    if (this.dirty.size > TILES * TILES / 2) {
      for (let l = 1; l < LEVELS; l++) this.#shrink(l, 0, 0, SIZE >> l, SIZE >> l)
      for (let l = 0; l < LEVELS; l++) upload(l, 0, 0, SIZE >> l, SIZE >> l)
      this.dirty.clear()
      return
    }
    let level = 0, tiles = this.dirty, side = TILES, size = TILE
    while (level < LEVELS) {
      const parents = new Set()
      for (const t of tiles) {
        const tx = t % side, ty = (t / side) | 0
        if (level) this.#shrink(level, tx * size, ty * size, size, size)
        upload(level, tx * size, ty * size, size, size)
        if (size > 1) parents.add(t); else parents.add((ty >> 1) * (side >> 1) + (tx >> 1))
      }
      // Tiles halve with every level; once they are one texel, neighbours start to share a parent.
      if (size > 1) size >>= 1; else side >>= 1
      tiles = parents
      level++
    }
    this.dirty.clear()
  }

  #shrink(level, x0, y0, w, h) {
    const src = this.mips[level - 1], dst = this.mips[level], n = SIZE >> level, m = n * 2
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const i = y * 2 * m + x * 2
        dst[y * n + x] = (src[i] + src[i + 1] + src[i + m] + src[i + m + 1]) / 4
      }
    }
  }
}
