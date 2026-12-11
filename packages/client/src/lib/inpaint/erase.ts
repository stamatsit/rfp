/**
 * Erase pipeline
 *
 * The model fills a 512x512 square. Photos are far bigger, so each painted area gets its
 * own square crop with room around it for context, is filled at 512, scaled back up and
 * blended in only where the person painted. Everything outside the paint keeps its
 * original pixels, at full resolution.
 */

const SIZE = 512

export type InferFn = (image: Float32Array, mask: Float32Array) => Promise<Uint8Array>

interface Box { x0: number; y0: number; x1: number; y1: number }

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

function ctxOf(c: HTMLCanvasElement, readback = false): CanvasRenderingContext2D {
  const ctx = c.getContext("2d", readback ? { willReadFrequently: true } : undefined)
  if (!ctx) throw new Error("Canvas is not available")
  return ctx
}

const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0)

function near(a: Box, b: Box): boolean {
  const grow = (r: Box) => {
    const g = Math.max(r.x1 - r.x0, r.y1 - r.y0) * 0.35 + 16
    return { x0: r.x0 - g, y0: r.y0 - g, x1: r.x1 + g, y1: r.y1 + g }
  }
  const p = grow(a), q = grow(b)
  return p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1
}

const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
})

/** Separate painted areas, so two marks far apart are each filled at their own scale. */
export function findRegions(mask: HTMLCanvasElement, maxRegions = 6): Box[] {
  const W = mask.width, H = mask.height
  const k = Math.min(1, 256 / Math.max(W, H))
  const sw = Math.max(1, Math.round(W * k)), sh = Math.max(1, Math.round(H * k))
  const small = canvasOf(sw, sh)
  const sctx = ctxOf(small, true)
  sctx.drawImage(mask, 0, 0, sw, sh)
  const px = sctx.getImageData(0, 0, sw, sh).data
  const on = new Uint8Array(sw * sh)
  for (let i = 0; i < sw * sh; i++) on[i] = px[i * 4]! > 12 ? 1 : 0

  let boxes: Box[] = []
  const stack: number[] = []
  for (let start = 0; start < sw * sh; start++) {
    if (on[start] !== 1) continue
    let x0 = sw, y0 = sh, x1 = -1, y1 = -1
    on[start] = 2
    stack.push(start)
    while (stack.length) {
      const i = stack.pop()!
      const x = i % sw, y = (i - x) / sw
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= sw || ny >= sh) continue
          const j = ny * sw + nx
          if (on[j] === 1) { on[j] = 2; stack.push(j) }
        }
      }
    }
    boxes.push({
      x0: Math.max(0, Math.floor((x0 - 1) / k)), y0: Math.max(0, Math.floor((y0 - 1) / k)),
      x1: Math.min(W, Math.ceil((x1 + 2) / k)), y1: Math.min(H, Math.ceil((y1 + 2) / k)),
    })
  }

  // Marks that sit close together belong in one fill.
  for (let merged = true; merged;) {
    merged = false
    outer: for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (near(boxes[i]!, boxes[j]!)) {
          boxes[i] = union(boxes[i]!, boxes[j]!)
          boxes.splice(j, 1)
          merged = true
          break outer
        }
      }
    }
  }
  boxes.sort((a, b) => area(b) - area(a))
  if (boxes.length > maxRegions) {
    const rest = boxes.slice(maxRegions - 1).reduce(union)
    boxes = [...boxes.slice(0, maxRegions - 1), rest]
  }
  return boxes
}

/** Grow a 0/1 mask by r pixels. */
function dilate(src: Uint8Array, r: number): Uint8Array {
  const tmp = new Uint8Array(SIZE * SIZE), out = new Uint8Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++) {
    const row = y * SIZE
    let run = -1 // last x where src was set
    for (let x = 0; x < SIZE; x++) { if (src[row + x]) run = x; if (run >= 0 && x - run <= r) tmp[row + x] = 1 }
    run = -1
    for (let x = SIZE - 1; x >= 0; x--) { if (src[row + x]) run = x; if (run >= 0 && run - x <= r) tmp[row + x] = 1 }
  }
  for (let x = 0; x < SIZE; x++) {
    let run = -1
    for (let y = 0; y < SIZE; y++) { if (tmp[y * SIZE + x]) run = y; if (run >= 0 && y - run <= r) out[y * SIZE + x] = 1 }
    run = -1
    for (let y = SIZE - 1; y >= 0; y--) { if (tmp[y * SIZE + x]) run = y; if (run >= 0 && run - y <= r) out[y * SIZE + x] = 1 }
  }
  return out
}

