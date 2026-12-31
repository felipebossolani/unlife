// Copy site/ to dist/ and write one page per language, so every link preview speaks its reader's language.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const base = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const site = path.join(base, 'site'), dist = path.join(base, 'dist')
const HOME = 'https://felipebossolani.github.io/unlife/'
const PAGES = {
  en: { lang: 'en', locale: 'en_US', dir: '' },
  pt: { lang: 'pt-BR', locale: 'pt_BR', dir: 'pt/' },
  es: { lang: 'es', locale: 'es_ES', dir: 'es/' },
}
const escape = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

fs.rmSync(dist, { recursive: true, force: true })
fs.cpSync(site, dist, { recursive: true, filter: f => path.basename(f) !== 'index.html' })
const template = fs.readFileSync(path.join(site, 'index.html'), 'utf8')
for (const [page, { lang, locale, dir }] of Object.entries(PAGES)) {
  const words = JSON.parse(fs.readFileSync(path.join(site, 'i18n', `${page}.json`), 'utf8'))
  const values = { ...words, ...words.card, page, lang, locale, url: HOME + dir, root: dir ? '../' : './' }
  const html = template.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (typeof values[k] !== 'string') throw new Error(`${page}: ${k}`); return escape(values[k]) })
  fs.mkdirSync(path.join(dist, dir), { recursive: true })
  fs.writeFileSync(path.join(dist, dir, 'index.html'), html)
}
fs.writeFileSync(path.join(dist, '.nojekyll'), '')
