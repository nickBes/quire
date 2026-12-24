// Pure pixel / geometry functions. No DOM, no canvas: they work on RGBA byte arrays
// (ImageData-like) so they run in a worker, on the main thread, and in node tests.
import type { FilterMode, Point, Quad, Rotation } from '../../types'

export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

// ---------------------------------------------------------------------------
// Quad geometry
// ---------------------------------------------------------------------------

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Signed area (shoelace). Positive for clockwise order in image coords (y down). */
export function quadArea(q: readonly Point[]): number {
  let s = 0
  for (let i = 0; i < q.length; i++) {
    const a = q[i]
    const b = q[(i + 1) % q.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

/** Order 4 points as TL, TR, BR, BL (clockwise on screen, starting nearest the top-left). */
export function orderQuad(pts: readonly Point[]): Quad {
  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4
  // atan2 with y down: increasing angle = clockwise on screen.
  const sorted = [...pts].map((p) => ({ x: p.x, y: p.y })).sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  )
  let start = 0
  for (let i = 1; i < 4; i++) {
    if (sorted[i].x + sorted[i].y < sorted[start].x + sorted[start].y) start = i
  }
  return [sorted[start], sorted[(start + 1) % 4], sorted[(start + 2) % 4], sorted[(start + 3) % 4]]
}

export function isConvex(q: readonly Point[]): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-9) return false
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

/**
 * Sanity check for a detected document quad (in image pixels): convex, covers at least
 * `minAreaRatio` of the image, corners inside the image (small tolerance), sides not degenerate.
 */
export function isPlausibleQuad(q: Quad, width: number, height: number, minAreaRatio = 0.15, minSideRatio = 0.1): boolean {
  if (!q.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return false
  const tol = 0.02 * Math.max(width, height)
  if (q.some((p) => p.x < -tol || p.y < -tol || p.x > width + tol || p.y > height + tol)) return false
  if (!isConvex(q)) return false
  if (Math.abs(quadArea(q)) < minAreaRatio * width * height) return false
  const minSide = minSideRatio * Math.min(width, height)
  for (let i = 0; i < 4; i++) if (dist(q[i], q[(i + 1) % 4]) < minSide) return false
  return true
}

/**
 * Re-label a TL,TR,BR,BL quad so that warping it yields the page rotated clockwise by `rotation`
 * (e.g. for 90° the output's top-left is the page's bottom-left).
 */
export function rotateQuad(q: Quad, rotation: Rotation): Quad {
  const k = ((rotation / 90) | 0) % 4
  return [q[(4 - k) % 4], q[(5 - k) % 4], q[(6 - k) % 4], q[(7 - k) % 4]]
}

export function clampQuad(q: Quad, width: number, height: number): Quad {
  return q.map((p) => ({
    x: Math.min(width, Math.max(0, p.x)),
    y: Math.min(height, Math.max(0, p.y)),
  })) as Quad
}

/** Output size of the flattened page: longest opposite edges, scaled down to fit `maxLong`. */
export function warpOutputSize(q: Quad, maxLong: number): { width: number; height: number } {
  const [tl, tr, br, bl] = q
  let w = Math.max(dist(tl, tr), dist(bl, br))
  let h = Math.max(dist(tl, bl), dist(tr, br))
  const s = Math.min(1, maxLong / Math.max(w, h))
  w = Math.max(1, Math.round(w * s))
  h = Math.max(1, Math.round(h * s))
  return { width: w, height: h }
}

/** Fit (w,h) inside a `maxLong` long edge, never upscaling. */
export function fitSize(w: number, h: number, maxLong: number): { width: number; height: number } {
  const s = Math.min(1, maxLong / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) }
}

// ---------------------------------------------------------------------------
// Homography (unit square -> quad), Heckbert's closed form
// ---------------------------------------------------------------------------

/** Coefficients [a,b,c,d,e,f,g,h]: x=(a u+b v+c)/(g u+h v+1), y=(d u+e v+f)/(g u+h v+1). */
export type Homography = [number, number, number, number, number, number, number, number]

export function squareToQuad(q: Quad): Homography {
  const [p0, p1, p2, p3] = q
  const dx1 = p1.x - p2.x
  const dx2 = p3.x - p2.x
  const dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y
  const dy2 = p3.y - p2.y
  const dy3 = p0.y - p1.y + p2.y - p3.y
  if (Math.abs(dx3) < 1e-10 && Math.abs(dy3) < 1e-10) {
    return [p1.x - p0.x, p3.x - p0.x, p0.x, p1.y - p0.y, p3.y - p0.y, p0.y, 0, 0]
  }
  const det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const h = (dx1 * dy3 - dx3 * dy1) / det
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
  ]
}

