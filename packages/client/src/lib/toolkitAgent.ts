/**
 * Image Toolkit assistant: the plan the AI returns and the pure helpers around it.
 * The AI only decides WHAT to do. The editor does the work itself, so every step
 * lands as a normal edit the user can change or undo.
 */

export type AgentFormat = "webp" | "png" | "jpeg"

export interface AgentBox { x: number; y: number; w: number; h: number }

export interface AgentRect { x: number; y: number; width: number; height: number }

export interface AgentPhotoPlan {
  index: number
  /** A second entry for the same photo: the editor makes a copy for it. */
  copy: boolean
  /** null keeps the photo's size and shape. */
  size: { width: number; height: number; preset: string | null } | null
  subject: AgentBox
  /** Things to erase, as boxes on the photo the AI saw (fractions). */
  erase: Array<AgentBox & { label: string }>
  /**
   * Filled in by the editor after planning, from the real photo:
   * `base` is what the crop is cut from, `rect` the cut in base pixels, `fit`
   * the largest size the photo supports when it is too small for `size`.
   */
  base?: { src: string; width: number; height: number; fromOriginal: boolean }
  rect?: AgentRect
  fit?: { width: number; height: number } | null
  removeBackground: boolean
  border: "keep" | "none" | "thin" | "medium" | "thick"
  shadow: "keep" | "off" | "on"
  fileName: string
  altText: string
  note: string
}

export interface AgentPlan {
  reply: string
  needsAnswer: boolean
  format: AgentFormat | null
  quality: number | null
  finish: "none" | "download"
  photos: AgentPhotoPlan[]
}

export interface AgentSize { label: string; width: number; height: number }

export const AGENT_MAX_PHOTOS = 24

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0)
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")