/** One box blur pass in each direction. */
function blur(src: Float32Array, r: number): Float32Array {
  const tmp = new Float32Array(SIZE * SIZE), out = new Float32Array(SIZE * SIZE)
  const span = 2 * r + 1
  for (let y = 0; y < SIZE; y++) {
    const row = y * SIZE
    let sum = 0
    for (let x = -r; x <= r; x++) sum += src[row + Math.min(SIZE - 1, Math.max(0, x))]!
    for (let x = 0; x < SIZE; x++) {
      tmp[row + x] = sum / span
      sum += src[row + Math.min(SIZE - 1, x + r + 1)]! - src[row + Math.max(0, x - r)]!
    }
  }
  for (let x = 0; x < SIZE; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(SIZE - 1, Math.max(0, y)) * SIZE + x]!
    for (let y = 0; y < SIZE; y++) {
      out[y * SIZE + x] = sum / span
      sum += tmp[Math.min(SIZE - 1, y + r + 1) * SIZE + x]! - tmp[Math.max(0, y - r) * SIZE + x]!
    }
  }
  return out
}

/**
 * A fill scaled up from 512 is smoother than the photo around it, which shows as a soft
 * patch. Measure the fine grain of the untouched pixels and add the missing amount to the fill.
 */
function matchGrain(patch: HTMLCanvasElement, work: HTMLCanvasElement, cx: number, cy: number): void {
  const w = patch.width, h = patch.height
  const pctx = ctxOf(patch, true)
  const pd = pctx.getImageData(0, 0, w, h)
  const p = pd.data
  const src = ctxOf(work, true).getImageData(cx, cy, w, h).data
  const lum = (d: Uint8ClampedArray, i: number) => d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114
  // Grain = how far a pixel sits from the average of its right and lower neighbours.
  let sSum = 0, sN = 0, fSum = 0, fN = 0
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 400000)))
  for (let y = 0; y < h - 1; y += step) {
    for (let x = 0; x < w - 1; x += step) {
      const i = (y * w + x) * 4, r = i + 4, b = i + w * 4
      const a = p[i + 3]!
      if (a === 0 && p[r + 3] === 0 && p[b + 3] === 0) {
        const d = lum(src, i) - (lum(src, r) + lum(src, b)) / 2
        sSum += d * d; sN++
      } else if (a === 255 && p[r + 3] === 255 && p[b + 3] === 255) {
        const d = lum(p, i) - (lum(p, r) + lum(p, b)) / 2
        fSum += d * d; fN++
      }
    }
  }
  if (sN < 500 || fN < 200) return
  // Edges and texture count as "grain" in this measure, so only make up part of the gap and cap it.
  const missing = Math.sqrt(Math.max(0, sSum / sN - fSum / fN))
  const sigma = Math.min(9, missing * 0.55)
  if (sigma < 0.8) return
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3]!
    if (a === 0) continue
    // Sum of three uniforms: close enough to a bell curve, and cheap.
    const g = (Math.random() + Math.random() + Math.random() - 1.5) * 2 * sigma
    p[i] = p[i]! + g
    p[i + 1] = p[i + 1]! + g
    p[i + 2] = p[i + 2]! + g
  }
  pctx.putImageData(pd, 0, 0)
}