export function applyHomography(H: Homography, u: number, v: number): Point {
  const [a, b, c, d, e, f, g, h] = H
  const w = g * u + h * v + 1
  return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w }
}

/**
 * Perspective-warp the region `q` of `src` into a dw x dh image (bilinear, inverse mapping).
 * Corner coordinates are continuous pixel coords (0..width), pixel centers at +0.5.
 */
const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1

export function warpPerspective(src: Pixels, q: Quad, dw: number, dh: number): Pixels {
  const [a, b, c, d, e, f, g, h] = squareToQuad(q)
  const sw = src.width
  const sh = src.height
  const s = src.data
  const out = new Uint8ClampedArray(dw * dh * 4)
  const out32 = new Uint32Array(out.buffer)
  const maxX = sw - 1
  const maxY = sh - 1
  const du = 1 / dw
  for (let y = 0; y < dh; y++) {
    const v = (y + 0.5) / dh
    // Numerators/denominator are linear in u: step them incrementally.
    let u = 0.5 * du
    let nx = a * u + b * v + c
    let ny = d * u + e * v + f
    let nw = g * u + h * v + 1
    const snx = a * du
    const sny = d * du
    const snw = g * du
    let o = y * dw
    for (let x = 0; x < dw; x++) {
      let sx = nx / nw - 0.5
      let sy = ny / nw - 0.5
      nx += snx
      ny += sny
      nw += snw
      if (sx < 0) sx = 0
      else if (sx > maxX) sx = maxX
      if (sy < 0) sy = 0
      else if (sy > maxY) sy = maxY
      const x0 = sx | 0
      const y0 = sy | 0
      // 8-bit fixed-point bilinear weights.
      const fx = ((sx - x0) * 256) | 0
      const fy = ((sy - y0) * 256) | 0
      const i00 = (y0 * sw + x0) * 4
      const i10 = x0 < maxX ? i00 + 4 : i00
      const i01 = y0 < maxY ? i00 + sw * 4 : i00
      const i11 = x0 < maxX ? i01 + 4 : i01
      const gx = 256 - fx
      const gy = 256 - fy
      const r = ((s[i00] * gx + s[i10] * fx) * gy + (s[i01] * gx + s[i11] * fx) * fy + 32768) >> 16
      const gg = ((s[i00 + 1] * gx + s[i10 + 1] * fx) * gy + (s[i01 + 1] * gx + s[i11 + 1] * fx) * fy + 32768) >> 16
      const bb = ((s[i00 + 2] * gx + s[i10 + 2] * fx) * gy + (s[i01 + 2] * gx + s[i11 + 2] * fx) * fy + 32768) >> 16
      out32[o++] = LE ? 0xff000000 | (bb << 16) | (gg << 8) | r : (r << 24) | (gg << 16) | (bb << 8) | 0xff
    }
  }
  return { data: out, width: dw, height: dh }
}

// ---------------------------------------------------------------------------
// Rotation
// ---------------------------------------------------------------------------

/** Rotate clockwise by 0/90/180/270. Returns a new buffer (or the input for 0). */
export function rotatePixels(p: Pixels, rotation: Rotation): Pixels {
  if (rotation === 0) return p
  const { width: w, height: h } = p
  const src = new Uint32Array(p.data.buffer, p.data.byteOffset, w * h)
  const outW = rotation === 180 ? w : h
  const outH = rotation === 180 ? h : w
  const outData = new Uint8ClampedArray(w * h * 4)
  const dst = new Uint32Array(outData.buffer)
  if (rotation === 180) {
    for (let i = 0, n = w * h; i < n; i++) dst[n - 1 - i] = src[i]
  } else if (rotation === 90) {
    // (x,y) -> (h-1-y, x)
    for (let y = 0; y < h; y++) {
      const row = y * w
      const dx = h - 1 - y
      for (let x = 0; x < w; x++) dst[x * outW + dx] = src[row + x]
    }
  } else {
    // 270: (x,y) -> (y, w-1-x)
    for (let y = 0; y < h; y++) {
      const row = y * w
      for (let x = 0; x < w; x++) dst[(w - 1 - x) * outW + y] = src[row + x]
    }
  }
  return { data: outData, width: outW, height: outH }
}

