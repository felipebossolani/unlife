import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { loadEngine } from '../site/js/engine.js'
import { pack, unpack, step, parse, random } from './naive.js'

const bytes = fs.readFileSync(new URL('../site/unlife.wasm', import.meta.url))
const engine = await loadEngine(bytes)
const FAR = 1 << 20
const all = e => { const w = e.window(-FAR, -FAR, FAR, FAR); return unpack(pack([...w].map(v => v - FAR))) }

const GLIDER = parse('.O.\n..O\nOOO')
const BLINKER = parse('OOO')
const R = parse('.OO\nOO.\n.O.')
const GUN = parse(`
........................O...........
......................O.O...........
............OO......OO............OO
...........O...O....OO............OO
OO........O.....O...OO..............
OO........O...O.OO....O.O...........
..........O.....O.......O...........
...........O...O....................
............OO......................`)
const shift = (c, dx, dy) => c.map((v, i) => v + (i % 2 ? dy : dx))
const flip = (c, sx, sy) => c.map((v, i) => v * (i % 2 ? sy : sx))

/** The first generation from which `cells` never leaves the board predicted by the engine. */
function judge(cells, life) {
  let s = pack(cells)
  const pops = [s.size]
  for (let t = 0; t < life.generations + 480; t++) { s = step(s); pops.push(s.size) }
  return pops
}

test('Should_ImportNothing_When_Instantiated', async () => {
  assert.deepEqual(WebAssembly.Module.imports(await WebAssembly.compile(bytes)), [])
})

test('Should_StayUnder60KB_When_Gzipped', () => {
  assert.ok(gzipSync(bytes, { level: 9 }).length < 60 * 1024)
})

for (const seed of [1, 2, 3, 4]) {
  test(`Should_MatchNaive_When_RandomPattern_${seed}`, () => {
    const cells = random(seed, 24 + seed * 6, 40 - seed * 4, 0.25 + seed * 0.05)
    engine.set(cells)
    let s = pack(cells)
    for (let t = 1; t <= 2500; t++) {
      engine.step(0); s = step(s)
      assert.equal(engine.population, BigInt(s.size), `generation ${t}`)
      if (t % 25 === 0 || t < 50) assert.deepEqual(all(engine), unpack(s), `generation ${t}`)
    }
    assert.equal(engine.generation, 2500n)
  })
}

test('Should_EqualSingleSteps_When_Jumping', () => {
  for (const cells of [R, GUN, random(9, 30, 30, 0.4)]) {
    let s = pack(cells)
    for (let t = 1; t <= 1100; t++) {
      s = step(s)
      if ([1, 2, 3, 7, 64, 255, 1000, 1100].includes(t)) {
        engine.set(cells); engine.jump(t)
        assert.deepEqual(all(engine), unpack(s), `jump ${t}`)
      }
    }
  }
})

test('Should_Oscillate_When_Blinker', () => {
  engine.set(BLINKER); engine.step(0)
  assert.deepEqual(all(engine), [1, -1, 1, 0, 1, 1])
  engine.step(0)
  assert.deepEqual(all(engine), BLINKER)
})

test('Should_Travel250MillionCells_When_GliderRunsABillionGenerations', () => {
  engine.set(GLIDER); engine.jump(1_000_000_000)
  const at = 250_000_000
  assert.equal(engine.generation, 1_000_000_000n)
  assert.equal(engine.population, 5n)
  assert.deepEqual(unpack(pack([...engine.window(at, at, at + 3, at + 3)])), GLIDER)
})

test('Should_CountExactly_When_GunFiresForABillionGenerations', () => {
  const at = t => { engine.set(GUN); engine.jump(t); return engine.population }
  // One glider every 30 generations, five cells each.
  assert.equal(at(1_000_000_020) - at(3000), BigInt((1_000_000_020 - 3000) / 30 * 5))
})

test('Should_StayBounded_When_ArenaIsSmall', async () => {
  const small = await loadEngine(bytes, 1)
  const cells = random(5, 40, 40, 0.35)
  small.set(cells)
  let s = pack(cells)
  for (let t = 1; t <= 1500; t++) { small.step(0); s = step(s) }
  assert.ok(small.collections > 1)
  assert.deepEqual(all(small), unpack(s))
  small.set(cells); small.jump(1500)
  assert.deepEqual(all(small), unpack(s))
})

test('Should_LiveZeroGenerations_When_AlreadyStillOrMoving', () => {
  const block = parse('OO\nOO')
  assert.deepEqual(engine.life(block, 100).left, { block: 1 })
  assert.equal(engine.life(block, 100).generations, 0)
  assert.equal(engine.life(GLIDER, 100).generations, 0)
  assert.equal(engine.life(GLIDER, 100).travellers.length, 1)
})

test('Should_CountExtinction_When_NothingRemains', () => {
  const r = engine.life(parse('OO'), 100)
  assert.deepEqual([r.settled, r.generations, r.population, r.left], [true, 1, 0, {}])
})

test('Should_Live1103Generations_When_RPentomino', () => {
  const r = engine.life(R, 5000)
  assert.equal(r.generations, 1103)
  assert.deepEqual(r.left, { block: 8, beehive: 4, loaf: 1, boat: 1, ship: 1, blinker: 4, glider: 6 })
})

test('Should_WaitForTheCollision_When_DistantGlidersMeet', () => {
  for (const gap of [100, 1000, 3000]) {
    const cells = [...GLIDER, ...shift(flip(GLIDER, -1, -1), gap, gap + 1)]
    assert.equal(engine.settled(cells), false, 'a collision is still to come')
    const r = engine.life(cells, 20000)
    // They close in at half a cell per generation.
    assert.ok(r.settled && r.generations > gap * 2 - 40, `gap ${gap}: ${r.generations}`)
    let s = pack(cells)
    for (let t = 0; t < gap; t++) s = step(s)
    assert.equal(s.size, 10, 'counting population would have called this over')
  }
})

test('Should_WaitForTheCollision_When_GliderIsAimedAtABlock', () => {
  const r = engine.life([...GLIDER, ...parse('OO\nOO', 500, 500)], 10000)
  assert.ok(r.settled && r.generations > 1900)
})

test('Should_CountFromTheStart_When_GliderPassesWithoutTouching', () => {
  // The proof must wait until the glider is past; the number must not.
  const r = engine.life([...GLIDER, ...parse('OO\nOO', 60, 68)], 10000)
  assert.equal(r.settled, true)
  assert.equal(r.generations, 0)
})

test('Should_BeTogether_When_GlidersFlyInParallel', () => {
  assert.equal(engine.settled([...GLIDER, ...shift(GLIDER, 9, 0)]), true)
})

test('Should_NameFourBlinkers_When_TrafficLight', () => {
  const r = engine.life(parse('OOO\n.O.'), 100)
  assert.deepEqual(r.left, { blinker: 4 })
})

test('Should_NotClaimAnEnd_When_GunNeverStops', () => {
  const r = engine.life(GUN, 1000)
  assert.equal(r.settled, false)
})

test('Should_AgreeWithNaive_When_LifeEnds', () => {
  for (let seed = 20; seed < 32; seed++) {
    const cells = random(seed, 14, 14, 0.4)
    const r = engine.life(cells, 12000)
    assert.ok(r.settled)
    // After the end the population repeats exactly; the generation before it, the board differs.
    const pops = judge(cells, r)
    for (let t = r.generations; t < r.generations + 240; t++) assert.equal(pops[t], pops[t + 240], `seed ${seed} at ${t}`)
    assert.deepEqual(engine.life(cells, 12000), r, 'the same board always lives the same life')
  }
})
