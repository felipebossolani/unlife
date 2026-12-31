// The simplest possible Life, written independently of the engine: the judge in every comparison.
const K = 1 << 22, O = 1 << 21
const D = [-K - 1, -K, -K + 1, -1, 1, K - 1, K, K + 1]
export const pack = cells => { const s = new Set(); for (let i = 0; i < cells.length; i += 2) s.add((cells[i + 1] + O) * K + cells[i] + O); return s }
export const unpack = s => [...s].sort((a, b) => a - b).flatMap(k => [k % K - O, Math.floor(k / K) - O])
export function step(live) {
  const n = new Map()
  for (const c of live) for (const d of D) n.set(c + d, (n.get(c + d) || 0) + 1)
  const out = new Set()
  for (const [c, k] of n) if (k === 3 || (k === 2 && live.has(c))) out.add(c)
  return out
}
export function parse(text, dx = 0, dy = 0) {
  const out = []
  text.trim().split('\n').forEach((row, y) => [...row.trim()].forEach((c, x) => { if (c === 'O') out.push(x + dx, y + dy) }))
  return out
}
export function random(seed, w, h, density) {
  let s = seed >>> 0
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const out = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (next() < density) out.push(x, y)
  return out
}
