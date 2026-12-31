// Spleen 8x16 by Frederic Cambus (BSD-2-Clause, see THIRD-PARTY-LICENSES.md), trimmed to proportional widths.
//
// FROZEN. These shapes, the gaps below and the order of the lines decide how long every name lives.
// Any change is a new RULES version, and links carry the version they were made with.
export const RULES = 1
export const MAX_LENGTH = 24
export const ROWS = 13
export const LETTER_GAP = 2
export const LINE_GAP = 4

// Each glyph: width, then one byte per row.
const GLYPHS = {
  "A": [7, "003e6363637f63636363630000"],
  "B": [7, "007e6363637e636363637e0000"],
  "C": [7, "003f60606060606060603f0000"],
  "D": [7, "007e63636363636363637e0000"],
  "E": [7, "003f6060607c606060603f0000"],
  "F": [7, "003f6060607c60606060600000"],
  "G": [7, "003f6060606f636363633f0000"],
  "H": [7, "00636363637f63636363630000"],
  "I": [6, "003f0c0c0c0c0c0c0c0c3f0000"],
  "J": [7, "003f0c0c0c0c0c0c0c0c780000"],
  "K": [7, "00636363667c66636363630000"],
  "L": [7, "006060606060606060603f0000"],
  "M": [7, "0063777f6b6363636363630000"],
  "N": [7, "00636373736b6b676763630000"],
  "O": [7, "003e63636363636363633e0000"],
  "P": [7, "007e6363637e60606060600000"],
  "Q": [7, "003e6363636363636b6b3e0c06"],
  "R": [7, "007e6363637e63636363630000"],
  "S": [7, "003f6060603e030303037e0000"],
  "T": [8, "00ff1818181818181818180000"],
  "U": [7, "006363636363636363633f0000"],
  "V": [7, "0063636363636363361c080000"],
  "W": [7, "006363636363636b7f77630000"],
  "X": [7, "00636363361c36636363630000"],
  "Y": [7, "00636363633f030303037e0000"],
  "Z": [7, "007f0303060c183060607f0000"],
  "0": [7, "003e6363676f7b7363633e0000"],
  "1": [6, "000c1c3c2c0c0c0c0c0c3f0000"],
  "2": [7, "003e630303060c1830637f0000"],
  "3": [7, "003e6303031e030303633e0000"],
  "4": [7, "006060666666667f0606060000"],
  "5": [7, "007f6360607e030303633e0000"],
  "6": [7, "003e6360607e636363633e0000"],
  "7": [7, "007f630303060c181818180000"],
  "8": [7, "003e6363633e636363633e0000"],
  "9": [7, "003e636363633f0303633e0000"],
  "-": [6, "0000000000003f000000000000"],
  "'": [2, "03030303000000000000000000"],
  ".": [2, "00000000000000000003030000"],
  "&": [7, "001c3636361c386d66663d0000"],
}

// Letters that Unicode does not take apart into a base letter and a mark.
const PLAIN = {
  'Æ': 'AE', 'Œ': 'OE', 'Ø': 'O', 'Ł': 'L', 'Đ': 'D', 'Ð': 'D', 'Þ': 'TH', 'ẞ': 'SS', 'Ŋ': 'N', 'Ħ': 'H', 'Ŧ': 'T', 'Ə': 'E',
  '’': "'", '‘': "'", 'ʼ': "'", '`': "'", '´': "'", '‐': '-', '‑': '-', '–': '-',
}

/** A name as it is written: capitals, single spaces, marks kept. */
export function tidy(raw) {
  const s = String(raw).normalize('NFC').replace(/ı/g, 'I').replace(/ß/g, 'ẞ').toUpperCase().normalize('NFC')
  return [...s.replace(/\s+/gu, ' ').replace(/^ /, '')].slice(0, MAX_LENGTH).join('')
}

/** Split a tidy name into letters: the glyphs that live, and the marks that are only ink. */
export function letters(name) {
  const known = [], unknown = []
  for (const ch of name) {
    if (ch === ' ') { known.push({ ch, glyphs: ' ', marks: [] }); continue }
    const [base, ...marks] = [...ch.normalize('NFD')]
    const glyphs = PLAIN[ch] ?? PLAIN[base] ?? base
    if ([...glyphs].every(g => Object.hasOwn(GLYPHS, g))) known.push({ ch, glyphs, marks: marks.map(m => m.codePointAt(0)) })
    else if (/\p{M}/u.test(ch) && known.length) known[known.length - 1].marks.push(ch.codePointAt(0))
    else unknown.push(ch)
  }
  return { known, unknown }
}

/** Lay a tidy name out as cells centred on the origin. The layout never depends on the screen. */
export function layout(name) {
  const lines = [[]]
  for (const l of letters(name).known) {
    if (l.ch === ' ') { if (lines[lines.length - 1].length) lines.push([]) }
    else lines[lines.length - 1].push(l)
  }
  if (lines.length > 1 && !lines[lines.length - 1].length) lines.pop()
  const open = name.endsWith(' ') && lines[0].length > 0
  const width = line => line.reduce((w, l) => w + [...l.glyphs].reduce((a, g) => a + GLYPHS[g][0] + LETTER_GAP, 0), -LETTER_GAP)
  const height = lines.length * (ROWS + LINE_GAP) - LINE_GAP
  const cells = [], marks = []
  let cursor = { x: 0, y: -(ROWS >> 1) }
  lines.forEach((line, i) => {
    let x = -(Math.max(0, width(line)) >> 1)
    const y = i * (ROWS + LINE_GAP) - (height >> 1)
    for (const l of line) {
      const from = x
      for (const g of l.glyphs) {
        const [w, hex] = GLYPHS[g]
        for (let r = 0; r < ROWS; r++) {
          const bits = parseInt(hex.slice(r * 2, r * 2 + 2), 16)
          for (let c = 0; c < w; c++) if (bits >> (w - 1 - c) & 1) cells.push(x + c, y + r)
        }
        x += w + LETTER_GAP
      }
      for (const code of l.marks) marks.push({ code, x: (from + x - LETTER_GAP) / 2, y })
    }
    cursor = { x: line.length ? x : 0, y }
  })
  if (open) cursor = { x: 0, y: cursor.y + ROWS + LINE_GAP }
  return { cells: Int32Array.from(cells), marks, cursor, lines: lines.length }
}
