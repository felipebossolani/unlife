// Links and messages. The name travels after the #, so it never reaches a server.
import { RULES, tidy } from './font.js'

export const HOME = 'https://felipebossolani.github.io/unlife/'
export const PATHS = { en: '', pt: 'pt/', es: 'es/' }

// Chat apps cut links at trailing punctuation, so everything but letters, digits and hyphens is escaped.
const escape = s => encodeURIComponent(s).replace(/[!'()*._~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())

export const link = (name, lang, home = HOME) => `${home}${PATHS[lang]}#${RULES}/${escape(name)}`

/** Read a shared link. Some apps escape the fragment twice; some leave a stray mark behind. */
export function read(hash) {
  const m = /^#(\d+)(?:\/|%2F)(.+)$/i.exec(hash)
  if (!m || Number(m[1]) !== RULES) return null
  let s = m[2]
  for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(s); i++) { try { s = decodeURIComponent(s) } catch { return null } }
  return tidy(s).trim() || null
}

export const channels = {
  x: text => `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
  whatsapp: text => `https://wa.me/?text=${encodeURIComponent(text)}`,
  email: (subject, body) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`,
}