// ---------------------------------------------------------------------------
// Filters (in place)
// ---------------------------------------------------------------------------

/** Rec.601 luma, integer approximation. */
export function toGray(p: Pixels): Uint8Array {
  const d = p.data
  const n = p.width * p.height
  const g = new Uint8Array(n)
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29 + 128) >> 8
  return g
}

function writeGray(p: Pixels, g: ArrayLike<number>): void {
  const d = p.data
  for (let i = 0, j = 0, n = p.width * p.height; i < n; i++, j += 4) {
    const v = g[i]
    d[j] = v
    d[j + 1] = v
    d[j + 2] = v
    d[j + 3] = 255
  }
}

export function grayscale(p: Pixels): void {
  writeGray(p, toGray(p))
}

/**
 * Bradley-Roth adaptive threshold via an integral image: a pixel is black when it is more than
 * `t` darker than the mean of its `win` x `win` neighbourhood. Shadows and uneven light stay white.
 */
export function adaptiveThreshold(gray: Uint8Array, width: number, height: number, win: number, t = 0.15): Uint8Array {
  const W = width + 1
  // Max sum = 255 * w * h; fits Uint32 up to ~16.8M pixels. Use Float64 beyond that.
  const integral = width * height * 255 < 0xffffffff ? new Uint32Array(W * (height + 1)) : new Float64Array(W * (height + 1))
  for (let y = 0; y < height; y++) {
    let rowSum = 0
    const gi = y * width
    const ii = (y + 1) * W
    for (let x = 0; x < width; x++) {
      rowSum += gray[gi + x]
      integral[ii + x + 1] = integral[ii - W + x + 1] + rowSum
    }
  }
  const out = new Uint8Array(width * height)
  const r = Math.max(1, win >> 1)
  const k = 1 - t
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(height, y + r + 1)
    const r0 = y0 * W
    const r1 = y1 * W
    const gi = y * width
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(width, x + r + 1)
      const count = (x1 - x0) * (y1 - y0)
      const sum = integral[r1 + x1] - integral[r1 + x0] - integral[r0 + x1] + integral[r0 + x0]
      out[gi + x] = gray[gi + x] * count <= sum * k ? 0 : 255
    }
  }
  return out
}

export function blackAndWhite(p: Pixels): void {
  const gray = toGray(p)
  const win = Math.max(15, Math.round(Math.max(p.width, p.height) / 16)) | 1
  writeGray(p, adaptiveThreshold(gray, p.width, p.height, win, 0.15))
}

/**
 * Estimate the paper colour per region: average small cells, take a local max over a few cells
 * (paper is the brightest thing around text), then smooth. Returns a coarse grid per channel.
 */
function estimateBackground(p: Pixels) {
  const { width: w, height: h, data: d } = p
  const cell = Math.max(4, Math.ceil(Math.max(w, h) / 120))
  const gw = Math.ceil(w / cell)
  const gh = Math.ceil(h / cell)
  const n = gw * gh
  const avg = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]
  const cnt = new Float32Array(n)
  for (let y = 0; y < h; y++) {
    const gy = ((y / cell) | 0) * gw
    let j = y * w * 4
    for (let x = 0; x < w; x++, j += 4) {
      const gi = gy + ((x / cell) | 0)
      avg[0][gi] += d[j]
      avg[1][gi] += d[j + 1]
      avg[2][gi] += d[j + 2]
      cnt[gi]++
    }
  }
  for (let i = 0; i < n; i++) {
    avg[0][i] /= cnt[i]
    avg[1][i] /= cnt[i]
    avg[2][i] /= cnt[i]
  }
  // Pick, per neighbourhood, the brightest cell (by luma) and keep its colour.
  const R = 3
  const luma = new Float32Array(n)
  for (let i = 0; i < n; i++) luma[i] = 0.299 * avg[0][i] + 0.587 * avg[1][i] + 0.114 * avg[2][i]
  const bg: Float32Array<ArrayBuffer>[] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let best = -1
      let bi = 0
      for (let yy = Math.max(0, gy - R); yy <= Math.min(gh - 1, gy + R); yy++) {
        for (let xx = Math.max(0, gx - R); xx <= Math.min(gw - 1, gx + R); xx++) {
          const k = yy * gw + xx
          if (luma[k] > best) {
            best = luma[k]
            bi = k
          }
        }
      }
      const o = gy * gw + gx
      bg[0][o] = avg[0][bi]
      bg[1][o] = avg[1][bi]
      bg[2][o] = avg[2][bi]
    }
  }
  // Smooth (box blur radius R, twice) so the correction has no blocky seams.
  for (let pass = 0; pass < 2; pass++) {
    for (let c = 0; c < 3; c++) bg[c] = blurGrid(bg[c], gw, gh, R)
  }
  return { bg, gw, gh, cell }
}

