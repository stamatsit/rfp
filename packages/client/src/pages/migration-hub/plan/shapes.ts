/**
 * Gray wireframe shapes for every Coe section, used three ways: the palette thumbnails, the composer
 * canvas and the flattened PNG export. One spec, so all three always agree. Pre-design on purpose:
 * no photos, no brand colour, only where the content goes.
 *
 * Coordinates are in a box 100 wide and `h` tall.
 *   i image, h heading bar, t text line, b button, c card outline, d dot, k dark band (image behind text)
 */
import { fieldCount, type TBlock } from "../coeTemplate"

export type Prim = ["i" | "h" | "t" | "b" | "c" | "d" | "k", number, number, number, number]
export interface Shape {
  h: number
  p: Prim[]
}

const lines = (x: number, y: number, w: number, n: number, gap = 3.2, last = 0.7): Prim[] =>
  Array.from({ length: n }, (_, i) => ["t", x, y + i * gap, i === n - 1 ? w * last : w, 1.4] as Prim)

const BANNER: Shape = {
  h: 34,
  p: [["k", 0, 0, 100, 34], ["i", 52, 0, 48, 34], ["t", 6, 8, 18, 1.4], ["h", 6, 12, 38, 3.4], ["h", 6, 17, 30, 3.4], ...lines(6, 23, 36, 2), ["b", 6, 28.5, 14, 3]],
}

const SHAPES: Record<string, Shape> = {
  "degree-banner": BANNER,
  "image-banner": { h: 30, p: [["i", 0, 0, 100, 30], ["k", 0, 18, 100, 12], ["h", 6, 21, 44, 3.4], ["t", 6, 26, 26, 1.4]] },
  "pathways-banner": { h: 26, p: [["t", 6, 5, 16, 1.4], ["h", 6, 9, 50, 3.6], ...lines(6, 15, 60, 2), ["b", 6, 21, 14, 3]] },
  "background-image-randomizer": { h: 26, p: [["i", 0, 0, 100, 26], ["k", 0, 12, 100, 14], ["h", 6, 14, 46, 3.2], ["h", 6, 18.5, 34, 3.2], ["t", 6, 23, 40, 1.4], ["b", 88, 21.5, 7, 2.6]] },
  "enhanced-intro": { h: 20, p: [["h", 6, 3, 18, 3.4], ["h", 6, 9, 84, 2.2], ["h", 6, 12.5, 60, 2.2], ...lines(6, 16.5, 86, 2, 2.4)] },
  "basic-content": { h: 22, p: [["h", 6, 3, 34, 3], ...lines(6, 8.5, 86, 3), ["d", 7, 18.5, 1.2, 1.2], ["t", 10, 18.4, 40, 1.4], ["d", 7, 21, 1.2, 1.2]] },
  "two-three-column": { h: 20, p: [["h", 6, 3, 40, 3], ["h", 6, 9, 24, 2.2], ...lines(6, 13, 26, 3), ["h", 37, 9, 24, 2.2], ...lines(37, 13, 26, 3), ["h", 68, 9, 24, 2.2], ...lines(68, 13, 26, 3)] },
  "program-card-set": {
    h: 24,
    p: [["k", 0, 0, 100, 24], ["h", 6, 6, 24, 3], ...lines(6, 11, 22, 2), ...[0, 1, 2].flatMap((c) => [0, 1].map((r) => ["c", 36 + c * 20.5, 4 + r * 8.5, 19, 7] as Prim))],
  },
  "image-showcase": { h: 26, p: [["i", 6, 3, 34, 20], ["h", 46, 6, 34, 3], ...lines(46, 11, 44, 3), ["b", 46, 20, 14, 3]] },
  testimonial: { h: 22, p: [["k", 0, 0, 100, 22], ["i", 6, 3, 18, 16], ["t", 30, 5, 22, 1.4], ["h", 30, 9, 60, 2.6], ["h", 30, 13, 44, 2.6], ["t", 30, 18, 22, 1.4]] },
  timeline: {
    h: 22,
    p: [["h", 6, 3, 30, 3], ["t", 6, 10, 88, 0.6], ...[0, 1, 2, 3].flatMap((i) => [["d", 8 + i * 23, 9.3, 2, 2] as Prim, ["h", 6 + i * 23, 13, 14, 1.8] as Prim, ...lines(6 + i * 23, 16.5, 18, 2, 2.6)])],
  },
  accordion: { h: 26, p: [["h", 6, 3, 34, 3], ["t", 6, 8, 60, 1.4], ...[0, 1, 2, 3].map((i) => ["c", 6, 11.5 + i * 3.6, 88, 3] as Prim)] },
  "steps-feature": { h: 24, p: [["h", 6, 8, 22, 3], ["t", 6, 13, 18, 1.4], ...[0, 1, 2].flatMap((i) => [["h", 36, 3 + i * 7, 3, 4] as Prim, ["h", 42, 3 + i * 7, 26, 2] as Prim, ["t", 42, 6.5 + i * 7, 50, 1.4] as Prim])] },
  "vertical-video-feature": { h: 26, p: [["k", 0, 0, 100, 26], ...[0, 1, 2].map((i) => ["i", 6 + i * 17, 3, 15, 20] as Prim), ["h", 62, 8, 30, 3], ...lines(62, 13, 30, 2), ["b", 62, 19, 14, 3]] },
  "fact-feature": { h: 26, p: [["h", 6, 3, 40, 3], ["t", 6, 8, 70, 1.4], ...[0, 1, 2].flatMap((c) => [0, 1].flatMap((r) => [["d", 8 + c * 30, 12 + r * 7, 3, 3] as Prim, ["t", 13 + c * 30, 12.8 + r * 7, 18, 1.4] as Prim]))] },
  checkerboard: { h: 28, p: [["i", 6, 2, 42, 11], ["h", 54, 4, 30, 2.6], ...lines(54, 8.5, 38, 2), ["h", 6, 17, 30, 2.6], ...lines(6, 21.5, 38, 2), ["i", 52, 15, 42, 11]] },
  "image-slide-showcase": { h: 26, p: [["k", 0, 0, 100, 26], ["i", 6, 3, 56, 18], ["h", 68, 6, 26, 3], ...lines(68, 11, 26, 2), ...[0, 1, 2, 3].map((i) => ["i", 6 + i * 14.5, 22, 13, 2.6] as Prim)] },
  cards: { h: 22, p: [["h", 6, 3, 34, 3], ...[0, 1, 2, 3].flatMap((i) => [["c", 6 + i * 22.2, 9, 20.5, 11] as Prim, ["h", 8 + i * 22.2, 11, 10, 3] as Prim, ["t", 8 + i * 22.2, 16, 15, 1.4] as Prim])] },
  table: { h: 18, p: [["h", 6, 3, 24, 3], ["c", 6, 8, 88, 3], ...[0, 1, 2].map((i) => ["c", 6, 11 + i * 2.2, 88, 2.2] as Prim)] },
}

