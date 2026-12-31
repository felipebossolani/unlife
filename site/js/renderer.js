// Paper, stain and blood. One WebGL2 context, two programs, nothing exotic.
import { SIZE, LEVELS } from './stain.js'

const SHEET_VS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`

const SHEET_FS = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D stain;
uniform sampler2D fiber;
uniform vec2 size;       // device pixels
uniform vec2 focus;      // cell under the middle of the view
uniform float zoom;      // device pixels per cell
uniform vec2 slide;      // paper offset, in fiber texels
uniform float grain;     // fiber texels per device pixel
uniform float smear;     // blur of the fibers while travelling
uniform float fading;
uniform float dry;       // 0 wet, 1 dry
uniform float strength;
uniform float ring;
uniform vec3 paper;
uniform vec3 wet;
uniform vec3 dried;
out vec4 color;

// A cubic B-spline over four bilinear taps: a soft, round blur at any mip level.
float soft(vec2 cell, float lod) {
  float n = exp2(floor(lod));
  vec2 res = vec2(${SIZE}.0) / n;
  vec2 p = (cell + ${SIZE / 2}.0) / n - 0.5;
  vec2 i = floor(p), f = p - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 u = (i - 0.5 + w1 / a) / res, v = (i + 1.5 + w3 / b) / res;
  float l = floor(lod);
  return (textureLod(stain, vec2(u.x, u.y), l).r * a.x + textureLod(stain, vec2(v.x, u.y), l).r * b.x) * a.y
       + (textureLod(stain, vec2(u.x, v.y), l).r * a.x + textureLod(stain, vec2(v.x, v.y), l).r * b.x) * b.y;
}
float blurred(vec2 cell, float lod) {
  lod = clamp(lod, 0.0, ${LEVELS - 1}.0);
  float f = fract(lod);
  float x = soft(cell, lod);
  return f < 0.001 ? x : mix(x, soft(cell, min(lod + 1.0, ${LEVELS - 1}.0)), f);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - size * 0.5;
  vec2 cell = focus + at / zoom;
  vec2 q = (at + slide) * grain / 1024.0;
  vec3 f = textureLod(fiber, q, smear).rgb;           // r fibers, g mottling, b tooth
  vec3 base = paper * (1.0 + (f.r - 0.5) * 0.085 + (f.g - 0.5) * 0.045 + (f.b - 0.5) * 0.05);

  float k = 0.0;
  float margin = ${SIZE / 2}.0 - max(abs(cell.x), abs(cell.y));
  // Most of the sheet is empty: one coarse look is enough to know it.
  if (margin > 0.0 && textureLod(stain, (cell + ${SIZE / 2}.0) / ${SIZE}.0, 5.0).r > 0.0) {
    // Blood follows the fibers: they pull the edge of the stain about.
    vec2 pull = (vec2(f.r, f.g) - 0.5) * 2.6 + (f.b - 0.5) * 0.5;
    float lod = max(0.0, -log2(zoom));
    float near = blurred(cell + pull, lod + 0.35) * fading;
    float wide = blurred(cell + pull * 1.6, lod + 2.1) * fading;
    float body = 1.0 - exp(-near * near * 4.2);   // a single death is faint, a crowd is not
    float halo = 1.0 - exp(-wide * wide * 5.0);
    // Blood dries from the outside in and leaves its darkest line at the border.
    float rim = smoothstep(0.05, 0.14, wide) * (1.0 - smoothstep(0.16, 0.36, wide)) * smoothstep(0.06, 0.24, near);
    // Only a pool has a border; a thread is too thin to grow one.
    rim *= smoothstep(0.05, 0.16, soft(cell, 4.0) * fading);
    // Pigment settles unevenly where the blood lay longest.
    float clot = max(0.0, near - wide) * 0.55;
    k = halo * 0.20 + body * 0.36 + rim * ring + clot;
    k *= strength * (0.88 + (f.r - 0.5) * 0.5) * smoothstep(0.0, 120.0, margin);
  }
  vec3 ink = mix(wet, dried, dry);
  color = vec4(base * mix(vec3(1.0), ink, clamp(k, 0.0, 0.92)), 1.0);
}`