function blurGrid(g: Float32Array, gw: number, gh: number, r: number): Float32Array<ArrayBuffer> {
  const tmp = new Float32Array(gw * gh)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let s = 0
      let c = 0
      for (let xx = Math.max(0, x - r); xx <= Math.min(gw - 1, x + r); xx++) {
        s += g[y * gw + xx]
        c++
      }
      tmp[y * gw + x] = s / c
    }
  }
  const out = new Float32Array(gw * gh)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let s = 0
      let c = 0
      for (let yy = Math.max(0, y - r); yy <= Math.min(gh - 1, y + r); yy++) {
        s += tmp[yy * gw + x]
        c++
      }
      out[y * gw + x] = s / c
    }
  }
  return out
}

/**
 * "Document look": flatten uneven lighting by dividing by the estimated paper colour (which also
 * white-balances it, mildly), stretch levels so ink gets dark, then a light unsharp mask.
 */
export function enhance(p: Pixels, opts: { sharpen?: boolean } = {}): void {
  const { width: w, height: h, data: d } = p
  if (w < 2 || h < 2) return
  const { bg, gw, gh, cell } = estimateBackground(p)
  const n = gw * gh

  // Global paper level: guards against dark regions (photos, the table) being "flattened" to white.
  const lumaBg = new Float32Array(n)
  for (let i = 0; i < n; i++) lumaBg[i] = 0.299 * bg[0][i] + 0.587 * bg[1][i] + 0.114 * bg[2][i]
  const sortedL = Float32Array.from(lumaBg).sort()
  const paper = Math.max(1, sortedL[Math.floor(0.9 * (n - 1))])
  const minBg = paper * 0.45
  const WB = 0.6 // fraction of per-channel white balance (rest is luminance-only correction)

  // Per-cell gains for each channel.
  const gains = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]
  for (let i = 0; i < n; i++) {
    const L = Math.max(lumaBg[i], minBg)
    const scale = L / Math.max(1, lumaBg[i]) // lift a too-dark background up to the clamp
    for (let c = 0; c < 3; c++) {
      const bc = Math.max(1, bg[c][i] * scale)
      const target = WB * bc + (1 - WB) * L
      gains[c][i] = 255 / Math.max(8, target)
    }
  }

  // Gains are bilinearly interpolated from the grid: per-column lookups precomputed once,
  // per-row values computed per row.
  const half = cell / 2
  const gx0s = new Int32Array(w)
  const gx1s = new Int32Array(w)
  const fxs = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    let gxf = (x - half) / cell
    if (gxf < 0) gxf = 0
    if (gxf > gw - 1) gxf = gw - 1
    const g0 = gxf | 0
    gx0s[x] = g0
    gx1s[x] = g0 < gw - 1 ? g0 + 1 : g0
    fxs[x] = gxf - g0
  }
  const rR = new Float32Array(gw)
  const rG = new Float32Array(gw)
  const rB = new Float32Array(gw)
  const [gR, gG, gB] = gains
  const rowGains = (y: number) => {
    let gyf = (y - half) / cell
    if (gyf < 0) gyf = 0
    if (gyf > gh - 1) gyf = gh - 1
    const o0 = (gyf | 0) * gw
    const o1 = Math.min(gh - 1, (gyf | 0) + 1) * gw
    const fy = gyf - (gyf | 0)
    for (let gx = 0; gx < gw; gx++) {
      rR[gx] = gR[o0 + gx] + (gR[o1 + gx] - gR[o0 + gx]) * fy
      rG[gx] = gG[o0 + gx] + (gG[o1 + gx] - gG[o0 + gx]) * fy
      rB[gx] = gB[o0 + gx] + (gB[o1 + gx] - gB[o0 + gx]) * fy
    }
  }

  // Pass 1 (sampled): histogram of the corrected luma, to pick the black point.
  const hist = new Uint32Array(256)
  let samples = 0
  for (let y = 0; y < h; y += 3) {
    rowGains(y)
    for (let x = 0; x < w; x += 3) {
      const j = (y * w + x) * 4
      const a0 = gx0s[x]
      const a1 = gx1s[x]
      const fx = fxs[x]
      const r = d[j] * (rR[a0] + (rR[a1] - rR[a0]) * fx)
      const g = d[j + 1] * (rG[a0] + (rG[a1] - rG[a0]) * fx)
      const b = d[j + 2] * (rB[a0] + (rB[a1] - rB[a0]) * fx)
      const L = 0.299 * r + 0.587 * g + 0.114 * b
      hist[L >= 255 ? 255 : L | 0]++
      samples++
    }
  }

  // Levels: black point at the 1st percentile (capped so pale pages don't go crazy), white point
  // slightly below 255 so near-white paper becomes pure white; a mild gamma deepens mid-tones.
  let acc = 0
  let black = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc >= samples * 0.01) {
      black = v
      break
    }
  }
  black = Math.min(black, 90)
  const white = 240
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, (v - black) / (white - black)))
    lut[v] = Math.round(255 * Math.pow(t, 1.15))
  }

  // Pass 2: gains + levels in one go.
  for (let y = 0; y < h; y++) {
    rowGains(y)
    let j = y * w * 4
    for (let x = 0; x < w; x++, j += 4) {
      const a0 = gx0s[x]
      const a1 = gx1s[x]
      const fx = fxs[x]
      const r = d[j] * (rR[a0] + (rR[a1] - rR[a0]) * fx)
      const g = d[j + 1] * (rG[a0] + (rG[a1] - rG[a0]) * fx)
      const b = d[j + 2] * (rB[a0] + (rB[a1] - rB[a0]) * fx)
      d[j] = lut[r >= 255 ? 255 : r | 0]
      d[j + 1] = lut[g >= 255 ? 255 : g | 0]
      d[j + 2] = lut[b >= 255 ? 255 : b | 0]
    }
  }

  if (opts.sharpen !== false) sharpen(p, 0.6)
}