/** The model's JSON is untrusted: keep only what the editor can act on. */
export function sanitizePlan(raw: any, photoCount: number, sizes: AgentSize[], formats: readonly AgentFormat[]): AgentPlan {
  const seen = new Map<number, string[]>()
  const photos: AgentPhotoPlan[] = []
  for (const p of Array.isArray(raw?.photos) ? raw.photos : []) {
    const index = Math.round(num(p?.index))
    if (index < 0 || index >= photoCount || photos.length >= 60) continue

    let size: AgentPhotoPlan["size"] = null
    const kind = p?.size?.kind
    if (kind === "preset") {
      const want = str(p.size.preset, 80).toLowerCase()
      const hit = sizes.find((s) => s.label.toLowerCase() === want)
      if (hit) size = { width: hit.width, height: hit.height, preset: hit.label }
    }
    if (!size && (kind === "custom" || kind === "preset")) {
      const width = Math.round(num(p.size.width))
      const height = Math.round(num(p.size.height))
      if (width >= 16 && height >= 16 && width <= 8000 && height <= 8000) size = { width, height, preset: null }
    }

    const sx = clamp(num(p?.subject?.x), 0, 1)
    const sy = clamp(num(p?.subject?.y), 0, 1)
    const sw = clamp(num(p?.subject?.w), 0, 1 - sx)
    const sh = clamp(num(p?.subject?.h), 0, 1 - sy)
    const subject = sw > 0.02 && sh > 0.02 ? { x: sx, y: sy, w: sw, h: sh } : { x: 0.25, y: 0.2, w: 0.5, h: 0.5 }

    const erase: AgentPhotoPlan["erase"] = []
    for (const e of Array.isArray(p?.erase) ? p.erase.slice(0, 4) : []) {
      const ex = clamp(num(e?.x), 0, 1), ey = clamp(num(e?.y), 0, 1)
      const ew = clamp(num(e?.w), 0, 1 - ex), eh = clamp(num(e?.h), 0, 1 - ey)
      // A box over most of the photo is a misread, not an object to remove.
      if (ew > 0.01 && eh > 0.01 && ew * eh < 0.4) erase.push({ x: ex, y: ey, w: ew, h: eh, label: str(e?.label, 40) || "object" })
    }

    // The same photo may appear more than once, for a second size. Identical repeats are dropped.
    const sizeKey = size ? `${size.width}x${size.height}` : "keep"
    const before = seen.get(index) ?? []
    if (before.includes(sizeKey)) continue
    seen.set(index, [...before, sizeKey])

    const fileName = str(p?.fileName, 80).toLowerCase().replace(/\.[a-z0-9]{2,5}$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    photos.push({
      index,
      copy: before.length > 0,
      size,
      subject,
      erase,
      removeBackground: p?.removeBackground === true,
      border: ["none", "thin", "medium", "thick"].includes(p?.border) ? p.border : "keep",
      shadow: ["off", "on"].includes(p?.shadow) ? p.shadow : "keep",
      fileName,
      altText: str(p?.altText, 200),
      note: str(p?.note, 140),
    })
  }
  photos.sort((a, b) => a.index - b.index || Number(a.copy) - Number(b.copy))
  const quality = Math.round(num(raw?.quality))
  return {
    reply: str(raw?.reply, 400).replace(/\s*[–—]\s*/g, ", "),
    needsAnswer: raw?.needsAnswer === true,
    format: formats.includes(raw?.format) ? raw.format : null,
    quality: quality >= 1 && quality <= 100 ? quality : null,
    finish: raw?.finish === "download" ? "download" : "none",
    photos,
  }
}

/**
 * The largest crop of the target shape that fits the photo, centred on the
 * subject and kept inside the frame. Pixels of the source image.
 */
export function cropRectFor(srcW: number, srcH: number, targetW: number, targetH: number, subject: AgentBox) {
  const ratio = targetW / targetH
  let width = srcW
  let height = width / ratio
  if (height > srcH) {
    height = srcH
    width = height * ratio
  }
  const cx = (subject.x + subject.w / 2) * srcW
  // Heads sit near the top of a subject box: bias up a little so a tight crop keeps them.
  const cy = (subject.y + subject.h * 0.45) * srcH
  const x = clamp(cx - width / 2, 0, srcW - width)
  const y = clamp(cy - height / 2, 0, srcH - height)
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
}

/** A small JPEG copy for the AI to look at (base64, no data URL prefix). */
export async function agentThumb(src: string, maxDim = 512): Promise<{ image: string; width: number; height: number }> {
  const el = new Image()
  await new Promise<void>((resolve, reject) => {
    el.onload = () => resolve()
    el.onerror = () => reject(new Error("Could not read a photo"))
    el.src = src
  })
  const scale = Math.min(maxDim / el.naturalWidth, maxDim / el.naturalHeight, 1)
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(el.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(el.naturalHeight * scale))
  const ctx = canvas.getContext("2d")!
  // Cutouts are transparent; JPEG would turn that black.
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(el, 0, 0, canvas.width, canvas.height)
  return { image: canvas.toDataURL("image/jpeg", 0.8).split(",")[1] ?? "", width: el.naturalWidth, height: el.naturalHeight }
}

/** The crop source's own box, mapped through an earlier crop back onto the original photo. */
export function mapBox(box: AgentBox, through: AgentRect, fullW: number, fullH: number): AgentBox {
  return {
    x: (through.x + box.x * through.width) / fullW,
    y: (through.y + box.y * through.height) / fullH,
    w: (box.w * through.width) / fullW,
    h: (box.h * through.height) / fullH,
  }
}

/** The largest size of the wanted shape that the cut can fill without stretching, or null when it is big enough. */
export function fitSize(rect: AgentRect, width: number, height: number): { width: number; height: number } | null {
  if (rect.width >= width && rect.height >= height) return null
  const w = Math.max(1, Math.min(width, Math.floor(rect.width)))
  return { width: w, height: Math.max(1, Math.round((w * height) / width)) }
}

/** One plain line per photo for the plan the user approves. */
export function describeSteps(p: AgentPhotoPlan, stretch = false): string[] {
  const steps: string[] = []
  if (p.erase.length) steps.push(`Erase ${p.erase.map((e) => e.label).join(" and ")}`)
  if (p.size) {
    const name = p.size.preset ? `${p.size.preset} (${p.size.width} x ${p.size.height})` : `${p.size.width} x ${p.size.height}`
    if (p.fit && !stretch) steps.push(`Crop to the ${p.size.preset ?? `${p.size.width} x ${p.size.height}`} shape at ${p.fit.width} x ${p.fit.height}`)
    else steps.push(`Crop to ${name}`)
  }
  if (p.removeBackground) steps.push("Remove background")
  if (p.border === "none") steps.push("Border off")
  else if (p.border !== "keep") steps.push(`${p.border[0]!.toUpperCase()}${p.border.slice(1)} border`)
  if (p.shadow === "on") steps.push("Shadow on")
  else if (p.shadow === "off") steps.push("Shadow off")
  if (p.fileName) steps.push(`Rename to ${p.fileName}`)
  if (p.altText) steps.push("Write alt text")
  if (p.copy) steps.unshift("New copy")
  return steps
}
