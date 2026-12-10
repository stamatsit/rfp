/**
 * Client side of the portal library: saving files straight to storage,
 * listing photos, client presets, and the small rules the toolkit shares
 * with them (name tidying, the saved-edits record). Used by the client portal
 * and by Stamats staff working in a client's workspace; only the fetcher differs.
 *
 * Kept free of app imports so it can be unit tested from the server package.
 */

export type LibraryFetch = (path: string, init?: RequestInit) => Promise<Response>

export interface ClientPreset { id: string; label: string; width: number; height: number; note: string | null }
export interface NamingGuide { hint: string | null; example: string | null }
/** Per-client limits set by Stamats. Missing (older server) means no limits. */
export interface ClientTools { enhance: boolean; help: boolean; altText?: boolean; formats: ("png" | "webp" | "jpeg")[] | null }
export interface ClientPresets { presets: ClientPreset[]; naming: NamingGuide | null; tools?: ClientTools }

export interface LibraryFile {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  createdAt: string
  url: string | null
}

export interface LibraryPhoto extends LibraryFile {
  mine: boolean
  /** Who saved the current version: a teammate's name, or "Stamats". */
  savedBy: string | null
  /** When the current version was saved. */
  updatedAt: string
  edited: (LibraryFile & { edits: SavedEdits | null; blockLabel: string | null }) | null
  working: LibraryFile | null
}

export type SaveRole = "original" | "export" | "working"

/** What the toolkit stores with an edited save, so reopening restores it. */
export interface SavedEdits {
  v: 1
  fileName: string
  outputWidth: number
  outputHeight: number
  format: "webp" | "png" | "jpeg"
  quality: number
  fixedSize: boolean
  cropApplied: boolean
  hasWorking: boolean
  altText: string
  blockLabel: string | null
  frame: unknown
}

export const LIBRARY_MAX_BYTES = 25 * 1024 * 1024
export const LIBRARY_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])

async function readJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export interface LibraryClient {
  list(): Promise<LibraryPhoto[]>
  presets(): Promise<ClientPresets>
  /** Upload straight to storage, then record it. Returns the new row id. */
  saveFile(blob: Blob, filename: string, opts: { role: SaveRole; sourceId?: string | null; edits?: SavedEdits | null; blockLabel?: string | null; width?: number | null; height?: number | null; clearWorking?: boolean }): Promise<string>
  downloadUrl(id: string): Promise<string>
  remove(id: string): Promise<void>
}

export function createLibraryClient(fetcher: LibraryFetch, putFile: (url: string, blob: Blob) => Promise<Response> = defaultPut): LibraryClient {
  return {
    async list() {
      return (await readJson<{ images: LibraryPhoto[] }>(await fetcher("/images"))).images
    },
    async presets() {
      return await readJson<ClientPresets>(await fetcher("/presets"))
    },
    async saveFile(blob, filename, opts) {
      const mime = (blob.type || "").toLowerCase()
      if (!LIBRARY_MIME.has(mime)) throw new Error("Only JPEG, PNG, WebP and GIF can be saved")
      if (blob.size > LIBRARY_MAX_BYTES) throw new Error(`${filename} is larger than 25 MB`)
      const json = { "Content-Type": "application/json" }
      const start = await readJson<{ key: string; signedUrl: string }>(
        await fetcher("/images/upload-url", { method: "POST", headers: json, body: JSON.stringify({ mime, size: blob.size }) }),
      )
      const put = await putFile(start.signedUrl, blob)
      if (!put.ok) throw new Error(`Upload failed (${put.status})`)
      const done = await readJson<{ image: { id: string } }>(
        await fetcher("/images/commit", {
          method: "POST",
          headers: json,
          body: JSON.stringify({
            key: start.key, filename, role: opts.role, sourceId: opts.sourceId ?? null, edits: opts.edits ?? null,
            blockLabel: opts.blockLabel ?? null, width: opts.width ?? null, height: opts.height ?? null, clearWorking: !!opts.clearWorking,
          }),
        }),
      )
      return done.image.id
    },
    async downloadUrl(id) {
      return (await readJson<{ url: string }>(await fetcher(`/images/${id}/download`))).url
    },
    async remove(id) {
      await readJson(await fetcher(`/images/${id}`, { method: "DELETE" }))
    },
  }
}

