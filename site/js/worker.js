// The engine's own thread. It answers three questions: how long is this life, what changes in the
// next generations, and what is out there after a jump.
import { loadEngine } from './engine.js'

const REACH = 1 << 15
const LIMIT = 20000
const ready = fetch(new URL('../unlife.wasm', import.meta.url))
  .then(r => { if (!r.ok) throw new Error(`wasm ${r.status}`); return r.arrayBuffer() })
  .then(b => loadEngine(b))

let cells = null, board = new Set(), gen = 0
const key = (x, y) => (y + REACH) * 65536 + (x + REACH)

function look(engine) {
  const w = engine.window(-REACH, -REACH, REACH, REACH), s = new Set()
  for (let i = 0; i < w.length; i += 2) s.add(w[i + 1] * 65536 + w[i])
  return s
}

const answers = {
  /** The whole life in advance: its length sets the pace of everything the visitor sees. */
  life(engine, { cells }) { return engine.life(cells, LIMIT) },

  begin(engine, { cells: start }) {
    cells = start
    engine.set(cells)
    gen = 0
    board = new Set()
    for (let i = 0; i < cells.length; i += 2) board.add(key(cells[i], cells[i + 1]))
    return true
  },

  /** The next `count` generations: for each, how many cells are born and die, then where. */
  advance(engine, { count }) {
    const out = []
    for (let g = 0; g < count; g++) {
      engine.step(0)
      const next = look(engine), born = [], died = []
      for (const k of next) if (!board.has(k)) born.push(k)
      for (const k of board) if (!next.has(k)) died.push(k)
      out.push(born.length, died.length, ...born, ...died)
      board = next
      gen++
    }
    return { from: gen - count, count, changes: Float64Array.from(out) }
  },

  /** Jump far ahead, then look through small windows only. */
  jump(engine, { start, generation, windows }) {
    engine.set(start)
    const t0 = performance.now()
    engine.jump(generation)
    const took = performance.now() - t0
    return { took, population: Number(engine.population), views: windows.map(w => engine.window(...w)) }
  },
}

onmessage = async ({ data }) => {
  try {
    const engine = await ready
    postMessage({ id: data.id, value: answers[data.ask](engine, data) })
  } catch (e) {
    postMessage({ id: data.id, error: String(e?.message ?? e) })
  }
}