/** A section with no design yet: a dashed box the size of its fields. */
export function draftShape(fields: number): Shape {
  const n = Math.min(Math.max(fields, 1), 5)
  return { h: 10 + n * 3.4, p: [["c", 4, 2, 92, 6 + n * 3.4], ["h", 8, 4.5, 30, 2.6], ...lines(8, 9.5, 70, n)] }
}

/** A section built into one page type (not in the client's library): heading plus a line per field. */
export function fieldShape(types: string[]): Shape {
  const p: Prim[] = []
  let y = 3
  for (const t of types.slice(0, 6)) {
    if (t === "heading") {
      p.push(["h", 6, y, 40, 3])
      y += 5
    } else if (t === "image") {
      p.push(["i", 6, y, 30, 8])
      y += 10
    } else if (t === "paragraph" || t === "quote") {
      p.push(...lines(6, y, 80, 2))
      y += 7
    } else if (t === "link") {
      p.push(["b", 6, y, 14, 3])
      y += 5
    } else if (t === "list") {
      p.push(["d", 7, y + 0.2, 1.2, 1.2], ["t", 10, y, 30, 1.4], ["d", 7, y + 3.4, 1.2, 1.2], ["t", 10, y + 3.2, 26, 1.4])
      y += 7
    } else {
      p.push(["t", 6, y, 34, 1.4])
      y += 4
    }
  }
  return { h: Math.max(y + 2, 12), p }
}

export function shapeFor(blockId?: string): Shape | undefined {
  return blockId ? SHAPES[blockId] : undefined
}

/** Any library section: its designed shape, or a dashed draft box sized to its fields. */
export const blockShape = (b: TBlock): Shape => shapeFor(b.id) ?? draftShape(fieldCount(b))

// ── Flattened PNG ───────────────────────────────────────────────────────────

export interface PngSection {
  name: string
  note?: string
  shape: Shape
  draft?: boolean
  /** Coe design view: the existing Figma frame, drawn instead of the wireframe. */
  image?: HTMLImageElement
}

