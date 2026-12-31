import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadEngine } from '../site/js/engine.js'
import { tidy, letters, layout, RULES, MAX_LENGTH } from '../site/js/font.js'
import { link, read, channels } from '../site/js/share.js'
import { pace, seconds } from '../site/js/life.js'

const engine = await loadEngine(fs.readFileSync(new URL('../site/unlife.wasm', import.meta.url)))
const live = name => engine.life(layout(tidy(name).trim()).cells, 20000)
const read_json = f => JSON.parse(fs.readFileSync(new URL(`../site/i18n/${f}.json`, import.meta.url), 'utf8'))

// These numbers are promises. If one changes, the font, the spacing or the rules changed: make a new version.
const PROMISED = { FELIPE: 504, MARIA: 1361, 'MARIA FERNANDA': 470, OI: 386, CONWAY: 606, SOFIA: 1311, HASHLIFE: 1214, "O'BRIEN & ANA-2.": null }

test('Should_KeepItsPromise_When_RulesAreVersionOne', () => {
  assert.equal(RULES, 1)
  for (const [name, generations] of Object.entries(PROMISED)) {
    const r = live(name)
    assert.ok(r.settled, name)
    if (generations !== null) assert.equal(r.generations, generations, name)
  }
})

test('Should_LiveTheSameLife_When_OnlyCaseOrAccentsDiffer', () => {
  const same = (a, b) => assert.deepEqual(live(a), live(b), `${a} / ${b}`)
  same('João', 'JOAO'); same('felipe', 'FELIPE'); same('Nuñez', 'nunez'); same('François', 'FRANCOIS')
  same('Łukasz', 'lukasz'); same('Straße', 'strasse'); same('  Maria   Fernanda ', 'MARIA FERNANDA')
  same('Joa\u0303o', 'João')
})

test('Should_KeepTheAccentInSight_When_Written', () => {
  assert.equal(tidy('joão'), 'JOÃO')
  assert.equal(layout('JOÃO').marks.length, 1)
})

test('Should_SayWhatItCannotRead_When_ScriptIsUnknown', () => {
  assert.deepEqual(letters(tidy('李 Ana')).unknown, ['李'])
  assert.deepEqual(letters(tidy('<b>')).unknown, ['<', '>'])
})

test('Should_StopAtTheLimit_When_NameIsLong', () => assert.equal([...tidy('a'.repeat(99))].length, MAX_LENGTH))

test('Should_ReturnTheSameName_When_LinkMakesTheTrip', () => {
  for (const raw of ['Felipe', 'João', 'Maria Fernanda', "O'Brien & Ana", 'Núñez-García', 'Jr.', 'Žofia', 'A & B']) {
    const name = tidy(raw)
    for (const lang of ['en', 'pt', 'es']) {
      const url = link(name, lang)
      assert.match(url, /#1\/[A-Z0-9%-]+$/i, 'nothing a chat app would cut')
      assert.equal(read(new URL(url).hash), name)
      assert.equal(read('#' + encodeURIComponent(new URL(url).hash.slice(1))), name, 'escaped twice')
    }
  }
})

test('Should_Refuse_When_LinkIsNotOurs', () => {
  for (const h of ['', '#', '#about', '#2/ANA', '#1/', '#1/%E0%A4%A']) assert.equal(read(h), null, h)
})

test('Should_SurviveEncoding_When_SentToEachChannel', () => {
  const text = 'JOÃO & ANA #1 viveu\nhttps://x.test/#1/JO%C3%83O'
  assert.equal(new URL(channels.x(text)).searchParams.get('text'), text)
  assert.equal(new URL(channels.whatsapp(text)).searchParams.get('text'), text)
  const mail = channels.email('Vi JOÃO & ANA', text)
  assert.equal(decodeURIComponent(/body=(.*)$/.exec(mail)[1]), text.replace('\n', '\r\n'))
  assert.ok(!mail.includes('+'))
})

test('Should_SayTheSameThings_When_LanguageChanges', () => {
  const shape = o => typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)])) : [...o.matchAll(/\{\w+\}/g)].map(m => m[0]).sort()
  const en = shape(read_json('en'))
  assert.deepEqual(shape(read_json('pt')), en)
  assert.deepEqual(shape(read_json('es')), en)
})

test('Should_EndOnTheLastGeneration_When_TimeRunsOut', () => {
  for (const g of [1, 6, 20, 504, 5563, 20000]) {
    const at = pace(g), T = seconds(g)
    assert.equal(at(T), g); assert.equal(at(0), 0); assert.ok(T <= 45)
    for (let t = 0, last = 0; t < T; t += 0.1) { assert.ok(at(t) >= last - 1e-9); last = at(t) }
  }
})
