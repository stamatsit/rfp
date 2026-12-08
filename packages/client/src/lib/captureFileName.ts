/**
 * File names for sitemap captures. A page is named after its address, so a set of
 * 52 captures can be told apart without opening them, and each page's desktop and
 * mobile captures sort next to each other.
 *
 *   https://www.nmc.edu/financial-aid/payment-options/  ->  nmc.edu_financial-aid_payment-options_mobile.png
 */

/** Longest name we hand out, extension included. Well inside every file system's limit. */
export const MAX_CAPTURE_NAME = 120

export type CaptureViewport = "desktop" | "mobile"

function slug(part: string): string {
  let text = part
  try {
    text = decodeURIComponent(part)
  } catch {
    // A bad escape is left as typed.
  }
  return text
    .toLowerCase()
    .replace(/\.(html?|php|aspx?|jsp)$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function captureFileName(url: string, viewport: CaptureViewport): string {
  const ending = `_${viewport}.png`
  let host = "page"
  let parts: string[] = []
  try {
    const parsed = new URL(url)
    host = parsed.hostname.replace(/^www\./, "").toLowerCase()
    parts = parsed.pathname.split("/").map(slug).filter(Boolean)
  } catch {
    return `page${ending}`
  }
  const path = parts.length > 0 ? parts.join("_") : "home"
  const room = MAX_CAPTURE_NAME - ending.length - host.length - 1
  const trimmed = path.length > room ? path.slice(0, room).replace(/[-_]+$/, "") : path
  return `${host}_${trimmed}${ending}`
}

/**
 * Returns `name`, or `name-2`, `name-3` and so on if it is already in `taken`, and
 * records the result. Case is ignored, as Windows and macOS ignore it.
 */
export function uniqueFileName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".")
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ""
  let candidate = name
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base}-${n}${ext}`
  taken.add(candidate.toLowerCase())
  return candidate
}