function defaultPut(url: string, blob: Blob): Promise<Response> {
  return fetch(url, { method: "PUT", headers: { "Content-Type": blob.type, "x-upsert": "false", "cache-control": "max-age=3600" }, body: blob })
}

/**
 * Tidy a typed name toward "page title + description" style:
 * lowercase words joined by hyphens. Never rejects; falls back to the input.
 */
export function tidyName(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return s || name.trim()
}

/** Distinct block labels in the library, in the order the presets list them. */
export function blockLabelsOf(photos: LibraryPhoto[], presets: ClientPreset[]): string[] {
  const used = new Set(photos.map((p) => p.edited?.blockLabel).filter((l): l is string => !!l))
  const ordered = presets.map((p) => p.label).filter((l) => used.has(l))
  const extra = [...used].filter((l) => !ordered.includes(l)).sort()
  return [...ordered, ...extra]
}

/** Read a saved-edits record defensively; anything malformed is treated as no edits. */
export function readSavedEdits(v: unknown): SavedEdits | null {
  if (!v || typeof v !== "object") return null
  const e = v as Partial<SavedEdits>
  if (e.v !== 1) return null
  const w = Number(e.outputWidth)
  const h = Number(e.outputHeight)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return null
  const format = e.format === "png" || e.format === "jpeg" ? e.format : "webp"
  const q = Number(e.quality)
  return {
    v: 1,
    fileName: typeof e.fileName === "string" && e.fileName ? e.fileName : "image",
    outputWidth: Math.round(w),
    outputHeight: Math.round(h),
    format,
    quality: Number.isFinite(q) ? Math.min(100, Math.max(1, Math.round(q))) : 80,
    fixedSize: !!e.fixedSize,
    cropApplied: !!e.cropApplied,
    hasWorking: !!e.hasWorking,
    altText: typeof e.altText === "string" ? e.altText : "",
    blockLabel: typeof e.blockLabel === "string" && e.blockLabel ? e.blockLabel : null,
    frame: e.frame ?? null,
  }
}

export type LibrarySort = "newest" | "oldest" | "name" | "block"
export const LIBRARY_SORTS: { id: LibrarySort; label: string }[] = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name A to Z" },
  { id: "block", label: "By block" },
]

/** The name people see on a card: the edited version's, else the original's. */
export function displayName(p: LibraryPhoto): string {
  return p.edited?.filename ?? p.filename
}

/**
 * Order photos for everyone the same way. "By block" follows the client's
 * preset order, unsized photos last, newest first inside each block.
 */
export function sortPhotos(photos: LibraryPhoto[], sort: LibrarySort, presets: ClientPreset[] = []): LibraryPhoto[] {
  const time = (p: LibraryPhoto) => new Date(p.updatedAt || p.createdAt).getTime() || 0
  const byNewest = (a: LibraryPhoto, b: LibraryPhoto) => time(b) - time(a)
  const list = [...photos]
  if (sort === "newest") return list.sort(byNewest)
  if (sort === "oldest") return list.sort((a, b) => time(a) - time(b))
  if (sort === "name") return list.sort((a, b) => displayName(a).localeCompare(displayName(b), undefined, { numeric: true, sensitivity: "base" }) || byNewest(a, b))
  const rank = new Map(presets.map((p, i) => [p.label, i]))
  const blockRank = (p: LibraryPhoto) => {
    const l = p.edited?.blockLabel
    if (!l) return Number.MAX_SAFE_INTEGER
    return rank.get(l) ?? presets.length
  }
  return list.sort((a, b) => blockRank(a) - blockRank(b)
    || (a.edited?.blockLabel ?? "").localeCompare(b.edited?.blockLabel ?? "")
    || byNewest(a, b))
}
