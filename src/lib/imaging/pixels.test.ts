import { describe, expect, it } from 'vitest'
import type { Quad } from '../../types'
import {
  adaptiveThreshold,
  applyHomography,
  enhance,
  isConvex,
  isPlausibleQuad,
  orderQuad,
  rotatePixels,
  rotateQuad,
  sharpen,
  squareToQuad,
  toGray,
  warpOutputSize,
  warpPerspective,
  type Pixels,
} from './pixels'

function solid(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = f(x, y)
      const i = (y * w + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  return { data, width: w, height: h }
}

const px = (p: Pixels, x: number, y: number) => Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4))

describe('quad geometry', () => {
  const q: Quad = [
    { x: 10, y: 20 },
    { x: 200, y: 10 },
    { x: 220, y: 300 },
    { x: 5, y: 280 },
  ]

  it('orders shuffled points TL, TR, BR, BL', () => {
    expect(orderQuad([q[2], q[0], q[3], q[1]])).toEqual(q)
    expect(orderQuad([q[3], q[2], q[1], q[0]])).toEqual(q)
  })

  it('orders a 45° rotated square deterministically', () => {
    const d = orderQuad([
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 },
    ])
    expect(isConvex(d)).toBe(true)
    expect(d[0].x + d[0].y).toBeLessThanOrEqual(Math.min(...d.map((p) => p.x + p.y)))
  })

  it('detects non-convex / tiny quads', () => {
    expect(isConvex(q)).toBe(true)
    const bowtie: Quad = [q[0], q[2], q[1], q[3]]
    expect(isConvex(bowtie)).toBe(false)
    expect(isPlausibleQuad(q, 230, 310)).toBe(true)
    expect(isPlausibleQuad(bowtie, 230, 310)).toBe(false)
    const tiny: Quad = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 30 },
      { x: 0, y: 30 },
    ]
    expect(isPlausibleQuad(tiny, 230, 310)).toBe(false)
  })

  it('computes output size from edge lengths with a cap', () => {
    expect(warpOutputSize(q, 10000)).toEqual({ width: Math.round(Math.hypot(215, 20)), height: Math.round(Math.hypot(20, 290)) })
    const s = warpOutputSize(q, 100)
    expect(Math.max(s.width, s.height)).toBe(100)
  })
})

describe('homography', () => {
  it('maps unit square corners onto the quad', () => {
    const q: Quad = [
      { x: 12, y: 7 },
      { x: 410, y: 33 },
      { x: 380, y: 520 },
      { x: 40, y: 470 },
    ]
    const H = squareToQuad(q)
    const uv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
    uv.forEach(([u, v], i) => {
      const p = applyHomography(H, u, v)
      expect(p.x).toBeCloseTo(q[i].x, 6)
      expect(p.y).toBeCloseTo(q[i].y, 6)
    })
  })

  it('handles the affine (parallelogram) case', () => {
    const H = squareToQuad([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 15, y: 10 },
      { x: 5, y: 10 },
    ])
    const p = applyHomography(H, 0.5, 0.5)
    expect(p.x).toBeCloseTo(7.5)
    expect(p.y).toBeCloseTo(5)
  })

  it('warps an axis-aligned crop exactly', () => {
    const src = solid(40, 30, (x, y) => [x * 6, y * 8, 100])
    const out = warpPerspective(
      src,
      [
        { x: 10, y: 5 },
        { x: 30, y: 5 },
        { x: 30, y: 25 },
        { x: 10, y: 25 },
      ],
      20,
      20,
    )
    expect(px(out, 0, 0)).toEqual(px(src, 10, 5))
    expect(px(out, 19, 19)).toEqual(px(src, 29, 24))
    expect(px(out, 7, 3)).toEqual(px(src, 17, 8))
  })

  it('un-warps a perspective-distorted checkerboard', () => {
    // Render a 4x4 checker through a known homography, then warp it back.
    const W = 300
    const q: Quad = [
      { x: 40, y: 30 },
      { x: 260, y: 60 },
      { x: 240, y: 270 },
      { x: 20, y: 240 },
    ]
    const H = squareToQuad(q)
    // Build source by forward-sampling a dense grid of (u,v).
    const src = solid(W, W, () => [0, 0, 0])
    for (let i = 0; i < 1200; i++)
      for (let j = 0; j < 1200; j++) {
        const u = i / 1200
        const v = j / 1200
        const p = applyHomography(H, u, v)
        const c = ((u * 4) | 0) % 2 === ((v * 4) | 0) % 2 ? 255 : 0
        const k = ((p.y | 0) * W + (p.x | 0)) * 4
        src.data[k] = src.data[k + 1] = src.data[k + 2] = c
      }
    const out = warpPerspective(src, q, 200, 200)
    let wrong = 0
    for (let y = 5; y < 200; y += 10)
      for (let x = 5; x < 200; x += 10) {
        const expected = ((x / 50) | 0) % 2 === ((y / 50) | 0) % 2 ? 255 : 0
        if (Math.abs(out.data[(y * 200 + x) * 4] - expected) > 64) wrong++
      }
    expect(wrong).toBe(0)
  })
})

