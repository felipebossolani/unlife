// The print: the fossil, the name and the number, on one sheet to keep or to send.
import { Renderer } from './renderer.js'

const X = 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'
const INK = '#2a1a16'
const SERIF = '"Newsreader Display", Georgia, serif', TEXT = '"Newsreader", Georgia, serif'

export function sheet(w, h) { return Object.assign(document.createElement('canvas'), { width: w, height: h }) }

/** Paint a life as it stands. `frame` is the box it must fit and the point it hangs from. */
export function paint(life, bounds, w, h, frame, style) {
  const canvas = sheet(w, h), r = new Renderer(canvas, style)
  const bw = bounds.x1 - bounds.x0, bh = bounds.y1 - bounds.y0
  const zoom = Math.min(frame.w / bw, frame.h / bh, frame.max ?? 15)
  const view = {
    x: (bounds.x0 + bounds.x1) / 2 - (frame.x - w / 2) / zoom, y: (bounds.y0 + bounds.y1) / 2 - (frame.y - h / 2) / zoom,
    zoom, slide: [0, 0], grain: 1, smear: 0,
  }
  r.uploadAll(life.stain)
  r.draw(view, life.array, life.collect(view, w, h), life.stain, 1)
  const out = sheet(w, h)
  out.getContext('2d').drawImage(canvas, 0, 0)
  r.dispose()
  return out
}

export function fit(c, text, font, size, width) {
  c.font = font(size)
  const w = c.measureText(text).width
  const s = w > width ? size * width / w : size
  c.font = font(s)
  return s
}

export async function print(life, bounds, name, line) {
  await Promise.all([document.fonts.load(`500 90px ${SERIF}`, name), document.fonts.load(`400 40px ${TEXT}`, line)])
  const w = 1080, h = 1350, m = 84
  const out = paint(life, bounds, w, h, { x: w / 2, y: 520, w: 720, h: 640 })
  const c = out.getContext('2d')
  c.fillStyle = INK
  c.textBaseline = 'alphabetic'
  const size = fit(c, name, s => `500 ${s}px ${SERIF}`, 132, w - m * 2)
  c.fillText(name, m - size * 0.03, 1130)
  fit(c, line, s => `400 ${s}px ${TEXT}`, 54, w - m * 2)
  c.fillText(line, m, 1200)
  c.globalAlpha = 0.78
  c.save(); c.translate(m, 1262); c.scale(1.02, 1.02); c.fill(new Path2D(X)); c.restore()
  c.font = `400 27px ${TEXT}`
  c.fillText('@felipebossolani', m + 36, 1283)
  c.textAlign = 'right'
  c.fillText('felipebossolani.github.io/unlife', w - m, 1283)
  return out
}

export const toFile = (canvas, name) => new Promise((ok, no) => canvas.toBlob(b => b ? ok(new File([b], name, { type: 'image/png' })) : no(new Error('blob')), 'image/png'))