async function fillRegion(work: HTMLCanvasElement, mask: HTMLCanvasElement, box: Box, infer: InferFn): Promise<void> {
  const W = work.width, H = work.height
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0
  const longest = Math.max(bw, bh, 1)

  // The crop: the painted area plus surroundings for the model to read.
  const side = Math.max(SIZE, Math.round(longest * 2.4))
  let cw = Math.min(side, W), ch = Math.min(side, H)
  if (cw !== ch) {
    // Square crops scale without distortion. Use one when it still leaves room around the paint.
    const s = Math.min(cw, ch)
    if (s >= longest * 1.35) { cw = s; ch = s }
  }
  const cx = Math.max(0, Math.min(W - cw, Math.round((box.x0 + box.x1) / 2 - cw / 2)))
  const cy = Math.max(0, Math.min(H - ch, Math.round((box.y0 + box.y1) / 2 - ch / 2)))

  const img = canvasOf(SIZE, SIZE)
  const ictx = ctxOf(img, true)
  ictx.imageSmoothingQuality = "high"
  ictx.drawImage(work, cx, cy, cw, ch, 0, 0, SIZE, SIZE)
  const ipx = ictx.getImageData(0, 0, SIZE, SIZE).data

  const m = canvasOf(SIZE, SIZE)
  const mctx = ctxOf(m, true)
  mctx.drawImage(mask, cx, cy, cw, ch, 0, 0, SIZE, SIZE)
  const mpx = mctx.getImageData(0, 0, SIZE, SIZE).data

  const n = SIZE * SIZE
  const painted = new Uint8Array(n)
  for (let i = 0; i < n; i++) painted[i] = mpx[i * 4]! > 24 ? 1 : 0

  // Reach a little past the paint: edges, halos and soft shadows sit just outside a brush stroke.
  const scale = SIZE / Math.max(cw, ch)
  const reach = Math.max(3, Math.round(Math.min(26, Math.max(6, longest * 0.035)) * scale))
  const hole = dilate(painted, reach)

  const image = new Float32Array(3 * n), holeF = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    image[i] = ipx[i * 4]! / 255
    image[i + n] = ipx[i * 4 + 1]! / 255
    image[i + 2 * n] = ipx[i * 4 + 2]! / 255
    holeF[i] = hole[i]!
  }
  // The blend fades out across the extra reach, so it is solid over the paint itself.
  const soft = Math.max(1, Math.round(reach / 2))
  const alpha = blur(blur(holeF, soft), soft)

  const out = await infer(image, holeF.slice())

  const fill = canvasOf(SIZE, SIZE)
  const fctx = ctxOf(fill)
  const fpx = fctx.createImageData(SIZE, SIZE)
  for (let i = 0; i < n; i++) {
    fpx.data[i * 4] = out[i]!
    fpx.data[i * 4 + 1] = out[i + n]!
    fpx.data[i * 4 + 2] = out[i + 2 * n]!
    fpx.data[i * 4 + 3] = Math.round(alpha[i]! * 255)
  }
  // Colour and alpha are scaled separately: scaling a see-through image darkens its edges.
  const solid = canvasOf(SIZE, SIZE)
  const sctx = ctxOf(solid)
  const spx = sctx.createImageData(SIZE, SIZE)
  for (let i = 0; i < n; i++) {
    spx.data[i * 4] = fpx.data[i * 4]!
    spx.data[i * 4 + 1] = fpx.data[i * 4 + 1]!
    spx.data[i * 4 + 2] = fpx.data[i * 4 + 2]!
    spx.data[i * 4 + 3] = 255
    fpx.data[i * 4] = 0
    fpx.data[i * 4 + 1] = 0
    fpx.data[i * 4 + 2] = 0
  }
  sctx.putImageData(spx, 0, 0)
  fctx.putImageData(fpx, 0, 0)

  const patch = canvasOf(cw, ch)
  const pctx = ctxOf(patch)
  pctx.imageSmoothingQuality = "high"
  pctx.drawImage(solid, 0, 0, cw, ch)
  pctx.globalCompositeOperation = "destination-in"
  pctx.drawImage(fill, 0, 0, cw, ch)
  if (cw > SIZE * 1.25 || ch > SIZE * 1.25) matchGrain(patch, work, cx, cy)
  ctxOf(work).drawImage(patch, cx, cy)
}

/**
 * Fill every painted area of `mask` (white = erase) in a copy of `source`.
 * Returns null when nothing is painted.
 */
export async function eraseRegions(
  source: HTMLCanvasElement,
  mask: HTMLCanvasElement,
  infer: InferFn,
  onStep?: (done: number, total: number) => void
): Promise<HTMLCanvasElement | null> {
  let sized = mask
  if (mask.width !== source.width || mask.height !== source.height) {
    sized = canvasOf(source.width, source.height)
    ctxOf(sized).drawImage(mask, 0, 0, source.width, source.height)
  }
  const regions = findRegions(sized)
  if (!regions.length) return null
  const work = canvasOf(source.width, source.height)
  ctxOf(work).drawImage(source, 0, 0)
  for (let i = 0; i < regions.length; i++) {
    onStep?.(i, regions.length)
    await fillRegion(work, sized, regions[i]!, infer)
  }
  onStep?.(regions.length, regions.length)
  return work
}