const CELL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 body;   // x, y relative to focus; age; presence
layout(location = 1) in vec2 look;   // radius in cells; ink (1 = never alive)
uniform vec2 size;
uniform float zoom;
uniform float radius;
out vec2 p;
flat out float r;
flat out float age;
flat out float presence;
flat out float ink;
void main() {
  float true_r = look.x * radius * zoom;
  r = max(true_r, 0.62);
  float ext = r + 1.0;
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * ext;
  vec2 c = (body.xy + 0.5) * zoom + p;
  gl_Position = vec4(c / size * vec2(2.0, -2.0), 0.0, 1.0);
  age = body.z;
  ink = look.y;
  // Too small to draw at its size: keep the smallest dot and let it thin out instead.
  presence = body.w * clamp(pow(true_r / r, 0.75), 0.0, 1.0);
}`

const CELL_FS = `#version 300 es
precision highp float;
in vec2 p;
flat in float r;
flat in float age;
flat in float presence;
flat in float ink;
uniform vec3 fresh;
uniform vec3 old;
uniform vec3 dried;
uniform float dimple;
uniform float ages;
out vec4 color;
void main() {
  float d = length(p);
  float a = clamp(r - d + 0.5, 0.0, 1.0) * presence;
  if (a <= 0.0) discard;
  vec3 c = mix(fresh, old, 1.0 - exp(-age / ages));
  float t = d / r;
  float close = smoothstep(2.2, 6.0, r) * (1.0 - ink);
  // A red cell is a disc pressed in the middle: a pale centre, a full shoulder, a soft fall at the rim.
  float hollow = 1.0 - smoothstep(0.0, 0.62, t);
  float shoulder = smoothstep(0.42, 0.72, t) * (1.0 - smoothstep(0.80, 1.0, t));
  c = mix(c, c + (1.0 - c) * 0.42, hollow * dimple * close);
  c *= 1.0 - (0.10 * shoulder + 0.16 * smoothstep(0.82, 1.0, t)) * close;
  c = mix(c, dried, ink);
  color = vec4(c * a, a);
}`

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)

export const STYLE = {
  paper: hex('#f3ebda'), wet: hex('#a01c20'), dried: hex('#74190f'),
  fresh: hex('#c4141f'), old: hex('#2f0a10'),
  strength: 1.0, ring: 0.62, dimple: 0.8, radius: 0.485, ages: 42,
}

export class Renderer {
  constructor(canvas, style = STYLE) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' })
    if (!gl) throw new Error('webgl2')
    this.canvas = canvas
    this.gl = gl
    this.style = style
    this.sheet = program(gl, SHEET_VS, SHEET_FS)
    this.cell = program(gl, CELL_VS, CELL_FS)
    this.blank = gl.createVertexArray()

    this.stain = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.stain)
    gl.texStorage2D(gl.TEXTURE_2D, LEVELS, gl.R16F, SIZE, SIZE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    this.fiber = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.fiber)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, fibers())
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)

    this.bodies = gl.createVertexArray()
    this.buffer = gl.createBuffer()
    gl.bindVertexArray(this.bodies)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    for (const [i, n, at] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, at)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  upload(stain) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.stain)
    stain.flush((l, x, y, w, h) => this.#copy(stain, l, x, y, w, h))
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
  }

  /** The whole stain, for a renderer that did not follow the life. */
  uploadAll(stain) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.stain)
    for (let l = 0; l < LEVELS; l++) this.#copy(stain, l, 0, 0, SIZE >> l, SIZE >> l)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
  }

  #copy(stain, l, x, y, w, h) {
    const gl = this.gl, n = SIZE >> l
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, n)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texSubImage2D(gl.TEXTURE_2D, l, x, y, w, h, gl.RED, gl.FLOAT, stain.mips[l], y * n + x)
  }

  /**
   * @param view   { x, y, zoom, slide: [x, y], grain, smear }  zoom in device pixels per cell
   * @param bodies Float32Array of [dx, dy, age, presence, radius, ink] relative to the view centre
   */
  draw(view, bodies, count, stain, dry) {
    const gl = this.gl, s = this.style, { width, height } = this.canvas
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.useProgram(this.sheet.id)
    const u = this.sheet.at
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.stain); gl.uniform1i(u.stain, 0)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fiber); gl.uniform1i(u.fiber, 1)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform2f(u.size, width, height)
    gl.uniform2f(u.focus, view.x, view.y)
    gl.uniform1f(u.zoom, view.zoom)
    gl.uniform2f(u.slide, ...view.slide)
    gl.uniform1f(u.grain, view.grain)
    gl.uniform1f(u.smear, view.smear)
    gl.uniform1f(u.fading, stain.fading)
    gl.uniform1f(u.dry, dry)
    gl.uniform1f(u.strength, s.strength)
    gl.uniform1f(u.ring, s.ring)
    gl.uniform3fv(u.paper, s.paper); gl.uniform3fv(u.wet, s.wet); gl.uniform3fv(u.dried, s.dried)
    gl.bindVertexArray(this.blank)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (!count) return
    gl.enable(gl.BLEND)
    gl.useProgram(this.cell.id)
    const c = this.cell.at
    gl.uniform2f(c.size, width, height)
    gl.uniform1f(c.zoom, view.zoom)
    gl.uniform1f(c.radius, s.radius)
    gl.uniform1f(c.dimple, s.dimple)
    gl.uniform1f(c.ages, s.ages)
    gl.uniform3fv(c.fresh, s.fresh); gl.uniform3fv(c.old, s.old); gl.uniform3fv(c.dried, s.dried)
    gl.bindVertexArray(this.bodies)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, bodies.subarray(0, count * 6), gl.STREAM_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    gl.bindVertexArray(null)
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

function program(gl, vs, fs) {
  const id = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    gl.attachShader(id, s)
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id))
  const at = {}
  const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(id, i); at[name] = gl.getUniformLocation(id, name) }
  return { id, at }
}

let sheet
/** A seamless square of handmade paper: long pressed fibers, slow mottling, fine tooth. */
function fibers() {
  if (sheet) return sheet
  const N = 1024
  let seed = 1970
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const line = new Float32Array(N * N)
  for (let i = 0; i < 5200; i++) {
    let x = rnd() * N, y = rnd() * N, a = rnd() * Math.PI * 2, bend = (rnd() - 0.5) * 0.05
    const len = 20 + rnd() * rnd() * 150, tone = (rnd() - 0.42) * (i % 37 ? 0.55 : 1.8)
    for (let s = 0; s < len; s++) {
      x = (x + Math.cos(a) + N) % N; y = (y + Math.sin(a) + N) % N
      a += bend; if (rnd() < 0.06) bend = (rnd() - 0.5) * 0.09
      const fade = Math.sin(Math.PI * s / len), ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy
      const jx = (ix + 1) % N, jy = ((iy + 1) % N) * N, ky = iy * N
      line[ky + ix] += tone * fade * (1 - fx) * (1 - fy); line[ky + jx] += tone * fade * fx * (1 - fy)
      line[jy + ix] += tone * fade * (1 - fx) * fy; line[jy + jx] += tone * fade * fx * fy
    }
  }
  const clouds = new Float32Array(N * N)
  for (const [cells, gain] of [[4, 0.45], [9, 0.3], [23, 0.25]]) {
    const g = Float32Array.from({ length: cells * cells }, rnd)
    const e = t => t * t * (3 - 2 * t)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x * cells / N, v = y * cells / N, i = u | 0, j = v | 0, a = e(u - i), b = e(v - j), i2 = (i + 1) % cells, j2 = (j + 1) % cells
      clouds[y * N + x] += gain * ((g[j * cells + i] * (1 - a) + g[j * cells + i2] * a) * (1 - b) + (g[j2 * cells + i] * (1 - a) + g[j2 * cells + i2] * a) * b)
    }
  }
  sheet = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    sheet[i * 4] = Math.max(0, Math.min(255, 128 + line[i] * 95))
    sheet[i * 4 + 1] = clouds[i] * 255
    sheet[i * 4 + 2] = 128 + (rnd() + rnd() - 1) * 110
    sheet[i * 4 + 3] = 255
  }
  return sheet
}
