// A thin, typed door to the Blood engine. The arena lives in WebAssembly memory for the whole session.
export const KINDS = [
  'still', 'block', 'beehive', 'loaf', 'boat', 'tub', 'ship', 'pond',
  'blinker', 'toad', 'beacon', 'pulsar', 'pentadecathlon', 'oscillator', 'glider', 'spaceship',
]
const HEAD = 21

export async function loadEngine(bytes, megabytes = 24) {
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const x = instance.exports
  x.__wasm_call_ctors?.()
  const words = megabytes * 262144
  const arena = alloc(words)
  const room = 65536
  const buffer = alloc(room)

  function alloc(n) {
    const p = x.blood_alloc(n * 4, 16) >>> 0
    if (!p) throw new Error('out of memory')
    return p
  }
  const view = () => new Int32Array(x.memory.buffer, buffer, room)
  function ok(code) {
    if (code < 0 || code > 0) throw new Error(`engine error ${code}`)
  }
  function load(cells) {
    if (cells.length > room) throw new Error('pattern too large')
    view().set(cells)
    return cells.length
  }

  ok(x.unlife_init(arena, words))

  return {
    exports: x,
    set(cells) { ok(x.unlife_set(arena, words, buffer, load(cells))) },
    /** Move 2^j generations. */
    step(j = 0) { ok(x.unlife_step(arena, words, j)) },
    /** Move any number of generations, as power-of-two jumps. */
    jump(n) {
      let left = BigInt(n)
      for (let j = 0; left > 0n; j++, left >>= 1n) if (left & 1n) this.step(j)
    },
    get population() { return BigInt.asUintN(64, x.unlife_population(arena, words)) },
    get generation() { return BigInt.asUintN(64, x.unlife_generation(arena, words)) },
    get nodes() { return x.unlife_nodes(arena, words) >>> 0 },
    get collections() { return x.unlife_collections(arena, words) >>> 0 },
    /** Live cells in a window, as x, y pairs counted from its corner. */
    window(x0, y0, x1, y1) {
      const n = Number(x.unlife_cells(arena, words, BigInt(x0), BigInt(y0), BigInt(x1), BigInt(y1), buffer, room))
      if (n < 0) throw new Error('window too crowded')
      return view().slice(0, n * 2)
    },
    settled(cells) { return x.unlife_settled(buffer, load(cells)) === 1 },
    /** Live a whole life: its exact length and what it leaves. */
    life(cells, limit) {
      const n = load(cells)
      const half = room / 2
      const len = x.unlife_life(arena, words, buffer, n, limit, buffer + half * 4, half)
      if (len < 0) throw new Error(`engine error ${-len}`)
      const r = view().slice(half, half + len)
      const travellers = []
      for (let i = HEAD; i < len; i += 6) {
        travellers.push({ kind: KINDS[r[i]], period: r[i + 1], dx: r[i + 2], dy: r[i + 3], x: r[i + 4], y: r[i + 5] })
      }
      const left = {}
      KINDS.forEach((k, i) => { if (r[5 + i]) left[k] = r[5 + i] })
      return { settled: r[0] === 1, generations: r[1], proof: r[2], population: r[3], left, travellers }
    },
  }
}