const COLORS = { i: "#cbd5e1", h: "#94a3b8", t: "#cbd5e1", b: "#94a3b8", c: "#cbd5e1", d: "#94a3b8", k: "#e2e8f0" }

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

/** Draw the page (header, sections with their names, footer) and return it as a PNG blob. */
export function wireframePng(title: string, subtitle: string, sections: PngSection[]): Promise<Blob | null> {
  const W = 1000
  const S = 2 // pixel ratio, for a crisp image
  const pad = 40
  const inner = W - pad * 2
  const k = inner / 100
  const label = 30
  const gap = 18
  const bodyH = (s: PngSection) => (s.image && s.image.naturalWidth ? (inner * s.image.naturalHeight) / s.image.naturalWidth : s.shape.h * k)
  const heights = sections.map((s) => label + bodyH(s))
  const head = 96
  const bar = 44
  const H = head + bar + gap + heights.reduce((n, h) => n + h + gap, 0) + bar + pad
  const canvas = document.createElement("canvas")
  canvas.width = W * S
  canvas.height = H * S
  const ctx = canvas.getContext("2d")
  if (!ctx) return Promise.resolve(null)
  ctx.scale(S, S)
  ctx.fillStyle = "#f8fafc"
  ctx.fillRect(0, 0, W, H)
  const font = (size: number, weight = 400) => `${weight} ${size}px Inter, -apple-system, "Segoe UI", Roboto, sans-serif`

  ctx.fillStyle = "#0f172a"
  ctx.font = font(22, 600)
  ctx.fillText(title, pad, 46)
  ctx.fillStyle = "#64748b"
  ctx.font = font(13)
  ctx.fillText(subtitle, pad, 70)

  let y = head
  const fixedBar = (text: string) => {
    ctx.fillStyle = "#e2e8f0"
    rr(ctx, pad, y, inner, bar, 10)
    ctx.fill()
    ctx.fillStyle = "#64748b"
    ctx.font = font(13, 500)
    ctx.fillText(text, pad + 16, y + 27)
  }
  fixedBar("Site header (site-wide)")
  y += bar + gap

  sections.forEach((s, idx) => {
    ctx.fillStyle = "#0f172a"
    ctx.font = font(13, 600)
    const name = `${idx + 1}. ${s.name}`
    ctx.fillText(name, pad, y + 16)
    if (s.note) {
      const w = ctx.measureText(name).width
      ctx.fillStyle = s.draft ? "#b45309" : "#64748b"
      ctx.font = font(12)
      ctx.fillText(s.note, pad + w + 10, y + 16)
    }
    const top = y + label
    const h = bodyH(s)
    if (s.image && s.image.naturalWidth) {
      ctx.save()
      rr(ctx, pad, top, inner, h, 10)
      ctx.clip()
      ctx.drawImage(s.image, pad, top, inner, h)
      ctx.restore()
      y += label + h + gap
      return
    }
    ctx.fillStyle = "#ffffff"
    rr(ctx, pad, top, inner, h, 10)
    ctx.fill()
    ctx.strokeStyle = s.draft ? "#f59e0b" : "#e2e8f0"
    ctx.lineWidth = 1
    if (s.draft) ctx.setLineDash([6, 4])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.save()
    rr(ctx, pad, top, inner, h, 10)
    ctx.clip()
    for (const [t, px, py, pw, ph] of s.shape.p) {
      const x = pad + px * k
      const yy = top + py * k
      const w = pw * k
      const hh = ph * k
      if (t === "c") {
        ctx.strokeStyle = COLORS.c
        ctx.lineWidth = 1.5
        rr(ctx, x, yy, w, hh, 6)
        ctx.stroke()
      } else if (t === "b") {
        ctx.strokeStyle = COLORS.b
        ctx.lineWidth = 1.5
        rr(ctx, x, yy, w, hh, hh / 2)
        ctx.stroke()
      } else if (t === "d") {
        ctx.fillStyle = COLORS.d
        ctx.beginPath()
        ctx.arc(x + w / 2, yy + hh / 2, w / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = COLORS[t]
        rr(ctx, x, yy, w, hh, t === "k" || t === "i" ? 0 : hh / 2)
        ctx.fill()
      }
    }
    ctx.restore()
    y += label + h + gap
  })

  fixedBar("Footer (site-wide)")
  return new Promise((res) => canvas.toBlob((b) => res(b), "image/png"))
}