/** Unsharp mask on luma (3x3 box), the delta added to all channels. Rolling row sums keep memory low. */
export function sharpen(p: Pixels, amount: number): void {
  const { width: w, height: h, data: d } = p
  if (w < 3 || h < 3) return
  const L = toGray(p)
  // Horizontal 3-tap sums for rows y-1, y, y+1 (edge-clamped), rotated through 3 buffers.
  const rows = [new Uint16Array(w), new Uint16Array(w), new Uint16Array(w)]
  const hsum = (y: number, out: Uint16Array) => {
    const r = y * w
    out[0] = L[r] * 2 + L[r + 1]
    for (let x = 1; x < w - 1; x++) out[x] = L[r + x - 1] + L[r + x] + L[r + x + 1]
    out[w - 1] = L[r + w - 2] + L[r + w - 1] * 2
  }
  hsum(0, rows[0])
  hsum(0, rows[1])
  hsum(1, rows[2])
  const k = amount / 9
  for (let y = 0; y < h; y++) {
    const [up, mid, dn] = rows
    const r = y * w
    let j = r * 4
    for (let x = 0; x < w; x++, j += 4) {
      const delta = amount * L[r + x] - k * (up[x] + mid[x] + dn[x])
      if (delta > -0.5 && delta < 0.5) continue
      d[j] += delta
      d[j + 1] += delta
      d[j + 2] += delta
    }
    // Shift the window down one row.
    const recycled = rows[0]
    rows[0] = rows[1]
    rows[1] = rows[2]
    rows[2] = recycled
    hsum(Math.min(h - 1, y + 2), recycled)
  }
}

/** Apply a filter in place. `small` = preview-sized input (skip sharpening). */
export function applyFilter(p: Pixels, filter: FilterMode, small = false): void {
  switch (filter) {
    case 'original':
      return
    case 'grayscale':
      return grayscale(p)
    case 'bw':
      return blackAndWhite(p)
    case 'enhance':
      return enhance(p, { sharpen: !small })
  }
}