describe('rotation', () => {
  const p = solid(3, 2, (x, y) => [x * 10 + y, 0, 0])
  const at = (q: Pixels, x: number, y: number) => q.data[(y * q.width + x) * 4]

  it('rotates 90° clockwise', () => {
    const r = rotatePixels(p, 90)
    expect([r.width, r.height]).toEqual([2, 3])
    // Top-left of the result is the old bottom-left.
    expect(at(r, 0, 0)).toBe(at(p, 0, 1))
    expect(at(r, 1, 0)).toBe(at(p, 0, 0))
    expect(at(r, 1, 2)).toBe(at(p, 2, 0))
  })

  it('rotates 180° and 270°', () => {
    const r = rotatePixels(p, 180)
    expect(at(r, 0, 0)).toBe(at(p, 2, 1))
    const r3 = rotatePixels(p, 270)
    expect([r3.width, r3.height]).toEqual([2, 3])
    expect(at(r3, 0, 0)).toBe(at(p, 2, 0))
    expect(at(r3, 1, 2)).toBe(at(p, 0, 1))
  })

  it('four 90° turns are the identity', () => {
    let r = p
    for (let i = 0; i < 4; i++) r = rotatePixels(r, 90)
    expect(Array.from(r.data)).toEqual(Array.from(p.data))
  })
})

describe('adaptive threshold', () => {
  // A page with a strong illumination gradient (bright left, deep shadow right) and dark "text" bars.
  const W = 400
  const H = 200
  const light = (x: number) => 230 - (x / W) * 170 // 230 -> 60
  const isInk = (x: number, y: number) => y % 40 >= 15 && y % 40 < 22 && x % 50 < 35
  const page = solid(W, H, (x, y) => {
    const v = isInk(x, y) ? light(x) * 0.35 : light(x)
    return [v, v, v]
  })

  it('keeps shadowed paper white and ink black (unlike a global cutoff)', () => {
    const g = toGray(page)
    const bw = adaptiveThreshold(g, W, H, 41, 0.15)
    let paperBlack = 0
    let inkWhite = 0
    let paper = 0
    let ink = 0
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = bw[y * W + x]
        if (isInk(x, y)) {
          ink++
          if (v) inkWhite++
        } else {
          paper++
          if (!v) paperBlack++
        }
      }
    expect(paperBlack / paper).toBeLessThan(0.03)
    expect(inkWhite / ink).toBeLessThan(0.1)
    // Sanity: a global 128 cutoff blackens the shadowed half.
    let globalBlack = 0
    for (let i = 0; i < g.length; i++) if (g[i] < 128 && !isInk(i % W, (i / W) | 0)) globalBlack++
    expect(globalBlack / paper).toBeGreaterThan(0.3)
  })
})

describe('enhance', () => {
  it('flattens a shadow and whitens yellowish paper while keeping ink dark', () => {
    const W = 300
    const H = 300
    const isInk = (x: number, y: number) => y % 30 >= 10 && y % 30 < 14 && x % 40 < 28
    const p = solid(W, H, (x, y) => {
      const l = 0.95 - 0.5 * (x / W) // shadow to the right
      const paper: [number, number, number] = [235 * l, 220 * l, 180 * l] // warm paper
      return isInk(x, y) ? (paper.map((c) => c * 0.25) as [number, number, number]) : paper
    })
    enhance(p)
    const at = (x: number, y: number) => px(p, x, y)
    const left = at(20, 5)
    const right = at(280, 5)
    // Paper on both sides ends up near-white and similar.
    expect(Math.min(...left.slice(0, 3))).toBeGreaterThan(215)
    expect(Math.min(...right.slice(0, 3))).toBeGreaterThan(200)
    // Mild white balance: blue lifted towards red.
    expect(left[0] - left[2]).toBeLessThan(30)
    // Ink stays dark.
    expect(Math.max(...at(10, 12).slice(0, 3))).toBeLessThan(110)
    expect(Math.max(...at(250, 12).slice(0, 3))).toBeLessThan(110)
  })
})

describe('rotation folded into the warp', () => {
  it('warping a rotated quad equals rotating the warped page', () => {
    const src = solid(60, 40, (x, y) => [x * 4, y * 6, (x * y) % 256])
    const q: Quad = [
      { x: 5, y: 3 },
      { x: 50, y: 6 },
      { x: 55, y: 37 },
      { x: 2, y: 35 },
    ]
    const base = warpPerspective(src, q, 30, 20)
    for (const rot of [90, 180, 270] as const) {
      const dims = rot === 180 ? [30, 20] : [20, 30]
      const direct = warpPerspective(src, rotateQuad(q, rot), dims[0], dims[1])
      expect(Array.from(direct.data)).toEqual(Array.from(rotatePixels(base, rot).data))
    }
    expect(rotateQuad(q, 0)).toEqual(q)
  })
})

describe('sharpen', () => {
  it('leaves flat areas alone and increases edge contrast', () => {
    const p = solid(20, 10, (x) => (x < 10 ? [80, 80, 80] : [180, 180, 180]))
    sharpen(p, 0.6)
    expect(px(p, 2, 5)[0]).toBe(80)
    expect(px(p, 17, 5)[0]).toBe(180)
    expect(px(p, 9, 5)[0]).toBeLessThan(80)
    expect(px(p, 10, 5)[0]).toBeGreaterThan(180)
  })
})
