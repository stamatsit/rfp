/**
 * Pure rules for the client portal library: validation of a save, storage key
 * shape, and grouping stored rows into photos. No I/O, so it is unit tested
 * (packages/server/src/portal/__tests__). The leading underscore keeps Vercel
 * from treating this file as a function.
 */

export const LIBRARY_MAX_BYTES = 25 * 1024 * 1024
export const LIBRARY_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
export const LIBRARY_ROLES = ["original", "export", "working"] as const
export type LibraryRole = (typeof LIBRARY_ROLES)[number]

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EDITS_MAX_CHARS = 20_000

export function isUuidLike(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v)
}

export function extForMime(mime: string): string {
  return mime === "image/jpeg" ? "jpg" : mime.split("/")[1] || "bin"
}

/** Where a new object for this client goes. Random name, client folder. */
export function storageKeyFor(clientId: string, mime: string, uuid: string): string {
  return `${clientId}/${uuid}.${extForMime(mime)}`
}

/** A key the client may commit: inside its own folder, in the shape we mint. */
export function isClientKey(key: unknown, clientId: string): key is string {
  if (typeof key !== "string") return false
  const m = key.match(/^([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp|gif)$/i)
  return !!m && m[1]!.toLowerCase() === clientId.toLowerCase() && UUID.test(m[2]!)
}

export function cleanFilename(name: unknown): string {
  const raw = typeof name === "string" ? name : ""
  return raw.replace(/[^\w.() -]+/g, "_").slice(0, 160).trim() || "image"
}

export function cleanBlockLabel(v: unknown): string | null {
  if (typeof v !== "string") return null
  const s = v.trim().slice(0, 80)
  return s || null
}

export interface CommitInput {
  key: string
  filename: string
  role: LibraryRole
  sourceId: string | null
  edits: Record<string, unknown> | null
  blockLabel: string | null
  width: number | null
  height: number | null
}

function dim(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 && n <= 100_000 ? n : null
}

/** Validate a commit body. The object itself is checked against storage separately. */
export function parseCommit(body: Record<string, unknown>, clientId: string): { ok: true; value: CommitInput } | { ok: false; error: string } {
  if (!isClientKey(body.key, clientId)) return { ok: false, error: "Invalid upload key" }
  const role = (typeof body.role === "string" ? body.role : "original") as LibraryRole
  if (!LIBRARY_ROLES.includes(role)) return { ok: false, error: "Invalid role" }
  let sourceId: string | null = null
  if (role === "original") {
    if (body.sourceId != null && body.sourceId !== "") return { ok: false, error: "An original cannot have a source" }
  } else {
    if (!isUuidLike(body.sourceId)) return { ok: false, error: "An edited save needs the original it came from" }
    sourceId = body.sourceId
  }
  let edits: Record<string, unknown> | null = null
  if (body.edits != null) {
    if (typeof body.edits !== "object" || Array.isArray(body.edits)) return { ok: false, error: "Invalid edits" }
    if (JSON.stringify(body.edits).length > EDITS_MAX_CHARS) return { ok: false, error: "Edits too large" }
    edits = body.edits as Record<string, unknown>
  }
  if (role === "original" && edits) return { ok: false, error: "An original has no edits" }
  return {
    ok: true,
    value: {
      key: body.key as string,
      filename: cleanFilename(body.filename),
      role,
      sourceId,
      edits,
      blockLabel: role === "original" ? null : cleanBlockLabel(body.blockLabel),
      width: dim(body.width),
      height: dim(body.height),
    },
  }
}

export interface StoredRow {
  id: string
  storage_key: string
  filename: string
  mime_type: string
  size_bytes: number
  width: number | null
  height: number | null
  created_at: string | Date
  user_id: string | null
  role: LibraryRole
  source_id: string | null
  edits: Record<string, unknown> | null
  block_label: string | null
  staff_email: string | null
  /** Name of the portal user who saved it (joined), when a client saved it. */
  user_name?: string | null
}

export interface LibraryFile {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  createdAt: string | Date
  url: string | null
}

export interface LibraryPhoto extends LibraryFile {
  mine: boolean
  /** Who saved the current version: a client teammate's name, or "Stamats". */
  savedBy: string | null
  /** When the current version was saved (the edit, else the upload). Sort key for "newest". */
  updatedAt: string | Date
  /** The finished file from the last edited save, if any. */
  edited: (LibraryFile & { edits: Record<string, unknown> | null; blockLabel: string | null }) | null
  /** The edited pixels before sizing and framing, if they differ from the original. */
  working: LibraryFile | null
}

function whoSaved(r: StoredRow): string | null {
  if (r.staff_email) return "Stamats"
  return r.user_name?.trim() || null
}

function fileOf(r: StoredRow, url: (key: string) => string | null): LibraryFile {
  return {
    id: r.id, filename: r.filename, mimeType: r.mime_type, sizeBytes: r.size_bytes,
    width: r.width, height: r.height, createdAt: r.created_at, url: url(r.storage_key),
  }
}

/** Originals in the order given, each with its current export and working file. */
/** Rows saved before the jsonb fix hold the recipe as a JSON string; read both shapes. */
export function editsObject(v: unknown): Record<string, unknown> | null {
  let e = v
  if (typeof e === "string") {
    try { e = JSON.parse(e) } catch { return null }
  }
  return e && typeof e === "object" && !Array.isArray(e) ? (e as Record<string, unknown>) : null
}

export function groupLibrary(rows: StoredRow[], viewerUserId: string | null, url: (key: string) => string | null): LibraryPhoto[] {
  const derived = new Map<string, { export?: StoredRow; working?: StoredRow }>()
  for (const r of rows) {
    if (r.role === "original" || !r.source_id) continue
    const slot = derived.get(r.source_id) ?? {}
    slot[r.role] = r
    derived.set(r.source_id, slot)
  }
  return rows
    .filter((r) => r.role === "original")
    .map((r) => {
      const d = derived.get(r.id) ?? {}
      return {
        ...fileOf(r, url),
        mine: !!viewerUserId && r.user_id === viewerUserId,
        savedBy: whoSaved(d.export ?? r),
        updatedAt: (d.export ?? r).created_at,
        edited: d.export ? { ...fileOf(d.export, url), edits: editsObject(d.export.edits), blockLabel: d.export.block_label } : null,
        working: d.working ? fileOf(d.working, url) : null,
      }
    })
}

// ─── Per-client toolkit limits (migration 016) ─────────────
export type OutputFormat = "png" | "webp" | "jpeg"
export interface ClientTools { enhance: boolean; help: boolean; altText: boolean; formats: OutputFormat[] | null }

const FORMAT_MIME: Record<OutputFormat, string> = { png: "image/png", webp: "image/webp", jpeg: "image/jpeg" }

/** Reads a portal_client_settings row; no row means no limits. */
export function toolsOf(row: { enhance_enabled?: unknown; help_enabled?: unknown; alt_text_enabled?: unknown; formats?: unknown } | null | undefined): ClientTools {
  const formats = Array.isArray(row?.formats)
    ? (row!.formats as unknown[]).filter((f): f is OutputFormat => f === "png" || f === "webp" || f === "jpeg")
    : []
  return { enhance: row?.enhance_enabled !== false, help: row?.help_enabled !== false, altText: row?.alt_text_enabled !== false, formats: formats.length ? formats : null }
}

/** Only the finished export is held to the client's formats; originals and working files are not. */
export function exportAllowed(tools: ClientTools, role: string, mime: string): boolean {
  if (role !== "export" || !tools.formats) return true
  return tools.formats.some((f) => FORMAT_MIME[f] === mime)
}
