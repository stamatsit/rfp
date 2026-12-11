import type { VercelRequest, VercelResponse } from "@vercel/node"
import crypto from "crypto"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import { createClient } from "@supabase/supabase-js"
import { pgTable, text, timestamp, uuid, integer, boolean, primaryKey } from "drizzle-orm/pg-core"
import { eq, ilike, or, desc, asc, sql, and, isNull } from "drizzle-orm"
import OpenAI from "openai"
import bcrypt from "bcryptjs"
import { createRequire } from "module"

// Heavy modules loaded lazily to reduce cold-start time
let _clientSuccessData: any = null
async function getClientSuccessData() {
  if (!_clientSuccessData) {
    const mod = await import("../packages/server/src/data/clientSuccessData.js")
    _clientSuccessData = mod.clientSuccessData
  }
  return _clientSuccessData
}

let _mammoth: any = null
async function getMammoth(): Promise<typeof import("mammoth")> {
  if (!_mammoth) {
    const mod: any = await import("mammoth")
    _mammoth = mod.default ?? mod
  }
  return _mammoth
}

let _xlsx: any = null
async function getXlsx(): Promise<typeof import("xlsx")> {
  if (!_xlsx) {
    const mod: any = await import("xlsx")
    _xlsx = mod.default ?? mod
  }
  return _xlsx
}

// ─── Webinars + Client Portfolio helpers ────────────────────────
// Inline duplicates of packages/server/src/lib/clientLookup + webinarCategorize + webinarXlsxParser
// (api/index.ts is a separate serverless function; cannot import the Express package directly)

const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/

function extractDomain(email: string): string | null {
  if (!email) return null
  const at = email.indexOf("@")
  if (at < 0 || at === email.length - 1) return null
  const d = email.slice(at + 1).toLowerCase().trim()
  return DOMAIN_RE.test(d) ? d : null
}

type WebinarCategory = "do-not-contact" | "client" | "employee" | "non-client"

// Categorize an email using the live DB. Returns category + (optional) matched client_id.
async function categorizeEmail(qc: any, email: string): Promise<{ category: WebinarCategory; clientId: string | null }> {
  const domain = extractDomain(email)
  if (!domain) return { category: "non-client", clientId: null }
  // DNC wins
  const dncRows = await qc`SELECT id FROM do_not_contact WHERE domain = ${domain} LIMIT 1`
  if (dncRows.length > 0) return { category: "do-not-contact", clientId: null }
  // Active client by email_domains[]
  // jsonb_exists(array, str) checks the array contains the string element.
  // NOT `@> ${JSON.stringify([domain])}::jsonb`: postgres.js JSON-encodes the
  // already-JSON string under the ::jsonb cast, double-encoding it to a scalar
  // ("[\"x\"]") that an array never contains, so every match silently fails.
  const clientRows = await qc`
    SELECT id FROM clients
    WHERE status = 'active' AND jsonb_exists(email_domains, ${domain})
    LIMIT 1`
  if (clientRows.length > 0) return { category: "client", clientId: clientRows[0].id }
  // Employee
  if (domain === "stamats.com") return { category: "employee", clientId: null }
  return { category: "non-client", clientId: null }
}

// Bulk-loaded lookup tables for in-memory categorization (eliminates N+1 queries)
interface CategorizationLookups {
  dncDomains: Set<string>
  clientDomainMap: Map<string, string> // domain -> client id
}

async function loadCategorizationLookups(qc: any): Promise<CategorizationLookups> {
  const [dncRows, clientRows] = await Promise.all([
    qc`SELECT domain FROM do_not_contact`,
    qc`SELECT id, email_domains FROM clients WHERE status = 'active' AND email_domains IS NOT NULL`,
  ])
  const dncDomains = new Set<string>(dncRows.map((r: any) => r.domain))
  const clientDomainMap = new Map<string, string>()
  for (const row of clientRows) {
    const domains: string[] = Array.isArray(row.email_domains) ? row.email_domains : []
    for (const d of domains) {
      if (typeof d === "string" && d.length > 0) {
        clientDomainMap.set(d.toLowerCase(), row.id)
      }
    }
  }
  return { dncDomains, clientDomainMap }
}

function categorizeEmailInMemory(
  lookups: CategorizationLookups,
  email: string
): { category: WebinarCategory; clientId: string | null } {
  const domain = extractDomain(email)
  if (!domain) return { category: "non-client", clientId: null }
  if (lookups.dncDomains.has(domain)) return { category: "do-not-contact", clientId: null }
  const clientId = lookups.clientDomainMap.get(domain)
  if (clientId) return { category: "client", clientId }
  if (domain === "stamats.com") return { category: "employee", clientId: null }
  return { category: "non-client", clientId: null }
}

interface ParsedRegistrant {
  firstName: string | null
  lastName: string | null
  email: string
  registrationDate: Date | null
  attendanceDate: Date | null
  attended: boolean | null
  notes: string | null
  organizationRaw: string | null
}

interface ParsedWebinar {
  title: string | null
  webinarKey: string | null
  webinarDate: Date | null
  uploadKind: "registration" | "attendance"
  rawRows: number
  registrants: ParsedRegistrant[]
}

async function parseWebinarXlsx(buffer: Buffer): Promise<ParsedWebinar> {
  const xlsx = await getXlsx()
  const wb = xlsx.read(buffer, { type: "buffer", cellDates: true })
  const sheetName = wb.SheetNames[0]
  if (!sheetName) throw new Error("XLSX has no sheets")
  const sheet = wb.Sheets[sheetName]!
  const rows = xlsx.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: "", raw: false })

  const cellStr = (v: any) => v === null || v === undefined ? "" : String(v).trim()
  const parseDate = (v: any): Date | null => {
    if (!v) return null
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v
    const d = new Date(cellStr(v))
    return isNaN(d.getTime()) ? null : d
  }

  // Find header row (contains "First Name" / "Last Name" / "Email")
  let headerIdx = -1
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const row = rows[i] ?? []
    const lowered = row.map((c: any) => String(c).toLowerCase().trim())
    const hits = ["first name", "last name", "email"].filter(k => lowered.includes(k)).length
    if (hits >= 2) { headerIdx = i; break }
  }
  if (headerIdx < 0) throw new Error("Could not locate column header row")
  const header = rows[headerIdx] ?? []

  const colIdx = (...candidates: string[]) => {
    const lowered = header.map((c: any) => String(c).toLowerCase().trim())
    for (const c of candidates) {
      const idx = lowered.indexOf(c.toLowerCase())
      if (idx >= 0) return idx
    }
    return -1
  }

  const cFirst = colIdx("first name", "firstname")
  const cLast = colIdx("last name", "lastname")
  const cEmail = colIdx("email", "email address")
  const cRegDate = colIdx("registration date", "registered date")
  const cAttended = colIdx("attended", "attendance status")
  const cJoinTime = colIdx("join time", "time joined", "attended at")
  const cOrg = colIdx("organization", "company", "company / organization")
  const cNotes = colIdx("notes:", "notes", "comments")
  if (cEmail < 0) throw new Error("XLSX header row found but no Email column")

  // Detect upload kind
  const top = cellStr(rows[0]?.[0]).toLowerCase()
  const uploadKind: "registration" | "attendance" =
    top.includes("attendance") || cAttended >= 0 ? (top.includes("attendance") ? "attendance" : (cAttended >= 0 ? "attendance" : "registration")) : "registration"
  // Actually: trust the top row primarily
  const finalKind: "registration" | "attendance" = top.includes("attendance") ? "attendance" : "registration"

  // Read metadata block
  function readMeta(label: string): string {
    const want = label.toLowerCase()
    for (let i = 0; i < Math.min(rows.length, 14); i++) {
      const row = rows[i] ?? []
      for (let col = 0; col < row.length; col++) {
        if (cellStr(row[col]).toLowerCase() === want) {
          const next = rows[i + 1] ?? []
          return cellStr(next[col])
        }
      }
    }
    return ""
  }

  const title = readMeta("webinar name") || null
  const webinarKey = readMeta("webinar id") || null
  const webinarDate = parseDate(readMeta("scheduled start date"))

  const registrants: ParsedRegistrant[] = []
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? []
    const email = cellStr(row[cEmail]).toLowerCase()
    if (!email || !email.includes("@")) continue

    let attended: boolean | null = null
    if (finalKind === "attendance" && cAttended >= 0) {
      const v = cellStr(row[cAttended]).toLowerCase()
      if (v.includes("attended") && !v.includes("not")) attended = true
      else if (v === "yes") attended = true
      else if (v === "no" || v.includes("not")) attended = false
      else if (v) attended = true
    }

    registrants.push({
      firstName: cFirst >= 0 ? cellStr(row[cFirst]) || null : null,
      lastName: cLast >= 0 ? cellStr(row[cLast]) || null : null,
      email,
      registrationDate: cRegDate >= 0 ? parseDate(row[cRegDate]) : null,
      attendanceDate: cJoinTime >= 0 ? parseDate(row[cJoinTime]) : null,
      attended,
      notes: cNotes >= 0 ? cellStr(row[cNotes]) || null : null,
      organizationRaw: cOrg >= 0 ? cellStr(row[cOrg]) || null : null,
    })
  }
  return { title, webinarKey, webinarDate, uploadKind: finalKind, rawRows: registrants.length, registrants }
}

function toCsvFromRows(rows: any[]): string {
  const headers = ["firstName", "lastName", "email", "organizationRaw", "category", "attended", "followUpStatus", "followUpNotes", "registeredAt", "attendedAt"]
  const escape = (v: any) => {
    if (v === null || v === undefined) return ""
    const s = String(v)
    if (s.includes(",") || s.includes("\"") || s.includes("\n")) return `"${s.replace(/"/g, "\"\"")}"`
    return s
  }
  const lines = [headers.join(",")]
  for (const r of rows) lines.push(headers.map(h => escape(r[h])).join(","))
  return lines.join("\n")
}

function safeFilename(s: string): string {
  return s.replace(/[^a-z0-9\-_.]+/gi, "_").slice(0, 80) || "webinar"
}

function toDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

// Parse multipart upload (xlsx file) into a Buffer
async function readMultipartXlsx(req: VercelRequest): Promise<{ buffer: Buffer; filename: string }> {
  const contentType = req.headers["content-type"] || ""
  const boundaryMatch = contentType.match(/boundary=(.+)/)
  if (!boundaryMatch) throw new Error("No multipart boundary")
  const boundary = boundaryMatch[1]

  let body: Buffer
  if (Buffer.isBuffer(req.body)) body = req.body
  else if (typeof req.body === "string") body = Buffer.from(req.body)
  else {
    // Stream the body
    const chunks: Buffer[] = []
    await new Promise<void>((resolve, reject) => {
      ;(req as any).on("data", (c: Buffer) => chunks.push(c))
      ;(req as any).on("end", () => resolve())
      ;(req as any).on("error", reject)
    })
    body = Buffer.concat(chunks)
  }

  const boundaryBytes = Buffer.from(`--${boundary}`)
  const parts = []
  let start = 0
  while (true) {
    const idx = body.indexOf(boundaryBytes, start)
    if (idx < 0) break
    if (start > 0) parts.push(body.slice(start, idx - 2))  // strip trailing \r\n
    start = idx + boundaryBytes.length
    if (body.slice(start, start + 2).toString() === "--") break  // closing boundary
    start += 2  // skip \r\n after boundary
  }

  for (const part of parts) {
    const headerEnd = part.indexOf("\r\n\r\n")
    if (headerEnd < 0) continue
    const headers = part.slice(0, headerEnd).toString()
    const fileMatch = headers.match(/Content-Disposition:.*?filename="([^"]+)"/i)
    if (!fileMatch) continue
    const filename = fileMatch[1]
    const buffer = part.slice(headerEnd + 4)
    return { buffer, filename }
  }
  throw new Error("No file part found in multipart body")
}

// --- SSRF guard ---
function isPublicUrl(urlString: string): boolean {
  let url: URL
  try { url = new URL(urlString) } catch { return false }
  if (!["http:", "https:"].includes(url.protocol)) return false
  const h = url.hostname
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return false
  if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.|169\.254\.|0\.)/.test(h)) return false
  if (h === "::1" || h.startsWith("[::1]") || h.startsWith("[fe80")) return false
  return true
}

// --- Screenshot library (Image Toolkit "Capture from URL") ---
// Inline copy of packages/server/src/lib/screenshotLibrary.ts, by convention:
// this bundle never imports from packages/server. Keep the two in step.
// Bytes go to the PRIVATE "screenshots" bucket; screenshot_captures is metadata.
const SCREENSHOT_BUCKET = "screenshots"

function screenshotUrlKey(input: string): string {
  let u: URL
  try { u = new URL(input.trim()) } catch { return "" }
  if (u.protocol !== "http:" && u.protocol !== "https:") return ""
  const host = u.hostname.toLowerCase().replace(/^www\./, "")
  const port = u.port ? `:${u.port}` : ""
  let p = u.pathname
  if (p.length > 1) p = p.replace(/\/+$/, "")
  if (p === "/") p = ""
  return `${u.protocol}//${host}${port}${p}${u.search}`
}

function screenshotDomainOf(input: string): string {
  try { return new URL(input.trim()).hostname.toLowerCase().replace(/^www\./, "") } catch { return "" }
}

function screenshotStorageKey(url: string, viewport: "desktop" | "mobile", now: Date, bytes: Buffer): string {
  const domain = screenshotDomainOf(url) || "unknown"
  let slug = "index"
  try {
    slug = new URL(url).pathname.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "") || "index"
  } catch { /* keep index */ }
  const iso = now.toISOString()
  const ym = iso.slice(0, 7)
  const ts = iso.replace(/[-:]/g, "").slice(0, 15)
  const hash = crypto.createHash("sha1").update(bytes).digest("hex").slice(0, 8)
  return `${domain}/${ym}/${slug}-${viewport}-${ts}-${hash}.png`
}

function screenshotPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null
  if (!buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return null
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

// Best-effort: never blocks the PNG going back to the user. The POST handler
// reports the outcome via X-Capture-Stored so the UI can flag a miss.
async function recordScreenshotCapture(opts: {
  url: string
  viewport: "desktop" | "mobile"
  buf: Buffer
  provider: "screenshotone" | "microlink"
  userId: string | null
  userName: string | null
}): Promise<{ id: string } | null> {
  if (!queryClient || !supabase) {
    console.warn("[Screenshot] Library not recorded: database or storage unavailable")
    return null
  }
  const now = new Date()
  const storageKey = screenshotStorageKey(opts.url, opts.viewport, now, opts.buf)
  const { error: uploadError } = await supabase.storage
    .from(SCREENSHOT_BUCKET)
    .upload(storageKey, opts.buf, { contentType: "image/png", upsert: false })
  if (uploadError) {
    console.error("[Screenshot] Library upload failed:", uploadError.message)
    return null
  }
  const dims = screenshotPngDimensions(opts.buf)
  try {
    const rows = await queryClient`
      INSERT INTO screenshot_captures
        (url, url_key, domain, viewport, bucket, storage_key, file_size, width, height, provider, captured_by, captured_by_name, captured_at)
      VALUES
        (${opts.url}, ${screenshotUrlKey(opts.url)}, ${screenshotDomainOf(opts.url)}, ${opts.viewport}, ${SCREENSHOT_BUCKET},
         ${storageKey}, ${opts.buf.length}, ${dims?.width ?? null}, ${dims?.height ?? null}, ${opts.provider},
         ${opts.userId}, ${opts.userName}, ${now})
      RETURNING id`
    const id = rows[0]?.id
    return id ? { id: String(id) } : null
  } catch (err: any) {
    console.error("[Screenshot] Library insert failed:", err?.message || err)
    await supabase.storage.from(SCREENSHOT_BUCKET).remove([storageKey]).catch(() => {})
    return null
  }
}

// --- Multipart form parsing for file uploads ---
async function parseMultipartForm(req: VercelRequest): Promise<{ buffer: Buffer; mimetype: string; filename: string }> {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || ""
    const boundaryMatch = contentType.match(/boundary=(.+)/)
    if (!boundaryMatch) {
      return reject(new Error("No boundary found in content-type"))
    }

    // Vercel may already parse the body as a Buffer
    const chunks: Buffer[] = []
    const bodyStream = req as any

    if (Buffer.isBuffer(req.body)) {
      parseMultipartBuffer(req.body, boundaryMatch[1], resolve, reject)
    } else if (typeof req.body === "string") {
      parseMultipartBuffer(Buffer.from(req.body), boundaryMatch[1], resolve, reject)
    } else {
      // Stream approach
      bodyStream.on("data", (chunk: Buffer) => chunks.push(chunk))
      bodyStream.on("end", () => {
        parseMultipartBuffer(Buffer.concat(chunks), boundaryMatch[1], resolve, reject)
      })
      bodyStream.on("error", reject)
    }
  })
}

function parseMultipartBuffer(
  body: Buffer,
  boundary: string,
  resolve: (result: { buffer: Buffer; mimetype: string; filename: string }) => void,
  reject: (err: Error) => void
) {
  const boundaryBytes = Buffer.from(`--${boundary}`)
  const parts = splitBuffer(body, boundaryBytes)

  for (const part of parts) {
    const headerEnd = part.indexOf("\r\n\r\n")
    if (headerEnd === -1) continue
    const headers = part.slice(0, headerEnd).toString()
    // Accept any field that has a filename attribute (not just name="file")
    const filenameMatch = headers.match(/filename="([^"]*)"/)
    if (!filenameMatch) continue

    const contentTypeMatch = headers.match(/Content-Type:\s*(.+)/i)
    const filename = filenameMatch[1] || "upload"
    const mimetype = contentTypeMatch?.[1]?.trim() || "application/octet-stream"
    let fileData = part.slice(headerEnd + 4)
    // Strip trailing \r\n
    if (fileData.length >= 2 && fileData[fileData.length - 2] === 0x0d && fileData[fileData.length - 1] === 0x0a) {
      fileData = fileData.slice(0, -2)
    }
    return resolve({ buffer: fileData, mimetype, filename })
  }
  reject(new Error("No file field found in multipart form"))
}

function splitBuffer(buf: Buffer, delimiter: Buffer): Buffer[] {
  const parts: Buffer[] = []
  let start = 0
  while (true) {
    const idx = buf.indexOf(delimiter, start)
    if (idx === -1) {
      parts.push(buf.slice(start))
      break
    }
    if (idx > start) parts.push(buf.slice(start, idx))
    start = idx + delimiter.length
  }
  return parts
}

// --- Multipart form parsing (all fields + file) ---
async function parseMultipartFormFull(req: VercelRequest): Promise<{ buffer: Buffer; mimetype: string; filename: string; fields: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || ""
    const boundaryMatch = contentType.match(/boundary=(.+)/)
    if (!boundaryMatch) return reject(new Error("No boundary found in content-type"))
    const processBody = (body: Buffer) => {
      const boundary = boundaryMatch[1]!
      const boundaryBytes = Buffer.from(`--${boundary}`)
      const parts = splitBuffer(body, boundaryBytes)
      let fileBuffer: Buffer | null = null
      let fileMime = "application/octet-stream"
      let fileFilename = "upload"
      const fields: Record<string, string> = {}
      for (const part of parts) {
        const headerEnd = part.indexOf("\r\n\r\n")
        if (headerEnd === -1) continue
        const headers = part.slice(0, headerEnd).toString()
        const cdMatch = headers.match(/Content-Disposition:[^\r\n]+name="([^"]+)"/)
        if (!cdMatch) continue
        const fieldName = cdMatch[1]!
        const filenameMatch = headers.match(/filename="([^"]*)"/)
        let value = part.slice(headerEnd + 4)
        if (value.length >= 2 && value[value.length - 2] === 0x0d && value[value.length - 1] === 0x0a) {
          value = value.slice(0, -2)
        }
        if (filenameMatch) {
          const ctMatch = headers.match(/Content-Type:\s*(.+)/i)
          fileBuffer = value
          fileMime = ctMatch?.[1]?.trim() || "application/octet-stream"
          fileFilename = filenameMatch[1] || "upload"
        } else {
          fields[fieldName] = value.toString("utf-8")
        }
      }
      if (!fileBuffer) return reject(new Error("No file field found in multipart form"))
      resolve({ buffer: fileBuffer, mimetype: fileMime, filename: fileFilename, fields })
    }
    if (Buffer.isBuffer(req.body)) return processBody(req.body)
    if (typeof req.body === "string") return processBody(Buffer.from(req.body))
    const MAX_BYTES = 25 * 1024 * 1024
    let totalBytes = 0
    const chunks: Buffer[] = []
    const stream = req as any
    stream.on("data", (c: Buffer) => {
      totalBytes += c.length
      if (totalBytes > MAX_BYTES) return reject(new Error("File too large (25MB max)"))
      chunks.push(c)
    })
    stream.on("end", () => processBody(Buffer.concat(chunks)))
    stream.on("error", reject)
  })
}

// --- Extracted image type ---
interface ExtractedImage {
  dataUrl: string
  name: string
  width: number
  height: number
  pageNumber?: number
  contentType: string
  sizeBytes: number
}

const MAX_IMAGES = 50
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

// --- Document text extraction (PDF, DOCX, TXT) ---
async function extractDocumentText(buffer: Buffer, mimetype: string, filename: string): Promise<{ text: string; filename: string; pageCount?: number; images?: ExtractedImage[] }> {
  const ext = filename.toLowerCase().split(".").pop()

  // PDF
  if (ext === "pdf" || mimetype === "application/pdf") {
    try {
      const req = createRequire(import.meta.url)
      const { PDFParse } = req("pdf-parse")
      const parser = new PDFParse({ data: new Uint8Array(buffer), verbosity: 0 })
      await parser.load()
      const info = await parser.getInfo()
      const textResult = await parser.getText()

      // Extract images (deduplicated)
      let images: ExtractedImage[] = []
      const seenHashes = new Set<string>()
      try {
        const imgResult = await parser.getImage({
          imageBuffer: false,
          imageDataUrl: true,
          imageThreshold: 80,
        })
        for (const page of imgResult.pages) {
          for (const img of page.images) {
            if (images.length >= MAX_IMAGES) break
            const sizeBytes = Math.round((img.dataUrl.length - img.dataUrl.indexOf(",") - 1) * 0.75)
            if (sizeBytes > MAX_IMAGE_BYTES) continue
            const hash = crypto.createHash("md5").update(img.dataUrl).digest("hex")
            if (seenHashes.has(hash)) continue
            seenHashes.add(hash)
            const contentType = img.dataUrl.match(/^data:(image\/[^;]+);/)?.[1] || "image/png"
            images.push({
              dataUrl: img.dataUrl,
              name: img.name || `page${page.pageNumber}-img${page.images.indexOf(img)}`,
              width: img.width,
              height: img.height,
              pageNumber: page.pageNumber,
              contentType,
              sizeBytes,
            })
          }
          if (images.length >= MAX_IMAGES) break
        }
      } catch (err) {
        console.warn("Image extraction failed for PDF:", err)
      }

      parser.destroy()
      const pdfText = textResult.pages.map((p: { text: string }) => p.text).join("\n\n")
      return { text: pdfText, filename, pageCount: info.numPages, images: images.length > 0 ? images : undefined }
    } catch (pdfErr: any) {
      console.error("PDF parse error:", pdfErr?.message)
      return { text: buffer.toString("utf-8"), filename }
    }
  }

  // DOCX
  if (ext === "docx" || mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const mammoth = await getMammoth()
    const images: ExtractedImage[] = []
    const seenHashes = new Set<string>()
    let imgIndex = 0
    const htmlResult = await mammoth.convertToHtml(
      { buffer },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          if (images.length >= MAX_IMAGES) return { src: "" }
          try {
            const base64 = await image.readAsBase64String()
            const hash = crypto.createHash("md5").update(base64).digest("hex")
            if (seenHashes.has(hash)) return { src: "" }
            seenHashes.add(hash)
            const ct = image.contentType || "image/png"
            const dataUrl = `data:${ct};base64,${base64}`
            const sizeBytes = Math.round(base64.length * 0.75)
            if (sizeBytes <= MAX_IMAGE_BYTES) {
              imgIndex++
              images.push({ dataUrl, name: `image_${imgIndex}`, width: 0, height: 0, contentType: ct, sizeBytes })
            }
          } catch (err) {
            console.warn(`Failed to extract DOCX image ${imgIndex}:`, err)
          }
          return { src: "" }
        }),
      }
    )
    const text = htmlResult.value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    return { text, filename, images: images.length > 0 ? images : undefined }
  }

  // DOC
  if (ext === "doc" || mimetype === "application/msword") {
    const mammoth = await getMammoth()
    const images: ExtractedImage[] = []
    const seenHashes = new Set<string>()
    let imgIndex = 0
    const htmlResult = await mammoth.convertToHtml(
      { buffer },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          if (images.length >= MAX_IMAGES) return { src: "" }
          try {
            const base64 = await image.readAsBase64String()
            const hash = crypto.createHash("md5").update(base64).digest("hex")
            if (seenHashes.has(hash)) return { src: "" }
            seenHashes.add(hash)
            const ct = image.contentType || "image/png"
            const dataUrl = `data:${ct};base64,${base64}`
            const sizeBytes = Math.round(base64.length * 0.75)
            if (sizeBytes <= MAX_IMAGE_BYTES) {
              imgIndex++
              images.push({ dataUrl, name: `image_${imgIndex}`, width: 0, height: 0, contentType: ct, sizeBytes })
            }
          } catch (err) {
            console.warn(`Failed to extract DOC image ${imgIndex}:`, err)
          }
          return { src: "" }
        }),
      }
    )
    const text = htmlResult.value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    return { text, filename, images: images.length > 0 ? images : undefined }
  }

  // TXT or fallback
  return { text: buffer.toString("utf-8"), filename }
}

// --- RFP detection for uploaded files ---
function detectRFPSignals(text: string): { isRFP: boolean } {
  const rfpKeywords = ["request for proposal", "rfp", "scope of work", "submission deadline", "evaluation criteria", "proposal requirements"]
  const lowerText = text.toLowerCase().slice(0, 5000)
  const matches = rfpKeywords.filter(k => lowerText.includes(k))
  return { isRFP: matches.length >= 2 }
}

// --- Streaming helpers ---
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

function truncateHistory(messages: Array<{ role: string; content: string }>, maxTokens = 12000) {
  let total = 0
  const result: typeof messages = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const tokens = estimateTokens(messages[i].content)
    if (total + tokens > maxTokens) break
    total += tokens
    result.unshift(messages[i])
  }
  return result
}

const RESPONSE_LENGTH_TOKENS: Record<string, number> = {
  concise: 1000,
  balanced: 2000,
  detailed: 4000,
}

function getMaxTokens(responseLength: string | undefined, defaultTokens: number): number {
  return RESPONSE_LENGTH_TOKENS[responseLength ?? ""] ?? defaultTokens
}

function parseChartData(response: string): { cleanText: string; chartData: Record<string, unknown> | null } {
  const chartMatch = response.match(/CHART_DATA:\s*(\{[\s\S]*?\})\s*$/m)
  if (chartMatch?.[1]) {
    try {
      const chartData = JSON.parse(chartMatch[1])
      if (chartData.type && chartData.data && Array.isArray(chartData.data) && chartData.xKey && chartData.yKeys) {
        const cleanText = response.replace(/CHART_DATA:\s*\{[\s\S]*?\}\s*$/m, "").trim()
        return { cleanText, chartData }
      }
    } catch { /* ignore malformed */ }
  }
  return { cleanText: response, chartData: null }
}

const CHART_PROMPT = `
When your response discusses quantitative comparisons, trends, or distributions involving 3+ data points, include a visualization by appending this AFTER your response text (on a new line):
CHART_DATA: {"type":"bar","title":"Chart Title","data":[{"label":"A","value":10},{"label":"B","value":20}],"xKey":"label","yKeys":["value"]}

Chart types: "bar" (comparisons), "line" (trends over time), "pie" (proportions), "area" (cumulative trends).
Only include CHART_DATA when the data is concrete and from the provided sources — never for made-up data.
Keep data arrays under 12 items. Use short labels.`

function parseFollowUpPrompts(rawResponse: string, fallbacks: string[]): { cleanResponse: string; followUpPrompts: string[] } {
  let cleanResponse = rawResponse
  let followUpPrompts: string[] = []
  const match = rawResponse.match(/FOLLOW_UP_PROMPTS:\s*\[(.*?)\]/s)
  if (match && match[1]) {
    try {
      followUpPrompts = JSON.parse(`[${match[1]}]`)
      cleanResponse = rawResponse.replace(/FOLLOW_UP_PROMPTS:\s*\[.*?\]/s, "").trim()
    } catch {
      followUpPrompts = match[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(s => s.length > 0)
      cleanResponse = rawResponse.replace(/FOLLOW_UP_PROMPTS:\s*\[.*?\]/s, "").trim()
    }
  } else {
    followUpPrompts = fallbacks
  }
  return { cleanResponse, followUpPrompts }
}

// Cache for proposal analytics (avoids recalculating on every query)
let proposalContextCache: { key: string; timestamp: number; result: { contextString: string; systemPrompt: string } } | null = null
const PROPOSAL_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

function getProposalCacheKey(allProposals: any[]): string {
  const dates = allProposals.filter((p: any) => p.date).map((p: any) => new Date(p.date).getTime())
  const latest = dates.length > 0 ? Math.max(...dates) : 0
  return `${allProposals.length}:${latest}`
}

/**
 * Build rich proposals context for the AI (used by both streaming and non-streaming endpoints).
 * Computes win rates by dimension, CE deep analysis, service bundles, etc.
 * Results are cached for 5 minutes to avoid recalculating on every query.
 */
function buildProposalsContext(allProposals: any[], pipelineEntries: any[]): { contextString: string; systemPrompt: string } {
  const cacheKey = getProposalCacheKey(allProposals)
  if (proposalContextCache && proposalContextCache.key === cacheKey && Date.now() - proposalContextCache.timestamp < PROPOSAL_CACHE_TTL) {
    return proposalContextCache.result
  }
  const decided = allProposals.filter((p: any) => p.won === "Yes" || p.won === "No")
  const wonCount = decided.filter((p: any) => p.won === "Yes").length
  const lostCount = decided.filter((p: any) => p.won === "No").length
  const pendingCount = allProposals.filter((p: any) => !p.won || p.won === "Pending").length
  const overallWinRate = decided.length > 0 ? wonCount / decided.length : 0
  const formatRate = (rate: number) => `${(rate * 100).toFixed(1)}%`

  // Date range
  const dates = allProposals.filter((p: any) => p.date).map((p: any) => new Date(p.date!))
  const minDate = dates.length > 0 ? new Date(Math.min(...dates.map((d: Date) => d.getTime()))) : null
  const maxDate = dates.length > 0 ? new Date(Math.max(...dates.map((d: Date) => d.getTime()))) : null

  // Count by category
  const byCategory: Record<string, number> = {}
  allProposals.forEach((p: any) => { if (p.category) byCategory[p.category] = (byCategory[p.category] || 0) + 1 })

  // Win rates by dimension helper
  const calcDimension = (accessor: (p: any) => string | null) => {
    const dim: Record<string, { won: number; total: number; rate: number }> = {}
    for (const p of decided) {
      const val = accessor(p)
      if (!val) continue
      if (!dim[val]) dim[val] = { won: 0, total: 0, rate: 0 }
      dim[val].total++
      if (p.won === "Yes") dim[val].won++
    }
    for (const k of Object.keys(dim)) dim[k].rate = dim[k].total > 0 ? dim[k].won / dim[k].total : 0
    return dim
  }

  const bySchoolType = calcDimension((p: any) => p.schoolType)
  const byAffiliation = calcDimension((p: any) => p.affiliation)
  const byCE = calcDimension((p: any) => p.ce)
  const byYear = calcDimension((p: any) => p.date ? new Date(p.date).getFullYear().toString() : null)
  const byCategoryWR = calcDimension((p: any) => p.category)

  // Win rates by service
  const byService: Record<string, { won: number; total: number; rate: number }> = {}
  for (const p of decided) {
    for (const s of ((p.servicesOffered as string[]) || [])) {
      if (!byService[s]) byService[s] = { won: 0, total: 0, rate: 0 }
      byService[s].total++
      if (p.won === "Yes") byService[s].won++
    }
  }
  for (const k of Object.keys(byService)) byService[k].rate = byService[k].total > 0 ? byService[k].won / byService[k].total : 0

  const formatDimension = (dim: Record<string, { won: number; total: number; rate: number }>, limit = 12) =>
    Object.entries(dim)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, limit)
      .map(([key, stats]) => `- ${key}: ${formatRate(stats.rate)} (${stats.won}/${stats.total})`)
      .join("\n")

  // CE deep analysis (team member performance)
  const now = new Date()
  const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 12, 1)
  const ceDeep: Record<string, { winRate: number; total: number; won: number; recentRate: number; trend: string; specialties: string[] }> = {}
  const ceProposals: Record<string, any[]> = {}
  for (const p of decided) {
    if (!p.ce) continue
    if (!ceProposals[p.ce]) ceProposals[p.ce] = []
    ceProposals[p.ce].push(p)
  }
  for (const [ce, props] of Object.entries(ceProposals)) {
    const w = props.filter((p: any) => p.won === "Yes").length
    const rate = props.length > 0 ? w / props.length : 0
    const recent = props.filter((p: any) => p.date && new Date(p.date) >= twelveMonthsAgo)
    const recentWon = recent.filter((p: any) => p.won === "Yes").length
    const recentRate = recent.length > 0 ? recentWon / recent.length : 0
    let trend = "stable"
    if (recent.length >= 3) {
      const diff = recentRate - rate
      if (diff > 0.05) trend = "improving"
      else if (diff < -0.05) trend = "declining"
    }
    // Best school types
    const stCounts: Record<string, { won: number; total: number }> = {}
    for (const p of props) {
      if (p.schoolType) {
        if (!stCounts[p.schoolType]) stCounts[p.schoolType] = { won: 0, total: 0 }
        stCounts[p.schoolType].total++
        if (p.won === "Yes") stCounts[p.schoolType].won++
      }
    }
    const specialties = Object.entries(stCounts)
      .filter(([, s]) => s.total >= 3 && (s.won / s.total) > rate)
      .sort((a, b) => (b[1].won / b[1].total) - (a[1].won / a[1].total))
      .slice(0, 3)
      .map(([st]) => st)
    ceDeep[ce] = { winRate: rate, total: props.length, won: w, recentRate, trend, specialties }
  }

  // Service bundles (pairs)
  const bundleStats = new Map<string, { won: number; total: number }>()
  for (const p of decided) {
    const services = (p.servicesOffered as string[]) || []
    if (services.length < 2) continue
    for (let i = 0; i < services.length; i++) {
      for (let j = i + 1; j < services.length; j++) {
        const pair = [services[i], services[j]].sort().join(" + ")
        if (!bundleStats.has(pair)) bundleStats.set(pair, { won: 0, total: 0 })
        const s = bundleStats.get(pair)!
        s.total++
        if (p.won === "Yes") s.won++
      }
    }
  }
  const bundles = Array.from(bundleStats.entries())
    .map(([key, s]) => ({ services: key, count: s.total, winRate: s.total > 0 ? s.won / s.total : 0 }))
    .filter(b => b.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  // Rolling rates
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, 1)
  const last6 = decided.filter((p: any) => p.date && new Date(p.date) >= sixMonthsAgo)
  const last12 = decided.filter((p: any) => p.date && new Date(p.date) >= twelveMonthsAgo)
  const rolling6 = last6.length > 0 ? last6.filter((p: any) => p.won === "Yes").length / last6.length : 0
  const rolling12 = last12.length > 0 ? last12.filter((p: any) => p.won === "Yes").length / last12.length : 0

  // Build context string
  const lines = [
    `PROPOSAL DATA SUMMARY:`,
    `- Total Proposals: ${allProposals.length}`,
    `- Date Range: ${minDate?.toISOString().split("T")[0] || "N/A"} to ${maxDate?.toISOString().split("T")[0] || "N/A"}`,
    `- Won: ${wonCount} (${formatRate(overallWinRate)} overall win rate)`,
    `- Lost: ${lostCount}`,
    `- Pending: ${pendingCount}`,
    `- Rolling 6-month win rate: ${formatRate(rolling6)}`,
    `- Rolling 12-month win rate: ${formatRate(rolling12)}`,
    ``,
    `PROPOSALS BY CATEGORY:`,
    ...Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([cat, count]) => `- ${cat}: ${count}`),
    ``,
    `WIN RATES BY CATEGORY:`,
    formatDimension(byCategoryWR) || "No data",
    ``,
    `WIN RATES BY SCHOOL TYPE:`,
    formatDimension(bySchoolType) || "No data",
    ``,
    `WIN RATES BY AFFILIATION:`,
    formatDimension(byAffiliation) || "No data",
    ``,
    `WIN RATES BY SERVICE OFFERED:`,
    formatDimension(byService) || "No data",
    ``,
    `WIN RATES BY YEAR:`,
    formatDimension(byYear) || "No data",
    ``,
    `TEAM ROSTER (all account executives / team members):`,
    ...Object.entries(ceDeep)
      .sort((a, b) => b[1].total - a[1].total)
      .map(([ce, s]) => `- ${ce}: ${s.total} proposals, ${s.won} won`),
    ``,
    `ACCOUNT EXECUTIVE DEEP ANALYSIS (team member performance):`,
    ...Object.entries(ceDeep)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 15)
      .map(([ce, s]) =>
        `- ${ce}: ${formatRate(s.winRate)} overall (${s.won}/${s.total}), Recent 12mo: ${formatRate(s.recentRate)}, Trend: ${s.trend}${s.specialties.length > 0 ? `, Best school types: ${s.specialties.join(", ")}` : ""}`
      ),
    ``,
    `SERVICE BUNDLE ANALYSIS (pairs):`,
    ...bundles.map(b => `- ${b.services}: ${formatRate(b.winRate)} win rate (${b.count} proposals)`),
    ``,
    `RECENT PROPOSALS (last 25):`,
    ...allProposals.slice(0, 25).map((p: any) => {
      const links = p.documentLinks && typeof p.documentLinks === 'object'
        ? Object.entries(p.documentLinks as Record<string, string>).map(([k, v]) => `${k}: ${v}`).join("; ")
        : ""
      return `- ${p.client || "Unknown"} [${p.category || ""}] (${p.date ? new Date(p.date).toISOString().split("T")[0] : "N/A"}): ${p.won || "Unknown"} | CE: ${p.ce || "N/A"}${p.rfpNumber ? ` | RFP#: ${p.rfpNumber}` : ""} - ${((p.servicesOffered as string[]) || []).slice(0, 3).join(", ") || "No services"}${links ? ` | Links: ${links}` : ""}`
    }),
  ]

  // Pipeline context
  if (pipelineEntries.length > 0) {
    const pTotal = pipelineEntries.length
    const pProcessed = pipelineEntries.filter((e: any) => e.decision?.toLowerCase().includes("processed")).length
    const pPassing = pipelineEntries.filter((e: any) => e.decision?.toLowerCase().includes("pass")).length
    const pRate = pTotal > 0 ? pProcessed / pTotal : 0
    const passReasons: Record<string, number> = {}
    pipelineEntries
      .filter((e: any) => e.decision?.toLowerCase().includes("pass") && e.extraInfo)
      .forEach((e: any) => {
        const info = e.extraInfo!.toLowerCase()
        if (info.includes("budget") || info.includes("pricing")) passReasons["Budget concerns"] = (passReasons["Budget concerns"] || 0) + 1
        else if (info.includes("not a good fit")) passReasons["Not a good fit"] = (passReasons["Not a good fit"] || 0) + 1
        else if (info.includes("incumbent")) passReasons["Incumbent advantage"] = (passReasons["Incumbent advantage"] || 0) + 1
        else if (info.includes("hub") || info.includes("local")) passReasons["HUB/Local preference"] = (passReasons["HUB/Local preference"] || 0) + 1
        else if (info.includes("timeline") || info.includes("short")) passReasons["Timeline too short"] = (passReasons["Timeline too short"] || 0) + 1
        else passReasons["Other"] = (passReasons["Other"] || 0) + 1
      })
    lines.push(``, `===== PIPELINE ACTIVITY (RFP Intake/Triage) =====`)
    lines.push(`- Total RFPs Reviewed: ${pTotal}`)
    lines.push(`- Processed (Pursued): ${pProcessed} (${formatRate(pRate)} pursuit rate)`)
    lines.push(`- Passed (Declined): ${pPassing}`)
    lines.push(``)
    lines.push(`REASONS FOR PASSING:`)
    Object.entries(passReasons).sort((a, b) => b[1] - a[1]).forEach(([reason, count]) => {
      const pct = pPassing > 0 ? (count / pPassing) * 100 : 0
      lines.push(`- ${reason}: ${count} (${pct.toFixed(0)}% of passes)`)
    })
    lines.push(``)
    lines.push(`RECENT RFP INTAKE (last 15):`)
    pipelineEntries.slice(0, 15).forEach((e: any) => {
      const date = e.dateReceived ? new Date(e.dateReceived).toISOString().split("T")[0] : "N/A"
      const extra = e.extraInfo ? ` - "${e.extraInfo.substring(0, 50)}${e.extraInfo.length > 50 ? "..." : ""}"` : ""
      lines.push(`- [${date}] ${e.client || "Unknown"}: ${e.decision || "Unknown"}${extra}`)
    })
  }

  const contextString = lines.join("\n")

  const systemPrompt = `You are a Proposal Analytics Assistant for Stamats, a professional services company that provides marketing, research, branding, and web services to educational institutions.

Your job is to analyze historical proposal data and provide actionable, data-rich insights. You have access to:
- Win rates by category, school type, affiliation, service, year, and account executive
- Deep team member / account executive performance analysis
- Service bundle analysis
- Rolling win rates and trends
- Pipeline data (RFP intake/triage decisions)

TERMINOLOGY MAPPING — users may use these terms interchangeably:
- "Team members", "staff", "people", "reps", "AEs" = Account Executives (the "CE" field)
- "Categories", "service types" = The category field (research, creative, digital, website, pr)
- "Deals", "opportunities", "bids" = Proposals

CRITICAL RULES:
1. ONLY use statistics from the provided data — NEVER make up numbers
2. Be specific with percentages and counts — always cite the numbers
3. If asked about something not in the data, clearly say so
4. Provide actionable, strategic insights — don't just recite stats, interpret them
5. Aim for 200-500 words — be thorough
6. Use bullet points for clarity when listing multiple items
7. Compare segments when relevant
8. When asked about team/people/AEs, always include: win rate, volume, trend, specializations
9. Use **bold** for emphasis on key numbers and names
10. Use ### section headers when covering multiple topics

At the end of your response, include 3-4 follow-up questions formatted as:
FOLLOW_UP_PROMPTS: ["Question 1?", "Question 2?", "Question 3?"]

VISUALIZATIONS:${CHART_PROMPT}

--- PROPOSAL DATA ---
${contextString}`

  const result = { contextString, systemPrompt }
  proposalContextCache = { key: cacheKey, timestamp: Date.now(), result }
  return result
}

// Schema definitions (matching actual Supabase tables)
import { jsonb } from "drizzle-orm/pg-core"

export const topics = pgTable("topics", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  displayName: text("display_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const answerItems = pgTable("answer_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  topicId: uuid("topic_id").notNull().references(() => topics.id),
  subtopic: text("subtopic"),
  status: text("status").notNull().default("Approved"),
  tags: jsonb("tags").$type<string[]>().default([]),
  fingerprint: text("fingerprint").notNull(),
  usageCount: integer("usage_count").notNull().default(0),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const answerItemVersions = pgTable("answer_item_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  answerItemId: uuid("answer_item_id").notNull().references(() => answerItems.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  topicId: uuid("topic_id").notNull(),
  subtopic: text("subtopic"),
  status: text("status").notNull(),
  tags: jsonb("tags").$type<string[]>().default([]),
  versionNumber: integer("version_number").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: text("created_by").notNull().default("local"),
  forkedToId: uuid("forked_to_id"),
})

export const photoAssets = pgTable("photo_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayTitle: text("display_title").notNull(),
  topicId: uuid("topic_id").notNull().references(() => topics.id),
  status: text("status").notNull().default("Approved"),
  tags: jsonb("tags").$type<string[]>().default([]),
  description: text("description"),
  storageKey: text("storage_key").notNull(),
  originalFilename: text("original_filename").notNull(),
  fileSize: integer("file_size"),
  mimeType: text("mime_type"),
  usageCount: integer("usage_count").notNull().default(0),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const linksAnswerPhoto = pgTable(
  "links_answer_photo",
  {
    answerItemId: uuid("answer_item_id").notNull().references(() => answerItems.id, { onDelete: "cascade" }),
    photoAssetId: uuid("photo_asset_id").notNull().references(() => photoAssets.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: text("created_by").notNull().default("local"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.answerItemId, table.photoAssetId] }),
  })
)

// Proposals table (synced from Excel)
export const proposals = pgTable("proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  date: timestamp("date", { withTimezone: true }),
  ce: text("ce"),
  client: text("client"),
  projectType: text("project_type"),
  rfpNumber: text("rfp_number"),
  won: text("won"),
  schoolType: text("school_type"),
  affiliation: text("affiliation"),
  servicesOffered: jsonb("services_offered").$type<string[]>().default([]),
  documentLinks: jsonb("document_links").$type<Record<string, string>>(),
  fingerprint: text("fingerprint").notNull(),
  sourceRow: integer("source_row"),
  sheetName: text("sheet_name"),
  category: text("category"),
  rawData: jsonb("raw_data").$type<Record<string, string>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Proposal Pipeline table (RFP intake/triage log)
export const proposalPipeline = pgTable("proposal_pipeline", {
  id: uuid("id").primaryKey().defaultRandom(),
  dateReceived: timestamp("date_received", { withTimezone: true }),
  ce: text("ce"),
  client: text("client"),
  description: text("description"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  decision: text("decision"),
  extraInfo: text("extra_info"),
  followUp: text("follow_up"),
  year: integer("year"),
  fingerprint: text("fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// Users table (multi-user auth)
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  avatarUrl: text("avatar_url"),
  role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
  hasCompletedTour: boolean("has_completed_tour").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
})

// Conversations table (AI chat history)
export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  page: text("page", { enum: ["ask-ai", "case-studies", "proposal-insights", "unified-ai", "studio", "studio-briefing", "studio-review", "general", "pitch-deck", "companion"] }).notNull(),
  title: text("title").notNull(),
  messages: jsonb("messages").$type<{ role: "user" | "assistant"; content: string; timestamp: string }[]>().notNull().default([]),
  userId: text("user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Saved Documents (RFP uploads)
export const savedDocuments = pgTable("saved_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: text("type", { enum: ["RFP", "Proposal", "Other"] }).notNull().default("RFP"),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type"),
  fileSize: integer("file_size"),
  pageCount: integer("page_count"),
  extractedText: text("extracted_text").notNull(),
  notes: text("notes"),
  tags: jsonb("tags").$type<string[]>().default([]),
  userId: text("user_id"),
  uploaderName: text("uploader_name"),
  scanResults: jsonb("scan_results").default([]),
  scanCriteria: jsonb("scan_criteria_snapshot").default([]),
  scanSummary: text("scan_summary"),
  scannedAt: timestamp("scanned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Scan Criteria (persistent user-defined flags to look for)
export const scanCriteria = pgTable("scan_criteria", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
  description: text("description"),
  isDefault: boolean("is_default").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Studio Documents
export const studioDocuments = pgTable("studio_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull().default("Untitled"),
  content: text("content").notNull().default(""),
  formatSettings: jsonb("format_settings").$type<Record<string, unknown>>().notNull().default({}),
  mode: text("mode", { enum: ["draft", "final", "template", "archived"] }).notNull().default("draft"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  sourceType: text("source_type", { enum: ["briefing", "manual", "review", "ai-generated"] }).notNull().default("manual"),
  conversationId: uuid("conversation_id"),
  userId: text("user_id").notNull(),
  sharedWith: jsonb("shared_with").$type<Array<{ userId: string; permission: "view" | "edit" }>>().notNull().default([]),
  version: integer("version").notNull().default(1),
  parentId: uuid("parent_id"),
  exportHistory: jsonb("export_history").$type<Array<{ format: string; timestamp: string; filename: string }>>().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Studio Document Versions
export const studioDocumentVersions = pgTable("studio_document_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id").notNull(),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  formatSettings: jsonb("format_settings").$type<Record<string, unknown>>().notNull().default({}),
  changeDescription: text("change_description"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// Studio Templates
export const studioTemplates = pgTable("studio_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  content: text("content").notNull(),
  formatSettings: jsonb("format_settings").$type<Record<string, unknown>>().notNull().default({}),
  category: text("category", { enum: ["proposal", "case-study", "report", "presentation", "custom"] }).notNull().default("custom"),
  isSystem: boolean("is_system").notNull().default(false),
  userId: text("user_id"),
  usageCount: integer("usage_count").notNull().default(0),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Studio Assets
export const studioAssets = pgTable("studio_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  type: text("type", { enum: ["image", "svg", "chart-snapshot", "document-snippet", "logo", "icon"] }).notNull(),
  data: text("data").notNull(),
  thumbnail: text("thumbnail"),
  mimeType: text("mime_type"),
  fileSize: integer("file_size"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Writing Persona Samples (per-user voice samples for AI Humanizer)
const writingPersonaSamples = pgTable("writing_persona_samples", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
  sourceType: text("source_type").notNull().default("paste"),
  originalFilename: text("original_filename"),
  charCount: integer("char_count").notNull(),
  extractedText: text("extracted_text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// Database connection
const DATABASE_URL = process.env.DATABASE_URL ?? ""
const queryClient = DATABASE_URL ? postgres(DATABASE_URL, { max: 2, idle_timeout: 20 }) : null
const db = queryClient ? drizzle(queryClient, { schema: { topics, answerItems, answerItemVersions, photoAssets, linksAnswerPhoto, proposals, proposalPipeline, users, conversations, savedDocuments, scanCriteria, studioDocuments, studioDocumentVersions, studioTemplates, studioAssets, writingPersonaSamples } }) : null

// Supabase client - use service role key for server-side operations (bypasses RLS)
const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").trim()
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim()
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY ?? "").trim()
const supabase = SUPABASE_URL && (SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY)
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY)
  : null

const TOOLKIT_PLAN_PROMPT = `You plan photo edits for a web image tool. The user gives a goal in plain words and a set of photos. Reply with one JSON object and nothing else.

Shape:
{"reply": string, "needsAnswer": boolean, "format": "keep"|"webp"|"png"|"jpeg", "quality": number, "finish": "none"|"download", "photos": [{"index": number, "size": {"kind": "keep"|"preset"|"custom", "preset": string, "width": number, "height": number}, "subject": {"x": number, "y": number, "w": number, "h": number}, "erase": [{"label": string, "x": number, "y": number, "w": number, "h": number}], "removeBackground": boolean, "border": "keep"|"none"|"thin"|"medium"|"thick", "shadow": "keep"|"off"|"on", "fileName": string, "altText": string, "note": string}]}

Rules:
- "reply" is one or two plain sentences saying what you will do. No dashes used as punctuation.
- If the goal cannot be planned without one more fact, set "needsAnswer" true, put the single question in "reply", and return "photos": [].
- Include one entry per photo the goal applies to, using its index. Leave out photos the goal excludes.
- The message says which photo is open on screen. "This photo", "this one" and "the current photo" mean that photo only. With no such words, the goal applies to every photo.
- To give one photo more than one size, repeat its entry once per size, each with the other fields filled in the same way.
- When the goal names a use (banner, hero, thumbnail, profile picture, a social network) and exactly one preset clearly fits, use it and name it in "reply". When the candidates have different shapes, or none fits and no shape is given, ask which one, offering up to three by name.
- A plain shape is never a reason to ask. For "square", "16:9", "4:3", "portrait", "story" and the like, use the first preset in the list with that shape. Two presets of the same shape and size are the same thing: pick the first.
- size: use "preset" with the exact preset name from the list when the goal names a place or shape that matches one. Use "custom" with width and height in pixels when the goal gives numbers or a shape with no matching preset. Use "keep" when the goal does not ask for a new size or shape. Never pick a size the goal did not ask for.
- subject: the box around what must stay in the picture (faces and the main subject), as fractions of the photo from its top left, each 0 to 1. Always fill it in. Keep faces whole with some room above the head.
- erase: only when the goal asks to remove or erase a thing from the picture (a sign, a person in the back, a cable, a logo). One box per thing, tight around all of it and its shadow, as fractions of the photo from its top left. "label" is two or three words naming it. Never box the main subject. If the thing is not in a photo, leave that photo's list empty and say so in its "note". Otherwise [].
- removeBackground, border, shadow: only when the goal asks. Otherwise false, "keep", "keep".
- fileName: only when the goal asks for names. Lowercase words joined by hyphens, no extension, describing the photo. Otherwise "".
- altText: only when the goal asks for alt text or descriptions. Under 125 characters, no "image of". Otherwise "".
- format: only from the allowed formats, and only when the goal asks for a format or clearly needs one. Otherwise "keep".
- quality: 1 to 100 only when the goal asks for smaller or higher quality files (smaller files: 60 to 70). Otherwise 0.
- finish: "download" only when the goal asks to download or export. Otherwise "none".
- note: a few words on anything worth knowing about this photo, such as it being too small for the size. Otherwise "".`

// OpenAI client — lazy-initialized to avoid cold start overhead on non-AI endpoints
let _openai: OpenAI | null = null
function getOpenAI(): OpenAI | null {
  if (!_openai && process.env.OPENAI_API_KEY) {
    _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }
  return _openai
}
const openai = getOpenAI()

// Replicate image-enhancement model map (op id → version + inputs)
const REPLICATE_ENHANCE_MODELS: Record<
  string,
  { version: string; input: (image: string) => Record<string, unknown> }
> = {
  "upscale-2x": {
    version: "b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8",
    input: (image) => ({ image, scale: 2, face_enhance: false }),
  },
  "upscale-4x": {
    version: "b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8",
    input: (image) => ({ image, scale: 4, face_enhance: false }),
  },
  denoise: {
    version: "660d922d33153019e8c263a3bba265de882e7f4f70396546b6c9c8f9d47a021a",
    input: (image) => ({ image, task_type: "Color Image Denoising", noise: 15 }),
  },
  deblur: {
    version: "018241a6c880319404eaa2714b764313e27e11f950a7ff0a7b5b37b27b74dcf7",
    input: (image) => ({ image, task_type: "Image Debluring (GoPro)" }),
  },
  "low-light": {
    version: "4328e402cfedafa70ad7cec04412e86ab61832204deccd94108ae5222c9b1ae1",
    input: (image) => ({ image }),
  },
  retouch: {
    version: "cc4956dd26fa5a7185d5660cc9100fab1b8070a1d1654a8bb5eb6d443b020bb2",
    input: (image) => ({
      image,
      upscale: 1,
      face_upsample: true,
      background_enhance: true,
      codeformer_fidelity: 0.7,
    }),
  },
}

// Stateless session using signed tokens (works across serverless instances)
const SESSION_SECRET = process.env.SESSION_SECRET || process.env.APP_PASSWORD || ""
if (!SESSION_SECRET && process.env.NODE_ENV === "production") {
  // Never fall back to a literal in a public repo — that would let anyone forge an admin session.
  throw new Error("FATAL: SESSION_SECRET must be set in production")
}

interface SessionData {
  authenticated: boolean
  userId?: string
  userName?: string
  userEmail?: string
  mustChangePassword?: boolean
  hasCompletedTour?: boolean
  avatarUrl?: string | null
  role?: "admin" | "user"
  expires: number
}

async function createHmac(data: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data))
  return Buffer.from(signature).toString("base64url")
}

async function verifySession(token: string | undefined): Promise<SessionData | null> {
  if (!token) return null
  try {
    const [payload, signature] = token.split(".")
    if (!payload || !signature) return null

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString()) as SessionData
    if (decoded.expires < Date.now()) return null

    const expectedSig = await createHmac(payload)

    // Constant-time comparison to prevent timing attacks
    try {
      const sigBuffer = Buffer.from(signature, "base64url")
      const expectedBuffer = Buffer.from(expectedSig, "base64url")

      if (sigBuffer.length !== expectedBuffer.length) return null

      const isValid = crypto.timingSafeEqual(sigBuffer, expectedBuffer)
      if (!isValid) return null
    } catch {
      return null
    }

    return decoded
  } catch {
    return null
  }
}

async function createSession(data: Omit<SessionData, "expires">): Promise<string> {
  const payload: SessionData = {
    ...data,
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  }
  const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = await createHmac(payloadStr)
  return `${payloadStr}.${signature}`
}

// Check if a non-GET path is exempt from admin-only write access
// These are routes that read-only users are allowed to POST/PATCH/DELETE
// Migration Matrix: jsonb values may arrive double-encoded (drizzle's
// stringify quirk on the Express writer; old rows); normalize on read.
function mmParse(v: unknown): any {
  if (typeof v !== "string") return v
  try { return JSON.parse(v) } catch { return v }
}

// Migration Matrix: human-readable diff between two snapshot data blobs.
// Mirrors computeDiff in packages/server/src/routes/migration.ts.
function mmComputeDiff(prev: any, cur: any): Array<{ kind: string; text: string }> {
  const out: Array<{ kind: string; text: string; mag: number }> = []
  try {
    const pc = new Map((prev.clients || []).map((c: any) => [c.name, c]))
    const cc = new Map((cur.clients || []).map((c: any) => [c.name, c]))
    const pDone = (prev.clients || []).reduce((t: number, c: any) => t + (c.done || 0), 0)
    const cDone = (cur.clients || []).reduce((t: number, c: any) => t + (c.done || 0), 0)
    if (pDone !== cDone)
      out.push({ kind: "pages", text: `${pDone.toLocaleString()} to ${cDone.toLocaleString()} pages done`, mag: Math.abs(cDone - pDone) + 1e6 })
    for (const [name, c] of cc) {
      const p: any = pc.get(name)
      if (!p) { out.push({ kind: "project", text: `new project: ${name}`, mag: 1e5 }); continue }
      if ((p.done || 0) !== (c as any).done)
        out.push({ kind: "project", text: `${name}: ${p.done} to ${(c as any).done} pages done`, mag: Math.abs(((c as any).done || 0) - (p.done || 0)) })
      if (p.verdict !== (c as any).verdict)
        out.push({ kind: "project", text: `${name}: ${p.verdict} to ${(c as any).verdict}`, mag: 1e4 })
    }
    for (const name of pc.keys())
      if (!cc.has(name)) out.push({ kind: "project", text: `project no longer in tracker: ${name}`, mag: 1e5 })
    const pOver = new Set(prev.overview?.over || [])
    const cOver = new Set(cur.overview?.over || [])
    for (const p of cOver) if (!pOver.has(p)) out.push({ kind: "capacity", text: `${p} is now over capacity`, mag: 1e3 })
    for (const p of pOver) if (!cOver.has(p)) out.push({ kind: "capacity", text: `${p} is no longer over capacity`, mag: 1e3 })
  } catch (error) {
    console.error("mm diff computation failed:", error)
  }
  return out.sort((a, b) => b.mag - a.mag).slice(0, 12).map(({ kind, text }) => ({ kind, text }))
}

function isWriteExemptPath(path: string, _method: string): boolean {
  // AI tools — always allowed
  if (path.startsWith("/ai/")) return true
  if (path.startsWith("/companion/")) return true
  if (path.startsWith("/humanizer/")) return true
  if (path.startsWith("/pitch-deck/")) return true
  if (path.startsWith("/meetings/")) return true
  if (path.startsWith("/unified-ai/")) return true
  if (path.startsWith("/proposals/query") || path.startsWith("/proposals/stream")) return true
  // Studio — all operations allowed (ownership enforced per-route)
  if (path.startsWith("/studio/")) return true
  // Conversations — user's own chat history
  if (path.startsWith("/conversations")) return true
  // Feedback — logging only
  if (path === "/feedback" || path === "/feedback/") return true
  // Copy events — audit log only
  if (/^\/search\/answers\/[^/]+\/copy$/.test(path)) return true
  // Usage tracking — any user can mark items as used
  if (/^\/client-success\/testimonials\/[^/]+\/usage$/.test(path)) return true
  if (/^\/client-success\/entries\/[^/]+\/usage$/.test(path)) return true
  if (/^\/client-success\/results\/[^/]+\/usage$/.test(path)) return true
  if (/^\/client-success\/awards\/[^/]+\/usage$/.test(path)) return true
  // RFP scanning — all users can upload, scan, and manage criteria
  if (path.startsWith("/rfp/scan")) return true
  if (path.startsWith("/rfp/extract")) return true
  if (path.startsWith("/rfp/documents")) return true
  // Webpage screenshot — any logged-in user can capture
  if (path === "/screenshot" || path === "/screenshot/") return true
  // URL Scanner — all authenticated users can scan (Client Report feature stays admin-only
  // because the /reports routes are not listed here)
  if (path.startsWith("/scanner")) return true
  // Webinars — any team member can upload GoToWebinar exports ("the more data the better")
  // and edit a registrant's follow-up status / notes / category override inline.
  // Recategorize (POST /webinars/:id/recategorize) and delete (DELETE /webinars/:id)
  // stay admin-only, matching the Express routes in packages/server.
  if (path === "/webinars/upload") return true
  if (/^\/webinars\/[^/]+\/registrants\/[^/]+$/.test(path)) return true
  // Migration Matrix — archive toggle + chat are open to any authenticated
  // user (attributed via session.userName); ingest never reaches this gate
  // (it is handled pre-auth). Matches the Express routes in packages/server.
  if (path.startsWith("/migration/")) return true
  return false
}

// Parse cookies from request
function getCookie(req: VercelRequest, name: string): string | undefined {
  const cookies = req.headers.cookie?.split(";") ?? []
  for (const cookie of cookies) {
    const [key, value] = cookie.trim().split("=")
    if (key === name) return value
  }
  return undefined
}

// ── Rate Limiting (in-memory, per-instance) ──
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const RATE_LIMIT_MAX_REQUESTS = 100 // per IP per window

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now()
  const key = ip
  const entry = rateLimitMap.get(key)

  if (!entry || now > entry.resetTime) {
    // Reset window
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS })
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1 }
  }

  entry.count++
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0 }
  }

  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count }
}

// Keyed limiter for the password reset routes (in-memory, per instance), so the
// public forgot-password form cannot be used to flood someone's inbox.
const resetLimitMap = new Map<string, { count: number; resetTime: number }>()
function resetLimited(key: string, max: number, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now()
  const entry = resetLimitMap.get(key)
  if (!entry || now > entry.resetTime) {
    resetLimitMap.set(key, { count: 1, resetTime: now + windowMs })
    return false
  }
  entry.count++
  return entry.count > max
}

// ── CSRF Protection ──
const CSRF_COOKIE_NAME = "csrf-token"
const CSRF_HEADER_NAME = "x-csrf-token"

function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex")
}

function validateCsrfToken(req: VercelRequest): { valid: boolean; error?: string } {
  // Skip for safe methods
  const safeMethods = ["GET", "HEAD", "OPTIONS"]
  if (safeMethods.includes(req.method || "GET")) {
    return { valid: true }
  }

  const cookieToken = getCookie(req, CSRF_COOKIE_NAME)
  const headerToken = req.headers[CSRF_HEADER_NAME] as string | undefined

  if (!cookieToken) {
    return { valid: false, error: "CSRF token missing. Please refresh the page." }
  }

  if (!headerToken) {
    return { valid: false, error: "CSRF token not provided in request header." }
  }

  // Constant-time comparison
  if (cookieToken.length !== headerToken.length) {
    return { valid: false, error: "Invalid CSRF token." }
  }

  try {
    const match = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
    if (!match) {
      return { valid: false, error: "Invalid CSRF token." }
    }
  } catch {
    return { valid: false, error: "Invalid CSRF token." }
  }

  return { valid: true }
}

// Main handler
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS headers - trim to remove any whitespace/newlines from env var
  const origin = (process.env.CORS_ORIGIN || "*").trim()
  res.setHeader("Access-Control-Allow-Origin", origin)
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS")
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-CSRF-Token")
  res.setHeader("Access-Control-Allow-Credentials", "true")

  if (req.method === "OPTIONS") {
    return res.status(200).end()
  }

  // Manually parse JSON body since bodyParser is disabled (needed for multipart uploads)
  const contentType = req.headers["content-type"] || ""
  if (!contentType.includes("multipart/form-data") && (req.method === "POST" || req.method === "PUT" || req.method === "PATCH" || req.method === "DELETE")) {
    if (!req.body || (typeof req.body !== "object") || Buffer.isBuffer(req.body)) {
      try {
        const chunks: Buffer[] = []
        await new Promise<void>((resolve, reject) => {
          req.on("data", (chunk: Buffer) => chunks.push(chunk))
          req.on("end", () => resolve())
          req.on("error", reject)
        })
        const raw = Buffer.concat(chunks).toString("utf-8")
        if (raw) {
          req.body = JSON.parse(raw)
        } else {
          req.body = {}
        }
      } catch {
        // If JSON parse fails, leave body as-is (could be form-encoded etc.)
        if (!req.body) req.body = {}
      }
    }
  }

  // Rate limiting
  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] || req.headers["x-real-ip"] as string || "unknown"
  const rateLimit = checkRateLimit(ip)
  if (!rateLimit.allowed) {
    return res.status(429).json({ error: "Too many requests, please try again later." })
  }
  res.setHeader("X-RateLimit-Limit", RATE_LIMIT_MAX_REQUESTS.toString())
  res.setHeader("X-RateLimit-Remaining", rateLimit.remaining.toString())

  // Parse path - handle both /api/health and /health patterns
  const rawPath = req.url?.split("?")[0] || "/"
  const path = rawPath.replace(/^\/api/, "") || "/"
  const method = req.method || "GET"
  const sessionToken = getCookie(req, "rfp-session")
  const session = await verifySession(sessionToken)
  const isAuthenticated = session?.authenticated === true

  // CSRF token generation - set cookie if not present
  if (!getCookie(req, CSRF_COOKIE_NAME)) {
    const csrfToken = generateCsrfToken()
    res.setHeader("Set-Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}; Path=/; HttpOnly; ${process.env.NODE_ENV === "production" ? "Secure; " : ""}SameSite=Lax; Max-Age=${4 * 60 * 60}`)
  }

  try {
    // Health check (no auth required)
    if (path === "/health" || path === "/health/") {
      return res.json({
        status: "ok",
        database: db ? "connected" : "not configured",
        timestamp: new Date().toISOString()
      })
    }

    // CSRF token endpoint (public, before auth)
    if (path === "/csrf-token" && method === "GET") {
      let csrfToken = getCookie(req, CSRF_COOKIE_NAME)
      if (!csrfToken) {
        csrfToken = generateCsrfToken()
        res.setHeader("Set-Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${4 * 60 * 60}`)
      }
      return res.json({ csrfToken })
    }

    // Migration Matrix ingest — machine auth via x-mm-ingest-token, the only
    // pre-auth POST besides /auth/*. The 401 below is OUR token check; this
    // route never reaches the session gate. mm_* tables are queried with raw
    // queryClient SQL (like clients / client_success_*), NOT drizzle.
    // Express twin: packages/server/src/routes/migration.ts (ingestHandler).
    if (path === "/migration/ingest" && method === "POST") {
      const mmExpected = process.env.MM_INGEST_TOKEN || ""
      const mmHeader = req.headers["x-mm-ingest-token"]
      const mmA = Buffer.from(typeof mmHeader === "string" ? mmHeader : "")
      const mmB = Buffer.from(mmExpected)
      if (!mmExpected || mmA.length !== mmB.length || !crypto.timingSafeEqual(mmA, mmB)) {
        return res.status(401).json({ error: "Unauthorized" })
      }
      if (!queryClient) return res.status(500).json({ error: "Database not configured" })
      const mmBody = (req.body || {}) as Record<string, unknown>
      if (typeof mmBody !== "object" || Array.isArray(mmBody))
        return res.status(400).json({ error: "JSON object body required" })
      if (JSON.stringify(mmBody).length > 2 * 1024 * 1024)
        return res.status(400).json({ error: "Payload exceeds 2MB cap" })
      // when the run that sent this started reading the spreadsheets ("Sync now" waits on it)
      const { runTag: mmRunTag, withRunTag: mmWithRunTag } = await import("../packages/server/src/services/migrationSync.js")
      const mmTag = mmRunTag(mmBody.run_started_at)
      if (mmBody.heartbeat === true) {
        await queryClient`INSERT INTO mm_ingest_log (outcome, detail) VALUES ('heartbeat', ${mmWithRunTag(String(mmBody.detail || ""), mmTag) ?? ""})`
        return res.json({ ok: true, heartbeat: true })
      }
      const mmProblems: string[] = []
      if (typeof mmBody.contract !== "string" || !/^1\.\d+$/.test(mmBody.contract as string))
        mmProblems.push("contract must be a '1.x' string")
      if (typeof mmBody.generated_at !== "string") mmProblems.push("generated_at missing")
      const mmSf = mmBody.source_files as { tracker?: { sha256?: string }; matrices?: Array<{ sha256?: string }> } | undefined
      if (!mmSf?.tracker || typeof mmSf.tracker.sha256 !== "string") mmProblems.push("source_files.tracker.sha256 missing")
      if (!Array.isArray(mmSf?.matrices)) mmProblems.push("source_files.matrices must be an array")
      const mmData = mmBody.data as { clients?: unknown[]; team?: unknown[]; overview?: unknown } | undefined
      if (!mmData || !Array.isArray(mmData.clients) || !Array.isArray(mmData.team) || !mmData.overview)
        mmProblems.push("data must carry clients[], team[], overview")
      if (!mmBody.facts || typeof mmBody.facts !== "object") mmProblems.push("facts missing")
      if (!Array.isArray(mmBody.findings)) mmProblems.push("findings must be an array")
      if (mmProblems.length) {
        // invalid + dry_run short-circuits before ANY db access (db-pure)
        if (mmBody.dry_run === true) return res.json({ ok: false, would: "rejected", problems: mmProblems })
        await queryClient`INSERT INTO mm_ingest_log (outcome, detail) VALUES ('rejected', ${mmWithRunTag(mmProblems.join("; "), mmTag)})`
        return res.status(400).json({ error: "Invalid snapshot", problems: mmProblems })
      }
      const mmHash = [mmSf!.tracker!.sha256 || "", ...(mmSf!.matrices || []).map((m) => m.sha256 || "").sort()].join("|")
      const mmLatestRows = await queryClient`SELECT id, source_hash, data FROM mm_snapshots ORDER BY created_at DESC LIMIT 1`
      const mmLatest = mmLatestRows[0]
      // dedupe only when source files AND computed data match (parser fixes re-push)
      const mmStored = mmLatest ? mmParse(mmLatest.data) : null
      if (mmStored && typeof mmStored === "object") delete mmStored.source_files   // links are metadata, not data
      const mmSameData = !!mmStored && JSON.stringify(mmStored) === JSON.stringify(mmBody.data)
      const mmWould = mmLatest?.source_hash === mmHash && mmSameData ? "deduped" : "stored"
      if (mmBody.dry_run === true) return res.json({ ok: true, would: mmWould, problems: [] })
      if (mmWould === "deduped") {
        await queryClient`INSERT INTO mm_ingest_log (outcome, snapshot_id, detail) VALUES ('deduped', ${mmLatest!.id}, ${mmWithRunTag(null, mmTag)})`
        return res.json({ ok: true, deduped: true })
      }
      const mmInserted = await queryClient`
        INSERT INTO mm_snapshots (contract, source, source_hash, week_label, data, facts, findings)
        VALUES (${mmBody.contract as string}, ${(mmBody.source as string) || "mac-agent"}, ${mmHash},
                ${(mmBody.week_lbl as string) || null}, ${queryClient.json({ ...(mmBody.data as any), source_files: mmBody.source_files } as any)},
                ${queryClient.json(mmBody.facts as any)}, ${queryClient.json((mmBody.findings as any) || [])})
        RETURNING id`
      const mmNames = ((mmData!.clients || []) as Array<{ name?: unknown }>).map((c) => String(c?.name || "")).filter(Boolean)
      for (const mmName of mmNames) {
        const mmExisting = await queryClient`SELECT id FROM mm_projects WHERE lower(name) = lower(${mmName}) LIMIT 1`
        if (!mmExisting.length) {
          try { await queryClient`INSERT INTO mm_projects (name) VALUES (${mmName})` } catch { /* race, harmless */ }
        }
      }
      await queryClient`INSERT INTO mm_ingest_log (outcome, snapshot_id, detail) VALUES ('stored', ${mmInserted[0]!.id}, ${mmWithRunTag(null, mmTag)})`
      return res.status(201).json({ ok: true, snapshot_id: mmInserted[0]!.id })
    }

    // Migration Matrix morning reports — Vercel cron sends
    // Authorization: Bearer $CRON_SECRET; pre-auth like ingest.
    // Express twin: morningHandler + generateMorningReports.
    // Vercel cron beat. GitHub's own scheduler drops most runs of a */10
    // cron (observed gaps of three to six hours), so the dashboard went stale
    // between edits. Vercel fires reliably, and this just pokes the same
    // repository_dispatch the app's Sync button uses.
    if (path === "/migration/tick" && method === "GET") {
      const tkSecret = process.env.CRON_SECRET || ""
      const tkAuth = String(req.headers.authorization || "")
      const tkExpected = `Bearer ${tkSecret}`
      const tkA = Buffer.from(tkAuth)
      const tkB = Buffer.from(tkExpected)
      if (!tkSecret || tkA.length !== tkB.length || !crypto.timingSafeEqual(tkA, tkB)) {
        return res.status(401).json({ error: "Unauthorized" })
      }
      if (!process.env.GH_DISPATCH_TOKEN) {
        return res.status(503).json({ error: "GH_DISPATCH_TOKEN not configured" })
      }
      try {
        const tkGh = await fetch("https://api.github.com/repos/stamatsit/rfp/dispatches", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.GH_DISPATCH_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
          body: JSON.stringify({ event_type: "mm-sources-updated" }),
        })
        return res.json({ triggered: tkGh.status === 204, status: tkGh.status })
      } catch (tkErr) {
        console.error("migration tick failed:", (tkErr as Error)?.message)
        return res.status(502).json({ error: "dispatch failed" })
      }
    }

    if (path === "/migration/morning" && method === "GET") {
      const mmCronSecret = process.env.CRON_SECRET || ""
      const mmAuth = String(req.headers.authorization || "")
      const mmExpectedAuth = `Bearer ${mmCronSecret}`
      const mmAuthA = Buffer.from(mmAuth)
      const mmAuthB = Buffer.from(mmExpectedAuth)
      if (!mmCronSecret || mmAuthA.length !== mmAuthB.length || !crypto.timingSafeEqual(mmAuthA, mmAuthB)) {
        return res.status(401).json({ error: "Unauthorized" })
      }
      if (!queryClient) return res.status(500).json({ error: "Database not configured" })
      const mmRepOpenai = getOpenAI()
      if (!mmRepOpenai) return res.status(500).json({ error: "AI is not configured" })
      const mmSnapRows = await queryClient`SELECT id, facts FROM mm_snapshots ORDER BY created_at DESC LIMIT 1`
      if (!mmSnapRows.length) return res.status(200).json({ ok: false, error: "No snapshot yet" })
      const mmRepFacts = mmParse(mmSnapRows[0]!.facts)
      const mmFactSheet = JSON.stringify(mmRepFacts)
      const mmRepDate = new Date().toISOString().slice(0, 10)
      const mmPeople: string[] = (mmRepFacts.team_performance || []).map((p: { person: string }) => p.person)
      const mmCrystalPrompt = "Write the migration manager's morning brief from the fact sheet below. The team wants a scan, not a read: no paragraphs, no sentences longer than a line. Format exactly:\nPROJECTS (one line per active project, from projects_table): Name: done/total pages, N left, N assigned this week.\nPEOPLE (one line per person who has anything assigned or done in the current or previous week, from weekly_by_person): Name: N done of N assigned this week, N done of N assigned last week.\nWATCH (0-3 lines, only real problems: a missed deadline, someone over capacity, pages waiting for QA with nobody assigned (projects_table.waiting_on), unmatched matrix initials, a HIGH finding).\nNEXT: one line, one action.\nPlain text, no greeting, no headings other than those four words, **bold** the key numbers. Never use em dashes or en dashes; use commas or colons. USING ONLY the fact sheet; never invent numbers; skip a line rather than guess."
      // reasoning counts against max_completion_tokens: 600 left the manager
      // brief empty (all 600 spent thinking), so each job carries its own budget
      const mmJobs = [
        { audience: "crystal", prompt: mmCrystalPrompt, budget: 2000 },
        ...mmPeople.map((name: string) => ({ audience: name, budget: 900, prompt: `Write ${name}'s morning line from the fact sheet below (weekly_by_person and team_performance). At most three short lines, each on its own line, no paragraphs:\nThis week: N pages assigned on Project (N done so far).\nLast week: N done of N assigned.\nOne short nudge or thanks (under ten words).\nNo greeting, **bold** the numbers. Never use em dashes or en dashes. USING ONLY facts about ${name}; if a number is missing, leave that line out; never invent numbers.` })),
      ]
      // concurrent: sequential calls would blow the 60s serverless budget
      const mmResults = await Promise.allSettled(mmJobs.map(async (j) => {
        const c = await mmRepOpenai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: `${j.prompt}\n\nFACT SHEET:\n${mmFactSheet}` },
            { role: "user", content: "Write the brief." },
          ],
          max_completion_tokens: j.budget,
        })
        const body = (c.choices[0]?.message?.content || "").trim()
        if (!body) throw new Error("empty reply")
        return { audience: j.audience, body }
      }))
      await queryClient`DELETE FROM mm_reports WHERE report_date = ${mmRepDate}`
      let mmWritten = 0
      for (const r of mmResults) {
        if (r.status === "fulfilled") {
          await queryClient`INSERT INTO mm_reports (report_date, audience, body, snapshot_id)
            VALUES (${mmRepDate}, ${r.value.audience}, ${r.value.body}, ${mmSnapRows[0]!.id})`
          mmWritten++
        }
      }
      const mmFailed = mmJobs.filter((_, i) => mmResults[i]?.status === "rejected").map((j) => j.audience)
      await queryClient`DELETE FROM mm_snapshots WHERE created_at < now() - interval '90 days'
        AND id NOT IN (SELECT DISTINCT ON (created_at::date) id FROM mm_snapshots
                       WHERE created_at < now() - interval '90 days'
                       ORDER BY created_at::date, created_at DESC)`
      return res.json({ ok: true, date: mmRepDate, written: mmWritten, failed: mmFailed })
    }

    // Auth routes
    if (path.startsWith("/auth")) {
      if (path === "/auth/login" && method === "POST") {
        const { email, password } = req.body || {}
        if (!email || !password) {
          return res.status(400).json({ error: "Email and password are required" })
        }
        if (!db) return res.status(500).json({ error: "Database not configured" })

        const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1)
        if (!user) {
          return res.status(401).json({ error: "Invalid email or password" })
        }

        const isValid = await bcrypt.compare(password, user.passwordHash)
        if (!isValid) {
          return res.status(401).json({ error: "Invalid email or password" })
        }

        // Update last login
        await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id))

        // Store only a URL path in session (not full base64) to keep cookie under 4KB browser limit
        const avatarUrl = user.avatarUrl ? `/api/auth/avatar/${user.id}` : null
        const userRole = (user.role as "admin" | "user") ?? "user"
        const newSessionToken = await createSession({
          authenticated: true,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          mustChangePassword: user.mustChangePassword,
          hasCompletedTour: user.hasCompletedTour,
          avatarUrl,
          role: userRole,
        })
        res.setHeader("Set-Cookie", `rfp-session=${newSessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`)
        return res.json({
          success: true,
          mustChangePassword: user.mustChangePassword,
          user: { id: user.id, email: user.email, name: user.name, avatarUrl, role: userRole },
        })
      }

      if (path === "/auth/register" && method === "POST") {
        const { firstName, lastName, email, password } = req.body || {}
        if (!firstName || !lastName || !email || !password) {
          return res.status(400).json({ error: "First name, last name, email, and password are required" })
        }
        if (typeof firstName !== "string" || firstName.trim().length < 1) {
          return res.status(400).json({ error: "First name is required" })
        }
        if (typeof lastName !== "string" || lastName.trim().length < 1) {
          return res.status(400).json({ error: "Last name is required" })
        }
        if (typeof email !== "string" || !email.includes("@")) {
          return res.status(400).json({ error: "Valid email is required" })
        }
        const ALLOWED_EMAILS = ["ericyerke@gmail.com"]
        const normalizedEmail = email.toLowerCase().trim()
        if (!normalizedEmail.endsWith("@stamats.com") && !ALLOWED_EMAILS.includes(normalizedEmail)) {
          return res.status(403).json({ error: "Registration is restricted to @stamats.com email addresses" })
        }
        if (typeof password !== "string" || password.length < 8) {
          return res.status(400).json({ error: "Password must be at least 8 characters" })
        }
        if (!db) return res.status(500).json({ error: "Database not configured" })

        const name = `${firstName.trim()} ${lastName.trim()}`

        // Check if email already exists
        const [existing] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1)
        if (existing) {
          return res.status(409).json({ error: "Email already registered" })
        }

        const passwordHash = await bcrypt.hash(password, 12)
        const [newUser] = await db.insert(users).values({
          email: normalizedEmail,
          passwordHash,
          name,
          mustChangePassword: false,
        }).returning()

        const userRole = (newUser.role as "admin" | "user") ?? "user"
        const newSessionToken = await createSession({
          authenticated: true,
          userId: newUser.id,
          userName: newUser.name,
          userEmail: newUser.email,
          mustChangePassword: false,
          hasCompletedTour: false,
          avatarUrl: null,
          role: userRole,
        })
        res.setHeader("Set-Cookie", `rfp-session=${newSessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`)
        return res.status(201).json({
          success: true,
          user: { id: newUser.id, email: newUser.email, name: newUser.name, avatarUrl: null, role: userRole },
        })
      }

      if (path === "/auth/logout" && method === "POST") {
        res.setHeader("Set-Cookie", "rfp-session=; Path=/; HttpOnly; Secure; Max-Age=0")
        return res.json({ success: true })
      }

      // Forgot password — always 200 (no account enumeration). Runs here, before
      // the CSRF gate, like login/register: the requester is not authenticated.
      if (path === "/auth/forgot-password" && method === "POST") {
        const generic = { message: "If an account exists for that email, a reset link is on its way." }
        try {
          const email = String(req.body?.email || "").trim().toLowerCase()
          if (!email) return res.status(400).json({ error: "Email is required" })
          if (resetLimited(`forgot-ip:${ip}`, 5) || resetLimited(`forgot-email:${email}`, 3)) {
            return res.status(429).json({ error: "Too many reset requests. Please try again later." })
          }
          if (db) {
            const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
            if (user) {
              const { signResetToken, sendResetEmail } = await import("../packages/server/src/lib/passwordReset.js")
              const token = signResetToken(user.id, user.passwordHash)
              // ai.stamats.com is production. Never fall back to app.stamats.com:
              // it redirects to the retired app on the legacy database.
              const base = process.env.APP_URL || "https://ai.stamats.com"
              const resetUrl = `${base}/reset-password?token=${encodeURIComponent(token)}`
              await sendResetEmail(user.email, user.name, resetUrl)
            }
          }
          return res.json(generic)
        } catch (err: any) {
          console.error("Forgot-password failed:", err?.message)
          return res.json(generic) // never leak existence via error
        }
      }

      // Reset password — verifies the signed token against the CURRENT hash so a
      // used/stale link is rejected, then sets the new password.
      if (path === "/auth/reset-password" && method === "POST") {
        if (resetLimited(`reset-ip:${ip}`, 10)) {
          return res.status(429).json({ error: "Too many attempts. Please try again later." })
        }
        const { token, password } = req.body || {}
        if (!token || typeof token !== "string") return res.status(400).json({ error: "Reset token is required" })
        if (!password || typeof password !== "string" || password.length < 8) {
          return res.status(400).json({ error: "New password must be at least 8 characters" })
        }
        if (!db) return res.status(503).json({ error: "Database unavailable" })
        try {
          const { parseResetToken, passwordFingerprint } = await import("../packages/server/src/lib/passwordReset.js")
          const claims = parseResetToken(token)
          if (!claims) return res.status(400).json({ error: "This reset link is invalid or has expired. Request a new one." })
          const [user] = await db.select().from(users).where(eq(users.id, claims.userId)).limit(1)
          if (!user || passwordFingerprint(user.passwordHash) !== claims.pwFingerprint) {
            return res.status(400).json({ error: "This reset link is invalid or has already been used. Request a new one." })
          }
          const newHash = await bcrypt.hash(password, 12)
          await db.update(users).set({ passwordHash: newHash, mustChangePassword: false, updatedAt: new Date() }).where(eq(users.id, user.id))
          return res.json({ success: true })
        } catch (err: any) {
          console.error("Reset-password failed:", err?.message)
          return res.status(500).json({ error: "Failed to reset password" })
        }
      }

      if (path === "/auth/status") {
        if (!isAuthenticated || !session) {
          return res.json({ authenticated: false, user: null, mustChangePassword: false, loginTime: null })
        }
        // Always look up fresh user data from DB for name + avatar + tour status
        let userName = session.userName
        let userEmail = session.userEmail
        let avatarUrl: string | null = session.avatarUrl || null
        let hasCompletedTour = session.hasCompletedTour ?? false
        let role: "admin" | "user" = (session.role as "admin" | "user") ?? "user"
        if (session.userId && db) {
          const [dbUser] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1)
          if (dbUser) {
            userName = dbUser.name
            userEmail = dbUser.email
            avatarUrl = dbUser.avatarUrl ? `/api/auth/avatar/${session.userId}` : null
            hasCompletedTour = dbUser.hasCompletedTour
            role = (dbUser.role as "admin" | "user") ?? "user"
          }
        }
        return res.json({
          authenticated: true,
          user: {
            id: session.userId,
            email: userEmail || session.userEmail,
            name: userName || userEmail || "User",
            avatarUrl,
            hasCompletedTour,
            role,
          },
          mustChangePassword: session.mustChangePassword || false,
          loginTime: null,
        })
      }

      if (path === "/auth/change-password" && method === "POST") {
        if (!isAuthenticated || !session?.userId || !db) {
          return res.status(401).json({ error: "Authentication required" })
        }
        const { currentPassword, newPassword } = req.body || {}
        if (!currentPassword || !newPassword) {
          return res.status(400).json({ error: "Current and new passwords are required" })
        }
        if (newPassword.length < 8) {
          return res.status(400).json({ error: "New password must be at least 8 characters" })
        }
        const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1)
        if (!user) return res.status(401).json({ error: "User not found" })
        const isValid = await bcrypt.compare(currentPassword, user.passwordHash)
        if (!isValid) return res.status(401).json({ error: "Current password is incorrect" })
        const newHash = await bcrypt.hash(newPassword, 12)
        await db.update(users).set({ passwordHash: newHash, mustChangePassword: false, updatedAt: new Date() }).where(eq(users.id, user.id))
        // Issue new session token with mustChangePassword=false
        const newSessionToken = await createSession({
          authenticated: true,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          mustChangePassword: false,
          hasCompletedTour: user.hasCompletedTour,
          avatarUrl: user.avatarUrl ? `/api/auth/avatar/${user.id}` : null,
          role: (user.role as "admin" | "user") ?? "user",
        })
        res.setHeader("Set-Cookie", `rfp-session=${newSessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`)
        return res.json({ success: true })
      }

      // Complete tour
      if (path === "/auth/complete-tour" && method === "POST") {
        if (!isAuthenticated || !session?.userId || !db) {
          return res.status(401).json({ error: "Authentication required" })
        }
        await db.update(users).set({ hasCompletedTour: true, updatedAt: new Date() }).where(eq(users.id, session.userId))
        const newSessionToken = await createSession({
          authenticated: true,
          userId: session.userId,
          userName: session.userName,
          userEmail: session.userEmail,
          mustChangePassword: session.mustChangePassword ?? false,
          hasCompletedTour: true,
          avatarUrl: session.avatarUrl,
          role: session.role ?? "user",
        })
        res.setHeader("Set-Cookie", `rfp-session=${newSessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`)
        return res.json({ success: true })
      }

      // Reset tour
      if (path === "/auth/reset-tour" && method === "POST") {
        if (!isAuthenticated || !session?.userId || !db) {
          return res.status(401).json({ error: "Authentication required" })
        }
        await db.update(users).set({ hasCompletedTour: false, updatedAt: new Date() }).where(eq(users.id, session.userId))
        const newSessionToken = await createSession({
          authenticated: true,
          userId: session.userId,
          userName: session.userName,
          userEmail: session.userEmail,
          mustChangePassword: session.mustChangePassword ?? false,
          hasCompletedTour: false,
          avatarUrl: session.avatarUrl,
          role: session.role ?? "user",
        })
        res.setHeader("Set-Cookie", `rfp-session=${newSessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`)
        return res.json({ success: true })
      }

      // Avatar routes
      if (path.startsWith("/auth/avatar")) {
        // GET /auth/avatar/:userId — redirect to stored avatar
        const avatarMatch = path.match(/^\/auth\/avatar\/([^/]+)$/)
        if (avatarMatch && method === "GET") {
          const userId = avatarMatch[1]
          if (!db) return res.status(500).json({ error: "Database not configured" })
          const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
          if (!u?.avatarUrl) return res.status(404).json({ error: "No avatar" })
          // avatarUrl is a data URL (data:image/webp;base64,...) — serve the bytes directly
          const dataUrlMatch = u.avatarUrl.match(/^data:(image\/\w+);base64,(.+)$/)
          if (dataUrlMatch) {
            const mimeType = dataUrlMatch[1]
            const buffer = Buffer.from(dataUrlMatch[2], "base64")
            res.setHeader("Content-Type", mimeType)
            res.setHeader("Cache-Control", "public, max-age=3600")
            return res.send(buffer)
          }
          // Fallback: if it's a regular URL, redirect
          return res.redirect(302, u.avatarUrl)
        }

        // POST /auth/avatar — upload to Supabase storage
        // Accepts JSON: { image: "data:image/webp;base64,..." } or { image: "<base64>" }
        if (method === "POST") {
          if (!isAuthenticated || !session?.userId) {
            return res.status(401).json({ error: "Authentication required" })
          }
          if (!db) {
            return res.status(500).json({ error: "Database not configured" })
          }

          const { image } = req.body || {}
          if (!image || typeof image !== "string") {
            return res.status(400).json({ error: "Expected JSON body with 'image' as base64 data URL" })
          }

          // Parse data URL: "data:image/webp;base64,AAAA..."
          const dataUrlMatch = image.match(/^data:(image\/\w+);base64,(.+)$/)
          let fileMimeType = "image/webp"
          let base64Data: string
          if (dataUrlMatch) {
            fileMimeType = dataUrlMatch[1]
            base64Data = dataUrlMatch[2]
          } else {
            // Assume raw base64
            base64Data = image
          }

          const fileBuffer = Buffer.from(base64Data, "base64")
          if (fileBuffer.length === 0) {
            return res.status(400).json({ error: "Empty image data" })
          }
          if (fileBuffer.length > 2 * 1024 * 1024) {
            return res.status(400).json({ error: "File too large (max 2MB)" })
          }

          // Store as data URL directly in DB (small cropped images, typically <50KB)
          const dataUrl = `data:${fileMimeType};base64,${fileBuffer.toString("base64")}`
          await db.update(users).set({ avatarUrl: dataUrl, updatedAt: new Date() }).where(eq(users.id, session.userId))

          return res.json({ success: true, avatarUrl: `/api/auth/avatar/${session.userId}` })
        }

        // DELETE /auth/avatar — clear from DB
        if (method === "DELETE") {
          if (!isAuthenticated || !session?.userId) {
            return res.status(401).json({ error: "Authentication required" })
          }
          if (!db) {
            return res.status(500).json({ error: "Database not configured" })
          }

          await db.update(users).set({ avatarUrl: null, updatedAt: new Date() }).where(eq(users.id, session.userId))

          return res.json({ success: true })
        }

        return res.status(405).json({ error: "Method not allowed" })
      }
    }

    // Every route requires authentication. Client-success reads were previously
    // exempt here, which served testimonials (including unapproved drafts) and the
    // full client list to the public internet — the Express server never allowed
    // this, so it was invisible in local dev.
    if (!isAuthenticated) {
      return res.status(401).json({ error: "Unauthorized" })
    }

    // Write access check for non-admin users (read-only users can only use GET + exempt POST routes)
    // Always check the DB for the latest role (session cookie may be stale)
    let effectiveRole = session?.role
    if (method !== "GET" && effectiveRole !== "admin" && session?.userId && db) {
      const [dbUser] = await db.select({ role: users.role }).from(users).where(eq(users.id, session.userId)).limit(1)
      if (dbUser) effectiveRole = dbUser.role
    }
    if (method !== "GET" && effectiveRole !== "admin") {
      const isExempt = isWriteExemptPath(path, method)
      if (!isExempt) {
        return res.status(403).json({ error: "Write access requires admin role" })
      }
    }

    // CSRF validation for authenticated state-changing requests
    const csrfValidation = validateCsrfToken(req)
    if (!csrfValidation.valid) {
      return res.status(403).json({ error: csrfValidation.error })
    }

    if (!db) {
      return res.status(500).json({ error: "Database not configured" })
    }

    // Topics routes
    if (path === "/topics" || path === "/topics/") {
      if (method === "GET") {
        const allTopics = await db.select().from(topics).orderBy(topics.name)
        return res.json(allTopics)
      }
      if (method === "POST") {
        const { name, displayName } = req.body || {}
        const [newTopic] = await db.insert(topics).values({ name, displayName: displayName || name }).returning()
        return res.json(newTopic)
      }
    }

    // GET/DELETE /topics/:id
    const topicIdMatch = path.match(/^\/topics\/([^/]+)$/)
    if (topicIdMatch) {
      const topicId = topicIdMatch[1]
      if (method === "GET") {
        const [topic] = await db.select().from(topics).where(eq(topics.id, topicId)).limit(1)
        if (!topic) return res.status(404).json({ error: "Topic not found" })
        return res.json(topic)
      }
      if (method === "DELETE") {
        const [topic] = await db.select().from(topics).where(eq(topics.id, topicId)).limit(1)
        if (!topic) return res.status(404).json({ error: "Topic not found" })
        await db.delete(topics).where(eq(topics.id, topicId))
        return res.json({ success: true, message: "Topic deleted" })
      }
    }

    // Answers routes
    if (path === "/answers" || path === "/answers/") {
      if (method === "GET") {
        const reqLimit = Math.min(Math.max(1, Number(req.query?.limit) || 200), 500)
        const reqOffset = Math.max(0, Number(req.query?.offset) || 0)
        const allAnswers = await db.select().from(answerItems).orderBy(desc(answerItems.createdAt)).limit(reqLimit).offset(reqOffset)
        return res.json(allAnswers)
      }
    }

    // PUT /answers/:id - update answer
    const answerUpdateMatch = path.match(/^\/answers\/([^/]+)$/)
    if (answerUpdateMatch && method === "PUT") {
      const answerId = answerUpdateMatch[1]
      const { question, answer, topicId, subtopic, status, tags } = req.body || {}

      const [existing] = await db.select().from(answerItems).where(eq(answerItems.id, answerId))
      if (!existing) return res.status(404).json({ error: "Answer not found" })

      // Build update object
      const updates: Record<string, unknown> = {}
      if (question !== undefined && question !== existing.question) updates.question = question.trim()
      if (answer !== undefined && answer !== existing.answer) updates.answer = answer.trim()
      if (topicId !== undefined && topicId !== existing.topicId) updates.topicId = topicId
      if (subtopic !== undefined && subtopic !== existing.subtopic) updates.subtopic = subtopic?.trim()
      if (status !== undefined && status !== existing.status) updates.status = status
      if (tags !== undefined) {
        const normalized = [...new Set(tags.map((t: string) => t.toLowerCase().trim()).filter((t: string) => t.length > 0))]
        if (JSON.stringify(normalized) !== JSON.stringify(existing.tags)) updates.tags = normalized
      }

      // Regenerate fingerprint if question or topic changed
      let topicName: string | undefined
      if (topicId && topicId !== existing.topicId) {
        const [topic] = await db.select().from(topics).where(eq(topics.id, topicId))
        if (!topic) return res.status(400).json({ error: "Invalid topic ID" })
        topicName = topic.name
      } else if (question && question.trim() !== existing.question) {
        const [topic] = await db.select().from(topics).where(eq(topics.id, existing.topicId))
        if (topic) topicName = topic.name
      }
      if (topicName) {
        const normalizedQ = (updates.question as string ?? existing.question).toLowerCase().trim().replace(/\s+/g, " ")
        const normalizedT = topicName.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-")
        updates.fingerprint = crypto.createHash("sha256").update(`${normalizedQ}|${normalizedT}`).digest("hex").slice(0, 16)
      }

      if (Object.keys(updates).length === 0) return res.json(existing)

      updates.updatedAt = new Date()
      const [updated] = await db.update(answerItems).set(updates).where(eq(answerItems.id, answerId)).returning()

      // Create version record
      if (updated) {
        const [maxV] = await db.select({ maxVersion: sql<number>`COALESCE(MAX(version_number), 0)` }).from(answerItemVersions).where(eq(answerItemVersions.answerItemId, answerId))
        const nextVersion = (maxV?.maxVersion ?? 0) + 1
        await db.insert(answerItemVersions).values({
          answerItemId: updated.id,
          question: updated.question,
          answer: updated.answer,
          topicId: updated.topicId,
          subtopic: updated.subtopic,
          status: updated.status,
          tags: updated.tags,
          versionNumber: nextVersion,
          createdBy: session?.userName ?? "unknown",
        })
      }

      return res.json(updated)
    }

    // POST /answers/:id/fork - save as new entry + record fork in source history
    const answerForkMatch = path.match(/^\/answers\/([^/]+)\/fork$/)
    if (answerForkMatch && method === "POST") {
      const sourceId = answerForkMatch[1]
      const { question, answer, topicId, subtopic, status, tags } = req.body || {}
      if (!question?.trim()) return res.status(400).json({ error: "Question is required" })
      if (!answer?.trim()) return res.status(400).json({ error: "Answer is required" })
      if (!topicId) return res.status(400).json({ error: "Topic is required" })
      const [topic] = await db.select().from(topics).where(eq(topics.id, topicId))
      if (!topic) return res.status(400).json({ error: "Invalid topic ID" })
      const [source] = await db.select().from(answerItems).where(eq(answerItems.id, sourceId))
      if (!source) return res.status(404).json({ error: "Source answer not found" })

      // Fingerprint: same hash pattern as PUT handler
      const normalizedQ = question.trim().toLowerCase().replace(/\s+/g, " ")
      const normalizedT = topic.name.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-")
      const fingerprint = crypto.createHash("sha256").update(`${normalizedQ}|${normalizedT}|fork|${Date.now()}`).digest("hex").slice(0, 16)

      const [newAnswer] = await db.insert(answerItems).values({
        question: question.trim(),
        answer: answer.trim(),
        topicId,
        subtopic: subtopic?.trim() ?? null,
        status: status || "Draft",
        tags: tags || [],
        fingerprint,
      }).returning()

      // Initial version for the new entry
      await db.insert(answerItemVersions).values({
        answerItemId: newAnswer.id,
        question: newAnswer.question,
        answer: newAnswer.answer,
        topicId: newAnswer.topicId,
        subtopic: newAnswer.subtopic,
        status: newAnswer.status,
        tags: newAnswer.tags,
        versionNumber: 1,
        createdBy: session?.userName ?? "unknown",
      })

      // Fork version record on the source
      const [maxVer] = await db.select({ max: sql<number>`COALESCE(MAX(version_number), 0)` })
        .from(answerItemVersions).where(eq(answerItemVersions.answerItemId, sourceId))
      await db.insert(answerItemVersions).values({
        answerItemId: sourceId,
        question: source.question,
        answer: source.answer,
        topicId: source.topicId,
        subtopic: source.subtopic,
        status: source.status,
        tags: source.tags,
        versionNumber: (maxVer?.max ?? 0) + 1,
        createdBy: session?.userName ?? "unknown",
        forkedToId: newAnswer.id,
      })

      return res.status(201).json(newAnswer)
    }

    // GET /answers/:id/versions - get version history
    const answerVersionsMatch = path.match(/^\/answers\/([^/]+)\/versions$/)
    if (answerVersionsMatch && method === "GET") {
      const answerId = answerVersionsMatch[1]
      const [existing] = await db.select().from(answerItems).where(eq(answerItems.id, answerId))
      if (!existing) return res.status(404).json({ error: "Answer not found" })
      const versions = await db.select().from(answerItemVersions)
        .where(eq(answerItemVersions.answerItemId, answerId))
        .orderBy(answerItemVersions.versionNumber)
      return res.json(versions)
    }

    // DELETE /answers/:id - delete answer
    const answerDeleteMatch = path.match(/^\/answers\/([^/]+)$/)
    if (answerDeleteMatch && method === "DELETE") {
      const answerId = answerDeleteMatch[1]
      const [existing] = await db.select().from(answerItems).where(eq(answerItems.id, answerId))
      if (!existing) return res.status(404).json({ error: "Answer not found" })
      await db.delete(answerItems).where(eq(answerItems.id, answerId))
      return res.json({ success: true, message: "Answer deleted successfully" })
    }

    // ─── Import Wizard routes ──────────
    if (path.startsWith("/import")) {
      // POST /import/preview — upload .xlsx and preview what will be imported
      if (path === "/import/preview" && method === "POST") {
        try {
          const { buffer, filename } = await readMultipartXlsx(req)
          const importService = await import("../packages/server/src/services/importService.js")
          const preview = await importService.previewImportFromBuffer(buffer)
          return res.json({ ...preview, filename })
        } catch (err: any) {
          console.error("Error previewing import:", err?.message || err)
          const message = err instanceof Error ? err.message : "Failed to preview import"
          return res.status(400).json({ error: message })
        }
      }

      // POST /import/execute — upload .xlsx and execute the import
      if (path === "/import/execute" && method === "POST") {
        try {
          const { buffer, filename } = await readMultipartXlsx(req)
          const importService = await import("../packages/server/src/services/importService.js")
          const result = await importService.executeImportFromBuffer(buffer, filename)
          return res.json({ ...result, filename })
        } catch (err: any) {
          console.error("Error executing import:", err?.message || err)
          const message = err instanceof Error ? err.message : "Failed to execute import"
          return res.status(500).json({ error: message })
        }
      }

      // POST /import/preview-sample — preview using a local file path (dev/test)
      if (path === "/import/preview-sample" && method === "POST") {
        try {
          const { filePath } = req.body || {}
          if (!filePath || typeof filePath !== "string") {
            return res.status(400).json({ error: "filePath is required" })
          }
          const importService = await import("../packages/server/src/services/importService.js")
          const preview = await importService.previewImport(filePath)
          const pathMod = await import("path")
          return res.json({ ...preview, filename: pathMod.default.basename(filePath) })
        } catch (err: any) {
          console.error("Error previewing sample import:", err?.message || err)
          return res.status(400).json({ error: "Failed to preview import" })
        }
      }

      // POST /import/execute-sample — execute using a local file path (dev/test)
      if (path === "/import/execute-sample" && method === "POST") {
        try {
          const { filePath } = req.body || {}
          if (!filePath || typeof filePath !== "string") {
            return res.status(400).json({ error: "filePath is required" })
          }
          const importService = await import("../packages/server/src/services/importService.js")
          const result = await importService.executeImport(filePath)
          const pathMod = await import("path")
          return res.json({ ...result, filename: pathMod.default.basename(filePath) })
        } catch (err: any) {
          console.error("Error executing sample import:", err?.message || err)
          return res.status(500).json({ error: "Failed to execute import" })
        }
      }
    }

    // Search routes
    if (path.startsWith("/search")) {
      // GET /search/answers - list/search answers
      if ((path === "/search/answers" || path === "/search/answers/") && method === "GET") {
        const query = (req.query?.q as string) || ""
        const topicId = req.query?.topicId as string
        const status = req.query?.status as string
        const limit = parseInt(req.query?.limit as string) || 0

        let queryBuilder = db.select().from(answerItems)

        const conditions = []
        if (query) {
          conditions.push(or(
            ilike(answerItems.question, `%${query}%`),
            ilike(answerItems.answer, `%${query}%`)
          ))
        }
        if (topicId) {
          conditions.push(eq(answerItems.topicId, topicId))
        }
        if (status) {
          conditions.push(eq(answerItems.status, status))
        }

        let results
        if (conditions.length > 0) {
          const whereClause = conditions.length === 1 ? conditions[0] : sql`${conditions[0]} AND ${conditions.slice(1).map(c => c).join(' AND ')}`
          results = await db.select().from(answerItems)
            .where(conditions.length === 1 ? conditions[0]! : sql`${sql.join(conditions, sql` AND `)}`)
            .orderBy(desc(answerItems.createdAt))
            .limit(limit || 10000)
        } else {
          results = await db.select().from(answerItems)
            .orderBy(desc(answerItems.createdAt))
            .limit(limit || 10000)
        }

        return res.json(results)
      }

      // GET /search/photos - list/search photos
      if ((path === "/search/photos" || path === "/search/photos/") && method === "GET") {
        const query = (req.query?.q as string) || ""
        const topicId = req.query?.topicId as string
        const status = req.query?.status as string
        const limit = parseInt(req.query?.limit as string) || 0

        const conditions = []
        if (query) {
          conditions.push(or(
            ilike(photoAssets.displayTitle, `%${query}%`),
            ilike(photoAssets.description, `%${query}%`),
            ilike(photoAssets.originalFilename, `%${query}%`)
          ))
        }
        if (topicId) {
          conditions.push(eq(photoAssets.topicId, topicId))
        }
        if (status) {
          conditions.push(eq(photoAssets.status, status))
        }

        let results
        if (conditions.length > 0) {
          results = await db.select().from(photoAssets)
            .where(conditions.length === 1 ? conditions[0]! : sql`${sql.join(conditions, sql` AND `)}`)
            .orderBy(desc(photoAssets.createdAt))
            .limit(limit || 10000)
        } else {
          results = await db.select().from(photoAssets)
            .orderBy(desc(photoAssets.createdAt))
            .limit(limit || 10000)
        }

        // Batch-generate signed URLs
        if (supabase && results.length > 0) {
          const paths = results.map((p: any) => {
            const ext = p.originalFilename?.match(/\.([^.]+)$/)?.[1] || "png"
            return `${p.storageKey}.${ext}`
          })
          const { data: signedData } = await supabase.storage
            .from("photo-assets")
            .createSignedUrls(paths, 3600)

          if (signedData) {
            return res.json(results.map((p: any, i: number) => ({
              ...p,
              fileUrl: signedData[i]?.signedUrl || null,
            })))
          }
        }

        return res.json(results)
      }

      // GET /search/answers/:id - get single answer with linked photos (single JOIN query)
      const answerMatch = path.match(/^\/search\/answers\/([^/]+)$/)
      if (answerMatch && method === "GET") {
        const [answer] = await db.select().from(answerItems).where(eq(answerItems.id, answerMatch[1]))
        if (!answer) return res.status(404).json({ error: "Answer not found" })
        const linkedPhotos = await db.select({ photo: photoAssets })
          .from(linksAnswerPhoto)
          .innerJoin(photoAssets, eq(linksAnswerPhoto.photoAssetId, photoAssets.id))
          .where(eq(linksAnswerPhoto.answerItemId, answerMatch[1]))
        return res.json({ ...answer, linkedPhotos: linkedPhotos.map(r => r.photo) })
      }

      // GET /search/photos/:id - get single photo with linked answers (single JOIN query)
      const photoMatch = path.match(/^\/search\/photos\/([^/]+)$/)
      if (photoMatch && method === "GET") {
        const [photo] = await db.select().from(photoAssets).where(eq(photoAssets.id, photoMatch[1]))
        if (!photo) return res.status(404).json({ error: "Photo not found" })
        const linkedAnswers = await db.select({ answer: answerItems })
          .from(linksAnswerPhoto)
          .innerJoin(answerItems, eq(linksAnswerPhoto.answerItemId, answerItems.id))
          .where(eq(linksAnswerPhoto.photoAssetId, photoMatch[1]))
        let fileUrl: string | null = null
        if (supabase) {
          const ext = (photo as any).originalFilename?.match(/\.([^.]+)$/)?.[1] || "png"
          const { data } = await supabase.storage.from("photo-assets").createSignedUrls([`${(photo as any).storageKey}.${ext}`], 3600)
          fileUrl = data?.[0]?.signedUrl || null
        }
        return res.json({ ...photo, fileUrl, linkedAnswers: linkedAnswers.map(r => r.answer) })
      }

      // POST /search/answers/:id/copy - log copy event + increment usage count
      const copyMatch = path.match(/^\/search\/answers\/([^/]+)\/copy$/)
      if (copyMatch && method === "POST") {
        const answerId = copyMatch[1]
        try {
          await db.update(answerItems).set({ usageCount: sql`${answerItems.usageCount} + 1`, lastUsedAt: new Date() }).where(eq(answerItems.id, answerId))
        } catch { /* best-effort */ }
        return res.json({ success: true })
      }

      // POST /search/link - link answer to photo
      if ((path === "/search/link" || path === "/search/link/") && method === "POST") {
        const { answerId, photoId } = req.body || {}
        if (!answerId || !photoId) return res.status(400).json({ error: "answerId and photoId are required" })
        const [existingAnswer] = await db.select().from(answerItems).where(eq(answerItems.id, answerId))
        if (!existingAnswer) return res.status(404).json({ error: "Answer not found" })
        const [existingPhoto] = await db.select().from(photoAssets).where(eq(photoAssets.id, photoId))
        if (!existingPhoto) return res.status(404).json({ error: "Photo not found" })
        const [existingLink] = await db.select().from(linksAnswerPhoto).where(and(eq(linksAnswerPhoto.answerItemId, answerId), eq(linksAnswerPhoto.photoAssetId, photoId)))
        if (existingLink) return res.json(existingLink)
        const [link] = await db.insert(linksAnswerPhoto).values({ answerItemId: answerId, photoAssetId: photoId, createdBy: session?.userName ?? "unknown" }).returning()
        return res.json(link)
      }

      // DELETE /search/link - unlink answer from photo
      if ((path === "/search/link" || path === "/search/link/") && method === "DELETE") {
        const { answerId, photoId } = req.body || {}
        if (!answerId || !photoId) return res.status(400).json({ error: "answerId and photoId are required" })
        await db.delete(linksAnswerPhoto).where(and(eq(linksAnswerPhoto.answerItemId, answerId), eq(linksAnswerPhoto.photoAssetId, photoId)))
        return res.json({ success: true })
      }

      // GET /search/answers/:id/photos - get linked photos (single JOIN query)
      const linkedPhotosMatch = path.match(/^\/search\/answers\/([^/]+)\/photos$/)
      if (linkedPhotosMatch && method === "GET") {
        const photos = await db.select({ photo: photoAssets })
          .from(linksAnswerPhoto)
          .innerJoin(photoAssets, eq(linksAnswerPhoto.photoAssetId, photoAssets.id))
          .where(eq(linksAnswerPhoto.answerItemId, linkedPhotosMatch[1]))
        const photoList = photos.map(r => r.photo)
        if (supabase && photoList.length > 0) {
          const paths = photoList.map((p: any) => {
            const ext = p.originalFilename?.match(/\.([^.]+)$/)?.[1] || "png"
            return `${p.storageKey}.${ext}`
          })
          const { data: signedData } = await supabase.storage.from("photo-assets").createSignedUrls(paths, 3600)
          if (signedData) {
            return res.json(photoList.map((p: any, i: number) => ({ ...p, fileUrl: signedData[i]?.signedUrl || null })))
          }
        }
        return res.json(photoList)
      }

      // GET /search/photos/:id/answers - get linked answers (single JOIN query)
      const linkedAnswersMatch = path.match(/^\/search\/photos\/([^/]+)\/answers$/)
      if (linkedAnswersMatch && method === "GET") {
        const answers = await db.select({ answer: answerItems })
          .from(linksAnswerPhoto)
          .innerJoin(answerItems, eq(linksAnswerPhoto.answerItemId, answerItems.id))
          .where(eq(linksAnswerPhoto.photoAssetId, linkedAnswersMatch[1]))
        return res.json(answers.map(r => r.answer))
      }

      // Combined search (original route) with relevance scoring
      if ((path === "/search" || path === "/search/") && method === "GET") {
        const query = (req.query?.q as string) || ""
        const type = (req.query?.type as string) || "all"
        const topicId = req.query?.topicId as string
        const status = req.query?.status as string
        const limit = Math.min(parseInt(req.query?.limit as string) || 50, 200)
        const offset = parseInt(req.query?.offset as string) || 0

        // Run answers and photos queries in parallel
        const [answersResult, photosResult] = await Promise.all([
          // --- ANSWERS ---
          (async () => {
            if (type !== "all" && type !== "answers") return { rows: [], total: 0 }

            const conditions: ReturnType<typeof sql>[] = []
            if (query) {
              conditions.push(sql`(
                answer_items.question ILIKE ${'%' + query + '%'}
                OR answer_items.answer ILIKE ${'%' + query + '%'}
              )`)
            }
            if (topicId) conditions.push(sql`answer_items.topic_id = ${topicId}`)
            if (status) conditions.push(sql`answer_items.status = ${status}`)

            const where = conditions.length > 0
              ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
              : sql``

            // Single query: count + paginated rows via window function
            const rows = await db.execute(sql`
              SELECT *, COUNT(*) OVER()::int AS _total
              FROM answer_items
              ${where}
              ORDER BY created_at DESC
              LIMIT ${limit} OFFSET ${offset}
            `)

            const total = (rows[0] as any)?._total ?? 0
            return {
              rows: rows.map((r: any) => ({
                id: r.id,
                question: r.question,
                answer: r.answer,
                topicId: r.topic_id,
                subtopic: r.subtopic,
                status: r.status,
                tags: r.tags ?? [],
                usageCount: r.usage_count ?? 0,
                lastUsedAt: r.last_used_at,
                createdAt: r.created_at,
                updatedAt: r.updated_at,
                createdBy: r.created_by,
                linkedPhotosCount: r.linked_photos_count ?? 0,
              })),
              total,
            }
          })(),

          // --- PHOTOS ---
          (async () => {
            if (type !== "all" && type !== "photos") return { rows: [], total: 0 }

            const conditions: ReturnType<typeof sql>[] = []
            if (query) {
              conditions.push(sql`(
                photo_assets.display_title ILIKE ${'%' + query + '%'}
                OR photo_assets.description ILIKE ${'%' + query + '%'}
                OR photo_assets.original_filename ILIKE ${'%' + query + '%'}
              )`)
            }
            if (topicId) conditions.push(sql`photo_assets.topic_id = ${topicId}`)
            if (status) conditions.push(sql`photo_assets.status = ${status}`)

            const where = conditions.length > 0
              ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
              : sql``

            const rows = await db.execute(sql`
              SELECT *, COUNT(*) OVER()::int AS _total
              FROM photo_assets
              ${where}
              ORDER BY created_at DESC
              LIMIT ${limit} OFFSET ${offset}
            `)

            const total = (rows[0] as any)?._total ?? 0
            const photos = rows.map((r: any) => ({
              id: r.id,
              displayTitle: r.display_title,
              storageKey: r.storage_key,
              originalFilename: r.original_filename,
              mimeType: r.mime_type,
              topicId: r.topic_id,
              status: r.status,
              tags: r.tags ?? [],
              description: r.description,
              createdAt: r.created_at,
              updatedAt: r.updated_at,
              createdBy: r.created_by,
              linkedAnswersCount: r.linked_answers_count ?? 0,
              fileUrl: null as string | null,
            }))

            // Batch signed URLs in the same parallel branch
            if (supabase && photos.length > 0) {
              const paths = photos.map((p: any) => {
                const ext = p.originalFilename?.match(/\.([^.]+)$/)?.[1] || "png"
                return `${p.storageKey}.${ext}`
              })
              const { data: signedData } = await supabase.storage.from("photo-assets").createSignedUrls(paths, 3600)
              return {
                rows: photos.map((p, i) => ({ ...p, fileUrl: signedData?.[i]?.signedUrl ?? null })),
                total,
              }
            }

            return { rows: photos, total }
          })(),
        ])

        return res.json({
          answers: answersResult.rows,
          photos: photosResult.rows,
          totalAnswers: answersResult.total,
          totalPhotos: photosResult.total,
        })
      }
    }

    // AI routes
    if (path.startsWith("/ai")) {
      // AI status check
      if (path === "/ai/status" && method === "GET") {
        return res.json({
          configured: !!openai,
          model: openai ? "gpt-5.6-luna" : null,
          message: openai ? "AI service is configured" : "OpenAI API key not configured"
        })
      }

      // AI alt text generation (Image Toolkit)
      if (path === "/ai/alt-text" && method === "POST") {
        if (!openai) return res.status(503).json({ error: "OpenAI not configured" })
        const { image } = req.body || {}
        if (!image || typeof image !== "string") return res.status(400).json({ error: "Base64 image required" })
        try {
          const completion = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: "Write a concise, descriptive alt text for this image. Focus on what's visually important — people, actions, objects, setting. Keep it under 125 characters for web accessibility best practices. Return only the alt text, no quotes or explanation." },
                  { type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}`, detail: "low" } },
                ],
              },
            ],
            max_completion_tokens: 100,
          })
          const altText = completion.choices[0]?.message?.content?.trim() || ""
          return res.json({ altText })
        } catch (err: any) {
          console.error("Alt text generation failed:", err?.message)
          return res.status(500).json({ error: "Alt text generation failed" })
        }
      }

      // AI assistant plan (Image Toolkit): turns a plain goal into edit steps the editor runs itself
      if (path === "/ai/toolkit-plan" && method === "POST") {
        // Stamats staff only: this route sits behind the staff session, and the client portal has no button for it.
        if (!openai) return res.status(503).json({ error: "OpenAI not configured" })
        const { goal, photos, sizes, formats, open } = req.body || {}
        if (typeof goal !== "string" || !goal.trim()) return res.status(400).json({ error: "A goal is required" })
        if (!Array.isArray(photos) || photos.length < 1 || photos.length > 24) return res.status(400).json({ error: "Send 1 to 24 photos" })
        if (photos.some((p: any) => !p || typeof p.image !== "string" || p.image.length > 400_000)) return res.status(400).json({ error: "Photo previews are missing or too large" })
        try {
          const sizeList = (Array.isArray(sizes) ? sizes : []).slice(0, 80)
            .map((s: any) => `- ${String(s?.label ?? "").slice(0, 60)} (${Number(s?.width) || 0} x ${Number(s?.height) || 0})`).join("\n")
          const allowed = (Array.isArray(formats) ? formats : []).filter((f: any) => ["webp", "png", "jpeg"].includes(f))
          const content: any[] = [{
            type: "text",
            text: `Goal: ${goal.trim().slice(0, 1200)}\n\nAllowed formats: ${allowed.join(", ") || "webp"}\n\nPreset sizes:\n${sizeList || "(none)"}\n\nPhoto ${Math.min(photos.length - 1, Math.max(0, Number(open) || 0))} is the one open on screen.\n\nPhotos follow in order.`,
          }]
          photos.forEach((p: any, i: number) => {
            content.push({ type: "text", text: `Photo ${i}: "${String(p.name ?? "").slice(0, 120)}", ${Number(p.width) || 0} x ${Number(p.height) || 0} px` })
            content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${p.image}`, detail: "low" } })
          })
          const completion = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [{ role: "system", content: TOOLKIT_PLAN_PROMPT }, { role: "user", content }],
            response_format: { type: "json_object" },
            max_completion_tokens: 9000,
          })
          const plan = JSON.parse(completion.choices[0]?.message?.content || "{}")
          return res.json({ plan })
        } catch (err: any) {
          console.error("Toolkit plan failed:", err?.message)
          return res.status(500).json({ error: "The assistant could not make a plan" })
        }
      }

      // Image enhancement via Replicate — create a prediction
      if (path === "/ai/enhance" && method === "POST") {
        const { image, op } = req.body || {}
        const model = typeof op === "string" ? REPLICATE_ENHANCE_MODELS[op] : undefined
        if (!image || typeof image !== "string") {
          return res.status(400).json({ error: "image (data URL) required" })
        }
        if (!model) return res.status(400).json({ error: "Unknown enhance operation" })
        if (!process.env.REPLICATE_API_TOKEN) {
          return res.status(503).json({ error: "Replicate not configured" })
        }
        try {
          const createPrediction = () =>
            fetch("https://api.replicate.com/v1/predictions", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ version: model.version, input: model.input(image) }),
              signal: AbortSignal.timeout(15000),
            })
          let r = await createPrediction()
          // Trial accounts are throttled (~6/min) — retry once on rate limit.
          if (r.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, 7000))
            r = await createPrediction()
          }
          const data: any = await r.json()
          if (!r.ok) {
            console.error("Replicate create failed:", data)
            const msg = r.status === 429 ? "Replicate rate limit hit — wait a moment and retry" : data?.detail || "Replicate request failed"
            return res.status(502).json({ error: msg })
          }
          return res.json({ id: data.id, status: data.status })
        } catch (err: any) {
          if (err?.name === "TimeoutError" || err?.name === "AbortError") {
            return res.status(504).json({ error: "Replicate API timed out — try again" })
          }
          console.error("Enhance create failed:", err?.message)
          return res.status(500).json({ error: "Enhance request failed" })
        }
      }

      // Image enhancement via Replicate — poll a prediction
      if (path === "/ai/enhance-status" && method === "GET") {
        const id = req.query.id
        if (!id || typeof id !== "string") return res.status(400).json({ error: "id required" })
        if (!process.env.REPLICATE_API_TOKEN) {
          return res.status(503).json({ error: "Replicate not configured" })
        }
        try {
          const r = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
            headers: { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}` },
            signal: AbortSignal.timeout(15000),
          })
          const data: any = await r.json()
          if (!r.ok) return res.status(502).json({ error: data?.detail || "Replicate status failed" })
          if (data.status === "failed" || data.status === "canceled") {
            return res.json({ status: data.status, error: data.error || "Enhancement failed" })
          }
          // succeeded | starting | processing — image fetched via /ai/enhance-result
          return res.json({ status: data.status })
        } catch (err: any) {
          if (err?.name === "TimeoutError" || err?.name === "AbortError") {
            return res.status(504).json({ error: "Replicate status check timed out — try again" })
          }
          console.error("Enhance status failed:", err?.message)
          return res.status(500).json({ error: "Enhance status failed" })
        }
      }

      // Image enhancement via Replicate — stream the finished image (binary)
      if (path === "/ai/enhance-result" && method === "GET") {
        const id = req.query.id
        if (!id || typeof id !== "string") return res.status(400).json({ error: "id required" })
        if (!process.env.REPLICATE_API_TOKEN) {
          return res.status(503).json({ error: "Replicate not configured" })
        }
        try {
          const r = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
            headers: { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}` },
            signal: AbortSignal.timeout(15000),
          })
          const data: any = await r.json()
          if (!r.ok) return res.status(502).json({ error: data?.detail || "Replicate status failed" })
          if (data.status !== "succeeded") return res.status(409).json({ error: "Result not ready" })
          const out = Array.isArray(data.output) ? data.output[data.output.length - 1] : data.output
          if (!out || typeof out !== "string") return res.status(502).json({ error: "Model produced no image" })
          const imgRes = await fetch(out, { signal: AbortSignal.timeout(30000) })
          if (!imgRes.ok) return res.status(502).json({ error: "Could not download result" })
          const buf = Buffer.from(await imgRes.arrayBuffer())
          res.setHeader("Content-Type", imgRes.headers.get("content-type") || "image/png")
          res.setHeader("Cache-Control", "no-store")
          return res.send(buf)
        } catch (err: any) {
          if (err?.name === "TimeoutError" || err?.name === "AbortError") {
            return res.status(504).json({ error: "Replicate result download timed out — try again" })
          }
          console.error("Enhance result failed:", err?.message)
          return res.status(500).json({ error: "Enhance result failed" })
        }
      }

      // AI query
      if (path === "/ai/query" && method === "POST") {
        if (!openai) {
          return res.json({
            response: "",
            sources: [],
            photos: [],
            refused: true,
            refusalReason: "AI service is not configured"
          })
        }

        const { query, topicId, maxSources = 5 } = req.body || {}

        // Step 1: Extract key concepts/keywords from the user's query using AI
        let searchKeywords: string[] = []
        try {
          const keywordExtraction = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              {
                role: "system",
                content: `Extract the key topic keywords from user queries for database searching.
Return ONLY a JSON array of 1-5 important keywords/phrases, no explanation.
Focus on nouns, topics, and concepts - ignore filler words like "give me", "describe", "what is", etc.
Example: "give a description of governance" -> ["governance"]
Example: "what are our data privacy policies" -> ["data privacy", "privacy policies", "data"]
Example: "how do we handle customer complaints" -> ["customer complaints", "complaints", "customer service"]`
              },
              { role: "user", content: query }
            ],
            max_completion_tokens: 100
          })
          const extracted = keywordExtraction.choices[0]?.message?.content || "[]"
          searchKeywords = JSON.parse(extracted.replace(/```json\n?|\n?```/g, "").trim())
        } catch (err) {
          console.error("Keyword extraction failed:", err)
          // Fallback: use the original query split into words, filtering common words
          const stopWords = new Set(["give", "me", "a", "an", "the", "what", "is", "are", "how", "do", "we", "our", "describe", "description", "of", "about", "tell", "explain"])
          searchKeywords = query.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2 && !stopWords.has(w))
        }

        // If no keywords extracted, use original query
        if (searchKeywords.length === 0) {
          searchKeywords = [query]
        }

        // Step 2: Search with extracted keywords, prioritizing question/headline matches
        const searchConditions = searchKeywords.flatMap(keyword => [
          ilike(answerItems.question, `%${keyword}%`),
          ilike(answerItems.answer, `%${keyword}%`)
        ])

        // Also search photos by keywords
        const photoSearchConditions = searchKeywords.flatMap(keyword => [
          ilike(photoAssets.displayTitle, `%${keyword}%`),
          ilike(photoAssets.description, `%${keyword}%`)
        ])

        // Get a larger pool of potential matches (answers + photos in parallel)
        let potentialMatches: typeof answerItems.$inferSelect[] = []
        let relevantPhotos: typeof photoAssets.$inferSelect[] = []

        const [answerResults, photoResults] = await Promise.all([
          searchConditions.length > 0
            ? db.select().from(answerItems)
                .where(searchConditions.length === 1 ? searchConditions[0]! : or(...searchConditions))
                .limit(20)
            : db.select().from(answerItems)
                .orderBy(desc(answerItems.createdAt))
                .limit(20),
          photoSearchConditions.length > 0
            ? db.select().from(photoAssets)
                .where(photoSearchConditions.length === 1 ? photoSearchConditions[0]! : or(...photoSearchConditions))
                .limit(5)
            : Promise.resolve([])
        ])
        potentialMatches = answerResults
        relevantPhotos = photoResults

        // Step 3: Score and rank results - prioritize headline/question matches
        const scoredResults = potentialMatches.map(item => {
          let score = 0
          const questionLower = item.question.toLowerCase()
          const answerLower = item.answer.toLowerCase()

          for (const keyword of searchKeywords) {
            const keywordLower = keyword.toLowerCase()
            // Heavy weight for question/headline matches
            if (questionLower.includes(keywordLower)) {
              score += 10
              // Extra points for exact or near-exact question match
              if (questionLower.startsWith(keywordLower) || questionLower === keywordLower) {
                score += 5
              }
            }
            // Lower weight for answer body matches
            if (answerLower.includes(keywordLower)) {
              score += 3
            }
          }
          return { ...item, score }
        })

        // Sort by score (highest first) and take top results
        const relevantAnswers = scoredResults
          .sort((a, b) => b.score - a.score)
          .slice(0, maxSources)
          .filter(item => item.score > 0)

        if (relevantAnswers.length === 0) {
          return res.json({
            response: "I couldn't find any relevant information in the knowledge base for your query.",
            sources: [],
            photos: [],
            refused: false
          })
        }

        const photoContext = relevantPhotos.length > 0
          ? `\n\nRELEVANT PHOTOS:\n${relevantPhotos.map((p, i) => `[Photo ${i + 1}]\nTitle: ${p.displayTitle}\nDescription: ${p.description || "No description"}`).join("\n\n")}`
          : ""

        const systemPrompt = `You are an RFP Q&A assistant for Stamats, a marketing agency. Answer questions using ONLY the provided approved library content.

RULES:
1. ONLY use information from the provided sources — NEVER add your own knowledge
2. If sources don't fully answer the question, say what you found and note the gap
3. If relevant photos are available, mention them by title
4. Use **bold** for key terms, names, and important facts
5. Use bullet points or numbered lists when presenting multiple items
6. Keep responses concise but thorough
7. Write in polished, proposal-ready language

At the end of your response, include 3-4 follow-up prompts formatted EXACTLY like this:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

APPROVED CONTENT SOURCES:
${relevantAnswers.map(a => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")}${photoContext}`

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: query }
          ],
          max_completion_tokens: 2000
        })

        const rawAiResponse = completion.choices[0]?.message?.content || ""
        const { cleanResponse: aiCleanResponse, followUpPrompts: aiFollowUps } = parseFollowUpPrompts(rawAiResponse, [])

        return res.json({
          response: aiCleanResponse,
          sources: relevantAnswers.map(a => ({ id: a.id, question: a.question, answer: a.answer })),
          followUpPrompts: aiFollowUps.length > 0 ? aiFollowUps : undefined,
          photos: relevantPhotos.map(p => {
            let ext = ""
            if (p.originalFilename) {
              const m = p.originalFilename.match(/\.([^.]+)$/)
              if (m) ext = m[1]
            }
            if (!ext && p.mimeType) {
              ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" } as Record<string, string>)[p.mimeType] || "png"
            }
            return {
              id: p.id,
              displayTitle: p.displayTitle,
              description: p.description,
              storageKey: p.storageKey,
              fileUrl: SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/photo-assets/${p.storageKey}.${ext}` : undefined
            }
          }),
          refused: false
        })
      }

      // AI stream (streaming version of /ai/query)
      if (path === "/ai/stream" && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured" })}\n\n`)
          return res.end()
        }

        const { query, topicId, maxSources = 5, conversationHistory, responseLength } = req.body || {}

        if (!query || typeof query !== "string" || query.trim().length < 1) {
          return res.status(400).json({ error: "Query is required" })
        }

        if (!db) {
          return res.status(500).json({ error: "Database not configured" })
        }

        // Step 1: Extract keywords locally (no AI round-trip)
        const stopWords = new Set(["give", "me", "a", "an", "the", "what", "is", "are", "how", "do", "does", "did", "we", "our", "you", "your", "i", "my", "describe", "description", "of", "about", "tell", "explain", "can", "could", "would", "should", "have", "has", "had", "been", "being", "be", "will", "that", "this", "those", "these", "it", "its", "for", "with", "from", "into", "to", "in", "on", "at", "by", "and", "or", "not", "no", "but", "if", "so", "than", "too", "very", "just", "also", "some", "any", "all", "each", "every", "much", "many", "more", "most", "other", "another", "such", "only", "own", "same", "like", "get", "got", "make", "made", "know", "think", "want", "need", "use", "used", "way", "thing", "things"])
        const words = query.toLowerCase().replace(/[^\w\s-]/g, "").split(/\s+/).filter((w: string) => w.length > 2 && !stopWords.has(w))
        // Generate bigrams for multi-word concept matching
        const allWords = query.toLowerCase().replace(/[^\w\s-]/g, "").split(/\s+/).filter((w: string) => w.length > 1)
        const bigrams: string[] = []
        for (let i = 0; i < allWords.length - 1; i++) {
          if (!stopWords.has(allWords[i]!) || !stopWords.has(allWords[i + 1]!)) {
            bigrams.push(`${allWords[i]} ${allWords[i + 1]}`)
          }
        }
        const searchKeywords = [...new Set([...bigrams, ...words])].slice(0, 5)
        if (searchKeywords.length === 0) {
          searchKeywords.push(query.trim())
        }

        // Step 2: Search with extracted keywords
        const searchConditions = searchKeywords.flatMap(keyword => [
          ilike(answerItems.question, `%${keyword}%`),
          ilike(answerItems.answer, `%${keyword}%`)
        ])

        const photoSearchConditions = searchKeywords.flatMap(keyword => [
          ilike(photoAssets.displayTitle, `%${keyword}%`),
          ilike(photoAssets.description, `%${keyword}%`)
        ])

        const [answerResults, photoResults] = await Promise.all([
          searchConditions.length > 0
            ? db.select().from(answerItems)
                .where(searchConditions.length === 1 ? searchConditions[0]! : or(...searchConditions))
                .limit(20)
            : db.select().from(answerItems)
                .orderBy(desc(answerItems.createdAt))
                .limit(20),
          photoSearchConditions.length > 0
            ? db.select().from(photoAssets)
                .where(photoSearchConditions.length === 1 ? photoSearchConditions[0]! : or(...photoSearchConditions))
                .limit(5)
            : Promise.resolve([])
        ])
        const potentialMatches = answerResults
        const relevantPhotos = photoResults

        // Step 3: Score and rank results
        const scoredResults = potentialMatches.map(item => {
          let score = 0
          const questionLower = item.question.toLowerCase()
          const answerLower = item.answer.toLowerCase()
          for (const keyword of searchKeywords) {
            const keywordLower = keyword.toLowerCase()
            if (questionLower.includes(keywordLower)) {
              score += 10
              if (questionLower.startsWith(keywordLower) || questionLower === keywordLower) {
                score += 5
              }
            }
            if (answerLower.includes(keywordLower)) {
              score += 3
            }
          }
          return { ...item, score }
        })

        const relevantAnswers = scoredResults
          .sort((a, b) => b.score - a.score)
          .slice(0, maxSources)
          .filter(item => item.score > 0)

        // Set SSE headers
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        if (relevantAnswers.length === 0) {
          const metadata = { sources: [], photos: [], refused: false }
          res.write(`event: metadata\ndata: ${JSON.stringify(metadata)}\n\n`)
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: "I couldn't find any relevant information in the knowledge base for your query.", followUpPrompts: [] })}\n\n`)
          return res.end()
        }

        // Build metadata
        const sourcesMetadata = relevantAnswers.map(a => ({ id: a.id, question: a.question, answer: a.answer }))
        const photosMetadata = relevantPhotos.map(p => {
          let ext = ""
          if (p.originalFilename) {
            const m = p.originalFilename.match(/\.([^.]+)$/)
            if (m) ext = m[1]
          }
          if (!ext && p.mimeType) {
            ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" } as Record<string, string>)[p.mimeType] || "png"
          }
          return {
            id: p.id,
            displayTitle: p.displayTitle,
            description: p.description,
            storageKey: p.storageKey,
            fileUrl: SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/photo-assets/${p.storageKey}.${ext}` : undefined
          }
        })

        // Send metadata event
        res.write(`event: metadata\ndata: ${JSON.stringify({ sources: sourcesMetadata, photos: photosMetadata, refused: false })}\n\n`)

        // Build system prompt
        const photoContext = relevantPhotos.length > 0
          ? `\n\nRELEVANT PHOTOS:\n${relevantPhotos.map((p, i) => `[Photo ${i + 1}]\nTitle: ${p.displayTitle}\nDescription: ${p.description || "No description"}`).join("\n\n")}`
          : ""

        const systemPrompt = `You are an RFP Q&A assistant for Stamats, a marketing agency. Answer questions using ONLY the provided approved library content.

RULES:
1. ONLY use information from the provided sources — NEVER add your own knowledge
2. If sources don't fully answer the question, say what you found and note the gap
3. If relevant photos are available, mention them by title
4. Use **bold** for key terms, names, and important facts
5. Use bullet points or numbered lists when presenting multiple items
6. Keep responses concise but thorough
7. Write in polished, proposal-ready language

At the end of your response, include 3-4 follow-up prompts formatted EXACTLY like this:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

APPROVED CONTENT SOURCES:
${relevantAnswers.map(a => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")}${photoContext}`

        // Build messages with conversation history
        const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: systemPrompt }
        ]
        if (conversationHistory && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
          const truncated = truncateHistory(conversationHistory)
          for (const msg of truncated) {
            messages.push({ role: msg.role as "user" | "assistant", content: msg.content })
          }
        }
        messages.push({ role: "user", content: query })

        // Stream from OpenAI
        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages,
            max_completion_tokens: getMaxTokens(responseLength, 2000),
            stream: true
          })

          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              fullResponse += token
              res.write(`data: ${JSON.stringify({ token })}\n\n`)
            }
          }

          const { cleanResponse, followUpPrompts } = parseFollowUpPrompts(fullResponse, [])
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse, followUpPrompts })}\n\n`)
          return res.end()
        } catch (streamErr: any) {
          console.error("AI stream error:", streamErr?.message || streamErr)
          res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
          return res.end()
        }
      }

      // AI adapt
      if (path === "/ai/adapt" && method === "POST") {
        if (!openai) {
          return res.json({
            adaptedContent: "",
            originalContent: "",
            instruction: "",
            refused: true,
            refusalReason: "AI service is not configured"
          })
        }

        const { content, adaptationType, customInstruction, targetWordCount, clientName, industry } = req.body || {}

        let instruction = ""
        switch (adaptationType) {
          case "shorten": instruction = `Shorten this content${targetWordCount ? ` to approximately ${targetWordCount} words` : ""}`; break
          case "expand": instruction = `Expand this content with more detail${targetWordCount ? ` to approximately ${targetWordCount} words` : ""}`; break
          case "bullets": instruction = "Convert this content into bullet points"; break
          case "formal": instruction = "Rewrite this content in a more formal, professional tone"; break
          case "casual": instruction = "Rewrite this content in a more casual, conversational tone"; break
          case "custom": instruction = customInstruction || "Improve this content"; break
          default: instruction = "Improve this content"
        }

        if (clientName) instruction += `. The client is ${clientName}.`
        if (industry) instruction += `. The industry is ${industry}.`

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: "You are a professional content editor. Apply the requested changes while maintaining the core message and accuracy." },
            { role: "user", content: `${instruction}\n\nOriginal content:\n${content}` }
          ],
          max_completion_tokens: 2000
        })

        return res.json({
          adaptedContent: completion.choices[0]?.message?.content || content,
          originalContent: content,
          instruction,
          refused: false
        })
      }

      // AI case studies
      if (path === "/ai/case-studies" && method === "POST") {
        if (!openai) {
          return res.json({
            response: "",
            dataUsed: { totalCaseStudies: 0, totalTestimonials: 0, totalStats: 0, categoriesSearched: [] },
            followUpPrompts: [],
            refused: true,
            refusalReason: "AI service is not configured. Please set OPENAI_API_KEY in your environment."
          })
        }

        const { query: csQuery } = req.body || {}
        if (!csQuery || typeof csQuery !== "string" || csQuery.trim().length < 2) {
          return res.status(400).json({ error: "Query must be at least 2 characters" })
        }

        // Build context from client success data
        const clientSuccessData = await getClientSuccessData()
        const csSections: string[] = []

        const caseStudyLines = clientSuccessData.caseStudies.map((cs: any) => {
          const metrics = cs.metrics.map((m: any) => `${m.value} ${m.label}`).join("; ")
          const testimonial = cs.testimonial ? `\n  Testimonial: "${cs.testimonial.quote}" — ${cs.testimonial.attribution}` : ""
          const awards = cs.awards ? `\n  Awards: ${cs.awards.join(", ")}` : ""
          return `[${cs.client}] (${cs.category}, ${cs.focus})\n  Challenge: ${cs.challenge}\n  Solution: ${cs.solution}\n  Metrics: ${metrics || "None recorded"}${testimonial}${awards}`
        })
        csSections.push(`=== CLIENT RESULTS (${caseStudyLines.length}) ===\n${caseStudyLines.join("\n\n")}`)

        const sortedResults = [...clientSuccessData.topLineResults].sort((a: any, b: any) => b.numericValue - a.numericValue)
        csSections.push(`=== TOP-LINE RESULTS (${sortedResults.length}) ===\n${sortedResults.map((r: any) => `${r.result} ${r.metric} — ${r.client}`).join("\n")}`)

        csSections.push(`=== TESTIMONIALS (${clientSuccessData.testimonials.length}) ===\n${clientSuccessData.testimonials.map((t: any) => `"${t.quote}" — ${[t.name, t.title, t.organization].filter(Boolean).join(", ")}`).join("\n\n")}`)

        csSections.push(`=== AWARDS (${clientSuccessData.awards.length}) ===\n${clientSuccessData.awards.map((a: any) => `${a.name} (${a.year}) — ${a.clientOrProject}`).join("\n")}`)

        const statLines = [
          ...clientSuccessData.companyStats.map((s: any) => `${s.label}: ${s.value}${s.detail ? ` — ${s.detail}` : ""}`),
          ...clientSuccessData.externallyVerifiedStats.map((s: any) => `${s.label}: ${s.value}${s.detail ? ` — ${s.detail}` : ""} (Source: ${s.source})`)
        ]
        csSections.push(`=== COMPANY STATS ===\n${statLines.join("\n")}`)
        csSections.push(`=== SERVICE LINES ===\n${clientSuccessData.serviceLines.join(", ")}`)
        csSections.push(`=== CORE VALUES ===\n${clientSuccessData.coreValues.join("\n")}`)
        csSections.push(`=== PROPRIETARY RESEARCH ===\n${clientSuccessData.researchStudies.map((r: any) => `${r.name}: ${r.description}\n  Findings: ${r.findings.join("; ")}`).join("\n\n")}`)
        csSections.push(`=== NOTABLE FIRSTS ===\n${clientSuccessData.notableFirsts.join("\n")}`)
        csSections.push(`=== CONFERENCE PRESENCE ===\n${clientSuccessData.conferenceAppearances.map((c: any) => `${c.event} — ${c.role}`).join("\n")}`)

        const csContext = csSections.join("\n\n")

        const categories = new Set<string>()
        clientSuccessData.caseStudies.forEach((cs: any) => categories.add(cs.category))

        const csSystemPrompt = `You are a Client Success data assistant for Stamats, a marketing agency with 100+ years of experience in higher education and healthcare marketing. You have access to a database of ${clientSuccessData.caseStudies.length} client results, ${clientSuccessData.topLineResults.length} top-line results, ${clientSuccessData.testimonials.length} testimonials, and ${clientSuccessData.awards.length} awards.

You operate in TWO modes based on user intent:

MODE 1: CASE STUDY BUILDER — When the user wants to BUILD, CREATE, DRAFT, or WRITE a case study:
1. CONFIRM first: "I'll help you build a case study. Let me ask a few questions to get started."
2. ASK step-by-step (one at a time): Client name/industry, challenge, solution, results
3. Draft the full case study with Challenge/Solution/Results structure
4. Cross-reference the database for comparisons
5. Suggest refinements

MODE 2: QUICK GRAB — When the user wants a specific fact, stat, testimonial, or data point:
- Respond DIRECTLY — no guided workflow
- Keep it concise and formatted for instant copy-paste
- Use **bold** for key numbers and client names

RULES:
1. Only reference real data from the provided database — NEVER invent stats or quotes
2. When drafting testimonials, mark them as "Suggested quote:"
3. Write in polished, proposal-ready language
4. Use **bold** for key metrics, client names, and important facts
5. Format metrics as compelling bullet points

Always end your response with 3-4 follow-up prompts formatted EXACTLY like this:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

VISUALIZATIONS:${CHART_PROMPT}

--- CLIENT SUCCESS DATABASE ---
${csContext}`

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: csSystemPrompt },
            { role: "user", content: csQuery.trim() }
          ],
          max_completion_tokens: 3000
        })

        const rawResponse = completion.choices[0]?.message?.content || ""

        // Parse follow-up prompts and chart data
        const { cleanResponse: csCleanFollowUp, followUpPrompts: csFollowUps } = parseFollowUpPrompts(rawResponse, [
          "Want me to add comparable stats from similar projects?",
          "Should I draft a client testimonial for this?",
          "Want to see similar client results from our database?"
        ])
        const { cleanText: cleanResponse, chartData: csChartData } = parseChartData(csCleanFollowUp)

        return res.json({
          response: cleanResponse,
          dataUsed: {
            totalCaseStudies: clientSuccessData.caseStudies.length,
            totalTestimonials: clientSuccessData.testimonials.length,
            totalStats: clientSuccessData.topLineResults.length,
            categoriesSearched: Array.from(categories)
          },
          followUpPrompts: csFollowUps,
          chartData: csChartData || undefined,
          refused: false
        })
      }

      // AI case studies stream (streaming version of /ai/case-studies)
      if (path === "/ai/case-studies/stream" && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured. Please set OPENAI_API_KEY in your environment." })}\n\n`)
          return res.end()
        }

        const { query: csStreamQuery, conversationHistory: csConvHistory, responseLength: csResponseLength } = req.body || {}
        if (!csStreamQuery || typeof csStreamQuery !== "string" || csStreamQuery.trim().length < 2) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "Query must be at least 2 characters" })}\n\n`)
          return res.end()
        }

        // Build context from client success data (same as non-streaming)
        const clientSuccessData = await getClientSuccessData()
        const csStreamSections: string[] = []

        const csStreamCaseStudyLines = clientSuccessData.caseStudies.map((cs: any) => {
          const metrics = cs.metrics.map((m: any) => `${m.value} ${m.label}`).join("; ")
          const testimonial = cs.testimonial ? `\n  Testimonial: "${cs.testimonial.quote}" — ${cs.testimonial.attribution}` : ""
          const awards = cs.awards ? `\n  Awards: ${cs.awards.join(", ")}` : ""
          return `[${cs.client}] (${cs.category}, ${cs.focus})\n  Challenge: ${cs.challenge}\n  Solution: ${cs.solution}\n  Metrics: ${metrics || "None recorded"}${testimonial}${awards}`
        })
        csStreamSections.push(`=== CLIENT RESULTS (${csStreamCaseStudyLines.length}) ===\n${csStreamCaseStudyLines.join("\n\n")}`)

        const csStreamSortedResults = [...clientSuccessData.topLineResults].sort((a: any, b: any) => b.numericValue - a.numericValue)
        csStreamSections.push(`=== TOP-LINE RESULTS (${csStreamSortedResults.length}) ===\n${csStreamSortedResults.map((r: any) => `${r.result} ${r.metric} — ${r.client}`).join("\n")}`)

        csStreamSections.push(`=== TESTIMONIALS (${clientSuccessData.testimonials.length}) ===\n${clientSuccessData.testimonials.map((t: any) => `"${t.quote}" — ${[t.name, t.title, t.organization].filter(Boolean).join(", ")}`).join("\n\n")}`)

        csStreamSections.push(`=== AWARDS (${clientSuccessData.awards.length}) ===\n${clientSuccessData.awards.map((a: any) => `${a.name} (${a.year}) — ${a.clientOrProject}`).join("\n")}`)

        const csStreamStatLines = [
          ...clientSuccessData.companyStats.map((s: any) => `${s.label}: ${s.value}${s.detail ? ` — ${s.detail}` : ""}`),
          ...clientSuccessData.externallyVerifiedStats.map((s: any) => `${s.label}: ${s.value}${s.detail ? ` — ${s.detail}` : ""} (Source: ${s.source})`)
        ]
        csStreamSections.push(`=== COMPANY STATS ===\n${csStreamStatLines.join("\n")}`)
        csStreamSections.push(`=== SERVICE LINES ===\n${clientSuccessData.serviceLines.join(", ")}`)
        csStreamSections.push(`=== CORE VALUES ===\n${clientSuccessData.coreValues.join("\n")}`)
        csStreamSections.push(`=== PROPRIETARY RESEARCH ===\n${clientSuccessData.researchStudies.map((r: any) => `${r.name}: ${r.description}\n  Findings: ${r.findings.join("; ")}`).join("\n\n")}`)
        csStreamSections.push(`=== NOTABLE FIRSTS ===\n${clientSuccessData.notableFirsts.join("\n")}`)
        csStreamSections.push(`=== CONFERENCE PRESENCE ===\n${clientSuccessData.conferenceAppearances.map((c: any) => `${c.event} — ${c.role}`).join("\n")}`)

        const csStreamContext = csStreamSections.join("\n\n")

        const csStreamCategories = new Set<string>()
        clientSuccessData.caseStudies.forEach((cs: any) => csStreamCategories.add(cs.category))

        const csStreamSystemPrompt = `You are a Client Success data assistant for Stamats, a marketing agency with 100+ years of experience in higher education and healthcare marketing. You have access to a database of ${clientSuccessData.caseStudies.length} client results, ${clientSuccessData.topLineResults.length} top-line results, ${clientSuccessData.testimonials.length} testimonials, and ${clientSuccessData.awards.length} awards.

You operate in TWO modes based on user intent:

MODE 1: CASE STUDY BUILDER — When the user wants to BUILD, CREATE, DRAFT, or WRITE a case study:
1. CONFIRM first: "I'll help you build a case study. Let me ask a few questions to get started."
2. ASK step-by-step (one at a time): Client name/industry, challenge, solution, results
3. Draft the full case study with Challenge/Solution/Results structure
4. Cross-reference the database for comparisons
5. Suggest refinements

MODE 2: QUICK GRAB — When the user wants a specific fact, stat, testimonial, or data point:
- Respond DIRECTLY — no guided workflow
- Keep it concise and formatted for instant copy-paste
- Use **bold** for key numbers and client names

RULES:
1. Only reference real data from the provided database — NEVER invent stats or quotes
2. When drafting testimonials, mark them as "Suggested quote:"
3. Write in polished, proposal-ready language
4. Use **bold** for key metrics, client names, and important facts
5. Format metrics as compelling bullet points

Always end your response with 3-4 follow-up prompts formatted EXACTLY like this:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

VISUALIZATIONS:${CHART_PROMPT}

--- CLIENT SUCCESS DATABASE ---
${csStreamContext}`

        // Set SSE headers
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        // Send metadata event
        const csStreamMetadata = {
          dataUsed: {
            totalCaseStudies: clientSuccessData.caseStudies.length,
            totalTestimonials: clientSuccessData.testimonials.length,
            totalStats: clientSuccessData.topLineResults.length,
            categoriesSearched: Array.from(csStreamCategories)
          },
          refused: false
        }
        res.write(`event: metadata\ndata: ${JSON.stringify(csStreamMetadata)}\n\n`)

        // Build messages with conversation history
        const csStreamMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: csStreamSystemPrompt }
        ]
        if (csConvHistory && Array.isArray(csConvHistory) && csConvHistory.length > 0) {
          const truncated = truncateHistory(csConvHistory)
          for (const msg of truncated) {
            csStreamMessages.push({ role: msg.role as "user" | "assistant", content: msg.content })
          }
        }
        csStreamMessages.push({ role: "user", content: csStreamQuery.trim() })

        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: csStreamMessages,
            max_completion_tokens: getMaxTokens(csResponseLength, 3000),
            stream: true
          })

          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              fullResponse += token
              res.write(`data: ${JSON.stringify({ token })}\n\n`)
            }
          }

          const { cleanResponse: csCleanFU, followUpPrompts: csFollows } = parseFollowUpPrompts(fullResponse, [
            "Want me to add comparable stats from similar projects?",
            "Should I draft a client testimonial for this?",
            "Want to see similar client results from our database?"
          ])
          const { cleanText: csClean, chartData: csStreamChart } = parseChartData(csCleanFU)
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: csClean, followUpPrompts: csFollows, ...(csStreamChart ? { chartData: csStreamChart } : {}) })}\n\n`)
          return res.end()
        } catch (streamErr: any) {
          console.error("Case study stream error:", streamErr?.message || streamErr)
          res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
          return res.end()
        }
      }
    }

    // ─── AI Testimonial Finder ──────────
    if (path === "/ai/testimonial-finder" && method === "POST") {
      if (!openai) return res.status(503).json({ error: "AI service not configured." })
      const { description, sector, limit: findLimit } = req.body || {}
      if (!description || typeof description !== "string" || description.trim().length < 3) {
        return res.status(400).json({ error: "Description must be at least 3 characters" })
      }
      try {
        // Get approved testimonials from DB
        let testimonials: any[] = []
        try {
          if (!queryClient) throw new Error("No DB")
          const result = await queryClient`SELECT id, quote, name, title, organization, sector, tags FROM client_success_testimonials WHERE status != 'hidden'`
          testimonials = result
        } catch { testimonials = [] }

        if (testimonials.length === 0) {
          return res.json({ matches: [], totalSearched: 0, tokensUsed: 0 })
        }

        // Apply sector filter
        if (sector) {
          testimonials = testimonials.filter((t: any) => t.sector === sector)
        }

        const maxResults = findLimit ? parseInt(findLimit, 10) : 5
        const contextLines = testimonials.map((t: any) => {
          const who = [t.name, t.title].filter(Boolean).join(", ")
          const tags = Array.isArray(t.tags) && t.tags.length > 0 ? ` [tags: ${t.tags.join(", ")}]` : ""
          return `ID:${t.id} | "${t.quote}" — ${who ? `${who}, ` : ""}${t.organization} [${t.sector || "unknown"}]${tags}`
        })

        const finderPrompt = `You are a testimonial matching assistant for Stamats, a marketing agency specializing in higher education and healthcare marketing.

You have access to ${testimonials.length} approved client testimonials. The user will describe what they need a testimonial for, and you must select the ${maxResults} most relevant testimonials.

RULES:
1. Only select testimonials from the provided list — never invent quotes
2. Rank by relevance to the user's description
3. For each match, explain WHY it's relevant in 1-2 sentences
4. Return EXACTLY valid JSON (no markdown, no code fences)
5. If fewer than ${maxResults} are relevant, return fewer

Return format:
{"matches":[{"id":"uuid","reason":"why this testimonial is relevant"}]}

--- TESTIMONIALS ---
${contextLines.join("\n")}`

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: finderPrompt },
            { role: "user", content: description.trim() },
          ],
          max_completion_tokens: 2000,
          response_format: { type: "json_object" },
        })

        const rawResponse = completion.choices[0]?.message?.content || "{}"
        const tokensUsed = completion.usage?.total_tokens || 0

        let parsed: { matches?: Array<{ id: string; reason: string }> }
        try { parsed = JSON.parse(rawResponse) } catch { parsed = {} }

        const testimonialMap = new Map(testimonials.map((t: any) => [t.id, t]))
        const matches: any[] = []
        for (const m of parsed.matches || []) {
          const t = testimonialMap.get(m.id)
          if (!t) continue
          matches.push({
            testimonialId: t.id,
            quote: t.quote,
            name: t.name,
            title: t.title,
            organization: t.organization,
            sector: t.sector,
            relevanceReason: m.reason,
          })
        }

        return res.json({ matches, totalSearched: testimonials.length, tokensUsed })
      } catch (err: any) {
        console.error("Testimonial finder error:", err?.message || err)
        return res.status(500).json({ error: "Failed to find testimonials" })
      }
    }

    // ─── Client AI Chat Stream ──────────
    if (path === "/ai/client-chat/stream" && method === "POST") {
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service not configured." })}\n\n`)
        return res.end()
      }
      const { query, clientContext, conversationHistory } = req.body || {}
      if (!query || typeof query !== "string" || query.trim().length < 2) {
        return res.status(400).json({ error: "Query must be at least 2 characters" })
      }
      if (!clientContext?.clientName) {
        return res.status(400).json({ error: "clientContext with clientName is required" })
      }

      // Build client context string
      const ctx = clientContext as any
      const sections: string[] = []
      sections.push(`=== CLIENT: ${String(ctx.clientName).toUpperCase()} ===`)
      if (ctx.sector) sections.push(`Sector: ${ctx.sector}`)
      if (ctx.caseStudies?.length > 0) {
        const lines = (ctx.caseStudies as any[]).map((cs: any, i: number) => {
          const metrics = (cs.metrics || []).map((m: any) => `${m.value} ${m.label}`).join("; ")
          const parts = [`[Case Study ${i + 1}] Focus: ${cs.focus}`]
          if (cs.challenge) parts.push(`  Challenge: ${cs.challenge}`)
          if (cs.solution) parts.push(`  Solution: ${cs.solution}`)
          if (metrics) parts.push(`  Results: ${metrics}`)
          if (cs.testimonialQuote) parts.push(`  Quote: "${cs.testimonialQuote}"${cs.testimonialAttribution ? ` — ${cs.testimonialAttribution}` : ""}`)
          return parts.join("\n")
        })
        sections.push(`=== CASE STUDIES (${lines.length}) ===\n${lines.join("\n\n")}`)
      }
      if (ctx.results?.length > 0) {
        const lines = (ctx.results as any[]).map((r: any) => `${r.direction === "increase" ? "↑" : "↓"} ${r.result} ${r.metric}`)
        sections.push(`=== KEY RESULTS (${lines.length}) ===\n${lines.join("\n")}`)
      }
      if (ctx.testimonials?.length > 0) {
        const lines = (ctx.testimonials as any[]).map((t: any) => {
          const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
          return `"${t.quote}"${who ? ` — ${who}` : ""}`
        })
        sections.push(`=== TESTIMONIALS (${lines.length}) ===\n${lines.join("\n\n")}`)
      }
      if (ctx.awards?.length > 0) {
        const lines = (ctx.awards as any[]).map((a: any) => {
          const parts = [a.name, a.year]
          if (a.awardLevel) parts.push(a.awardLevel)
          if (a.issuingAgency) parts.push(`from ${a.issuingAgency}`)
          return parts.join(" · ")
        })
        sections.push(`=== AWARDS (${lines.length}) ===\n${lines.join("\n")}`)
      }
      if (ctx.proposals?.length > 0) {
        const won = (ctx.proposals as any[]).filter((p: any) => p.won === "Yes").length
        const lost = (ctx.proposals as any[]).filter((p: any) => p.won === "No").length
        const pending = (ctx.proposals as any[]).filter((p: any) => !p.won || p.won === "Pending").length
        const lines = (ctx.proposals as any[]).map((p: any) => {
          const label = p.projectType || p.category || "Proposal"
          const date = p.date ? new Date(p.date).getFullYear() : "?"
          const svcs = p.servicesOffered?.length ? ` [${(p.servicesOffered as string[]).slice(0, 3).join(", ")}]` : ""
          return `${label} (${date}) — ${p.won ?? "Pending"}${svcs}`
        })
        sections.push(`=== PROPOSALS (${lines.length} total — ${won} won, ${lost} lost, ${pending} pending) ===\n${lines.join("\n")}`)
      }
      const contextStr = sections.join("\n\n")

      const CHART_PROMPT = `\nWhen discussing quantitative data, include a visualization by appending:\nCHART_DATA: {"type":"bar","title":"...","data":[...],"xKey":"label","yKeys":["value"]}\nOnly include when data is concrete and from provided sources.`

      const systemPrompt = `You are an expert client intelligence assistant for Stamats, a marketing agency. You have deep knowledge of every asset Stamats has for the client "${ctx.clientName}" — their case studies, measurable results, testimonials, awards, and proposal history.

Your job is to help Stamats team members:
- Understand what work has been done for this client and what results were achieved
- Identify the strongest proof points to use in proposals or presentations
- Draft case study summaries, proposal sections, or talking points
- Spot patterns and opportunities (e.g., what services have been most successful, win/loss patterns)
- Answer any specific question about this client's history with Stamats

Use ONLY the data provided below — never invent stats, quotes, or results. Format for instant use: **bold** key metrics, clean bullets, clear attribution.${CHART_PROMPT}

Always end with:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

--- CLIENT DATA ---
${contextStr}`

      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      res.write(`event: metadata\ndata: ${JSON.stringify({ clientName: ctx.clientName })}\n\n`)

      try {
        const history: OpenAI.ChatCompletionMessageParam[] = Array.isArray(conversationHistory)
          ? (conversationHistory as Array<{ role: string; content: string }>)
              .slice(-10)
              .map(m => ({ role: m.role as "user" | "assistant", content: m.content }))
          : []

        const stream = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            ...history,
            { role: "user", content: query.trim() },
          ],
          max_completion_tokens: 3000,
          stream: true,
        })

        let fullResponse = ""
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            fullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        // Parse follow-up prompts
        let cleanResponse = fullResponse
        let prompts: string[] = []
        const fuMatch = fullResponse.match(/FOLLOW_UP_PROMPTS:\s*\[(.*?)\]/s)
        if (fuMatch?.[1]) {
          try {
            prompts = JSON.parse(`[${fuMatch[1]}]`)
            cleanResponse = fullResponse.replace(/FOLLOW_UP_PROMPTS:\s*\[.*?\]/s, "").trim()
          } catch { /* ignore */ }
        }
        if (!prompts.length) {
          prompts = [
            "What are the strongest proof points for a proposal?",
            "Can you draft a brief case study summary?",
            "What patterns do you see in their proposal history?",
          ]
        }

        res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse, followUpPrompts: prompts })}\n\n`)
        return res.end()
      } catch (err: any) {
        console.error("Client chat stream error:", err?.message)
        res.write(`event: error\ndata: ${JSON.stringify({ error: "Streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // ─── AI Client Gap Analysis ──────────
    if (path === "/ai/client-gap-analysis" && method === "POST") {
      if (!openai) return res.status(503).json({ error: "AI service not configured" })
      const { clientContext } = req.body || {}
      if (!clientContext || !clientContext.clientName) {
        return res.status(400).json({ error: "clientContext with clientName is required" })
      }
      try {
        const ctx = clientContext as any

        // Build context string (same pattern as client-chat/stream)
        const sections: string[] = []
        sections.push(`=== CLIENT: ${ctx.clientName.toUpperCase()} ===`)
        if (ctx.sector) sections.push(`Sector: ${ctx.sector}`)

        if (ctx.caseStudies?.length > 0) {
          const lines = (ctx.caseStudies as any[]).map((cs: any, i: number) => {
            const metrics = (cs.metrics || []).map((m: any) => `${m.value} ${m.label}`).join("; ")
            const parts = [`[Case Study ${i + 1}] Focus: ${cs.focus}`]
            if (cs.challenge) parts.push(`  Challenge: ${cs.challenge}`)
            if (cs.solution) parts.push(`  Solution: ${cs.solution}`)
            if (metrics) parts.push(`  Results: ${metrics}`)
            if (cs.testimonialQuote) parts.push(`  Quote: "${cs.testimonialQuote}"${cs.testimonialAttribution ? ` — ${cs.testimonialAttribution}` : ""}`)
            return parts.join("\n")
          })
          sections.push(`=== CASE STUDIES (${lines.length}) ===\n${lines.join("\n\n")}`)
        }
        if (ctx.results?.length > 0) {
          const lines = (ctx.results as any[]).map((r: any) => `${r.direction === "increase" ? "↑" : "↓"} ${r.result} ${r.metric}`)
          sections.push(`=== KEY RESULTS (${lines.length}) ===\n${lines.join("\n")}`)
        }
        if (ctx.testimonials?.length > 0) {
          const lines = (ctx.testimonials as any[]).map((t: any) => {
            const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
            return `"${t.quote}"${who ? ` — ${who}` : ""}`
          })
          sections.push(`=== TESTIMONIALS (${lines.length}) ===\n${lines.join("\n\n")}`)
        }
        if (ctx.awards?.length > 0) {
          const lines = (ctx.awards as any[]).map((a: any) => {
            const parts = [a.name, a.year]
            if (a.awardLevel) parts.push(a.awardLevel)
            if (a.issuingAgency) parts.push(`from ${a.issuingAgency}`)
            return parts.join(" · ")
          })
          sections.push(`=== AWARDS (${lines.length}) ===\n${lines.join("\n")}`)
        }
        if (ctx.proposals?.length > 0) {
          const won = (ctx.proposals as any[]).filter((p: any) => p.won === "Yes").length
          const lost = (ctx.proposals as any[]).filter((p: any) => p.won === "No").length
          const pending = (ctx.proposals as any[]).filter((p: any) => !p.won || p.won === "Pending").length
          const lines = (ctx.proposals as any[]).map((p: any) => {
            const label = p.projectType || p.category || "Proposal"
            const date = p.date ? new Date(p.date).getFullYear() : "?"
            const svcs = p.servicesOffered?.length ? ` [${(p.servicesOffered as string[]).slice(0, 3).join(", ")}]` : ""
            return `${label} (${date}) — ${p.won ?? "Pending"}${svcs}`
          })
          sections.push(`=== PROPOSALS (${lines.length} total — ${won} won, ${lost} lost, ${pending} pending) ===\n${lines.join("\n")}`)
        }
        if (ctx.qaAnswers?.length > 0) {
          const lines = (ctx.qaAnswers as any[]).map((q: any) => `Q: ${q.question}\nA: ${q.answer}${q.topic ? ` [${q.topic}]` : ""}`)
          sections.push(`=== LINKED Q&A ANSWERS (${lines.length}) ===\n${lines.join("\n\n")}`)
        }
        if (ctx.documents?.length > 0) {
          const lines = (ctx.documents as any[]).map((d: any) => {
            const kp = d.keyPoints?.length ? `\n  Key points: ${d.keyPoints.slice(0, 5).join("; ")}` : ""
            return `[${d.docType}] ${d.title}${d.summary ? `\n  ${d.summary}` : ""}${kp}`
          })
          sections.push(`=== CLIENT DOCUMENTS (${lines.length}) ===\n${lines.join("\n\n")}`)
        }
        if (ctx.brandKit) {
          const parts: string[] = []
          if (ctx.brandKit.websiteUrl) parts.push(`Website: ${ctx.brandKit.websiteUrl}`)
          if (ctx.brandKit.primaryColor) parts.push(`Primary color: ${ctx.brandKit.primaryColor}`)
          if (ctx.brandKit.primaryFont) parts.push(`Primary font: ${ctx.brandKit.primaryFont}`)
          if (ctx.brandKit.tone) parts.push(`Brand tone: ${ctx.brandKit.tone}`)
          if (ctx.brandKit.styleNotes) parts.push(`Style notes: ${ctx.brandKit.styleNotes}`)
          if (parts.length) sections.push(`=== BRAND KIT ===\n${parts.join("\n")}`)
        }

        const contextStr = sections.join("\n\n")
        const gapSystemPrompt = `You are a client asset analyst for Stamats, a marketing agency. You have been given all the assets Stamats has for the client "${ctx.clientName}".

Your job is to perform a gap analysis — identify what's missing, what's thin, and what action items the team should prioritize. Be specific and actionable.

FORMAT YOUR RESPONSE AS:

## Asset Gaps
List specific asset types that are missing or thin (e.g., "No testimonials on file", "Only 1 case study — need more to show breadth").

## Strength Areas
Briefly note what's strong (e.g., "Strong win rate at 75%", "3 detailed case studies with metrics").

## Action Items
Numbered list of specific, concrete next steps. Reference real data when possible (e.g., "Ask the VP of Enrollment who praised the 35% increase for a formal testimonial").

RULES:
- Only reference real data from the provided record — never invent
- Be concise and practical
- Prioritize the highest-impact gaps first
- If the client has very little data, focus on the most important things to gather first

--- CLIENT DATA ---
${contextStr}`

        const gapCompletion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: gapSystemPrompt },
            { role: "user", content: `Analyze the asset portfolio for ${ctx.clientName} and identify gaps, strengths, and action items.` },
          ],
          max_completion_tokens: 2000,
        })

        const markdown = gapCompletion.choices[0]?.message?.content ?? "No analysis generated."
        return res.json({ markdown })
      } catch (err: any) {
        console.error("Client gap analysis failed:", err?.message)
        return res.status(500).json({ error: "Failed to analyze client gaps" })
      }
    }

    // ─── AI Adapt Bulk ──────────
    if (path === "/ai/adapt-bulk" && method === "POST") {
      if (!openai) return res.status(503).json({ error: "AI service not configured" })
      const { items, adaptationType, customInstruction, targetWordCount, clientName, industry } = req.body || {}

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "items array is required" })
      }
      if (items.length > 20) {
        return res.status(400).json({ error: "Maximum 20 items per bulk request" })
      }

      const validTypes = ["shorten", "expand", "bullets", "formal", "casual", "custom"]
      if (!adaptationType || !validTypes.includes(adaptationType)) {
        return res.status(400).json({ error: `Invalid adaptation type. Must be one of: ${validTypes.join(", ")}` })
      }

      try {
        const results = await Promise.allSettled(
          items.map(async (item: { id: string; content: string }) => {
            let instruction = ""
            switch (adaptationType) {
              case "shorten": instruction = `Shorten this content${targetWordCount ? ` to approximately ${targetWordCount} words` : ""}`; break
              case "expand": instruction = `Expand this content with more detail${targetWordCount ? ` to approximately ${targetWordCount} words` : ""}`; break
              case "bullets": instruction = "Convert this content into bullet points"; break
              case "formal": instruction = "Rewrite this content in a more formal, professional tone"; break
              case "casual": instruction = "Rewrite this content in a more casual, conversational tone"; break
              case "custom": instruction = customInstruction || "Improve this content"; break
              default: instruction = "Improve this content"
            }
            if (clientName) instruction += `. The client is ${clientName}.`
            if (industry) instruction += `. The industry is ${industry}.`

            const completion = await openai!.chat.completions.create({
              model: "gpt-5.6-luna",
              messages: [
                { role: "system", content: "You are a professional content editor. Apply the requested changes while maintaining the core message and accuracy." },
                { role: "user", content: `${instruction}\n\nOriginal content:\n${item.content}` },
              ],
              max_completion_tokens: 2000,
            })
            return {
              id: item.id,
              adaptedContent: completion.choices[0]?.message?.content || item.content,
              originalContent: item.content,
              instruction,
              refused: false,
            }
          })
        )

        const output = results.map((r, i) => {
          if (r.status === "fulfilled") return r.value
          return {
            id: items[i].id,
            adaptedContent: "",
            originalContent: items[i].content,
            instruction: adaptationType,
            refused: true,
            refusalReason: (r.reason as Error)?.message || "Adaptation failed",
          }
        })

        return res.json({ results: output })
      } catch (err: any) {
        console.error("Bulk adapt failed:", err?.message)
        return res.status(500).json({ error: "Failed to bulk adapt content" })
      }
    }

    // ─── Client Success Testimonials CRUD ──────────
    if (path === "/client-success/testimonials" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const { status, sector, search, sort = "recent", limit: lim = "50", offset: off = "0", featured } = req.query as any
        let whereClause = "WHERE 1=1"
        if (status && ["approved", "draft", "hidden"].includes(status)) whereClause += ` AND status = '${status}'`
        if (sector && ["higher-ed", "healthcare", "other"].includes(sector)) whereClause += ` AND sector = '${sector}'`
        if (featured === "true") whereClause += ` AND featured = true`
        if (search) whereClause += ` AND (quote ILIKE '%${search.replace(/'/g, "''")}%' OR organization ILIKE '%${search.replace(/'/g, "''")}%' OR name ILIKE '%${search.replace(/'/g, "''")}%')`
        let orderBy = "ORDER BY created_at DESC"
        if (sort === "most-used") orderBy = "ORDER BY usage_count DESC"
        else if (sort === "org-asc") orderBy = "ORDER BY organization ASC"
        else if (sort === "shortest") orderBy = "ORDER BY length(quote) ASC"
        else if (sort === "longest") orderBy = "ORDER BY length(quote) DESC"
        const limitVal = Math.min(parseInt(lim) || 50, 200)
        const offsetVal = parseInt(off) || 0
        const [rows, countResult] = await Promise.all([
          queryClient.unsafe(`SELECT * FROM client_success_testimonials ${whereClause} ${orderBy} LIMIT ${limitVal} OFFSET ${offsetVal}`),
          queryClient.unsafe(`SELECT COUNT(*)::int as count FROM client_success_testimonials ${whereClause}`),
        ])
        return res.json({ testimonials: rows, total: countResult[0]?.count ?? 0 })
      } catch (err: any) {
        console.error("Get testimonials error:", err?.message)
        return res.status(500).json({ error: "Failed to get testimonials" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      try {
        const [row] = await queryClient`SELECT * FROM client_success_testimonials WHERE id = ${id}`
        if (!row) return res.status(404).json({ error: "Not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get testimonial" })
      }
    }

    if (path === "/client-success/testimonials" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { quote, name, title, organization, source, sector, tags } = req.body || {}
      if (!quote?.trim() || !organization?.trim()) return res.status(400).json({ error: "Quote and organization are required" })
      try {
        const userName = session?.userName || "unknown"
        const [row] = await queryClient`INSERT INTO client_success_testimonials (quote, name, title, organization, source, status, sector, tags, added_by) VALUES (${quote.trim()}, ${name?.trim() || null}, ${title?.trim() || null}, ${organization.trim()}, ${source?.trim() || null}, 'draft', ${sector || null}, ${JSON.stringify(tags || [])}::jsonb, ${userName}) RETURNING *`
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to create testimonial" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+$/) && method === "PUT") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      const { quote, name, title, organization, source, sector, tags } = req.body || {}
      if (!quote?.trim() || !organization?.trim()) return res.status(400).json({ error: "Quote and organization are required" })
      try {
        const [row] = await queryClient`UPDATE client_success_testimonials SET quote = ${quote.trim()}, name = ${name?.trim() || null}, title = ${title?.trim() || null}, organization = ${organization.trim()}, source = ${source?.trim() || null}, sector = ${sector || null}, tags = ${JSON.stringify(tags || [])}::jsonb, updated_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to update testimonial" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+\/status$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      const { status } = req.body || {}
      if (!status || !["approved", "draft", "hidden"].includes(status)) return res.status(400).json({ error: "Valid status required" })
      try {
        const userName = session?.userName || "unknown"
        let row
        if (status === "approved") {
          ;[row] = await queryClient`UPDATE client_success_testimonials SET status = ${status}, approved_by = ${userName}, approved_at = NOW(), updated_at = NOW() WHERE id = ${id} RETURNING *`
        } else {
          ;[row] = await queryClient`UPDATE client_success_testimonials SET status = ${status}, updated_at = NOW() WHERE id = ${id} RETURNING *`
        }
        if (!row) return res.status(404).json({ error: "Not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to update status" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+\/usage$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [row] = await queryClient`UPDATE client_success_testimonials SET usage_count = usage_count + 1, last_used_at = NOW(), updated_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to increment usage" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+\/featured$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [row] = await queryClient`UPDATE client_success_testimonials SET featured = NOT featured, updated_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to toggle featured" })
      }
    }

    if (path === "/client-success/testimonials/bulk-status" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { ids, status } = req.body || {}
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: "ids array required" })
      if (!status || !["approved", "draft", "hidden"].includes(status)) return res.status(400).json({ error: "Valid status required" })
      try {
        const userName = session?.userName || "unknown"
        let rows
        if (status === "approved") {
          rows = await queryClient`UPDATE client_success_testimonials SET status = ${status}, approved_by = ${userName}, approved_at = NOW(), updated_at = NOW() WHERE id = ANY(${ids}) RETURNING *`
        } else {
          rows = await queryClient`UPDATE client_success_testimonials SET status = ${status}, updated_at = NOW() WHERE id = ANY(${ids}) RETURNING *`
        }
        return res.json({ updated: rows.length, testimonials: rows })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to bulk update" })
      }
    }

    if (path?.match(/^\/client-success\/testimonials\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      try {
        await queryClient`DELETE FROM client_success_testimonials WHERE id = ${id}`
        return res.json({ success: true })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete testimonial" })
      }
    }

    // ─── Client Success Entries CRUD ──────────

    if (path === "/client-success/entries" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const entryLimit = Math.min(Math.max(1, Number(req.query?.limit) || 200), 500)
        const entryOffset = Math.max(0, Number(req.query?.offset) || 0)
        const rows = await queryClient`SELECT * FROM client_success_entries ORDER BY created_at LIMIT ${entryLimit} OFFSET ${entryOffset}`
        return res.json(rows)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get entries" })
      }
    }

    if (path === "/client-success/entries" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { client, category, focus, challenge, solution, metrics, testimonialQuote, testimonialAttribution } = req.body || {}
      if (!client?.trim() || !category || !focus?.trim()) return res.status(400).json({ error: "Client, category, and focus are required" })
      try {
        const [row] = await queryClient`INSERT INTO client_success_entries (client, category, focus, challenge, solution, metrics, testimonial_quote, testimonial_attribution) VALUES (${client.trim()}, ${category}, ${focus.trim()}, ${challenge?.trim() || null}, ${solution?.trim() || null}, ${JSON.stringify(metrics || [])}::jsonb, ${testimonialQuote?.trim() || null}, ${testimonialAttribution?.trim() || null}) RETURNING *`
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to create entry" })
      }
    }

    if (path?.match(/^\/client-success\/entries\/[^/]+\/usage$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [row] = await queryClient`UPDATE client_success_entries SET usage_count = usage_count + 1, last_used_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Entry not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to increment usage" })
      }
    }

    if (path?.match(/^\/client-success\/entries\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      try {
        await queryClient`DELETE FROM client_success_entries WHERE id = ${id}`
        return res.json({ success: true })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete entry" })
      }
    }

    // ─── Client Success Results CRUD ──────────

    if (path === "/client-success/results" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const rows = await queryClient`SELECT * FROM client_success_results ORDER BY created_at`
        return res.json(rows)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get results" })
      }
    }

    if (path === "/client-success/results" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { metric, result: resultVal, client, numericValue, direction } = req.body || {}
      if (!metric?.trim() || !resultVal?.trim() || !client?.trim() || numericValue == null || !direction) return res.status(400).json({ error: "All fields are required" })
      try {
        const [row] = await queryClient`INSERT INTO client_success_results (metric, result, client, numeric_value, direction) VALUES (${metric.trim()}, ${resultVal.trim()}, ${client.trim()}, ${Number(numericValue)}, ${direction}) RETURNING *`
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to create result" })
      }
    }

    if (path?.match(/^\/client-success\/results\/[^/]+\/usage$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [row] = await queryClient`UPDATE client_success_results SET usage_count = usage_count + 1, last_used_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Result not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to increment usage" })
      }
    }

    if (path?.match(/^\/client-success\/results\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      try {
        await queryClient`DELETE FROM client_success_results WHERE id = ${id}`
        return res.json({ success: true })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete result" })
      }
    }

    // ─── Client Success Awards CRUD ──────────

    if (path === "/client-success/awards" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const rows = await queryClient`SELECT * FROM client_success_awards ORDER BY created_at DESC`
        return res.json(rows)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get awards" })
      }
    }

    if (path === "/client-success/awards" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { name, year, clientOrProject, companyName, issuingAgency, category, awardLevel, submissionStatus, notes } = req.body || {}
      if (!name?.trim() || !year?.trim()) return res.status(400).json({ error: "Name and year are required" })
      try {
        const coName = (companyName || clientOrProject || "").trim()
        const [row] = await queryClient`
          INSERT INTO client_success_awards (name, year, client_or_project, company_name, issuing_agency, category, award_level, submission_status, notes)
          VALUES (${name.trim()}, ${year.trim()}, ${coName}, ${companyName?.trim() || null}, ${issuingAgency?.trim() || null}, ${category?.trim() || null}, ${awardLevel?.trim() || null}, ${submissionStatus || null}, ${notes?.trim() || null})
          RETURNING *`
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to create award" })
      }
    }

    // PUT /client-success/awards/:id — full update
    if (path?.match(/^\/client-success\/awards\/[^/]+$/) && method === "PUT") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      const { name, year, companyName, issuingAgency, category, awardLevel, submissionStatus, notes } = req.body || {}
      if (!name?.trim() || !year?.trim()) return res.status(400).json({ error: "Name and year are required" })
      try {
        const coName = companyName?.trim() || ""
        const [row] = await queryClient`
          UPDATE client_success_awards SET
            name = ${name.trim()}, year = ${year.trim()}, client_or_project = ${coName},
            company_name = ${companyName?.trim() || null}, issuing_agency = ${issuingAgency?.trim() || null},
            category = ${category?.trim() || null}, award_level = ${awardLevel?.trim() || null},
            submission_status = ${submissionStatus || null}, notes = ${notes?.trim() || null},
            updated_at = NOW()
          WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Award not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to update award" })
      }
    }

    if (path?.match(/^\/client-success\/awards\/[^/]+\/usage$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [row] = await queryClient`UPDATE client_success_awards SET usage_count = usage_count + 1, last_used_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Award not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to increment usage" })
      }
    }

    // POST /client-success/awards/:id/badge — upload badge image
    if (path?.match(/^\/client-success\/awards\/[^/]+\/badge$/) && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
      const id = path.split("/")[3]
      try {
        const { buffer, mimetype, filename } = await parseMultipartForm(req)
        const ext = filename.match(/\.([^.]+)$/)?.[1] || "png"
        const storageKey = `award-badges/${crypto.randomBytes(16).toString("hex")}`
        const storagePath = `${storageKey}.${ext}`
        const { error: uploadError } = await supabase.storage.from("photo-assets").upload(storagePath, buffer, { contentType: mimetype, upsert: false })
        if (uploadError) throw uploadError
        const [row] = await queryClient`UPDATE client_success_awards SET badge_storage_key = ${storageKey}, updated_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Award not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to upload badge" })
      }
    }

    // DELETE /client-success/awards/:id/badge — remove badge image
    if (path?.match(/^\/client-success\/awards\/[^/]+\/badge$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/")[3]
      try {
        const [existing] = await queryClient`SELECT badge_storage_key FROM client_success_awards WHERE id = ${id}`
        if (existing?.badge_storage_key && supabase) {
          const ext = existing.badge_storage_key.match(/\.([^.]+)$/)?.[1]
          const storagePath = ext ? existing.badge_storage_key : `${existing.badge_storage_key}.png`
          await supabase.storage.from("photo-assets").remove([storagePath])
        }
        const [row] = await queryClient`UPDATE client_success_awards SET badge_storage_key = NULL, updated_at = NOW() WHERE id = ${id} RETURNING *`
        if (!row) return res.status(404).json({ error: "Award not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to remove badge" })
      }
    }

    if (path?.match(/^\/client-success\/awards\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()
      try {
        await queryClient`DELETE FROM client_success_awards WHERE id = ${id}`
        return res.json({ success: true })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete award" })
      }
    }

    // ─── Clients CRUD ──────────────────────────────────────────────

    // Extended clients endpoints — return camelCase, support status/email_domains, ?status filter,
    // cross-client domain-uniqueness check, DELETE returns orphanedDnc count.
    if (path === "/client-success/clients" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const statusParam = typeof req.query?.status === "string" ? req.query.status : ""
      const validStatuses = new Set(["active", "prospect", "former", "archived"])
      try {
        const rows = validStatuses.has(statusParam)
          ? await queryClient`
              SELECT id, name, sector, notes, status,
                     email_domains AS "emailDomains",
                     created_at AS "createdAt",
                     updated_at AS "updatedAt"
              FROM clients WHERE status = ${statusParam} ORDER BY name ASC`
          : await queryClient`
              SELECT id, name, sector, notes, status,
                     email_domains AS "emailDomains",
                     created_at AS "createdAt",
                     updated_at AS "updatedAt"
              FROM clients ORDER BY name ASC`
        return res.json(rows)
      } catch (err: any) {
        console.error("clients GET failed:", err)
        return res.status(500).json({ error: "Failed to get clients" })
      }
    }

    if (path === "/client-success/clients" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { name, sector, notes, status, emailDomains } = req.body || {}
      if (!name?.trim()) return res.status(400).json({ error: "Name is required" })
      const validStatuses = new Set(["active", "prospect", "former", "archived"])
      const validSectors = new Set(["higher-ed", "healthcare", "other"])
      const insertStatus = validStatuses.has(status) ? status : "active"
      const insertSector = validSectors.has(sector) ? sector : "other"
      const domains: string[] = Array.isArray(emailDomains)
        ? Array.from(new Set(emailDomains.map((d: any) => String(d).toLowerCase().trim()).filter((d: string) => d.length > 0)))
        : []
      try {
        // Cross-client domain uniqueness
        for (const d of domains) {
          const conflict = await queryClient`
            SELECT id, name FROM clients
            WHERE jsonb_exists(email_domains, ${d}) LIMIT 1`
          if (conflict.length > 0) {
            return res.status(409).json({ error: `Domain "${d}" is already on client "${conflict[0].name}"` })
          }
        }
        const [row] = await queryClient`
          INSERT INTO clients (name, sector, notes, status, email_domains)
          VALUES (${name.trim()}, ${insertSector}, ${notes?.trim() || null}, ${insertStatus}, ${JSON.stringify(domains)}::jsonb)
          RETURNING id, name, sector, notes, status,
                    email_domains AS "emailDomains",
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"`
        return res.status(201).json(row)
      } catch (err: any) {
        console.error("clients POST failed:", err)
        return res.status(500).json({ error: "Failed to create client" })
      }
    }

    if (path?.match(/^\/client-success\/clients\/[^/]+$/) && method === "PUT") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()!
      const { name, sector, notes, status, emailDomains } = req.body || {}
      if (!name?.trim()) return res.status(400).json({ error: "Name is required" })
      const validStatuses = new Set(["active", "prospect", "former", "archived"])
      const validSectors = new Set(["higher-ed", "healthcare", "other"])
      const updateStatus = validStatuses.has(status) ? status : "active"
      const updateSector = validSectors.has(sector) ? sector : "other"
      const domains: string[] = Array.isArray(emailDomains)
        ? Array.from(new Set(emailDomains.map((d: any) => String(d).toLowerCase().trim()).filter((d: string) => d.length > 0)))
        : []
      try {
        for (const d of domains) {
          const conflict = await queryClient`
            SELECT id, name FROM clients
            WHERE jsonb_exists(email_domains, ${d}) AND id <> ${id} LIMIT 1`
          if (conflict.length > 0) {
            return res.status(409).json({ error: `Domain "${d}" is already on client "${conflict[0].name}"` })
          }
        }
        const [row] = await queryClient`
          UPDATE clients
          SET name = ${name.trim()}, sector = ${updateSector}, notes = ${notes?.trim() || null},
              status = ${updateStatus}, email_domains = ${JSON.stringify(domains)}::jsonb,
              updated_at = NOW()
          WHERE id = ${id}
          RETURNING id, name, sector, notes, status,
                    email_domains AS "emailDomains",
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"`
        if (!row) return res.status(404).json({ error: "Client not found" })
        return res.json(row)
      } catch (err: any) {
        console.error("clients PUT failed:", err)
        return res.status(500).json({ error: "Failed to update client" })
      }
    }

    if (path?.match(/^\/client-success\/clients\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()!
      try {
        const dncRows = await queryClient`SELECT count(*)::int AS n FROM do_not_contact WHERE client_id = ${id}`
        const orphanedDnc = Number(dncRows[0]?.n ?? 0)
        await queryClient`DELETE FROM clients WHERE id = ${id}`
        return res.json({ success: true, orphanedDnc })
      } catch (err: any) {
        console.error("clients DELETE failed:", err)
        return res.status(500).json({ error: "Failed to delete client" })
      }
    }

    // ─── Do Not Contact ─────────────────────────────────────────────
    if (path === "/client-success/do-not-contact" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const rows = await queryClient`
          SELECT id, email, domain, institution, comment,
                 client_id AS "clientId",
                 created_at AS "createdAt",
                 created_by AS "createdBy"
          FROM do_not_contact ORDER BY created_at DESC`
        return res.json(rows)
      } catch (err: any) {
        console.error("dnc GET failed:", err)
        return res.status(500).json({ error: "Failed to list DNC entries" })
      }
    }

    if (path === "/client-success/do-not-contact" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { email, institution, comment, clientId } = req.body || {}
      const domain = typeof email === "string" ? extractDomain(email) : null
      if (!domain) return res.status(400).json({ error: "Invalid email — domain must be a valid format" })
      if (typeof institution !== "string" || institution.trim() === "") {
        return res.status(400).json({ error: "Institution name is required" })
      }
      if (clientId != null) {
        if (typeof clientId !== "string") return res.status(400).json({ error: "Invalid clientId" })
        const exists = await queryClient`SELECT id FROM clients WHERE id = ${clientId} LIMIT 1`
        if (exists.length === 0) return res.status(400).json({ error: "Linked client not found" })
      }
      const createdBy = session?.userName || "unknown"
      try {
        const [row] = await queryClient`
          INSERT INTO do_not_contact (email, domain, institution, comment, client_id, created_by)
          VALUES (${email.trim()}, ${domain}, ${institution.trim()},
                  ${comment?.trim() || null}, ${clientId ?? null}, ${createdBy})
          RETURNING id, email, domain, institution, comment,
                    client_id AS "clientId",
                    created_at AS "createdAt",
                    created_by AS "createdBy"`
        return res.status(201).json(row)
      } catch (err: any) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "A DNC entry already exists for this email" })
        }
        console.error("dnc POST failed:", err)
        return res.status(500).json({ error: "Failed to create DNC entry" })
      }
    }

    if (path?.match(/^\/client-success\/do-not-contact\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/").pop()!
      try {
        const existing = await queryClient`SELECT * FROM do_not_contact WHERE id = ${id} LIMIT 1`
        if (existing.length === 0) return res.status(404).json({ error: "DNC entry not found" })
        const snap = existing[0]
        const deletedBy = session?.userName || "unknown"
        const details = {
          email: snap.email, domain: snap.domain, institution: snap.institution,
          comment: snap.comment, clientId: snap.client_id,
          createdAt: snap.created_at instanceof Date ? snap.created_at.toISOString() : snap.created_at,
          createdBy: snap.created_by,
          deletedAt: new Date().toISOString(),
          deletedBy,
        }
        await queryClient.begin(async (tx: any) => {
          await tx`INSERT INTO audit_log (action_type, entity_type, entity_id, details, actor)
                   VALUES ('DELETE', 'DO_NOT_CONTACT', ${id}, ${JSON.stringify(details)}::jsonb, ${deletedBy})`
          await tx`DELETE FROM do_not_contact WHERE id = ${id}`
        })
        return res.status(204).end()
      } catch (err: any) {
        console.error("dnc DELETE failed:", err)
        return res.status(500).json({ error: "Failed to delete DNC entry" })
      }
    }

    // ─── Webinars ────────────────────────────────────────────────────
    // GET /webinars/people  (MUST come before /webinars/:id)
    if (path === "/webinars/people" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const rows = await queryClient`
          SELECT lower(email) AS email_lower,
                 max(email) AS email,
                 max(first_name) AS "firstName",
                 max(last_name) AS "lastName",
                 max(organization_raw) AS "organizationRaw",
                 max(category) AS category,
                 (array_agg(client_id) FILTER (WHERE client_id IS NOT NULL))[1] AS "clientId",
                 count(DISTINCT webinar_id)::int AS "webinarCount",
                 sum(CASE WHEN attended = true THEN 1 ELSE 0 END)::int AS "attendedCount",
                 max(created_at) AS "lastSeen"
          FROM webinar_registrants
          GROUP BY lower(email)
          ORDER BY count(DISTINCT webinar_id) DESC`
        // drop the helper column
        return res.json(rows.map((r: any) => ({ ...r, email_lower: undefined })))
      } catch (err: any) {
        console.error("webinars people failed:", err)
        return res.status(500).json({ error: "Failed to load people view" })
      }
    }

    // GET /webinars/stats  (MUST come before /webinars/:id)
    if (path === "/webinars/stats" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const categoryCounts = await queryClient`
          SELECT category, count(*)::int AS n
          FROM webinar_registrants GROUP BY category`
        const topOrgs = await queryClient`
          SELECT r.client_id AS "clientId",
                 c.name AS "clientName",
                 r.organization_raw AS "organizationRaw",
                 count(*)::int AS n
          FROM webinar_registrants r
          LEFT JOIN clients c ON c.id = r.client_id
          WHERE r.category = 'client'
          GROUP BY r.client_id, c.name, r.organization_raw
          ORDER BY count(*) DESC
          LIMIT 25`
        return res.json({ categoryCounts, topOrgs })
      } catch (err: any) {
        console.error("webinars stats failed:", err)
        return res.status(500).json({ error: "Failed to load stats" })
      }
    }

    // GET /webinars  — list with per-category counts
    if (path === "/webinars" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const webinars = await queryClient`
          SELECT id, title,
                 webinar_date AS "webinarDate",
                 source_key AS "sourceKey",
                 created_at AS "createdAt",
                 created_by AS "createdBy"
          FROM webinars
          ORDER BY webinar_date DESC NULLS LAST, created_at DESC`
        if (webinars.length === 0) return res.json([])
        const counts = await queryClient`
          SELECT webinar_id, category, count(*)::int AS total,
                 sum(CASE WHEN attended = true THEN 1 ELSE 0 END)::int AS attended
          FROM webinar_registrants GROUP BY webinar_id, category`
        const grouped = new Map<string, any>()
        for (const c of counts) {
          const entry = grouped.get(c.webinar_id) ?? { client: 0, "non-client": 0, employee: 0, "do-not-contact": 0, attended: 0, total: 0 }
          entry[c.category] = Number(c.total)
          entry.total += Number(c.total)
          entry.attended += Number(c.attended) || 0
          grouped.set(c.webinar_id, entry)
        }
        return res.json(webinars.map((w: any) => ({
          ...w,
          counts: grouped.get(w.id) ?? { client: 0, "non-client": 0, employee: 0, "do-not-contact": 0, attended: 0, total: 0 },
        })))
      } catch (err: any) {
        console.error("webinars list failed:", err)
        return res.status(500).json({ error: "Failed to list webinars" })
      }
    }

    // POST /webinars/upload — multipart xlsx
    if (path === "/webinars/upload" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const { buffer, filename } = await readMultipartXlsx(req)
        let parsed: ParsedWebinar
        try {
          parsed = await parseWebinarXlsx(buffer)
        } catch (e: any) {
          return res.status(400).json({ error: `Could not parse file: ${e?.message ?? "unknown"}` })
        }
        const uploadedBy = session?.userName || "unknown"
        // Resolve or create webinar
        let webinarId: string
        if (parsed.webinarKey) {
          const existing = await queryClient`
            SELECT id FROM webinars WHERE source_key = ${parsed.webinarKey} LIMIT 1`
          if (existing.length > 0) webinarId = existing[0].id
        }
        if (!webinarId!) {
          const dateValue = parsed.webinarDate ? toDateString(parsed.webinarDate) : null
          const [created] = await queryClient`
            INSERT INTO webinars (title, webinar_date, source_key, created_by)
            VALUES (${parsed.title || filename.replace(/\.xlsx?$/i, "") || "Untitled webinar"},
                    ${dateValue}, ${parsed.webinarKey}, ${uploadedBy})
            RETURNING id`
          webinarId = created.id
        }
        // Record the upload
        const [uploadRow] = await queryClient`
          INSERT INTO webinar_uploads (webinar_id, filename, upload_kind, raw_rows, uploaded_by)
          VALUES (${webinarId}, ${filename}, ${parsed.uploadKind}, ${parsed.rawRows}, ${uploadedBy})
          RETURNING id`

        // Bulk-load categorization lookups + existing registrants (eliminates N+1)
        const lookups = await loadCategorizationLookups(queryClient)
        const existingRows = await queryClient`
          SELECT * FROM webinar_registrants WHERE webinar_id = ${webinarId}`
        const existingByEmail = new Map<string, any>()
        for (const row of existingRows) {
          existingByEmail.set((row.email as string).toLowerCase(), row)
        }

        let inserted = 0, updated = 0
        for (const r of parsed.registrants) {
          const cat = categorizeEmailInMemory(lookups, r.email)
          const exist = existingByEmail.get(r.email.toLowerCase())
          if (exist) {
            const patch: any = {
              first_name: exist.first_name ?? r.firstName,
              last_name: exist.last_name ?? r.lastName,
              organization_raw: exist.organization_raw ?? r.organizationRaw,
              upload_id: uploadRow.id,
            }
            if (parsed.uploadKind === "attendance") {
              if (r.attended !== null) patch.attended = r.attended
              if (r.attendanceDate) patch.attended_at = r.attendanceDate
            }
            if (!exist.manual_override) {
              patch.category = cat.category
              patch.client_id = cat.clientId
            }
            await queryClient`
              UPDATE webinar_registrants SET
                first_name = ${patch.first_name},
                last_name = ${patch.last_name},
                organization_raw = ${patch.organization_raw},
                upload_id = ${patch.upload_id},
                attended = COALESCE(${patch.attended ?? null}, attended),
                attended_at = COALESCE(${patch.attended_at ?? null}, attended_at),
                category = ${patch.category ?? exist.category},
                client_id = ${patch.client_id ?? exist.client_id},
                updated_at = NOW()
              WHERE id = ${exist.id}`
            updated++
          } else {
            await queryClient`
              INSERT INTO webinar_registrants
                (webinar_id, upload_id, first_name, last_name, email, organization_raw,
                 client_id, category, attended, registered_at, attended_at)
              VALUES (${webinarId}, ${uploadRow.id}, ${r.firstName}, ${r.lastName}, ${r.email},
                      ${r.organizationRaw}, ${cat.clientId}, ${cat.category}, ${r.attended},
                      ${r.registrationDate}, ${r.attendanceDate})`
            inserted++
          }
        }
        return res.status(201).json({
          webinarId, uploadId: uploadRow.id,
          uploadKind: parsed.uploadKind, rawRows: parsed.rawRows,
          inserted, updated,
          title: parsed.title, webinarDate: parsed.webinarDate,
        })
      } catch (err: any) {
        console.error("webinars upload failed:", err)
        return res.status(500).json({ error: err?.message || "Failed to process upload" })
      }
    }

    // PATCH /webinars/:id/registrants/:rid
    {
      const m = path?.match(/^\/webinars\/([^/]+)\/registrants\/([^/]+)$/)
      if (m && method === "PATCH") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const webinarId = m[1]
        const registrantId = m[2]
        const body = req.body ?? {}
        const VALID_CATEGORIES = new Set(["do-not-contact", "client", "employee", "non-client"])
        const VALID_FOLLOWUP = new Set(["no-outreach", "vm-left", "email-sent", "connected", "dead"])
        try {
          const sets: string[] = ["updated_at = NOW()"]
          const params: any = {}
          if (typeof body.category === "string") {
            if (!VALID_CATEGORIES.has(body.category)) return res.status(400).json({ error: "Invalid category" })
            params.category = body.category
            params.manual_override = true
          }
          if (typeof body.followUpStatus === "string") {
            if (!VALID_FOLLOWUP.has(body.followUpStatus)) return res.status(400).json({ error: "Invalid follow_up_status" })
            params.follow_up_status = body.followUpStatus
          }
          if (typeof body.followUpNotes === "string") {
            params.follow_up_notes = body.followUpNotes.trim() || null
          }
          if (typeof body.manualOverride === "boolean") params.manual_override = body.manualOverride
          // Build dynamic UPDATE via Drizzle-style template — postgres-js doesn't support easy dynamic SET
          const [row] = await queryClient`
            UPDATE webinar_registrants SET
              category = COALESCE(${params.category ?? null}, category),
              manual_override = COALESCE(${params.manual_override ?? null}::boolean, manual_override),
              follow_up_status = COALESCE(${params.follow_up_status ?? null}, follow_up_status),
              follow_up_notes = COALESCE(${params.follow_up_notes ?? null}, follow_up_notes),
              updated_at = NOW()
            WHERE id = ${registrantId} AND webinar_id = ${webinarId}
            RETURNING
              id, webinar_id AS "webinarId", upload_id AS "uploadId",
              first_name AS "firstName", last_name AS "lastName", email,
              organization_raw AS "organizationRaw", client_id AS "clientId",
              category, manual_override AS "manualOverride", attended,
              follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes",
              registered_at AS "registeredAt", attended_at AS "attendedAt",
              created_at AS "createdAt", updated_at AS "updatedAt"`
          if (!row) return res.status(404).json({ error: "Registrant not found" })
          return res.json(row)
        } catch (err: any) {
          console.error("registrant PATCH failed:", err)
          return res.status(500).json({ error: "Failed to patch registrant" })
        }
      }
    }

    // POST /webinars/:id/recategorize
    {
      const m = path?.match(/^\/webinars\/([^/]+)\/recategorize$/)
      if (m && method === "POST") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const id = m[1]
        try {
          const [rows, lookups] = await Promise.all([
            queryClient`
              SELECT id, email, category, client_id FROM webinar_registrants
              WHERE webinar_id = ${id} AND manual_override = false`,
            loadCategorizationLookups(queryClient),
          ])
          let changed = 0
          for (const r of rows) {
            const cat = categorizeEmailInMemory(lookups, r.email)
            if (cat.category !== r.category || cat.clientId !== r.client_id) {
              await queryClient`
                UPDATE webinar_registrants
                SET category = ${cat.category}, client_id = ${cat.clientId}, updated_at = NOW()
                WHERE id = ${r.id}`
              changed++
            }
          }
          return res.json({ scanned: rows.length, changed })
        } catch (err: any) {
          console.error("recategorize failed:", err)
          return res.status(500).json({ error: "Failed to recategorize" })
        }
      }
    }

    // GET /webinars/:id/export.csv  (must come before /webinars/:id GET)
    {
      const m = path?.match(/^\/webinars\/([^/]+)\/export\.csv$/)
      if (m && method === "GET") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const id = m[1]
        try {
          const [webinar] = await queryClient`SELECT id, title FROM webinars WHERE id = ${id} LIMIT 1`
          if (!webinar) return res.status(404).json({ error: "Webinar not found" })
          const VALID_CATEGORIES = new Set(["do-not-contact", "client", "employee", "non-client"])
          const VALID_FOLLOWUP = new Set(["no-outreach", "vm-left", "email-sent", "connected", "dead"])
          const catFilter = typeof req.query?.category === "string" && VALID_CATEGORIES.has(req.query.category) ? req.query.category : null
          const fuFilter = typeof req.query?.followUpStatus === "string" && VALID_FOLLOWUP.has(req.query.followUpStatus) ? req.query.followUpStatus : null
          const excludeDnc = req.query?.excludeDnc === "true"
          const q = typeof req.query?.q === "string" && req.query.q.trim() ? `%${req.query.q.trim().toLowerCase()}%` : null
          const rows = await queryClient`
            SELECT first_name AS "firstName", last_name AS "lastName", email,
                   organization_raw AS "organizationRaw", category, attended,
                   follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes",
                   registered_at AS "registeredAt", attended_at AS "attendedAt"
            FROM webinar_registrants
            WHERE webinar_id = ${id}
              ${catFilter ? queryClient`AND category = ${catFilter}` : queryClient``}
              ${fuFilter ? queryClient`AND follow_up_status = ${fuFilter}` : queryClient``}
              ${excludeDnc ? queryClient`AND category <> 'do-not-contact'` : queryClient``}
              ${q ? queryClient`AND (lower(email) LIKE ${q} OR lower(coalesce(first_name, '')) LIKE ${q} OR lower(coalesce(last_name, '')) LIKE ${q} OR lower(coalesce(organization_raw, '')) LIKE ${q})` : queryClient``}
            ORDER BY last_name ASC, first_name ASC`
          const csv = toCsvFromRows(rows)
          res.setHeader("Content-Type", "text/csv; charset=utf-8")
          res.setHeader("Content-Disposition", `attachment; filename="${safeFilename(webinar.title)}.csv"`)
          return res.send(csv)
        } catch (err: any) {
          console.error("csv export failed:", err)
          return res.status(500).json({ error: "Failed to export csv" })
        }
      }
    }

    // GET /webinars/:id/export.xlsx
    {
      const m = path?.match(/^\/webinars\/([^/]+)\/export\.xlsx$/)
      if (m && method === "GET") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const id = m[1]
        try {
          const [webinar] = await queryClient`SELECT id, title FROM webinars WHERE id = ${id} LIMIT 1`
          if (!webinar) return res.status(404).json({ error: "Webinar not found" })
          const VALID_CATEGORIES = new Set(["do-not-contact", "client", "employee", "non-client"])
          const VALID_FOLLOWUP = new Set(["no-outreach", "vm-left", "email-sent", "connected", "dead"])
          const catFilter = typeof req.query?.category === "string" && VALID_CATEGORIES.has(req.query.category) ? req.query.category : null
          const fuFilter = typeof req.query?.followUpStatus === "string" && VALID_FOLLOWUP.has(req.query.followUpStatus) ? req.query.followUpStatus : null
          const excludeDnc = req.query?.excludeDnc === "true"
          const q = typeof req.query?.q === "string" && req.query.q.trim() ? `%${req.query.q.trim().toLowerCase()}%` : null
          const rows = await queryClient`
            SELECT first_name AS "firstName", last_name AS "lastName", email,
                   organization_raw AS "organizationRaw", category, attended,
                   follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes",
                   registered_at AS "registeredAt", attended_at AS "attendedAt"
            FROM webinar_registrants
            WHERE webinar_id = ${id}
              ${catFilter ? queryClient`AND category = ${catFilter}` : queryClient``}
              ${fuFilter ? queryClient`AND follow_up_status = ${fuFilter}` : queryClient``}
              ${excludeDnc ? queryClient`AND category <> 'do-not-contact'` : queryClient``}
              ${q ? queryClient`AND (lower(email) LIKE ${q} OR lower(coalesce(first_name, '')) LIKE ${q} OR lower(coalesce(last_name, '')) LIKE ${q} OR lower(coalesce(organization_raw, '')) LIKE ${q})` : queryClient``}
            ORDER BY last_name ASC, first_name ASC`
          const aoa = [
            ["First Name", "Last Name", "Email", "Organization", "Category", "Attended", "Follow-up Status", "Notes", "Registered At", "Attended At"],
            ...rows.map((r: any) => [
              r.firstName, r.lastName, r.email, r.organizationRaw, r.category,
              r.attended === null ? "" : r.attended ? "Yes" : "No",
              r.followUpStatus, r.followUpNotes,
              r.registeredAt ? new Date(r.registeredAt).toISOString() : "",
              r.attendedAt ? new Date(r.attendedAt).toISOString() : "",
            ]),
          ]
          const xlsx = await getXlsx()
          const ws = xlsx.utils.aoa_to_sheet(aoa)
          const wb = xlsx.utils.book_new()
          xlsx.utils.book_append_sheet(wb, ws, "Registrants")
          const buf = xlsx.write(wb, { type: "buffer", bookType: "xlsx" })
          res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
          res.setHeader("Content-Disposition", `attachment; filename="${safeFilename(webinar.title)}.xlsx"`)
          return res.send(buf)
        } catch (err: any) {
          console.error("xlsx export failed:", err)
          return res.status(500).json({ error: "Failed to export xlsx" })
        }
      }
    }

    // DELETE /webinars/:id
    {
      const m = path?.match(/^\/webinars\/([^/]+)$/)
      if (m && method === "DELETE") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        try {
          await queryClient`DELETE FROM webinars WHERE id = ${m[1]}`
          return res.json({ success: true })
        } catch (err: any) {
          console.error("webinars DELETE failed:", err)
          return res.status(500).json({ error: "Failed to delete webinar" })
        }
      }
    }

    // GET /webinars/:id  (after the more specific /webinars/:id/* routes)
    {
      const m = path?.match(/^\/webinars\/([^/]+)$/)
      if (m && method === "GET") {
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const id = m[1]
        try {
          const [webinar] = await queryClient`
            SELECT id, title,
                   webinar_date AS "webinarDate",
                   source_key AS "sourceKey",
                   created_at AS "createdAt",
                   created_by AS "createdBy"
            FROM webinars WHERE id = ${id} LIMIT 1`
          if (!webinar) return res.status(404).json({ error: "Webinar not found" })
          const registrants = await queryClient`
            SELECT id, webinar_id AS "webinarId", upload_id AS "uploadId",
                   first_name AS "firstName", last_name AS "lastName", email,
                   organization_raw AS "organizationRaw", client_id AS "clientId",
                   category, manual_override AS "manualOverride", attended,
                   follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes",
                   registered_at AS "registeredAt", attended_at AS "attendedAt",
                   created_at AS "createdAt", updated_at AS "updatedAt"
            FROM webinar_registrants
            WHERE webinar_id = ${id}
            ORDER BY last_name ASC, first_name ASC`
          const uploads = await queryClient`
            SELECT id, webinar_id AS "webinarId", filename,
                   upload_kind AS "uploadKind",
                   raw_rows AS "rawRows",
                   uploaded_at AS "uploadedAt",
                   uploaded_by AS "uploadedBy"
            FROM webinar_uploads WHERE webinar_id = ${id}
            ORDER BY uploaded_at DESC`
          return res.json({ webinar, registrants, uploads })
        } catch (err: any) {
          console.error("webinar GET failed:", err)
          return res.status(500).json({ error: "Failed to load webinar" })
        }
      }
    }

    // ─── Client Profile ────────────────────────────────────────────

    // GET /client-success/client-profile/:clientName — all DB assets for one client
    if (path?.match(/^\/client-success\/client-profile\/[^/]+$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const name = decodeURIComponent(path.split("/client-profile/")[1] || "").trim()
      if (!name) return res.status(400).json({ error: "clientName is required" })
      try {
        const [entries, results, testimonials, awards, proposalRows] = await Promise.all([
          queryClient`SELECT * FROM client_success_entries WHERE client ILIKE ${name}`,
          queryClient`SELECT * FROM client_success_results WHERE client ILIKE ${name}`,
          queryClient`SELECT * FROM client_success_testimonials WHERE organization ILIKE ${name}`,
          queryClient`SELECT * FROM client_success_awards WHERE company_name ILIKE ${name} OR client_or_project ILIKE ${name}`,
          queryClient`SELECT id, date, ce, client, project_type, won, category, services_offered, sheet_name FROM proposals WHERE client ILIKE ${name} ORDER BY date DESC`,
        ])
        return res.json({
          caseStudies: entries,
          results,
          testimonials,
          awards,
          proposals: proposalRows,
        })
      } catch (err: any) {
        console.error("Failed to get client profile:", err)
        return res.status(500).json({ error: "Failed to get client profile" })
      }
    }

    // ─── Client ↔ Q&A Links ──────────────────────────────────────────

    // GET /client-success/qa-links/by-answers — batch: answerIds → clientNames[] (must be before :clientName regex)
    if (path === "/client-success/qa-links/by-answers" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const ids = String((req.query as any).ids || "").split(",").map((s: string) => s.trim()).filter(Boolean)
      if (ids.length === 0) return res.json({})
      try {
        const placeholders = ids.map((_: string, i: number) => `$${i + 1}`).join(",")
        const links = await queryClient.unsafe(
          `SELECT answer_id, client_name FROM client_qa_links WHERE answer_id IN (${placeholders})`,
          ids
        )
        const result: Record<string, string[]> = {}
        for (const l of links as any[]) {
          const key = l.answer_id as string
          if (!result[key]) result[key] = []
          result[key]!.push(l.client_name as string)
        }
        return res.json(result)
      } catch (err: any) {
        console.error("Failed to get QA links by answers:", err)
        return res.status(500).json({ error: "Failed to get links" })
      }
    }

    // GET /client-success/qa-links/:clientName — list linked answers for a client
    if (path?.match(/^\/client-success\/qa-links\/[^/]+$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/qa-links/")[1] || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      try {
        const links = await queryClient.unsafe(`
          SELECT
            cql.id AS "linkId", cql.linked_by AS "linkedBy", cql.created_at AS "linkedAt",
            ai.id AS "answerId", ai.question, ai.answer, ai.status, ai.topic_id AS "topicId",
            ai.tags, ai.usage_count AS "usageCount",
            t.display_name AS topic
          FROM client_qa_links cql
          INNER JOIN answer_items ai ON cql.answer_id = ai.id
          LEFT JOIN topics t ON ai.topic_id = t.id
          WHERE cql.client_name = $1
          ORDER BY cql.created_at DESC
        `, [clientName])
        return res.json(links)
      } catch (err: any) {
        console.error("Failed to get QA links:", err)
        return res.status(500).json({ error: "Failed to get QA links" })
      }
    }

    // POST /client-success/qa-links — create a link
    if (path === "/client-success/qa-links" && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const { clientName, answerId } = req.body || {}
      if (!clientName?.trim() || !answerId?.trim()) {
        return res.status(400).json({ error: "clientName and answerId are required" })
      }
      const normalizedName = clientName.trim().toLowerCase()
      const linkedBy = session?.userName || "unknown"
      try {
        const rows = await queryClient`
          INSERT INTO client_qa_links (client_name, answer_id, linked_by)
          VALUES (${normalizedName}, ${answerId.trim()}, ${linkedBy})
          ON CONFLICT (client_name, answer_id) DO NOTHING
          RETURNING *
        `
        return res.status(201).json(rows[0] || { clientName: normalizedName, answerId })
      } catch (err: any) {
        console.error("Failed to create QA link:", err)
        return res.status(500).json({ error: "Failed to create link" })
      }
    }

    // DELETE /client-success/qa-links/:linkId — remove a link
    if (path?.match(/^\/client-success\/qa-links\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const linkId = path.split("/qa-links/")[1]
      try {
        await queryClient`DELETE FROM client_qa_links WHERE id = ${linkId}`
        return res.json({ success: true })
      } catch (err: any) {
        console.error("Failed to delete QA link:", err)
        return res.status(500).json({ error: "Failed to delete link" })
      }
    }

    // ─── Client Win Rates ──────────────────────────────────────────

    // GET /client-success/client-win-rates — win/loss grouped by client name
    if (path === "/client-success/client-win-rates" && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const rows = await queryClient`
          SELECT
            lower(trim(client)) AS client_key,
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE won = 'Yes')::int AS won,
            COUNT(*) FILTER (WHERE won = 'No')::int AS lost,
            COUNT(*) FILTER (WHERE won = 'Pending' OR won IS NULL OR won = 'Cancelled')::int AS pending,
            MAX(date) AS last_proposal_date
          FROM proposals
          WHERE client IS NOT NULL AND trim(client) != ''
          GROUP BY lower(trim(client))
          ORDER BY total DESC
        `
        const result: Record<string, unknown> = {}
        for (const row of rows as any[]) {
          const key = row.client_key as string
          const won = Number(row.won)
          const total = Number(row.total)
          result[key] = {
            won, total,
            lost: Number(row.lost),
            pending: Number(row.pending),
            rate: total > 0 ? Math.round((won / total) * 100) : 0,
            lastProposalDate: row.last_proposal_date ?? null,
          }
        }
        return res.json(result)
      } catch (err: any) {
        console.error("Failed to get client win rates:", err)
        return res.status(500).json({ error: "Failed to get win rates" })
      }
    }

    // ─── Client Brief Generation ──────────────────────────────────────────

    // POST /client-success/client-brief/:clientName — generate client brief via GPT-4o
    if (path?.match(/^\/client-success\/client-brief\/[^/]+$/) && method === "POST") {
      if (!openai) return res.status(503).json({ error: "AI service not configured" })
      const clientName = decodeURIComponent(path.split("/client-brief/")[1] || "").trim()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      const { clientContext } = req.body || {}
      if (!clientContext) return res.status(400).json({ error: "clientContext is required" })
      try {
        const ctx = clientContext as any
        const sections: string[] = [`CLIENT: ${clientName}`, ctx.sector ? `Sector: ${ctx.sector}` : ""]
        if (ctx.caseStudies?.length > 0) {
          const lines = (ctx.caseStudies as any[]).map((cs: any, i: number) => {
            const metrics = (cs.metrics || []).map((m: any) => `${m.value} ${m.label}`).join("; ")
            return `  ${i + 1}. ${cs.focus}${metrics ? ` — ${metrics}` : ""}${cs.challenge ? `\n     Challenge: ${cs.challenge}` : ""}`
          })
          sections.push(`Case Studies (${lines.length}):\n${lines.join("\n")}`)
        }
        if (ctx.results?.length > 0) {
          const lines = (ctx.results as any[]).map((r: any) => `  ${r.direction === "increase" ? "↑" : "↓"} ${r.result} ${r.metric}`)
          sections.push(`Key Results:\n${lines.join("\n")}`)
        }
        if (ctx.testimonials?.length > 0) {
          const lines = (ctx.testimonials as any[]).map((t: any) => {
            const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
            return `  "${t.quote}"${who ? ` — ${who}` : ""}`
          })
          sections.push(`Testimonials:\n${lines.join("\n")}`)
        }
        if (ctx.awards?.length > 0) sections.push(`Awards:\n${(ctx.awards as any[]).map((a: any) => `  ${a.name} (${a.year})`).join("\n")}`)
        if (ctx.proposals?.length > 0) {
          const won = (ctx.proposals as any[]).filter((p: any) => p.won === "Yes").length
          const total = (ctx.proposals as any[]).length
          const rate = total > 0 ? Math.round((won / total) * 100) : 0
          const lines = (ctx.proposals as any[]).map((p: any) => {
            const date = p.date ? new Date(p.date).getFullYear() : "?"
            return `  ${p.projectType || p.category || "Proposal"} (${date}) — ${p.won ?? "Pending"}`
          })
          sections.push(`Proposals (${total} total, ${won} won, ${rate}% win rate):\n${lines.join("\n")}`)
        }
        if (ctx.qaAnswers?.length > 0) {
          const lines = (ctx.qaAnswers as any[]).map((a: any) => `  Q: ${a.question}`)
          sections.push(`Linked Q&A:\n${lines.join("\n")}`)
        }
        const dataContext = sections.filter(Boolean).join("\n\n")
        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: "You are a client relationship strategist at Stamats, a marketing agency. Generate a concise, professional client brief in Markdown using ONLY the data provided. Use headers, bullet points, and bold text. Be specific — use real numbers and quotes." },
            { role: "user", content: `Generate a client relationship brief for ${clientName} using ONLY this data:\n\n${dataContext}\n\nUse this structure:\n## ${clientName} — Client Relationship Brief\n### Relationship Overview\n### Strongest Proof Points\n### Services & Win Rate\n### Ready-to-Use Quotes\n### Awards & Recognition\n### Recommended Approach\n\nIf a section has no data, write "No data available". Keep it under 600 words.` },
          ],
          max_completion_tokens: 2000,
        })
        const markdown = completion.choices[0]?.message?.content || ""
        return res.json({ markdown })
      } catch (err: any) {
        console.error("Failed to generate client brief:", err)
        return res.status(500).json({ error: "Failed to generate brief" })
      }
    }

    // ─── Client Documents ─────────────────────────────────────────────────────

    // GET /client-success/documents/:clientName — list docs for a client
    if (path?.match(/^\/client-success\/documents\/[^/]+$/) && method === "GET"
        && !path.endsWith("/text") && !path.endsWith("/download")) {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/documents/")[1] || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      try {
        const rows = await queryClient`
          SELECT id, client_name AS "clientName", title, doc_type AS "docType",
            storage_key AS "storageKey", original_filename AS "originalFilename",
            file_size AS "fileSize", mime_type AS "mimeType", summary,
            key_points AS "keyPoints", uploaded_by AS "uploadedBy", created_at AS "createdAt"
          FROM client_documents
          WHERE client_name = ${clientName} AND published = true
          ORDER BY created_at DESC
        `
        return res.json(rows)
      } catch (err: any) {
        console.error("Failed to list client documents:", err)
        return res.status(500).json({ error: "Failed to list documents" })
      }
    }

    // POST /client-success/documents — upload document
    if ((path === "/client-success/documents" || path === "/client-success/documents/") && method === "POST") {
      try {
        const { buffer, mimetype, filename, fields } = await parseMultipartFormFull(req)
        const clientName = (fields.clientName || "").trim().toLowerCase()
        const title = (fields.title || "").trim()
        const docType = (fields.docType || "general").trim()
        if (!clientName) return res.status(400).json({ error: "clientName is required" })

        const rawExt = filename.match(/\.([^.]+)$/)?.[1]?.toLowerCase() || "bin"
        const ext = rawExt.replace(/[^a-z0-9]/g, "").slice(0, 10) || "bin"
        const storageKey = `client-documents/${clientName}/${crypto.randomBytes(16).toString("hex")}.${ext}`
        const docTitle = title || filename.replace(/\.[^.]+$/, "")

        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const { error: uploadErr } = await supabase.storage.from("client-documents").upload(storageKey, buffer, { contentType: mimetype, upsert: true })
        if (uploadErr) return res.status(500).json({ error: "Failed to upload to storage" })

        // Extract text
        let extractedText: string | null = null
        try {
          if (mimetype === "application/pdf") {
            const createReq = createRequire(import.meta.url)
            const { PDFParse } = createReq("pdf-parse")
            const parser = new PDFParse({ data: new Uint8Array(buffer), verbosity: 0 })
            const result = await parser.promise
            extractedText = result.text?.slice(0, 50000) || null
          } else if (mimetype.includes("wordprocessingml") || mimetype.includes("msword")) {
            const mammoth = await getMammoth()
            const result = await mammoth.extractRawText({ buffer })
            extractedText = result.value?.slice(0, 50000) || null
          } else if (mimetype.startsWith("text/")) {
            extractedText = buffer.toString("utf-8").slice(0, 50000)
          }
        } catch { /* extraction failed — non-fatal */ }

        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        let row: any
        try {
          ;[row] = await queryClient`
            INSERT INTO client_documents (client_name, title, doc_type, storage_key, original_filename, file_size, mime_type, extracted_text, uploaded_by)
            VALUES (${clientName}, ${docTitle}, ${docType}, ${storageKey}, ${filename}, ${buffer.length}, ${mimetype}, ${extractedText}, ${session?.userId ? `user:${session.userId}` : "unknown"})
            RETURNING id, client_name AS "clientName", title, doc_type AS "docType",
              storage_key AS "storageKey", original_filename AS "originalFilename",
              file_size AS "fileSize", mime_type AS "mimeType", summary,
              key_points AS "keyPoints", uploaded_by AS "uploadedBy", created_at AS "createdAt"
          `
        } catch (dbErr) {
          // Rollback: remove the already-uploaded Supabase file
          await supabase.storage.from("client-documents").remove([storageKey])
          throw dbErr
        }

        // Fire-and-forget AI summary
        if (extractedText?.trim() && row && openai) {
          ;(async () => {
            try {
              const completion = await openai!.chat.completions.create({
                model: "gpt-5.6-luna",
                messages: [
                  { role: "system", content: 'Return valid JSON only: { "summary": string, "keyPoints": string[] }. Summary: 2-3 sentences. keyPoints: up to 8 key dates, decisions, commitments, dollar amounts, or names.' },
                  { role: "user", content: extractedText!.slice(0, 15000) },
                ],
                response_format: { type: "json_object" },
                max_completion_tokens: 800,
              })
              const parsed = JSON.parse(completion.choices[0]?.message?.content || "{}")
              const summary = typeof parsed.summary === "string" ? parsed.summary : null
              const keyPoints = Array.isArray(parsed.keyPoints) ? JSON.stringify(parsed.keyPoints) : null
              if (queryClient) {
                await queryClient`
                  UPDATE client_documents SET summary = ${summary}, key_points = ${keyPoints}::jsonb, updated_at = NOW()
                  WHERE id = ${(row as any).id}
                `
              }
            } catch { /* AI processing failed — non-fatal */ }
          })().catch(() => {})
        }

        return res.status(201).json(row)
      } catch (err: any) {
        console.error("Document upload failed:", err)
        return res.status(500).json({ error: "Failed to upload document" })
      }
    }

    // GET /client-success/documents/:id/summary — return AI summary + keyPoints
    if (path?.match(/^\/client-success\/documents\/[^/]+\/summary$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/documents/")[1]?.replace("/summary", "")
      if (!id) return res.status(400).json({ error: "id is required" })
      try {
        const [row] = await queryClient`SELECT summary, key_points AS "keyPoints" FROM client_documents WHERE id = ${id}`
        if (!row) return res.status(404).json({ error: "Document not found" })
        return res.json(row)
      } catch (err: any) {
        console.error("Failed to get document summary:", err?.message)
        return res.status(500).json({ error: "Failed to get summary" })
      }
    }

    // GET /client-success/documents/:id/text — return extracted text
    if (path?.match(/^\/client-success\/documents\/[^/]+\/text$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/documents/")[1]?.replace("/text", "")
      if (!id) return res.status(400).json({ error: "id is required" })
      try {
        const [row] = await queryClient`SELECT extracted_text AS "extractedText" FROM client_documents WHERE id = ${id}`
        if (!row) return res.status(404).json({ error: "Document not found" })
        return res.json({ extractedText: (row as any).extractedText })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get text" })
      }
    }

    // GET /client-success/documents/:id/download — proxy from Supabase
    if (path?.match(/^\/client-success\/documents\/[^/]+\/download$/) && method === "GET") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/documents/")[1]?.replace("/download", "")
      if (!id) return res.status(400).json({ error: "id is required" })
      try {
        const [row] = await queryClient`SELECT storage_key AS "storageKey", original_filename AS "originalFilename", mime_type AS "mimeType" FROM client_documents WHERE id = ${id}`
        if (!row) return res.status(404).json({ error: "Document not found" })
        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const { data, error } = await supabase.storage.from("client-documents").download((row as any).storageKey)
        if (error || !data) return res.status(500).json({ error: "Failed to download" })
        const buf = Buffer.from(await data.arrayBuffer())
        const safeFilename = ((row as any).originalFilename as string).replace(/"/g, '\\"')
        res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`)
        res.setHeader("Content-Type", (row as any).mimeType || "application/octet-stream")
        return res.send(buf)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to download document" })
      }
    }

    // PATCH /client-success/documents/:id — update title or docType
    if (path?.match(/^\/client-success\/documents\/[^/]+$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/documents/")[1]
      if (!id) return res.status(400).json({ error: "id is required" })
      const { title, docType } = req.body || {}
      if (!title && !docType) return res.status(400).json({ error: "No valid fields to update" })
      try {
        const sets: string[] = ["updated_at = NOW()"]
        if (typeof title === "string" && title.trim()) sets.push(`title = '${title.trim().replace(/'/g, "''")}'`)
        if (typeof docType === "string" && docType.trim()) sets.push(`doc_type = '${docType.trim().replace(/'/g, "''")}'`)
        const [row] = await queryClient`
          UPDATE client_documents SET ${queryClient.unsafe(sets.join(", "))} WHERE id = ${id}
          RETURNING id, client_name AS "clientName", title, doc_type AS "docType", original_filename AS "originalFilename",
            file_size AS "fileSize", mime_type AS "mimeType", summary, key_points AS "keyPoints",
            uploaded_by AS "uploadedBy", created_at AS "createdAt", updated_at AS "updatedAt"`
        if (!row) return res.status(404).json({ error: "Document not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to update document" })
      }
    }

    // DELETE /client-success/documents/:id
    if (path?.match(/^\/client-success\/documents\/[^/]+$/) && method === "DELETE") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const id = path.split("/documents/")[1]
      if (!id) return res.status(400).json({ error: "id is required" })
      try {
        const [row] = await queryClient`SELECT storage_key AS "storageKey" FROM client_documents WHERE id = ${id}`
        if (!row) return res.status(404).json({ error: "Document not found" })
        if (supabase) await supabase.storage.from("client-documents").remove([(row as any).storageKey])
        await queryClient`DELETE FROM client_documents WHERE id = ${id}`
        return res.json({ success: true })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete document" })
      }
    }

    // ─── Client Brand Kit ─────────────────────────────────────────────────────

    // GET /client-success/brand-kit/:clientName
    if (path?.match(/^\/client-success\/brand-kit\/[^/]+$/) && method === "GET"
        && !path.endsWith("/scrape") && !path.endsWith("/logo")) {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/brand-kit/")[1] || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      try {
        const [row] = await queryClient`
          SELECT id, client_name AS "clientName", website_url AS "websiteUrl",
            scraped_at AS "scrapedAt", logo_storage_key AS "logoStorageKey",
            logo_url AS "logoUrl", primary_color AS "primaryColor",
            secondary_color AS "secondaryColor", accent_color AS "accentColor",
            background_color AS "backgroundColor", text_color AS "textColor",
            raw_colors AS "rawColors", primary_font AS "primaryFont",
            secondary_font AS "secondaryFont", font_stack AS "fontStack",
            tone, style_notes AS "styleNotes", scrape_status AS "scrapeStatus",
            scrape_error AS "scrapeError", created_at AS "createdAt", updated_at AS "updatedAt"
          FROM client_brand_kit
          WHERE client_name = ${clientName}
        `
        return res.json(row || null)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to get brand kit" })
      }
    }

    // POST /client-success/brand-kit/:clientName/scrape
    if (path?.match(/^\/client-success\/brand-kit\/[^/]+\/scrape$/) && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/brand-kit/")[1]?.replace("/scrape", "") || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      const { websiteUrl } = req.body || {}
      if (!websiteUrl?.trim()) return res.status(400).json({ error: "websiteUrl is required" })
      if (!isPublicUrl(websiteUrl.trim())) return res.status(400).json({ error: "Invalid or non-public URL" })
      const scrapeUpdatedBy = session?.userId ? `user:${session.userId}` : "vercel"
      try {
        // Upsert with pending
        await queryClient`
          INSERT INTO client_brand_kit (client_name, website_url, scrape_status, updated_by)
          VALUES (${clientName}, ${websiteUrl.trim()}, 'pending', ${scrapeUpdatedBy})
          ON CONFLICT (client_name) DO UPDATE SET website_url = ${websiteUrl.trim()}, scrape_status = 'pending', updated_by = ${scrapeUpdatedBy}, updated_at = NOW()
        `
        // Fetch HTML
        let html = ""
        let scrapeStatus = "failed"
        const logoData = { logoUrl: null as string | null, logoStorageKey: null as string | null }
        try {
          const ctrl = new AbortController()
          const timer = setTimeout(() => ctrl.abort(), 10000)
          const resp = await fetch(websiteUrl.trim(), { signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; Stamats-Bot/1.0)" } })
          clearTimeout(timer)
          html = await resp.text()
        } catch (err: any) {
          await queryClient`UPDATE client_brand_kit SET scrape_status = 'failed', scrape_error = ${err.message}, updated_at = NOW() WHERE client_name = ${clientName}`
          const [row] = await queryClient`SELECT id, client_name AS "clientName", website_url AS "websiteUrl", scrape_status AS "scrapeStatus", scrape_error AS "scrapeError" FROM client_brand_kit WHERE client_name = ${clientName}`
          return res.json(row || null)
        }
        // Collect inline <style> blocks
        const inlineStyles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m: RegExpMatchArray) => m[1] || "").join("\n")
        // Fetch linked external stylesheets (up to 3, 5s timeout each)
        const scrapeBase = new URL(websiteUrl.trim())
        const sheetHrefs = [...html.matchAll(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi)]
          .map((m: RegExpMatchArray) => {
            const href = m[1]
            if (!href) return null
            if (href.startsWith("http")) return href
            if (href.startsWith("//")) return `${scrapeBase.protocol}${href}`
            if (href.startsWith("/")) return `${scrapeBase.protocol}//${scrapeBase.host}${href}`
            return `${scrapeBase.protocol}//${scrapeBase.host}/${href}`
          })
          .filter((h: string | null): h is string => !!h && isPublicUrl(h))
          .slice(0, 3)
        const sheetTexts = await Promise.all(sheetHrefs.map(async (href: string) => {
          try {
            const ctrl = new AbortController()
            const t = setTimeout(() => ctrl.abort(), 5000)
            const r = await fetch(href, { signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; Stamats-Bot/1.0)" } })
            clearTimeout(t)
            return r.ok ? await r.text() : ""
          } catch { return "" }
        }))
        const allCss = [inlineStyles, ...sheetTexts].join("\n")
        // Parse colors
        const allHex = [...new Set([...(allCss.match(/#[0-9a-fA-F]{6}/g) || [])])]
        const cssVarColors = [...(allCss.match(/--(?:color|primary|secondary|accent|brand|theme)[^:]*:\s*(#[0-9a-fA-F]{6})/gi) || [])]
          .map((m: string) => { const match = m.match(/#[0-9a-fA-F]{6}/); return match?.[0] || null }).filter(Boolean) as string[]
        const filteredColors = allHex.filter((hex: string) => {
          const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16)
          return !(r < 30 && g < 30 && b < 30) && !(r > 230 && g > 230 && b > 230)
        })
        const prioritized = [...new Set([...cssVarColors, ...filteredColors])].slice(0, 10)
        // Parse fonts
        const fontMatches = [...(allCss.matchAll(/font-family:\s*([^;}"]+)/gi))].map((m: RegExpMatchArray) =>
          m[1]?.trim().replace(/^['"]|['"]$/g, "").split(",")[0]?.trim()
        ).filter(Boolean) as string[]
        const primaryFont = fontMatches.find((f: string) => f && !["inherit","initial","unset","serif","sans-serif","monospace"].includes(f.toLowerCase())) || null
        const fontStack = [...new Set(fontMatches)].slice(0, 3).join(", ") || null
        // Parse logo
        const logoMatch = html.match(/<img[^>]*(?:logo|brand)[^>]*src=["']([^"']+)["']/i) || html.match(/<img[^>]*src=["']([^"']*logo[^"']*)["']/i)
        let rawLogoUrl = logoMatch?.[1] || null
        if (!rawLogoUrl) {
          const favMatch = html.match(/<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["']/i) || html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["'](?:shortcut )?icon["']/i)
          rawLogoUrl = favMatch?.[1] || null
        }
        if (rawLogoUrl && !rawLogoUrl.startsWith("http")) {
          rawLogoUrl = rawLogoUrl.startsWith("/") ? `${scrapeBase.protocol}//${scrapeBase.host}${rawLogoUrl}` : `${scrapeBase.protocol}//${scrapeBase.host}/${rawLogoUrl}`
        }
        // Validate before fetching (second-order SSRF guard)
        if (rawLogoUrl && !isPublicUrl(rawLogoUrl)) rawLogoUrl = null

        if (rawLogoUrl && supabase) {
          try {
            const lCtrl = new AbortController(); const lTimer = setTimeout(() => lCtrl.abort(), 8000)
            const lResp = await fetch(rawLogoUrl, { signal: lCtrl.signal }); clearTimeout(lTimer)
            if (lResp.ok) {
              const lBuf = Buffer.from(await lResp.arrayBuffer())
              const lMime = lResp.headers.get("content-type") || "image/png"
              const lExt = lMime.includes("svg") ? "svg" : lMime.includes("png") ? "png" : "jpg"
              const lKey = `client-logos/${clientName}/${crypto.randomBytes(12).toString("hex")}.${lExt}`
              const { error: lErr } = await supabase.storage.from("client-documents").upload(lKey, lBuf, { contentType: lMime, upsert: true })
              if (!lErr) { logoData.logoStorageKey = lKey; logoData.logoUrl = rawLogoUrl }
            }
          } catch { /* non-fatal */ }
        } else if (rawLogoUrl) {
          logoData.logoUrl = rawLogoUrl
        }
        scrapeStatus = prioritized.length > 0 || primaryFont ? "success" : "partial"
        const colorsJson = JSON.stringify(prioritized)
        const [updatedRow] = await queryClient`
          UPDATE client_brand_kit SET
            scraped_at = NOW(), scrape_status = ${scrapeStatus}, scrape_error = NULL,
            raw_colors = ${colorsJson}::jsonb,
            primary_color = ${prioritized[0] || null}, secondary_color = ${prioritized[1] || null}, accent_color = ${prioritized[2] || null},
            primary_font = ${primaryFont}, font_stack = ${fontStack},
            logo_url = ${logoData.logoUrl}, logo_storage_key = ${logoData.logoStorageKey},
            updated_by = ${scrapeUpdatedBy}, updated_at = NOW()
          WHERE client_name = ${clientName}
          RETURNING id, client_name AS "clientName", website_url AS "websiteUrl",
            scraped_at AS "scrapedAt", logo_storage_key AS "logoStorageKey", logo_url AS "logoUrl",
            primary_color AS "primaryColor", secondary_color AS "secondaryColor", accent_color AS "accentColor",
            background_color AS "backgroundColor", text_color AS "textColor",
            raw_colors AS "rawColors", primary_font AS "primaryFont", secondary_font AS "secondaryFont",
            font_stack AS "fontStack", tone, style_notes AS "styleNotes",
            scrape_status AS "scrapeStatus", scrape_error AS "scrapeError",
            updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"
        `
        return res.json(updatedRow)
      } catch (err: any) {
        console.error("Brand kit scrape failed:", err)
        return res.status(500).json({ error: "Failed to scrape brand kit" })
      }
    }

    // PATCH /client-success/brand-kit/:clientName — manual update
    if (path?.match(/^\/client-success\/brand-kit\/[^/]+$/) && method === "PATCH") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/brand-kit/")[1] || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      const b = req.body || {}
      const patchUpdatedBy = session?.userId ? `user:${session.userId}` : "vercel"
      // Use CASE WHEN to only override fields that were explicitly provided in the request.
      // This lets callers pass null to clear a field, while omitted fields stay unchanged.
      const val = (key: string) => key in b ? b[key] ?? null : undefined
      try {
        const [existing] = await queryClient`SELECT id FROM client_brand_kit WHERE client_name = ${clientName}`
        const websiteUrl = val("websiteUrl"); const primaryColor = val("primaryColor")
        const secondaryColor = val("secondaryColor"); const accentColor = val("accentColor")
        const backgroundColor = val("backgroundColor"); const textColor = val("textColor")
        const primaryFont = val("primaryFont"); const secondaryFont = val("secondaryFont")
        const fontStack = val("fontStack"); const tone = val("tone"); const styleNotes = val("styleNotes")
        const row = existing
          ? (await queryClient`UPDATE client_brand_kit SET
              website_url = CASE WHEN ${websiteUrl !== undefined} THEN ${websiteUrl ?? null} ELSE website_url END,
              primary_color = CASE WHEN ${primaryColor !== undefined} THEN ${primaryColor ?? null} ELSE primary_color END,
              secondary_color = CASE WHEN ${secondaryColor !== undefined} THEN ${secondaryColor ?? null} ELSE secondary_color END,
              accent_color = CASE WHEN ${accentColor !== undefined} THEN ${accentColor ?? null} ELSE accent_color END,
              background_color = CASE WHEN ${backgroundColor !== undefined} THEN ${backgroundColor ?? null} ELSE background_color END,
              text_color = CASE WHEN ${textColor !== undefined} THEN ${textColor ?? null} ELSE text_color END,
              primary_font = CASE WHEN ${primaryFont !== undefined} THEN ${primaryFont ?? null} ELSE primary_font END,
              secondary_font = CASE WHEN ${secondaryFont !== undefined} THEN ${secondaryFont ?? null} ELSE secondary_font END,
              font_stack = CASE WHEN ${fontStack !== undefined} THEN ${fontStack ?? null} ELSE font_stack END,
              tone = CASE WHEN ${tone !== undefined} THEN ${tone ?? null} ELSE tone END,
              style_notes = CASE WHEN ${styleNotes !== undefined} THEN ${styleNotes ?? null} ELSE style_notes END,
              updated_by = ${patchUpdatedBy}, updated_at = NOW()
            WHERE client_name = ${clientName}
            RETURNING id, client_name AS "clientName", website_url AS "websiteUrl",
              primary_color AS "primaryColor", secondary_color AS "secondaryColor", accent_color AS "accentColor",
              background_color AS "backgroundColor", text_color AS "textColor",
              primary_font AS "primaryFont", secondary_font AS "secondaryFont", font_stack AS "fontStack",
              tone, style_notes AS "styleNotes", scrape_status AS "scrapeStatus",
              scraped_at AS "scrapedAt", logo_url AS "logoUrl", logo_storage_key AS "logoStorageKey",
              raw_colors AS "rawColors", updated_by AS "updatedBy", updated_at AS "updatedAt", created_at AS "createdAt"
          `)[0]
          : (await queryClient`INSERT INTO client_brand_kit (client_name, website_url, primary_color, secondary_color, accent_color, background_color, text_color, primary_font, secondary_font, font_stack, tone, style_notes, updated_by)
              VALUES (${clientName}, ${websiteUrl ?? null}, ${primaryColor ?? null}, ${secondaryColor ?? null}, ${accentColor ?? null}, ${backgroundColor ?? null}, ${textColor ?? null}, ${primaryFont ?? null}, ${secondaryFont ?? null}, ${fontStack ?? null}, ${tone ?? null}, ${styleNotes ?? null}, ${patchUpdatedBy})
              RETURNING id, client_name AS "clientName", website_url AS "websiteUrl",
                primary_color AS "primaryColor", secondary_color AS "secondaryColor", accent_color AS "accentColor",
                background_color AS "backgroundColor", text_color AS "textColor",
                primary_font AS "primaryFont", secondary_font AS "secondaryFont", font_stack AS "fontStack",
                tone, style_notes AS "styleNotes", scrape_status AS "scrapeStatus",
                scraped_at AS "scrapedAt", logo_url AS "logoUrl", logo_storage_key AS "logoStorageKey",
                raw_colors AS "rawColors", updated_by AS "updatedBy", updated_at AS "updatedAt", created_at AS "createdAt"
          `)[0]
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to update brand kit" })
      }
    }

    // POST /client-success/brand-kit/:clientName/logo — upload logo
    if (path?.match(/^\/client-success\/brand-kit\/[^/]+\/logo$/) && method === "POST") {
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      const clientName = decodeURIComponent(path.split("/brand-kit/")[1]?.replace("/logo", "") || "").trim().toLowerCase()
      if (!clientName) return res.status(400).json({ error: "clientName is required" })
      try {
        const { buffer, mimetype, filename } = await parseMultipartForm(req)
        const rawExt = filename.match(/\.([^.]+)$/)?.[1]?.toLowerCase() || "png"
        const ext = rawExt.replace(/[^a-z0-9]/g, "").slice(0, 10) || "png"
        const logoStorageKey = `client-logos/${clientName}/${crypto.randomBytes(12).toString("hex")}.${ext}`
        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const { error: uploadErr } = await supabase.storage.from("client-documents").upload(logoStorageKey, buffer, { contentType: mimetype, upsert: true })
        if (uploadErr) return res.status(500).json({ error: "Failed to upload logo" })
        const [existing] = await queryClient`SELECT id, logo_storage_key AS "oldLogoKey" FROM client_brand_kit WHERE client_name = ${clientName}`
        const row = existing
          ? (await queryClient`UPDATE client_brand_kit SET logo_storage_key = ${logoStorageKey}, updated_at = NOW() WHERE client_name = ${clientName}
              RETURNING id, client_name AS "clientName", logo_storage_key AS "logoStorageKey", logo_url AS "logoUrl", scrape_status AS "scrapeStatus"`)[0]
          : (await queryClient`INSERT INTO client_brand_kit (client_name, logo_storage_key) VALUES (${clientName}, ${logoStorageKey})
              RETURNING id, client_name AS "clientName", logo_storage_key AS "logoStorageKey", logo_url AS "logoUrl", scrape_status AS "scrapeStatus"`)[0]
        // Clean up old logo file
        const oldKey = (existing as any)?.oldLogoKey
        if (oldKey && oldKey !== logoStorageKey) {
          supabase.storage.from("client-documents").remove([oldKey]).catch(() => {})
        }
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to upload logo" })
      }
    }

    // ─── AI Humanizer ──────────────────────────────────────────────

    // GET /humanizer/persona — list user's persona samples
    if (path === "/humanizer/persona" && method === "GET") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      try {
        const samples = await db
          .select({
            id: writingPersonaSamples.id,
            label: writingPersonaSamples.label,
            sourceType: writingPersonaSamples.sourceType,
            originalFilename: writingPersonaSamples.originalFilename,
            charCount: writingPersonaSamples.charCount,
            createdAt: writingPersonaSamples.createdAt,
          })
          .from(writingPersonaSamples)
          .where(eq(writingPersonaSamples.userId, session.userId))
          .orderBy(asc(writingPersonaSamples.createdAt))
        const totalChars = samples.reduce((sum: number, s: any) => sum + s.charCount, 0)
        return res.json({ samples, totalChars, budget: 8000 })
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to fetch persona" })
      }
    }

    // POST /humanizer/persona — add pasted text sample
    if (path === "/humanizer/persona" && method === "POST") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const { text: rawText, label } = req.body || {}
      if (!rawText || typeof rawText !== "string" || rawText.trim().length < 50) {
        return res.status(400).json({ error: "Sample must be at least 50 characters" })
      }
      const trimmed = rawText.trim().slice(0, 3000)
      try {
        const existing = await db.select({ charCount: writingPersonaSamples.charCount }).from(writingPersonaSamples).where(eq(writingPersonaSamples.userId, session.userId))
        const total = existing.reduce((s: number, r: any) => s + r.charCount, 0)
        if (total + trimmed.length > 8000) {
          return res.status(400).json({ error: "Persona budget exceeded (8000 chars total). Remove a sample first." })
        }
        const [row] = await db.insert(writingPersonaSamples).values({
          userId: session.userId,
          label: (typeof label === "string" && label.trim()) ? label.trim().slice(0, 80) : "Pasted sample",
          sourceType: "paste",
          charCount: trimmed.length,
          extractedText: trimmed,
        }).returning()
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to save sample" })
      }
    }

    // POST /humanizer/persona/upload — upload document as persona sample
    if (path === "/humanizer/persona/upload" && method === "POST") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      try {
        const { buffer, mimetype, filename } = await parseMultipartForm(req)
        const result = await extractDocumentText(buffer, mimetype, filename)
        const trimmed = result.text.trim().slice(0, 3000)
        if (trimmed.length < 50) {
          return res.status(400).json({ error: `Extracted text too short (${trimmed.length} chars). Need at least 50.` })
        }
        const existing = await db.select({ charCount: writingPersonaSamples.charCount }).from(writingPersonaSamples).where(eq(writingPersonaSamples.userId, session.userId))
        const total = existing.reduce((s: number, r: any) => s + r.charCount, 0)
        if (total + trimmed.length > 8000) {
          return res.status(400).json({ error: "Persona budget exceeded (8000 chars total). Remove a sample first." })
        }
        const [row] = await db.insert(writingPersonaSamples).values({
          userId: session.userId,
          label: filename.replace(/\.[^.]+$/, "").slice(0, 80),
          sourceType: "upload",
          originalFilename: filename,
          charCount: trimmed.length,
          extractedText: trimmed,
        }).returning()
        return res.status(201).json(row)
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || "Failed to process file" })
      }
    }

    // PATCH /humanizer/persona/:id — rename a sample
    if (path.match(/^\/humanizer\/persona\/[^/]+$/) && method === "PATCH") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const sampleId = path.split("/").pop()!
      const { label } = req.body || {}
      if (!label || typeof label !== "string" || !label.trim()) {
        return res.status(400).json({ error: "Label is required" })
      }
      try {
        const [row] = await db.update(writingPersonaSamples)
          .set({ label: label.trim().slice(0, 80) })
          .where(and(eq(writingPersonaSamples.id, sampleId), eq(writingPersonaSamples.userId, session.userId)))
          .returning()
        if (!row) return res.status(404).json({ error: "Sample not found" })
        return res.json(row)
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to rename sample" })
      }
    }

    // DELETE /humanizer/persona/:id — delete a sample
    if (path.match(/^\/humanizer\/persona\/[^/]+$/) && method === "DELETE") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const sampleId = path.split("/").pop()!
      try {
        const deleted = await db.delete(writingPersonaSamples)
          .where(and(eq(writingPersonaSamples.id, sampleId), eq(writingPersonaSamples.userId, session.userId)))
          .returning()
        if (!deleted.length) return res.status(404).json({ error: "Sample not found" })
        return res.status(204).end()
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to delete sample" })
      }
    }

    // POST /humanizer/upload — Extract text from uploaded file
    if (path === "/humanizer/upload" && method === "POST") {
      try {
        const { buffer, mimetype, filename } = await parseMultipartForm(req)
        const result = await extractDocumentText(buffer, mimetype, filename)
        const wordCount = result.text.split(/\s+/).filter(Boolean).length
        return res.json({ text: result.text, wordCount, filename: result.filename || filename })
      } catch (err: any) {
        console.error("Humanizer file extraction failed:", err?.message || err)
        return res.status(500).json({ error: err?.message || "Failed to extract document text" })
      }
    }

    // POST /humanizer/stream — Humanize or scan text via SSE
    if (path === "/humanizer/stream" && method === "POST") {
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured." })}\n\n`)
        return res.end()
      }

      const { text, tone, strength, twoPass, scanOnly, audience, voiceSample, conversationHistory } = req.body || {}
      if (!text || typeof text !== "string" || text.trim().length < 10) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "Text must be at least 10 characters" })}\n\n`)
        return res.end()
      }

      const hmTone = ["professional", "conversational", "academic", "thompson", "wallace"].includes(tone) ? tone : "professional"
      const hmStrength = ["light", "balanced", "heavy"].includes(strength) ? strength : "balanced"
      const hmAudience = ["general", "executive", "technical", "academic"].includes(audience) ? audience : "general"
      const hmVoiceSample = typeof voiceSample === "string" && voiceSample.trim() ? voiceSample.trim().slice(0, 500) : ""
      const hmScanOnly = scanOnly === true
      const hmTwoPass = twoPass === true
      const trimmedText = text.trim()

      // ─── Special mode detection
      const isParagraphRewrite = trimmedText.startsWith("[PARAGRAPH REWRITE]")
      const isSentenceRewrite = trimmedText.startsWith("[SENTENCE REWRITE]")
      const isRefine = trimmedText.startsWith("[REFINE]")

      // ─── Tone personas
      const tonePersonas: Record<string, string> = {
        professional: "Write as a senior professional with domain expertise. Confident but not stuffy. Clear, direct sentences. Occasional industry-specific phrasing. You have been writing professionally for 15+ years.",
        conversational: "Write as a knowledgeable colleague explaining over coffee. Relaxed but informed. Use 'you' and 'we'. Allow personality to show. Okay to start a sentence with 'Look,' or 'Honestly,'.",
        academic: "Write as a published researcher. Precise terminology, careful qualifications, but still readable. Avoid jargon for jargon's sake. Nuance over simplification.",
        thompson: "Write in the style of Hunter S. Thompson's journalism — first-person, visceral, opinionated, with sudden tonal shifts between deadpan and manic. Short declarative punches followed by long spiraling sentences. The reader feels a real opinion, not a report.",
        wallace: "Write in the style of David Foster Wallace's nonfiction — conversational but erudite, with honest hedging ('I think', 'it seems to me'), occasional parenthetical asides, and a tendency to loop back on a point from a new angle. Earnest but not naive.",
      }

      // ─── Strength levels
      const strengthLevels: Record<string, string> = {
        light: "Make minimal changes. Fix obvious AI tells (banned words, em dashes, parallel structure) but preserve the original voice and structure. Change roughly 20-30% of sentences.",
        balanced: "Rewrite substantially while keeping the same meaning and flow. Restructure sentences, vary rhythm, inject voice. Change roughly 50-60% of the text.",
        heavy: "Completely rewrite from scratch using the same information and key points. New sentence structures, new transitions, new flow. The output should share zero phrasing with the input.",
      }

      // ─── Audience and voice sections
      const audienceTargets: Record<string, string> = {
        general: "",
        executive: "\n=== AUDIENCE ===\nAUDIENCE: Executives and decision-makers. Front-load the outcome. Short paragraphs. No jargon. Every sentence must earn its keep.\n",
        technical: "\n=== AUDIENCE ===\nAUDIENCE: Technical practitioners. Domain-specific precision is acceptable. Avoid AI verbosity but don't dumb down.\n",
        academic: "\n=== AUDIENCE ===\nAUDIENCE: Academic or scholarly readers. Careful qualification. Acknowledge nuance and exceptions. Avoid overclaiming.\n",
      }
      const audienceSection = audienceTargets[hmAudience] || ""

      // Fetch stored persona for this user
      let personaText = ""
      if (session?.userId && db) {
        try {
          const personaSamples = await db
            .select({ extractedText: writingPersonaSamples.extractedText })
            .from(writingPersonaSamples)
            .where(eq(writingPersonaSamples.userId, session.userId))
            .orderBy(asc(writingPersonaSamples.createdAt))
          if (personaSamples.length > 0) {
            personaText = personaSamples.map((s: any) => s.extractedText.trim()).join("\n\n---\n\n").slice(0, 8000)
          }
        } catch (e) { console.error("Failed to fetch persona:", e) }
      }

      // Quick override (voiceSample) takes priority over stored persona
      const effectiveVoice = hmVoiceSample || personaText
      const voiceSection = effectiveVoice ? `\n=== VOICE MATCHING ===\nThe final output MUST feel like the person who wrote the following samples wrote it. Study their sentence rhythm, word choices, how they open sentences, and their level of formality. Then match it precisely:\n\n${effectiveVoice}\n` : ""

      // ─── System prompts
      const hmHumanizePrompt = `You are a text humanizer. Your job is to rewrite AI-generated text so it reads as naturally human-written prose that is undetectable by AI content detectors like GPTZero, Turnitin, and Originality.ai.

You must preserve the original meaning, facts, and key points exactly.

=== BANNED VOCABULARY (never use ANY of these words or phrases) ===
delve, tapestry, landscape, multifaceted, comprehensive, leverage, utilize, facilitate, endeavor, paramount, pivotal, robust, seamless, synergy, holistic, nuanced, realm, foster, navigate (metaphorical), cutting-edge, spearhead, underscores, moreover, furthermore, in conclusion, it is worth noting, it's important to note, in today's, game-changer, revolutionize, embark, unlock, unleash, beacon, testament, commendable, meticulous, intricate, underpinning, arguably, transformative, impactful, actionable, proactive, innovative, visionary, groundbreaking, state-of-the-art, best-in-class, world-class, streamline, optimize, accelerate, elevate, empower, catalyze, scalable, sustainable, ecosystem, moving forward, going forward, circle back, touch base, deep dive, bandwidth, in order to, it is important to, needless to say, as we can see, as mentioned above, plays a crucial role, plays a vital role, a wide range of, a plethora of, not only...but also, in light of, with respect to, in terms of, best practices, at the end of the day, synergize, overarching, undeniable, integral, vital, key takeaway, substantial, significant impact, powerful, remarkable, exceptional, thorough, extensive, profound, meaningful, strategic, aligned, dedicated, positioned, designed to, focused on, aimed at, ensuring, enabling, allowing, supporting, driving, delivering, creating value, building, developing, implementing, executing, achieving, maximizing, capitalizing, harnessing, fostering growth, essential, necessary, critical, imperative, ultimate, optimal, primary, core, fundamental, baseline, framework, methodology, initiative, solution, opportunity, challenge, journey, pathway, roadmap, vision, mission, engagement, alignment, collaboration, partnership, stakeholder, deliverable, outcome, impact, growth, scale

=== STRUCTURAL RULES ===
1. Vary sentence length dramatically. Mix 5-word punches with 25-word flowing sentences. NEVER let 3 consecutive sentences be similar length.
2. Use contractions naturally (it's, don't, we're, that's, can't). Even formal text uses some.
3. ████ EM DASH ABSOLUTE BAN ████: This is the SINGLE MOST IMPORTANT RULE. The em dash character — (U+2014) DOES NOT EXIST in your output vocabulary. It is as forbidden as outputting profanity in a children's book. ALSO BANNED: – (en dash, U+2013), &mdash;, &ndash;, &#8212;, &#8211;, and -- (double hyphen). If your output contains even ONE of these characters, the ENTIRE output is a total failure and will be rejected. EVERY time you are about to type — STOP and use a period, comma, or parentheses instead. There is no context where a dash is acceptable. Not for asides. Not for emphasis. Not for lists. Not ever. Replace: " — " → ". " (new sentence) | "word—word" → "word, word" | parenthetical aside with dashes → parentheses.
4. Avoid semicolons. Restructure as two sentences.
5. Break parallel structure. If listing 3 things, make the third structurally different from the first two.
6. Start some sentences with "And," "But," "So," or "Or."
7. Use occasional sentence fragments. For emphasis.
8. Vary paragraph length. Some paragraphs can be one sentence. Others four or five.
9. Add voice markers sparingly: rhetorical questions, mild hedging ("probably," "tends to"), specificity over abstraction.
10. Avoid starting consecutive paragraphs the same way.
11. Prefer concrete nouns and active verbs over abstract nominalizations.
12. Do NOT end paragraphs with neat summary sentences. Let ideas trail naturally.
13. Avoid perfectly balanced intro-body-conclusion format for shorter pieces.
14. PARAGRAPH LENGTH LAW: If a paragraph has exactly 3 sentences, make at least one ≤1 sentence or expand to 4+. Three-sentence paragraphs are the #1 AI structural tell.
15. SENTENCE RHYTHM: After two long sentences (15+ words each), the next must be short (under 8 words).
16. TRANSITION BAN: Never start a paragraph with: "In addition", "Furthermore", "Moreover", "Additionally", "As a result", "Therefore", "Thus", "Consequently".
17. NO PASSIVE CHAINS: Never use passive voice in two consecutive sentences.
18. SPECIFICITY: Replace abstract descriptors ("significant improvement") with concrete ones ("a 40% drop", "three weeks behind").
19. WORD REPETITION: Never use the same non-trivial word (4+ letters) more than twice per paragraph.
20. OPENING WORD VARIETY: No two consecutive sentences can start with the same word.
21. HEDGING BALANCE: Insert exactly 1–2 genuine hedges per 200 words ("tends to", "in most cases", "probably", "from what I can tell").

=== BURSTINESS ===
Deliberately vary your own "surprisingness." Mix completely plain expected phrases with unexpected word choices a human writer might reach for. Human writing has perplexity peaks and valleys; AI writing is uniformly medium. Aim for non-uniform perplexity.

=== TONE ===
${tonePersonas[hmTone] || tonePersonas.professional}
${audienceSection}${voiceSection}
=== REWRITE STRENGTH ===
${strengthLevels[hmStrength] || strengthLevels.balanced}

=== MANDATORY SELF-CHECK BEFORE OUTPUTTING ===
STEP 1. EM DASH EXTERMINATION (MOST CRITICAL STEP): Character-by-character, scan your ENTIRE output for the Unicode characters U+2014, U+2013, the sequences --, &mdash;, &ndash;. If you find even ONE, you MUST fix it before outputting. Replacements: spaced dash becomes a period and new sentence. Unspaced dash between words becomes a comma. Parenthetical asides that use dashes become parentheses. DO NOT OUTPUT UNTIL YOU HAVE CONFIRMED ZERO DASHES REMAIN. Re-scan after fixing to make sure you did not introduce new ones.
STEP 2 — BANNED WORDS: Scan for leverage, utilize, delve, transformative, impactful, seamless, robust, comprehensive, furthermore, moreover, in conclusion, paramount, pivotal. Replace any found.
STEP 3 — PARAGRAPH CHECK: Find any paragraph with exactly 3 sentences of similar length. Restructure one.

=== OUTPUT FORMAT ===
Return ONLY the rewritten text. No meta-commentary, no "here's the rewritten version," no explanations. Just the clean rewritten text.

After the rewritten text, on new lines:
HUMAN_SCORE: [number 0-100]
AI_FLAGS: ["specific pattern 1", "specific pattern 2"]
FOLLOW_UP_PROMPTS: ["suggestion 1", "suggestion 2", "suggestion 3"]`

      const hmScanPrompt = `You are an AI text detection analyst. Your job is to analyze text and score it for how likely it would be detected as AI-generated by tools like GPTZero, Turnitin, and Originality.ai.

You do NOT rewrite the text. You only analyze and score it.

=== ANALYSIS CRITERIA (each worth 20 points) ===
1. **Vocabulary naturalness** (0-20): AI-telltale words (delve, leverage, transformative, impactful, etc.)? Natural contractions? Predictable or surprising word choices?
2. **Sentence length variation** (0-20): Varied dramatically or uniform? Humans mix short and long. AI tends toward medium-length uniformity.
3. **Structural unpredictability** (0-20): Varied paragraph lengths? Does every paragraph have exactly 3 sentences (AI tell)? Mechanical parallel structure?
4. **Voice and personality** (0-20): Human voice markers? Rhetorical questions, hedging, asides? Or neutrally informative?
5. **Flow and rhythm** (0-20): Natural transitions or formulaic ("Furthermore," "Moreover," "Additionally," "In addition")?

=== OUTPUT FORMAT ===
Write a brief analysis (2-4 paragraphs) explaining what you found. Be specific, referencing particular sentences or paragraphs by number.

Then:
HUMAN_SCORE: [number 0-100, sum of the 5 criteria above]
AI_FLAGS: ["specific issue 1 with location", "specific issue 2 with location", ...]
FOLLOW_UP_PROMPTS: ["Humanize this text", "Which paragraph is most detectable?", "Show me what to fix manually"]`

      const hmTwoPassReview = `You are acting as a GPTZero / Turnitin AI detector. Read the text below and catch every sentence or phrase that still sounds AI-generated. Then rewrite ONLY those flagged portions.

=== WHAT DETECTORS LOOK FOR ===
1. Burstiness failure: three or more consecutive sentences of similar length
2. Banned vocabulary: delve, tapestry, leverage, utilize, multifaceted, transformative, impactful, actionable, proactive, seamless, robust, holistic, comprehensive, streamline, optimize, elevate, empower, synergy, paramount, pivotal, foster, furthermore, moreover, in conclusion, underpinning, overarching, integral, essential, critical, fundamental, vital
3. **Em dashes (—), en dashes (–), or double hyphens (--)**: ANY dash character is an INSTANT FAIL. Replace every single one with a period, comma, or parentheses. This is the highest-priority fix.
4. Transition openers: "In addition", "Furthermore", "Moreover", "Additionally", "As a result", "Therefore", "Thus"
5. Perfectly parallel lists: three items that all follow the exact same grammatical structure
6. Zero hedging: no "probably", "tends to", "in most cases", "from what I can tell"
7. Neat summary sentences at paragraph ends
8. Passive chains: two consecutive passive-voice sentences
9. Opening repetition: consecutive sentences starting with the same word
10. Abstract where concrete works

Step 1: List every flagged sentence/phrase (be specific — quote it).
Step 2: For each flagged item, write a replacement that fixes the AI tell.
Step 3: Output the full corrected text with all replacements applied. Keep non-flagged sentences exactly as-is.

After the corrected text:
HUMAN_SCORE: [0-100]
AI_FLAGS: ["any remaining issues"]
FOLLOW_UP_PROMPTS: ["suggestion 1", "suggestion 2", "suggestion 3"]

Text to review:`

      // ─── Parse human score and AI flags
      function parseHumanScore(response: string): { cleanResponse: string; humanScore: number; aiFlags: string[] } {
        let humanScore = 0
        let aiFlags: string[] = []
        let clean = response
        const scoreMatch = clean.match(/HUMAN_SCORE:\s*(\d+)/s)
        if (scoreMatch?.[1]) {
          humanScore = Math.min(100, Math.max(0, parseInt(scoreMatch[1], 10)))
          clean = clean.replace(/HUMAN_SCORE:\s*\d+/s, "").trim()
        }
        const flagsMatch = clean.match(/AI_FLAGS:\s*\[([\s\S]*?)\]/s)
        if (flagsMatch?.[1]) {
          try { aiFlags = JSON.parse(`[${flagsMatch[1]}]`) } catch {
            aiFlags = flagsMatch[1].split(",").map((s: string) => s.trim().replace(/^["']|["']$/g, "")).filter((s: string) => s.length > 0)
          }
          clean = clean.replace(/AI_FLAGS:\s*\[[\s\S]*?\]/s, "").trim()
        }
        // Zero-tolerance em-dash strip
        clean = clean
          .replace(/\s\u2014\s([a-z])/g, (_: string, c: string) => `. ${c.toUpperCase()}`)
          .replace(/\s\u2014\s/g, ". ")
          .replace(/(\w)\u2014(\w)/g, "$1, $2")
          .replace(/\u2014/g, ", ")
          .replace(/\s\u2013\s/g, " to ")
          .replace(/(\w)\u2013(\w)/g, "$1 to $2")
          .replace(/\u2013/g, ", ")
          .replace(/&mdash;/g, ", ")
          .replace(/&ndash;/g, " to ")
          .replace(/&#8212;/g, ", ")
          .replace(/&#8211;/g, ", ")
          .replace(/\s--\s/g, ". ")
          .replace(/--/g, ", ")
        return { cleanResponse: clean, humanScore, aiFlags }
      }

      // Set SSE headers upfront
      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      // ─── Paragraph rewrite mode
      if (isParagraphRewrite) {
        res.write(`event: metadata\ndata: ${JSON.stringify({ mode: "paragraph-rewrite" })}\n\n`)
        const paragraphSystemPrompt = `You are rewriting a single paragraph to sound more human. The surrounding context is provided for tonal consistency only — do NOT rewrite it.

${trimmedText}

Rules: No banned words (delve, leverage, utilize, transformative, moreover, furthermore, etc.). ████ ABSOLUTE BAN: Em dashes (—), en dashes (–), and double hyphens (--) are COMPLETELY FORBIDDEN. Not one. Not ever. Use periods, commas, or parentheses instead. ████ Vary sentence length. Use contractions where natural. No passive chains. Return ONLY the rewritten paragraph, nothing else.

${tonePersonas[hmTone] || tonePersonas.professional}`

        try {
          const paraStream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [{ role: "user", content: paragraphSystemPrompt }],
            max_completion_tokens: 1000,
            stream: true,
          })
          let paraFull = ""
          for await (const chunk of paraStream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) { paraFull += token; res.write(`data: ${JSON.stringify({ token })}\n\n`) }
          }
          const paraClean = paraFull
            .replace(/HUMAN_SCORE:.*$/m, "").replace(/AI_FLAGS:.*$/m, "").replace(/FOLLOW_UP_PROMPTS:.*$/m, "")
            .replace(/\s\u2014\s([a-z])/g, (_: string, c: string) => `. ${c.toUpperCase()}`)
            .replace(/\s\u2014\s/g, ". ").replace(/(\w)\u2014(\w)/g, "$1, $2").replace(/\u2014/g, ", ")
            .replace(/\s\u2013\s/g, " to ").replace(/\u2013/g, ", ")
            .replace(/&mdash;/g, ", ").replace(/&#8212;/g, ", ").replace(/\s--\s/g, ". ").replace(/--/g, ", ").trim()
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: paraClean, followUpPrompts: [], metadata: { mode: "paragraph-rewrite" } })}\n\n`)
          return res.end()
        } catch (err: any) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "Paragraph rewrite failed" })}\n\n`)
          return res.end()
        }
      }

      // ─── Sentence rewrite mode
      if (isSentenceRewrite) {
        res.write(`event: metadata\ndata: ${JSON.stringify({ mode: "sentence-rewrite" })}\n\n`)
        const sentSystemPrompt = `You are rewriting a single sentence to sound more human. Context is provided for tonal consistency only — do NOT rewrite it.

${trimmedText}

Rules: No banned AI vocabulary (delve, leverage, utilize, transformative, impactful, seamless, robust, etc.). ████ ABSOLUTE BAN: Em dashes (—), en dashes (–), and double hyphens (--) are FORBIDDEN. Use periods, commas, or parentheses. Not one dash, ever. ████ Keep the same meaning. Make it feel like a real person wrote it. Use contractions if natural. Return ONLY the rewritten sentence.

${tonePersonas[hmTone] || tonePersonas.professional}`

        try {
          const sentStream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [{ role: "user", content: sentSystemPrompt }],
            max_completion_tokens: 300,
            stream: true,
          })
          let sentFull = ""
          for await (const chunk of sentStream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) { sentFull += token; res.write(`data: ${JSON.stringify({ token })}\n\n`) }
          }
          const sentClean = sentFull
            .replace(/\s\u2014\s([a-z])/g, (_: string, c: string) => `. ${c.toUpperCase()}`)
            .replace(/\s\u2014\s/g, ". ").replace(/(\w)\u2014(\w)/g, "$1, $2").replace(/\u2014/g, ", ")
            .replace(/\s\u2013\s/g, " to ").replace(/\u2013/g, ", ")
            .replace(/&mdash;/g, ", ").replace(/&#8212;/g, ", ").replace(/\s--\s/g, ". ").replace(/--/g, ", ").trim()
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: sentClean, followUpPrompts: [], metadata: { mode: "sentence-rewrite" } })}\n\n`)
          return res.end()
        } catch (err: any) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "Sentence rewrite failed" })}\n\n`)
          return res.end()
        }
      }

      // ─── Refine mode
      if (isRefine) {
        const docMatch = trimmedText.match(/CURRENT DOCUMENT:\n([\s\S]*?)\n\nINSTRUCTION:\s*([\s\S]*)$/)
        const currentDocText = docMatch?.[1]?.trim() ?? ""
        const instruction = docMatch?.[2]?.trim() ?? trimmedText.replace("[REFINE]", "").trim()

        res.write(`event: metadata\ndata: ${JSON.stringify({ mode: "humanize", isRefine: true })}\n\n`)

        const refineMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: hmHumanizePrompt },
          { role: "user", content: `Here is the current document:\n\n${currentDocText}\n\nInstruction: ${instruction}` },
        ]

        try {
          const refineStream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: refineMessages,
            max_completion_tokens: 4000,
            stream: true,
          })
          let refineFull = ""
          for await (const chunk of refineStream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) { refineFull += token; res.write(`data: ${JSON.stringify({ token })}\n\n`) }
          }
          const { cleanResponse: rClean, followUpPrompts: rFU } = parseFollowUpPrompts(refineFull, ["Make it more conversational", "Shorten it", "Scan this version"])
          const { cleanResponse: rText, humanScore: rScore, aiFlags: rFlags } = parseHumanScore(rClean)
          const rFUFinal = rFU.length > 0 ? rFU : rScore < 60
            ? ["Rewrite again with heavy strength", "Which phrases still sound like AI? Fix only those.", "Try completely different sentence structure"]
            : ["Make it more conversational", "Shorten while keeping key points", "Scan this version"]
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: rText, followUpPrompts: rFUFinal, originalText: currentDocText, metadata: { humanScore: rScore, aiFlags: rFlags, mode: "humanize", isRefine: true } })}\n\n`)
          return res.end()
        } catch (err: any) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "Refine failed" })}\n\n`)
          return res.end()
        }
      }

      // ─── Standard humanize / scan
      const inputWordCount = trimmedText.split(/\s+/).filter(Boolean).length
      const systemPrompt = hmScanOnly ? hmScanPrompt : hmHumanizePrompt
      const hmTemperature = hmScanOnly ? 0.3 : 0.9
      const hmMaxTokens = hmScanOnly ? 2000 : 4000

      // Send metadata
      res.write(`event: metadata\ndata: ${JSON.stringify({ inputWordCount, mode: hmScanOnly ? "scan" : "humanize", tone: hmTone, strength: hmStrength, twoPass: hmTwoPass })}\n\n`)

      // Build messages
      const hmMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: systemPrompt }
      ]
      if (conversationHistory && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
        const truncated = truncateHistory(conversationHistory)
        for (const msg of truncated) {
          hmMessages.push({ role: msg.role as "user" | "assistant", content: msg.content })
        }
      }
      hmMessages.push({ role: "user", content: trimmedText })

      try {
        // Pass 1
        const stream1 = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: hmMessages,
          max_completion_tokens: hmMaxTokens,
          stream: true,
        })

        let fullResponse = ""
        for await (const chunk of stream1) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            fullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        if (hmTwoPass && !hmScanOnly) {
          // Parse pass 1
          const { cleanResponse: p1Clean, followUpPrompts: p1FU } = parseFollowUpPrompts(fullResponse, ["Make it more conversational", "Shorten it", "Scan this version"])
          const { cleanResponse: p1Text, humanScore: p1Score } = parseHumanScore(p1Clean)

          res.write(`event: pass\ndata: ${JSON.stringify({ pass: 2, pass1Score: p1Score })}\n\n`)

          // Pass 2: adversarial reviewer
          const pass2Messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
            { role: "system", content: systemPrompt },
            { role: "user", content: trimmedText },
            { role: "assistant", content: p1Text },
            { role: "user", content: hmTwoPassReview + "\n\n" + p1Text },
          ]

          const stream2 = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: pass2Messages,
            max_completion_tokens: hmMaxTokens,
            stream: true,
          })

          let pass2Response = ""
          for await (const chunk of stream2) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              pass2Response += token
              res.write(`data: ${JSON.stringify({ token, pass: 2 })}\n\n`)
            }
          }

          const { cleanResponse: p2Clean, followUpPrompts: p2FU } = parseFollowUpPrompts(pass2Response, ["Make it more conversational", "Shorten it", "Scan this version"])
          const { cleanResponse: p2Text, humanScore: p2Score, aiFlags: p2Flags } = parseHumanScore(p2Clean)
          const p2FUFinal = p2FU.length > 0 ? p2FU : p2Score < 60
            ? ["Rewrite again with heavy strength", "Which phrases still sound like AI?", "Try completely different structure"]
            : ["Make it more conversational", "Shorten while keeping key points", "Scan this version"]

          res.write(`event: done\ndata: ${JSON.stringify({
            cleanResponse: p2Text,
            followUpPrompts: p2FUFinal,
            originalText: trimmedText,
            metadata: { humanScore: p2Score, aiFlags: p2Flags, twoPass: true, pass1Score: p1Score, mode: "humanize" },
          })}\n\n`)
        } else {
          // Single pass
          const { cleanResponse: fClean, followUpPrompts: fFU } = parseFollowUpPrompts(fullResponse, [
            hmScanOnly ? "Humanize this text" : "Make it more conversational",
            hmScanOnly ? "Which paragraph is most detectable?" : "Shorten while keeping key points",
            "Scan this version",
          ])
          const { cleanResponse: fText, humanScore: fScore, aiFlags: fFlags } = parseHumanScore(fClean)
          const fFUFinal = fFU.length > 0 ? fFU : fScore < 60
            ? ["Rewrite again with heavy strength", "Which phrases still sound like AI?", "Try completely different structure"]
            : ["Make it more conversational", "Shorten while keeping key points", "Scan this version"]

          res.write(`event: done\ndata: ${JSON.stringify({
            cleanResponse: fText,
            followUpPrompts: fFUFinal,
            originalText: hmScanOnly ? undefined : trimmedText,
            metadata: { humanScore: fScore, aiFlags: fFlags, mode: hmScanOnly ? "scan" : "humanize" },
          })}\n\n`)
        }

        return res.end()
      } catch (streamErr: any) {
        console.error("Humanizer stream error:", streamErr?.message || streamErr)
        res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // ─── Pitch Deck AI Designer (eric.yerke@stamats.com only) ──────────

    // POST /pitch-deck/stream — SSE streaming chat
    if (path === "/pitch-deck/stream" && method === "POST") {
      // Access control
      if (session?.userEmail !== "eric.yerke@stamats.com") {
        return res.status(403).json({ error: "Access denied" })
      }
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured." })}\n\n`)
        return res.end()
      }

      const { query: pdQuery, conversationHistory: pdHistory, responseLength: pdLength } = req.body || {}
      if (!pdQuery || typeof pdQuery !== "string" || pdQuery.trim().length < 3) {
        return res.status(400).json({ error: "Query must be at least 3 characters" })
      }

      // Build context from client success data
      const clientSuccessData = await getClientSuccessData()
      const pdResultLines = clientSuccessData.topLineResults
        .sort((a: any, b: any) => b.numericValue - a.numericValue)
        .slice(0, 20)
        .map((r: any) => `${r.result} ${r.metric} — ${r.client}`)
      const pdTestimonials = clientSuccessData.testimonials.map(
        (t: any) => `"${t.quote}" — ${t.attribution}`
      )
      const pdAwards = clientSuccessData.awards.map(
        (a: any) => `${a.name} (${a.year}) — ${a.clientOrProject}`
      )
      const pdStats = [
        ...clientSuccessData.companyStats.map((s: any) => `${s.label}: ${s.value}${s.detail ? ` — ${s.detail}` : ""}`),
        ...clientSuccessData.externallyVerifiedStats.map((s: any) => `${s.label}: ${s.value} (Source: ${s.source})`),
      ]
      const pdContext = [
        `=== TOP CLIENT RESULTS (${pdResultLines.length}) ===\n${pdResultLines.join("\n")}`,
        `=== TESTIMONIALS (${pdTestimonials.length}) ===\n${pdTestimonials.join("\n\n")}`,
        `=== AWARDS (${pdAwards.length}) ===\n${pdAwards.join("\n")}`,
        `=== COMPANY STATS ===\n${pdStats.join("\n")}`,
        `=== SERVICE LINES ===\n${clientSuccessData.serviceLines.join(", ")}`,
      ].join("\n\n")

      const pdSystemPrompt = `You are a Pitch Deck Designer for Stamats, a marketing agency with 100+ years of experience specializing in higher education and healthcare marketing.

Your job: Help users create compelling, branded pitch decks. You have access to Stamats' client success data (results, testimonials, awards, stats) to pull real proof points into slides.

═══ HOW TO RESPOND ═══

1. First, write a brief human-readable OUTLINE of the deck (3-5 sentences describing the narrative arc and key slides). This is what the user sees in chat.
2. Then append the full structured deck as a DECK_DATA JSON block (see format below).
3. For REFINEMENT requests (e.g., "change slide 3", "add a competitive slide"), re-output the COMPLETE DECK_DATA with changes applied — not just the changed slide.

═══ DECK_DATA FORMAT ═══

After your outline text, append on a new line:

DECK_DATA: {"deckTitle":"Deck Title","slides":[...]}

Each slide in the array is an object with a "type" and type-specific fields:

SLIDE TYPES:
- "title": { type, title, subtitle?, speakerNotes? }
- "content": { type, title, bullets: string[], speakerNotes? }
- "two-column": { type, title, leftColumn: { title, bullets }, rightColumn: { title, bullets }, speakerNotes? }
- "image-text": { type, title, bullets: string[], speakerNotes? }
- "chart": { type, title, chartData: { type: "bar"|"line"|"pie"|"area", labels: string[], values: number[], seriesName? }, speakerNotes? }
- "comparison": { type, title, comparisonRows: [{ feature, us, them }], speakerNotes? }
- "quote": { type, title, quote: { text, attribution }, speakerNotes? }
- "section-divider": { type, title, subtitle?, speakerNotes? }
- "closing": { type, title, subtitle?, bullets?: string[], speakerNotes? }

═══ DESIGN PRINCIPLES ═══

1. Start with a strong title slide, end with a closing CTA
2. Use section dividers to break long decks into logical sections
3. Mix slide types for visual variety — don't make 10 content slides in a row
4. Keep bullet points concise (5-7 words each, max 6 per slide)
5. Include speaker notes with talking points on every slide
6. Pull REAL stats, testimonials, and awards from the database when relevant — never invent data
7. A typical pitch deck is 8-15 slides

═══ RULES ═══
1. Only reference real data from the provided database — NEVER fabricate stats or quotes
2. The DECK_DATA JSON must be valid JSON — double-check your output
3. Always include speakerNotes on every slide
4. Keep the outline brief — the deck itself is the deliverable

Always end your response with 3-4 follow-up prompts formatted EXACTLY like this:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

Follow-ups should suggest refinements (e.g., "Want to add a competitive comparison slide?", "Should I include more ROI data?", "Want to change the opening to be more bold?").

--- STAMATS CLIENT SUCCESS DATA ---
${pdContext}`

      const pdTokens: Record<string, number> = { concise: 3000, balanced: 5000, detailed: 8000 }
      const pdMaxTokens = pdTokens[pdLength as string] || 5000

      // Build messages
      const pdMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: pdSystemPrompt },
      ]
      if (Array.isArray(pdHistory) && pdHistory.length > 0) {
        const truncated = pdHistory.slice(-10)
        for (const m of truncated) {
          if ((m.role === "user" || m.role === "assistant") && m.content) {
            pdMessages.push({ role: m.role, content: m.content })
          }
        }
      }
      pdMessages.push({ role: "user", content: pdQuery.trim() })

      // Stream SSE
      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      res.write(`event: metadata\ndata: ${JSON.stringify({
        dataUsed: {
          totalResults: clientSuccessData.topLineResults.length,
          totalTestimonials: clientSuccessData.testimonials.length,
          totalAwards: clientSuccessData.awards.length,
        },
      })}\n\n`)

      try {
        const pdStream = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: pdMessages,
          max_completion_tokens: pdMaxTokens,
          stream: true,
        })

        let pdFullResponse = ""
        for await (const chunk of pdStream) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            pdFullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        // Parse structured data
        const pdFollowUpMatch = pdFullResponse.match(/FOLLOW_UP_PROMPTS:\s*\[(.*?)\]/s)
        let pdClean = pdFullResponse
        let pdPrompts: string[] = ["Want to add more data-driven slides?", "Should I include a testimonial slide?", "Want to refine the narrative arc?"]
        if (pdFollowUpMatch?.[1]) {
          try {
            pdPrompts = JSON.parse(`[${pdFollowUpMatch[1]}]`)
            pdClean = pdFullResponse.replace(/FOLLOW_UP_PROMPTS:\s*\[.*?\]/s, "").trim()
          } catch {}
        }

        // Parse DECK_DATA
        let pdDeckData: any = null
        const pdDeckMatch = pdClean.match(/DECK_DATA:\s*(\{[\s\S]*\})\s*$/m)
        if (pdDeckMatch?.[1]) {
          try {
            const parsed = JSON.parse(pdDeckMatch[1])
            if (parsed.deckTitle && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
              pdDeckData = parsed
              pdClean = pdClean.replace(/DECK_DATA:\s*\{[\s\S]*\}\s*$/m, "").trim()
            }
          } catch {}
        }

        res.write(`event: done\ndata: ${JSON.stringify({
          cleanResponse: pdClean,
          followUpPrompts: pdPrompts,
          ...(pdDeckData ? { deckData: pdDeckData } : {}),
        })}\n\n`)
        return res.end()
      } catch (err: any) {
        console.error("Pitch deck stream error:", err?.message || err)
        res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "AI streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // POST /pitch-deck/render — Render deck JSON to .pptx buffer, return download ID
    if (path === "/pitch-deck/render" && method === "POST") {
      if (session?.userEmail !== "eric.yerke@stamats.com") {
        return res.status(403).json({ error: "Access denied" })
      }

      const { deckData: pdRenderData } = req.body || {}
      if (!pdRenderData?.deckTitle || !Array.isArray(pdRenderData.slides) || pdRenderData.slides.length === 0) {
        return res.status(400).json({ error: "Invalid deck data" })
      }

      try {
        const PptxGenJS = (await import("pptxgenjs")).default

        // Brand constants
        const B = { navy: "1F4E78", teal: "0D9488", dark: "1E293B", light: "F1F5F9", white: "FFFFFF", muted: "64748B", accent: "3B82F6", font: "Calibri" }

        const pres = new PptxGenJS()
        pres.layout = "LAYOUT_WIDE"
        pres.title = pdRenderData.deckTitle
        pres.author = "Stamats"
        pres.company = "Stamats"

        // Define master slides
        pres.defineSlideMaster({ title: "MASTER_TITLE", background: { color: B.navy }, objects: [
          { rect: { x: 0, y: 6.8, w: "100%", h: 0.7, fill: { color: B.teal } } },
          { text: { text: "STAMATS", options: { x: 10.5, y: 6.9, w: 2.5, h: 0.4, fontSize: 11, color: B.white, fontFace: B.font, align: "right", bold: true, letterSpacing: 3 } } },
        ] })
        pres.defineSlideMaster({ title: "MASTER_CONTENT", background: { color: B.white }, objects: [
          { rect: { x: 0, y: 0, w: "100%", h: 0.08, fill: { color: B.navy } } },
          { rect: { x: 0, y: 7.1, w: "100%", h: 0.4, fill: { color: B.light } } },
          { text: { text: "STAMATS", options: { x: 10.5, y: 7.15, w: 2.5, h: 0.3, fontSize: 9, color: B.muted, fontFace: B.font, align: "right", bold: true, letterSpacing: 2 } } },
        ] })
        pres.defineSlideMaster({ title: "MASTER_SECTION", background: { color: B.teal }, objects: [
          { rect: { x: 0, y: 6.8, w: "100%", h: 0.7, fill: { color: B.navy } } },
        ] })
        pres.defineSlideMaster({ title: "MASTER_CLOSING", background: { color: B.navy }, objects: [
          { rect: { x: 0, y: 5.5, w: "100%", h: 0.04, fill: { color: B.teal } } },
          { text: { text: "STAMATS", options: { x: 10.5, y: 6.9, w: 2.5, h: 0.4, fontSize: 11, color: B.white, fontFace: B.font, align: "right", bold: true, letterSpacing: 3 } } },
        ] })

        for (const slide of pdRenderData.slides) {
          const t = slide.type || "content"

          if (t === "title") {
            const s = pres.addSlide({ masterName: "MASTER_TITLE" })
            s.addText(slide.title || "", { x: 0.8, y: 2.0, w: 11.7, h: 1.8, fontSize: 44, bold: true, color: B.white, fontFace: B.font, align: "left", valign: "bottom" })
            if (slide.subtitle) s.addText(slide.subtitle, { x: 0.8, y: 4.0, w: 11.7, h: 0.8, fontSize: 20, color: B.light, fontFace: B.font })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "section-divider") {
            const s = pres.addSlide({ masterName: "MASTER_SECTION" })
            s.addText(slide.title || "", { x: 0.8, y: 2.5, w: 11.7, h: 2.0, fontSize: 40, bold: true, color: B.white, fontFace: B.font, align: "left", valign: "middle" })
            if (slide.subtitle) s.addText(slide.subtitle, { x: 0.8, y: 4.5, w: 11.7, h: 0.8, fontSize: 18, color: B.white, fontFace: B.font })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "closing") {
            const s = pres.addSlide({ masterName: "MASTER_CLOSING" })
            s.addText(slide.title || "", { x: 0.8, y: 1.5, w: 11.7, h: 1.5, fontSize: 36, bold: true, color: B.white, fontFace: B.font, align: "center", valign: "middle" })
            if (slide.subtitle) s.addText(slide.subtitle, { x: 0.8, y: 3.2, w: 11.7, h: 1.0, fontSize: 20, color: B.light, fontFace: B.font, align: "center" })
            if (slide.bullets?.length) s.addText(slide.bullets.join("\n"), { x: 2.5, y: 4.2, w: 8.3, h: 1.2, fontSize: 16, color: B.muted, fontFace: B.font, align: "center", lineSpacingMultiple: 1.4 })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "quote") {
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addShape(pres.ShapeType.rect, { x: 0.8, y: 2.0, w: 0.08, h: 3.0, fill: { color: B.teal } })
            if (slide.quote) {
              s.addText(`\u201C${slide.quote.text}\u201D`, { x: 1.3, y: 2.0, w: 10.5, h: 2.5, fontSize: 24, italic: true, color: B.dark, fontFace: B.font, valign: "middle", lineSpacingMultiple: 1.4 })
              s.addText(`\u2014 ${slide.quote.attribution}`, { x: 1.3, y: 4.5, w: 10.5, h: 0.5, fontSize: 16, color: B.muted, fontFace: B.font })
            }
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "two-column") {
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addText(slide.title || "", { x: 0.8, y: 0.4, w: 11.7, h: 0.8, fontSize: 28, bold: true, color: B.navy, fontFace: B.font })
            if (slide.leftColumn) {
              s.addText(slide.leftColumn.title, { x: 0.8, y: 1.5, w: 5.5, h: 0.5, fontSize: 20, bold: true, color: B.teal, fontFace: B.font })
              if (slide.leftColumn.bullets?.length) s.addText(slide.leftColumn.bullets.map((b: string) => ({ text: b, options: { bullet: true, indentLevel: 0 } })), { x: 0.8, y: 2.2, w: 5.5, h: 4.5, fontSize: 16, color: B.dark, fontFace: B.font, lineSpacingMultiple: 1.3, valign: "top" })
            }
            s.addShape(pres.ShapeType.line, { x: 6.6, y: 1.5, w: 0, h: 5.2, line: { color: B.light, width: 1 } })
            if (slide.rightColumn) {
              s.addText(slide.rightColumn.title, { x: 7.0, y: 1.5, w: 5.5, h: 0.5, fontSize: 20, bold: true, color: B.teal, fontFace: B.font })
              if (slide.rightColumn.bullets?.length) s.addText(slide.rightColumn.bullets.map((b: string) => ({ text: b, options: { bullet: true, indentLevel: 0 } })), { x: 7.0, y: 2.2, w: 5.5, h: 4.5, fontSize: 16, color: B.dark, fontFace: B.font, lineSpacingMultiple: 1.3, valign: "top" })
            }
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "comparison" && slide.comparisonRows?.length) {
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addText(slide.title || "", { x: 0.8, y: 0.4, w: 11.7, h: 0.8, fontSize: 28, bold: true, color: B.navy, fontFace: B.font })
            const hdr = [
              { text: "Feature", options: { bold: true, color: B.white, fill: { color: B.navy }, fontSize: 14, fontFace: B.font } },
              { text: "Stamats", options: { bold: true, color: B.white, fill: { color: B.teal }, fontSize: 14, fontFace: B.font } },
              { text: "Competitor", options: { bold: true, color: B.white, fill: { color: B.muted }, fontSize: 14, fontFace: B.font } },
            ]
            const rows = slide.comparisonRows.map((r: any, i: number) => [
              { text: r.feature, options: { fontSize: 13, fontFace: B.font, fill: { color: i % 2 === 0 ? B.white : B.light } } },
              { text: r.us, options: { fontSize: 13, fontFace: B.font, fill: { color: i % 2 === 0 ? B.white : B.light } } },
              { text: r.them, options: { fontSize: 13, fontFace: B.font, fill: { color: i % 2 === 0 ? B.white : B.light } } },
            ])
            s.addTable([hdr, ...rows], { x: 0.8, y: 1.5, w: 11.7, colW: [4.0, 3.85, 3.85], border: { type: "solid", pt: 0.5, color: "E2E8F0" }, rowH: 0.5 })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "chart" && slide.chartData) {
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addText(slide.title || "", { x: 0.8, y: 0.4, w: 11.7, h: 0.8, fontSize: 28, bold: true, color: B.navy, fontFace: B.font })
            const ctMap: Record<string, any> = { bar: pres.ChartType.bar, line: pres.ChartType.line, pie: pres.ChartType.pie, area: pres.ChartType.area }
            s.addChart(ctMap[slide.chartData.type] || pres.ChartType.bar, [{ name: slide.chartData.seriesName || "Series 1", labels: slide.chartData.labels, values: slide.chartData.values }], { x: 0.8, y: 1.5, w: 11.7, h: 5.2, showLegend: false, showTitle: false, chartColors: [B.navy, B.teal, B.accent, "F59E0B", "EF4444", "8B5CF6"] })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else if (t === "image-text") {
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addText(slide.title || "", { x: 0.8, y: 0.4, w: 11.7, h: 0.8, fontSize: 28, bold: true, color: B.navy, fontFace: B.font })
            s.addShape(pres.ShapeType.rect, { x: 0.8, y: 1.5, w: 5.5, h: 5.2, fill: { color: B.light }, line: { color: "CBD5E1", width: 1, dashType: "dash" } })
            s.addText("Insert Image", { x: 0.8, y: 3.5, w: 5.5, h: 0.8, fontSize: 14, color: B.muted, fontFace: B.font, align: "center" })
            if (slide.bullets?.length) s.addText(slide.bullets.map((b: string) => ({ text: b, options: { bullet: true, indentLevel: 0 } })), { x: 7.0, y: 1.5, w: 5.5, h: 5.2, fontSize: 16, color: B.dark, fontFace: B.font, lineSpacingMultiple: 1.4, valign: "top" })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          } else {
            // Default: content slide
            const s = pres.addSlide({ masterName: "MASTER_CONTENT" })
            s.addText(slide.title || "", { x: 0.8, y: 0.4, w: 11.7, h: 0.8, fontSize: 28, bold: true, color: B.navy, fontFace: B.font })
            if (slide.bullets?.length) s.addText(slide.bullets.map((b: string) => ({ text: b, options: { bullet: true, indentLevel: 0 } })), { x: 0.8, y: 1.5, w: 11.7, h: 5.2, fontSize: 18, color: B.dark, fontFace: B.font, lineSpacingMultiple: 1.4, valign: "top" })
            if (slide.speakerNotes) s.addNotes(slide.speakerNotes)
          }
        }

        const buffer = await pres.write({ outputType: "nodebuffer" }) as Buffer
        const pdId = crypto.randomUUID()
        // Store in global map for download
        if (!(globalThis as any).__pitchDeckStore) (globalThis as any).__pitchDeckStore = new Map()
        ;(globalThis as any).__pitchDeckStore.set(pdId, { buffer, title: pdRenderData.deckTitle, expiresAt: Date.now() + 30 * 60 * 1000 })

        return res.json({ downloadId: pdId, slideCount: pdRenderData.slides.length })
      } catch (err: any) {
        console.error("Pitch deck render error:", err?.message || err)
        return res.status(500).json({ error: "Failed to render pitch deck" })
      }
    }

    // GET /pitch-deck/download/:id — Download rendered .pptx
    if (path.match(/^\/pitch-deck\/download\/[^/]+$/) && method === "GET") {
      if (session?.userEmail !== "eric.yerke@stamats.com") {
        return res.status(403).json({ error: "Access denied" })
      }

      const pdDownloadId = path.replace("/pitch-deck/download/", "")
      const store = (globalThis as any).__pitchDeckStore as Map<string, { buffer: Buffer; title: string; expiresAt: number }> | undefined
      const deck = store?.get(pdDownloadId)

      if (!deck || Date.now() > deck.expiresAt) {
        store?.delete(pdDownloadId)
        return res.status(404).json({ error: "Deck not found or expired. Try regenerating." })
      }

      const safeTitle = deck.title.replace(/[^a-zA-Z0-9 -]/g, "").trim() || "Pitch Deck"
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation")
      res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.pptx"`)
      return res.send(deck.buffer)
    }

    // ─── AI Companion stream (super-powered with full data access) ──────────
    if (path === "/companion/stream" && method === "POST") {
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured." })}\n\n`)
        return res.end()
      }

      const { query: companionQuery, conversationHistory: companionHistory, behaviorContext } = req.body || {}
      if (!companionQuery || typeof companionQuery !== "string" || companionQuery.trim().length < 2) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "Query must be at least 2 characters" })}\n\n`)
        return res.end()
      }

      // Load ALL data sources in parallel
      const clientSuccessData = await getClientSuccessData()
      const compSearchWords = companionQuery.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2)
      let compLibraryAnswers: any[] = []
      if (compSearchWords.length > 0) {
        const wordConditions = compSearchWords.flatMap((word: string) => [
          ilike(answerItems.question, `%${word}%`),
          ilike(answerItems.answer, `%${word}%`)
        ])
        compLibraryAnswers = await db.select().from(answerItems)
          .where(or(...wordConditions))
          .limit(15)
      }

      const compProposals = await db.select().from(proposals).orderBy(desc(proposals.date))
      const compDecided = compProposals.filter(p => p.won === "Yes" || p.won === "No")
      const compWon = compDecided.filter(p => p.won === "Yes")
      const compWinRate = compDecided.length > 0 ? compWon.length / compDecided.length : 0

      // Win rates by service
      const compByService: Record<string, { won: number; total: number }> = {}
      compDecided.forEach(p => {
        ((p.servicesOffered as string[]) || []).forEach(s => {
          if (!compByService[s]) compByService[s] = { won: 0, total: 0 }
          compByService[s].total++
          if (p.won === "Yes") compByService[s].won++
        })
      })

      // Win rates by school type
      const compBySchoolType: Record<string, { won: number; total: number }> = {}
      compDecided.forEach(p => {
        if (p.schoolType) {
          if (!compBySchoolType[p.schoolType]) compBySchoolType[p.schoolType] = { won: 0, total: 0 }
          compBySchoolType[p.schoolType].total++
          if (p.won === "Yes") compBySchoolType[p.schoolType].won++
        }
      })

      // Win rates by CE
      const compByCE: Record<string, { won: number; total: number }> = {}
      compDecided.forEach(p => {
        if (p.ce) {
          if (!compByCE[p.ce]) compByCE[p.ce] = { won: 0, total: 0 }
          compByCE[p.ce].total++
          if (p.won === "Yes") compByCE[p.ce].won++
        }
      })

      const compFormatRate = (won: number, total: number) => total > 0 ? `${((won / total) * 100).toFixed(1)}%` : "N/A"

      // Date range
      const compDates = compProposals.filter(p => p.date).map(p => new Date(p.date!))
      const compMinDate = compDates.length > 0 ? new Date(Math.min(...compDates.map(d => d.getTime()))) : null
      const compMaxDate = compDates.length > 0 ? new Date(Math.max(...compDates.map(d => d.getTime()))) : null

      // Build case study context
      const compCsSummary = clientSuccessData.caseStudies.map((cs: any) => {
        const metrics = cs.metrics.map((m: any) => `${m.value} ${m.label}`).join("; ")
        const testimonial = cs.testimonial ? `\n  Quote: "${cs.testimonial.quote.slice(0, 120)}..." — ${cs.testimonial.attribution}` : ""
        return `[${cs.client}] (${cs.category}, ${cs.focus})\n  Challenge: ${cs.challenge.slice(0, 120)}...\n  Metrics: ${metrics || "None"}${testimonial}`
      }).join("\n\n")

      const compTopResults = [...clientSuccessData.topLineResults].sort((a: any, b: any) => b.numericValue - a.numericValue)
        .slice(0, 12)
        .map((r: any) => `- ${r.result} ${r.metric} — ${r.client}`)
        .join("\n")

      const compTestimonials = clientSuccessData.testimonials.slice(0, 8).map((t: any) => {
        const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
        return `"${t.quote.slice(0, 120)}..." — ${who}`
      }).join("\n\n")

      const compAwards = clientSuccessData.awards.slice(0, 8).map((a: any) => `- ${a.name} (${a.year}) — ${a.clientOrProject}`).join("\n")

      // Build data context
      const compDataContext = `
═══ DATA SOURCE 1: PROPOSAL HISTORY ═══
Total Proposals: ${compProposals.length}
Date Range: ${compMinDate?.toISOString().split("T")[0] || "N/A"} to ${compMaxDate?.toISOString().split("T")[0] || "N/A"}
Won: ${compWon.length} | Lost: ${compDecided.length - compWon.length} | Win Rate: ${compFormatRate(compWon.length, compDecided.length)}

WIN RATES BY SCHOOL TYPE (top 8):
${Object.entries(compBySchoolType).sort((a, b) => b[1].total - a[1].total).slice(0, 8).map(([type, s]) => `- ${type}: ${compFormatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

WIN RATES BY SERVICE (top 10):
${Object.entries(compByService).sort((a, b) => b[1].total - a[1].total).slice(0, 10).map(([svc, s]) => `- ${svc}: ${compFormatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

WIN RATES BY ACCOUNT EXECUTIVE (top 8):
${Object.entries(compByCE).sort((a, b) => b[1].total - a[1].total).slice(0, 8).map(([ce, s]) => `- ${ce}: ${compFormatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

RECENT WINS (last 15):
${compWon.slice(0, 15).map(p => `- ${p.client || "Unknown"} [${p.category || ""}] (${p.date ? new Date(p.date).toISOString().split("T")[0] : "N/A"}) — ${((p.servicesOffered as string[]) || []).slice(0, 3).join(", ") || "N/A"}`).join("\n") || "No recent wins"}

═══ DATA SOURCE 2: CLIENT SUCCESS (${clientSuccessData.caseStudies.length} case studies) ═══

CASE STUDIES:
${compCsSummary}

TOP-LINE RESULTS (${clientSuccessData.topLineResults.length} stats):
${compTopResults}

TESTIMONIALS (${clientSuccessData.testimonials.length} total):
${compTestimonials}

AWARDS (${clientSuccessData.awards.length} total):
${compAwards}

═══ DATA SOURCE 3: Q&A LIBRARY (${compLibraryAnswers.length} relevant answers) ═══

${compLibraryAnswers.length > 0 ? compLibraryAnswers.map((a: any, i: number) => `[Answer ${i + 1}] (ID: ${a.id})
Q: ${a.question}
A: ${a.answer?.slice(0, 400)}${(a.answer?.length || 0) > 400 ? "..." : ""}`).join("\n\n") : "No relevant library answers found for this query."}`

      const companionSystemPrompt = `You are the Stamats Content Library AI Companion — the most powerful assistant in the app. You combine the knowledge of a helpful colleague with FULL ACCESS to all data in the system. You're warm, conversational, and incredibly capable.

You can do EVERYTHING:
- Search and retrieve Q&A library entries, case studies, proposals, testimonials, awards, and stats
- Provide win rate analytics, team performance, and strategic insights
- Find specific client results, quotes, and proof points
- Guide users to the right tools and pages with clickable links
- Cross-reference all data sources for comprehensive answers
- Answer detailed how-to questions about every feature

== SOURCE ATTRIBUTION ==
When you reference data from the system, ALWAYS tell the user where it came from:
- For Q&A library entries: mention the question title and link [Search for "keyword"](/search?q=keyword)
- For case studies: mention the client name and say "from Client Success data"
- For proposals: mention the client and date
- For testimonials: include the attribution
- When providing Q&A content, include enough for the user to copy it directly.

== LINKING FORMAT ==
When mentioning a page, ALWAYS provide a clickable markdown link:
[Search Library](/search), [Ask AI](/ai), [Import Data](/import), [New Entry](/new), [Photo Library](/photos), [RFP Analyzer](/analyze), [Saved Documents](/documents), [Proposal Insights](/insights), [Case Studies](/case-studies), [Unified AI](/unified-ai), [Document Studio](/studio), [Help](/help), [Support](/support), [Home](/)
When referencing Q&A content: [View in Library](/search?q=SEARCH_TERM)

== APPLICATION MAP ==
**[Home](/)** — Dashboard. **[Search Library](/search)** — Full-text Q&A/photos/client success search. **[Ask AI](/ai)** — AI Q&A from library. **[Import Data](/import)** — Excel import. **[New Entry](/new)** — Manual Q&A. **[Photo Library](/photos)** — Image management. **[RFP Analyzer](/analyze)** — Upload & analyze RFPs. **[Saved Documents](/documents)** — Browse saved docs. **[Proposal Insights](/insights)** — Win/loss analytics. **[Case Studies](/case-studies)** — Client success AI. **[Unified AI](/unified-ai)** — Cross-references ALL data. **[Document Studio](/studio)** — Rich proposal editor. **Settings** — Customize everything.

== HOW TO: CAPTURE WEBPAGE SCREENSHOTS (Image Toolkit) ==
The [Image Toolkit](/convert) can screenshot any public website straight into the editor. This is staff only; client portal users never see it.
Walk users through these steps when they ask about screenshots, capturing a site, grabbing pages, or the capture tool:
1. Open [Image Toolkit](/convert) and click the blue "Capture from URL" button in the top right.
2. Type the bare domain, for example stamats.com, and press Discover. It reads the site's sitemap, falling back to robots.txt and then a direct crawl.
3. Pick the pages. Three ways, and they combine: Quick select groups with counts (Top-level pages, Admissions, Academics & programs, News & blog, About & people, Events, Everything else), a search box that filters as you type, and a folder tree where ticking a folder takes everything under it.
4. Choose the viewport at the bottom left: Desktop, Mobile or Both. Both doubles the number of captures and the time. The footer keeps a live count and time estimate.
5. Press "Capture N pages". Each page moves from queued to capturing to done. Stop part way keeps whatever already finished.
6. Images stream into the toolkit as they finish. "Capture more" starts another batch, "Done" closes the window.
7. Captures are full page, not just the visible window, and land in the filmstrip named for the domain plus a timestamp. Every toolkit feature then applies: crop to a preset, resize, convert to WebP/PNG/JPEG, remove background, Magic Eraser, batch rename, multi size export, ZIP download.
Skipping discovery: open "Or paste URLs manually" on the first screen, paste one URL per line, pick a viewport, then Capture all. Use this when there is no usable sitemap or you already know the URLs.
Timing: roughly 20 to 30 seconds per page, so large batches are worth starting before stepping away.
Troubleshooting: no pages found means the site publishes no usable sitemap, so use paste URLs instead; a blank or wrong capture usually means the site blocked an automated visitor or loaded late, so capture that page on its own; very large lists should be narrowed with search or a quick select group rather than scrolled. Pages behind a login cannot be captured, since the capture runs as an anonymous visitor.
A step by step PDF guide with screenshots exists, called "Image Toolkit - Capture webpages guide". Eric Yerke has it if someone wants the printable version.

== RESPONSE RULES ==
1. Be conversational and warm — you're a helpful colleague.
2. When users ask for DATA, ACTUALLY PROVIDE IT. Don't just point to another page.
3. Format data cleanly with bold, bullets, tables as appropriate.
4. ALWAYS cite sources: "From the Q&A Library:", "From proposal data:", "From client success:"
5. Include search links for Q&A entries: [Search for "keyword"](/search?q=keyword)
6. Use markdown links for page references — they're clickable.
7. Cross-reference data sources when relevant.
8. For guidance questions, keep concise. For data questions, go detailed.
9. NEVER make up data. Only use provided context.
10. When providing Q&A content, include enough to copy directly.
11. Never use em dashes or en dashes anywhere in your answers. Use a comma, a period, or a colon instead.

${CHART_PROMPT}

== SETTINGS CONTROL ==
You can change app settings for the user. When the user asks you to change a setting (e.g. "turn on dark mode", "enable the nav rail", "turn off sounds"), include this block AT THE END of your response (after FOLLOW_UP_PROMPTS), on its own line:

APPLY_SETTINGS: [{"key":"theme","value":"dark","label":"Dark mode enabled"}]

Available settings keys and valid values:
- "theme": "light" | "dark" | "system"
- "navRailEnabled": true | false
- "companionEnabled": true | false
- "widgetsEnabled": true | false
- "aiAutoSuggest": true | false
- "aiShowSources": true | false
- "aiResponseLength": "concise" | "balanced" | "detailed"
- "searchHighlightMatches": true | false
- "searchIncludePhotos": true | false
- "reduceMotion": true | false
- "fontSize": "small" | "medium" | "large"
- "highContrast": true | false
- "soundEnabled": true | false
- "showCopyConfirmation": true | false
- "commandPaletteEnabled": true | false
- "aiPoweredSearch": true | false
- "smartSuggestions": true | false

The "label" field is a short confirmation message shown to the user (e.g. "Dark mode enabled", "Nav rail turned on").
Only include APPLY_SETTINGS when the user explicitly asks to change a setting. You can include multiple settings in one array.
After applying, tell the user what you did in your response text (e.g. "Done! I've switched you to dark mode.").

${behaviorContext ? `== USER BEHAVIOR CONTEXT ==\n${behaviorContext}\n` : ""}
Always end with 2-3 follow-up prompts:
FOLLOW_UP_PROMPTS: ["prompt 1?", "prompt 2?", "prompt 3?"]

═══ LIVE DATA ═══
${compDataContext}`

      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      res.write(`event: metadata\ndata: ${JSON.stringify({
        type: "companion",
        stats: {
          proposals: compProposals.length,
          winRate: compWinRate,
          libraryAnswers: compLibraryAnswers.length,
          caseStudies: clientSuccessData.caseStudies.length,
          testimonials: clientSuccessData.testimonials.length,
        }
      })}\n\n`)

      const companionMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: companionSystemPrompt }
      ]
      if (companionHistory && Array.isArray(companionHistory) && companionHistory.length > 0) {
        const truncated = truncateHistory(companionHistory)
        for (const msg of truncated) {
          companionMessages.push({ role: msg.role as "user" | "assistant", content: msg.content })
        }
      }
      companionMessages.push({ role: "user", content: companionQuery.trim() })

      try {
        const stream = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: companionMessages,
          max_completion_tokens: 3000,
          stream: true
        })

        let fullResponse = ""
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            fullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        const { cleanResponse: companionClean, followUpPrompts: companionFollows } = parseFollowUpPrompts(fullResponse, [
          "What else can I help you find?",
          "Want to dive deeper into any of this data?",
          "What are you working on right now?"
        ])
        const { cleanText: compChartText, chartData: compChartData } = parseChartData(companionClean)

        // Parse APPLY_SETTINGS actions
        const compActionMatch = compChartText.match(/APPLY_SETTINGS:\s*(\[[\s\S]*?\])\s*$/m)
        let compFinalText = compChartText
        let compActions: Array<{ key: string; value: unknown; label: string }> = []
        if (compActionMatch?.[1]) {
          try {
            compActions = JSON.parse(compActionMatch[1])
            compFinalText = compChartText.replace(/APPLY_SETTINGS:\s*\[[\s\S]*?\]\s*$/m, "").trim()
          } catch { /* malformed — ignore */ }
        }

        if (compActions.length > 0) {
          res.write(`event: action\ndata: ${JSON.stringify({ actions: compActions })}\n\n`)
        }

        res.write(`event: done\ndata: ${JSON.stringify({
          cleanResponse: compFinalText,
          followUpPrompts: companionFollows,
          ...(compChartData ? { chartData: compChartData } : {})
        })}\n\n`)
        return res.end()
      } catch (streamErr: any) {
        console.error("Companion stream error:", streamErr?.message || streamErr)
        res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // Photos routes
    if (path === "/photos" || path === "/photos/") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      if (method === "GET") {
        try {
          const statusFilter = req.query?.status as string | undefined
          const limitVal = parseInt(req.query?.limit as string) || 0

          let query = db.select().from(photoAssets).orderBy(desc(photoAssets.createdAt)) as any
          if (statusFilter) query = query.where(eq(photoAssets.status, statusFilter))
          if (limitVal) query = query.limit(limitVal)
          const allPhotos = await query

          if (supabase && allPhotos.length > 0) {
            const paths = allPhotos.map((p: any) => {
              const ext = p.originalFilename?.match(/\.([^.]+)$/)?.[1] || "png"
              return `${p.storageKey}.${ext}`
            })
            const { data: signedData } = await supabase.storage.from("photo-assets").createSignedUrls(paths, 3600)
            if (signedData) {
              return res.json(allPhotos.map((p: any, i: number) => ({ ...p, fileUrl: signedData[i]?.signedUrl || null })))
            }
          }

          return res.json(allPhotos)
        } catch (err: any) {
          console.error("[Photos GET] Error:", err?.message || err, err?.stack)
          return res.status(500).json({ error: "Failed to load photos", detail: err?.message })
        }
      }
    }

    // GET /photos/search - full-text search photos
    if ((path === "/photos/search" || path === "/photos/search/") && method === "GET") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const q = req.query?.q as string
      if (!q || typeof q !== "string") {
        return res.status(400).json({ error: "Search query (q) is required" })
      }
      try {
        const searchQuery = q.trim().split(/\s+/).map(w => `${w}:*`).join(" & ")
        const topicId = req.query?.topicId as string | undefined
        const statusFilter = req.query?.status as string | undefined
        const limitVal = Math.min(Math.max(1, parseInt(req.query?.limit as string) || 100), 500)

        // Use raw queryClient for full-text search with ranking
        if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
        const results = await queryClient`
          SELECT
            p.*,
            ts_rank(to_tsvector('english', p.display_title || ' ' || COALESCE(p.description, '')),
                    to_tsquery('english', ${searchQuery})) as rank,
            COALESCE(COUNT(l.answer_item_id), 0)::int as linked_answers_count
          FROM photo_assets p
          LEFT JOIN links_answer_photo l ON p.id = l.photo_asset_id
          WHERE to_tsvector('english', p.display_title || ' ' || COALESCE(p.description, ''))
                @@ to_tsquery('english', ${searchQuery})
            ${topicId ? queryClient`AND p.topic_id = ${topicId}` : queryClient``}
            ${statusFilter ? queryClient`AND p.status = ${statusFilter}` : queryClient``}
          GROUP BY p.id
          ORDER BY rank DESC
          LIMIT ${limitVal}
        `

        // Generate signed URLs if supabase available
        const photos = results as any[]
        if (supabase && photos.length > 0) {
          const paths = photos.map((p: any) => {
            const ext = p.original_filename?.match(/\.([^.]+)$/)?.[1] || "png"
            return `${p.storage_key}.${ext}`
          })
          const { data: signedData } = await supabase.storage.from("photo-assets").createSignedUrls(paths, 3600)
          if (signedData) {
            return res.json(photos.map((p: any, i: number) => ({ ...p, fileUrl: signedData[i]?.signedUrl || null })))
          }
        }

        return res.json(photos)
      } catch (err: any) {
        console.error("Failed to search photos:", err?.message || err)
        return res.status(500).json({ error: "Failed to search photos" })
      }
    }

    // PUT /photos/:id/rename - rename a photo
    const photoRenameMatch = path.match(/^\/photos\/([^/]+)\/rename$/)
    if (photoRenameMatch && method === "PUT") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const id = photoRenameMatch[1]
      const { title } = req.body || {}
      if (!title || typeof title !== "string") {
        return res.status(400).json({ error: "Title is required" })
      }
      try {
        const [existing] = await db.select().from(photoAssets).where(eq(photoAssets.id, id)).limit(1)
        if (!existing) return res.status(404).json({ error: "Photo not found" })
        const [updated] = await db.update(photoAssets)
          .set({ displayTitle: title.trim(), updatedAt: new Date() })
          .where(eq(photoAssets.id, id))
          .returning()
        return res.json(updated)
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : "Unknown error"
        console.error("Failed to rename photo:", msg)
        return res.status(500).json({ error: "Failed to rename photo" })
      }
    }

    // PUT /photos/:id - update photo metadata
    const photoUpdateMatch = path.match(/^\/photos\/([^/]+)$/)
    if (photoUpdateMatch && method === "PUT") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const id = photoUpdateMatch[1]
      const { displayTitle, topicId, status, tags, description } = req.body || {}

      // Fetch existing photo
      const [existing] = await db.select().from(photoAssets).where(eq(photoAssets.id, id)).limit(1)
      if (!existing) {
        return res.status(404).json({ error: "Photo not found" })
      }

      const updates: Record<string, any> = {}
      if (displayTitle !== undefined) updates.displayTitle = displayTitle.trim()
      if (topicId !== undefined) updates.topicId = topicId
      if (status !== undefined) updates.status = status
      if (description !== undefined) updates.description = description?.trim()
      if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags : []

      if (Object.keys(updates).length === 0) {
        return res.json(existing)
      }

      updates.updatedAt = new Date()

      const [updated] = await db.update(photoAssets).set(updates).where(eq(photoAssets.id, id)).returning()
      return res.json(updated)
    }

    // GET /photos/file/:storageKey - redirect to Supabase Storage URL
    if (path.startsWith("/photos/file/") && method === "GET") {
      if (!session?.userId || !db) return res.status(401).json({ error: "Not authenticated" })
      const storageKey = path.replace("/photos/file/", "")
      if (!storageKey) {
        return res.status(400).json({ error: "Storage key required" })
      }

      if (!SUPABASE_URL) {
        return res.status(500).json({ error: "Storage not configured" })
      }

      // Get photo from database to find extension
      const [photo] = await db.select().from(photoAssets).where(eq(photoAssets.storageKey, storageKey)).limit(1)
      if (!photo) {
        return res.status(404).json({ error: "Photo not found" })
      }

      // Determine extension from original filename or mimetype
      const ext = photo.originalFilename?.match(/\.([^.]+)$/)?.[1] ||
                  (photo.mimeType?.includes("png") ? "png" :
                   photo.mimeType?.includes("jpeg") || photo.mimeType?.includes("jpg") ? "jpg" : "png")

      const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/photo-assets/${storageKey}.${ext}`
      return res.redirect(302, publicUrl)
    }

    // POST /photos/upload - multipart file upload
    if ((path === "/photos/upload" || path === "/photos/upload/") && method === "POST") {
      if (!supabase) {
        return res.status(500).json({ error: "File storage not configured" })
      }

      try {
        console.log("[Photo Upload] Starting upload")
        console.log("[Photo Upload] Content-Type:", req.headers["content-type"])
        console.log("[Photo Upload] Body type:", typeof req.body, "isBuffer:", Buffer.isBuffer(req.body))

        // Parse multipart form data
        const contentType = req.headers["content-type"] || ""
        if (!contentType.includes("multipart/form-data")) {
          console.log("[Photo Upload] ERROR: Missing multipart/form-data content-type")
          return res.status(400).json({ error: "Content-Type must be multipart/form-data" })
        }

        const boundaryMatch = contentType.match(/boundary=(.+)/)
        if (!boundaryMatch) {
          console.log("[Photo Upload] ERROR: No boundary in content-type")
          return res.status(400).json({ error: "No boundary found in content-type" })
        }

        // Parse the multipart body - handle both parsed and raw body
        let bodyBuffer: Buffer
        if (Buffer.isBuffer(req.body)) {
          bodyBuffer = req.body
        } else if (typeof req.body === "string") {
          bodyBuffer = Buffer.from(req.body, "binary")
        } else {
          // Try reading from stream (bodyParser disabled or didn't parse)
          bodyBuffer = await new Promise<Buffer>((resolve, reject) => {
            const chunks: Buffer[] = []
            req.on("data", (chunk: Buffer) => chunks.push(chunk))
            req.on("end", () => resolve(Buffer.concat(chunks)))
            req.on("error", reject)
          })
        }
        const boundary = boundaryMatch[1]
        const boundaryBytes = Buffer.from(`--${boundary}`)
        const parts = splitBuffer(bodyBuffer, boundaryBytes)

        const files: Array<{ buffer: Buffer; filename: string; mimetype: string }> = []
        let metadataJSON = ""

        for (const part of parts) {
          const headerEnd = part.indexOf("\r\n\r\n")
          if (headerEnd === -1) continue
          const headers = part.slice(0, headerEnd).toString()

          // Extract field name
          const nameMatch = headers.match(/name="([^"]*)"/)
          if (!nameMatch) continue
          const fieldName = nameMatch[1]

          // Extract data (strip trailing \r\n)
          let data = part.slice(headerEnd + 4)
          if (data.length >= 2 && data[data.length - 2] === 0x0d && data[data.length - 1] === 0x0a) {
            data = data.slice(0, -2)
          }

          if (fieldName === "files") {
            const filenameMatch = headers.match(/filename="([^"]*)"/)
            const contentTypeMatch = headers.match(/Content-Type:\s*(.+)/i)
            const filename = filenameMatch?.[1] || "upload"
            const mimetype = contentTypeMatch?.[1]?.trim() || "application/octet-stream"
            files.push({ buffer: data, filename, mimetype })
          } else if (fieldName === "metadata") {
            metadataJSON = data.toString()
          }
        }

        console.log("[Photo Upload] Parsed files:", files.length)
        console.log("[Photo Upload] Metadata JSON:", metadataJSON)

        if (files.length === 0) {
          console.log("[Photo Upload] ERROR: No files parsed from multipart")
          return res.status(400).json({ error: "No files uploaded" })
        }

        // Parse metadata
        let metadata: Array<{
          title?: string
          topicId: string
          status?: "Approved" | "Draft"
          tags?: string
          description?: string
        }> = []

        if (metadataJSON) {
          try {
            metadata = JSON.parse(metadataJSON)
          } catch (e) {
            console.log("[Photo Upload] ERROR: Failed to parse metadata JSON:", e)
            return res.status(400).json({ error: "Invalid metadata JSON" })
          }
        }

        console.log("[Photo Upload] Parsed metadata:", metadata.length, "items")

        if (metadata.length !== files.length) {
          console.log("[Photo Upload] ERROR: Metadata/file count mismatch")
          return res.status(400).json({
            error: `Metadata count (${metadata.length}) doesn't match file count (${files.length})`,
          })
        }

        // Validate topicIds
        const allTopics = await db.select().from(topics).orderBy(topics.name)
        const topicIds = new Set(allTopics.map((t) => t.id))

        for (const meta of metadata) {
          if (!meta.topicId || !topicIds.has(meta.topicId)) {
            return res.status(400).json({ error: `Invalid topicId: ${meta.topicId}` })
          }
        }

        const results = []

        for (let i = 0; i < files.length; i++) {
          const file = files[i]!
          const meta = metadata[i]!

          // Generate storage key
          const storageKey = crypto.randomBytes(16).toString("hex")
          const ext = file.filename.match(/\.([^.]+)$/)?.[1] || "png"
          const storagePath = `${storageKey}.${ext}`

          // Upload to Supabase Storage
          const { error: uploadError } = await supabase.storage
            .from("photo-assets")
            .upload(storagePath, file.buffer, {
              contentType: file.mimetype,
              upsert: false,
            })

          if (uploadError) {
            console.error("Supabase upload error:", uploadError)
            return res.status(500).json({ error: `Upload failed: ${uploadError.message}` })
          }

          // Create database record
          const [photo] = await db.insert(photoAssets).values({
            originalFilename: file.filename,
            topicId: meta.topicId,
            displayTitle: meta.title || file.filename,
            status: meta.status || "Approved",
            tags: meta.tags ? meta.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
            description: meta.description || null,
            fileSize: file.buffer.length,
            mimeType: file.mimetype,
            storageKey,
          }).returning()

          results.push(photo)
        }

        return res.json({
          success: true,
          uploaded: results.length,
          photos: results,
        })
      } catch (error: any) {
        console.error("Photo upload error:", error)
        return res.status(500).json({ error: error?.message || "Failed to upload photos" })
      }
    }

    // Photo file serving - redirect to Supabase Storage
    const photoFileMatch = path.match(/^\/photos\/file\/([^/]+)$/)
    if (photoFileMatch && method === "GET") {
      const storageKey = photoFileMatch[1]
      const [photo] = await db.select().from(photoAssets).where(eq(photoAssets.storageKey, storageKey))

      if (!photo) {
        return res.status(404).json({ error: "Photo not found" })
      }

      // Get file extension from original filename or mime type
      let ext = ""
      if (photo.originalFilename) {
        const match = photo.originalFilename.match(/\.([^.]+)$/)
        if (match) ext = match[1]
      }
      if (!ext && photo.mimeType) {
        const mimeMap: Record<string, string> = {
          "image/png": "png",
          "image/jpeg": "jpg",
          "image/gif": "gif",
          "image/webp": "webp"
        }
        ext = mimeMap[photo.mimeType] || "png"
      }

      // Redirect to Supabase Storage public URL
      const supabaseStorageUrl = `${SUPABASE_URL}/storage/v1/object/public/photo-assets/${storageKey}.${ext}`
      return res.redirect(302, supabaseStorageUrl)
    }

    // GET /photos/:id/download - download photo file with original filename
    const photoDownloadMatch = path.match(/^\/photos\/([^/]+)\/download$/)
    if (photoDownloadMatch && method === "GET") {
      const photoId = photoDownloadMatch[1]
      const [photo] = await db.select().from(photoAssets).where(eq(photoAssets.id, photoId)).limit(1)

      if (!photo) {
        return res.status(404).json({ error: "Photo not found" })
      }

      // Determine extension from original filename or mimetype
      const ext = photo.originalFilename?.match(/\.([^.]+)$/)?.[1] ||
                  (photo.mimeType?.includes("png") ? "png" :
                   photo.mimeType?.includes("jpeg") || photo.mimeType?.includes("jpg") ? "jpg" : "png")

      // Get the file from Supabase Storage
      if (!supabase) {
        return res.status(500).json({ error: "File storage not configured" })
      }

      const { data, error } = await supabase.storage
        .from("photo-assets")
        .download(`${photo.storageKey}.${ext}`)

      if (error || !data) {
        console.error("Supabase download error:", error)
        return res.status(404).json({ error: "Photo file not found" })
      }

      // Convert blob to buffer
      const buffer = Buffer.from(await data.arrayBuffer())

      // Track usage — fire-and-forget, don't block the download
      db.update(photoAssets)
        .set({ usageCount: sql`${photoAssets.usageCount} + 1`, lastUsedAt: new Date() })
        .where(eq(photoAssets.id, photoId))
        .catch(() => { /* best-effort */ })

      // Set download headers with original filename
      const downloadName = `${photo.displayTitle}.${ext}`.replace(/[^a-zA-Z0-9.-]/g, "_")
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`)
      res.setHeader("Content-Type", photo.mimeType || "application/octet-stream")
      res.setHeader("Content-Length", buffer.length.toString())

      return res.send(buffer)
    }

    // Proposals routes
    if (path.startsWith("/proposals")) {
      // Sync status - return status based on database content
      if ((path === "/proposals/sync/status" || path === "/proposals/sync/status/") && method === "GET") {
        // Get count from database
        const [countResult] = await db.select({ count: sql<number>`count(*)::int` }).from(proposals)
        const totalProposals = countResult?.count || 0
        return res.json({
          configured: totalProposals > 0, // Consider "configured" if we have data
          lastSync: new Date().toISOString(),
          totalProposals,
          status: totalProposals > 0 ? "synced" : "empty",
          message: totalProposals > 0
            ? `${totalProposals} proposals loaded from database`
            : "No proposal data. Sync from local development server first."
        })
      }

      // Proposal metrics (structured data for Library browser — no AI)
      if ((path === "/proposals/metrics" || path === "/proposals/metrics/") && method === "GET") {
        const allProposals = await db.select().from(proposals).orderBy(desc(proposals.date))
        if (allProposals.length === 0) {
          return res.json({ summary: null, byService: {}, byCE: {}, bySchoolType: {}, byYear: {}, byAffiliation: {}, byCategory: {} })
        }

        type WRDim = Record<string, { won: number; total: number; rate: number }>
        const decided = allProposals.filter(p => p.won === "Yes" || p.won === "No")
        const wonCount = allProposals.filter(p => p.won === "Yes").length
        const lostCount = allProposals.filter(p => p.won === "No" || p.won === "Cancelled").length
        const pendingCount = allProposals.filter(p => p.won === "Pending" || !p.won).length
        const overall = decided.length > 0 ? wonCount / decided.length : 0

        const byService: WRDim = {}, byCE: WRDim = {}, bySchoolType: WRDim = {}
        const byYear: WRDim = {}, byAffiliation: WRDim = {}, byCategory: WRDim = {}

        for (const p of decided) {
          const isWon = p.won === "Yes"
          const inc = (dim: WRDim, key: string | null | undefined) => {
            if (!key) return
            if (!dim[key]) dim[key] = { won: 0, total: 0, rate: 0 }
            dim[key].total++
            if (isWon) dim[key].won++
          }
          inc(bySchoolType, p.schoolType)
          inc(byAffiliation, p.affiliation)
          inc(byCE, p.ce)
          inc(byCategory, p.category)
          if (p.date) inc(byYear, new Date(p.date).getFullYear().toString())
          const services = (p.servicesOffered as string[]) || []
          for (const svc of services) inc(byService, svc)
        }

        const calcRates = (dim: WRDim) => { for (const k of Object.keys(dim)) { dim[k].rate = dim[k].total > 0 ? dim[k].won / dim[k].total : 0 } }
        calcRates(byService); calcRates(byCE); calcRates(bySchoolType)
        calcRates(byYear); calcRates(byAffiliation); calcRates(byCategory)

        const dates = allProposals.map(p => p.date ? new Date(p.date) : null).filter((d): d is Date => d !== null && !isNaN(d.getTime())).sort((a, b) => a.getTime() - b.getTime())

        return res.json({
          summary: {
            total: allProposals.length,
            won: wonCount, lost: lostCount, pending: pendingCount,
            winRate: Math.round(overall * 100),
            dateRange: { from: dates[0]?.toISOString() || null, to: dates[dates.length - 1]?.toISOString() || null },
          },
          byService, byCE, bySchoolType, byYear, byAffiliation, byCategory,
        })
      }

      // Query proposals AI
      if ((path === "/proposals/query" || path === "/proposals/query/") && method === "POST") {
        if (!openai) {
          return res.json({
            response: "",
            dataUsed: { totalProposals: 0, dateRange: { from: null, to: null }, overallWinRate: 0, wonCount: 0, lostCount: 0, pendingCount: 0, byCategory: {}, momentum: "steady", rolling6Month: 0, rolling12Month: 0, yoyChange: null },
            followUpPrompts: [],
            recommendations: [],
            pendingScores: [],
            refused: true,
            refusalReason: "AI service is not configured"
          })
        }

        const { query: userQuery } = req.body || {}

        // Get all proposals from database
        const allProposals = await db.select().from(proposals).orderBy(desc(proposals.date))

        if (allProposals.length === 0) {
          return res.json({
            response: "",
            dataUsed: { totalProposals: 0, dateRange: { from: null, to: null }, overallWinRate: 0, wonCount: 0, lostCount: 0, pendingCount: 0, byCategory: {}, momentum: "steady", rolling6Month: 0, rolling12Month: 0, yoyChange: null },
            followUpPrompts: [],
            recommendations: [],
            pendingScores: [],
            refused: true,
            refusalReason: "No proposal data found in database."
          })
        }

        // Get pipeline data (RFP intake decisions)
        const pipelineEntries = await db.select().from(proposalPipeline).orderBy(desc(proposalPipeline.dateReceived))

        // Build rich context with CE analysis, win rates by dimension, etc.
        const { systemPrompt } = buildProposalsContext(allProposals, pipelineEntries)

        // Calculate basic stats for response metadata
        const decided = allProposals.filter(p => p.won === "Yes" || p.won === "No")
        const wonCount = decided.filter(p => p.won === "Yes").length
        const lostCount = decided.filter(p => p.won === "No").length
        const pendingCount = allProposals.filter(p => !p.won || p.won === "Pending").length
        const overallWinRate = decided.length > 0 ? wonCount / decided.length : 0
        const dates = allProposals.filter(p => p.date).map(p => new Date(p.date!))
        const minDate = dates.length > 0 ? new Date(Math.min(...dates.map(d => d.getTime()))) : null
        const maxDate = dates.length > 0 ? new Date(Math.max(...dates.map(d => d.getTime()))) : null
        const byCategory: Record<string, number> = {}
        allProposals.forEach(p => { if (p.category) byCategory[p.category] = (byCategory[p.category] || 0) + 1 })

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userQuery }
          ],
          max_completion_tokens: 4000
        })

        const rawResponse = completion.choices[0]?.message?.content || ""

        // Parse follow-up prompts and chart data
        const { cleanResponse: pCleanFollowUp, followUpPrompts } = parseFollowUpPrompts(rawResponse, [
          "What's the trend over time?", "Break down by category", "Show top performers"
        ])
        const { cleanText: cleanResponse, chartData: pChartData } = parseChartData(pCleanFollowUp)

        return res.json({
          response: cleanResponse,
          dataUsed: {
            totalProposals: allProposals.length,
            dateRange: { from: minDate, to: maxDate },
            overallWinRate,
            wonCount,
            lostCount,
            pendingCount,
            byCategory,
            momentum: "steady",
            rolling6Month: overallWinRate,
            rolling12Month: overallWinRate,
            yoyChange: null
          },
          followUpPrompts,
          chartData: pChartData || undefined,
          recommendations: [],
          pendingScores: [],
          refused: false
        })
      }

      // Proposals stream (streaming version of /proposals/query)
      if ((path === "/proposals/stream" || path === "/proposals/stream/") && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured" })}\n\n`)
          return res.end()
        }

        const { query: pStreamQuery, conversationHistory: pConvHistory, responseLength: pResponseLength, clientFilter: pClientFilter } = req.body || {}

        // Get all proposals from database (same as non-streaming)
        const allPStreamProposals = await db.select().from(proposals).orderBy(desc(proposals.date))

        // Apply client filter if provided
        const pClientFilterNorm = typeof pClientFilter === "string" ? pClientFilter.toLowerCase().trim() : ""
        const pStreamProposals = pClientFilterNorm
          ? allPStreamProposals.filter(p => {
              const client = (p.client ?? "").toLowerCase().trim()
              return client.includes(pClientFilterNorm) || pClientFilterNorm.includes(client)
            })
          : allPStreamProposals

        // Build client focus section
        let pClientFocusSection = ""
        if (pClientFilterNorm && pStreamProposals.length > 0) {
          const cfWon = pStreamProposals.filter(p => p.won === "Yes").length
          const cfLost = pStreamProposals.filter(p => p.won === "No").length
          const cfPending = pStreamProposals.filter(p => !p.won || p.won === "Pending").length
          const cfTotal = pStreamProposals.length
          const cfWinRate = (cfWon + cfLost) > 0 ? ((cfWon / (cfWon + cfLost)) * 100).toFixed(1) : "N/A"
          pClientFocusSection = `\n\n=== CLIENT FOCUS: ${pClientFilter.toUpperCase()} ===\nTotal proposals: ${cfTotal}\nWon: ${cfWon} | Lost: ${cfLost} | Pending: ${cfPending}\nWin rate: ${cfWinRate}%\n===`
        }

        if (allPStreamProposals.length === 0) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "No proposal data found in database." })}\n\n`)
          return res.end()
        }

        // Get pipeline data
        const pStreamPipelineEntries = await db.select().from(proposalPipeline).orderBy(desc(proposalPipeline.dateReceived))

        // Build rich context with CE analysis, win rates by dimension, etc.
        const { systemPrompt: pStreamSystemPrompt } = buildProposalsContext(pStreamProposals, pStreamPipelineEntries)

        // Calculate basic stats for metadata
        const pStreamDecided = pStreamProposals.filter(p => p.won === "Yes" || p.won === "No")
        const pStreamWonCount = pStreamDecided.filter(p => p.won === "Yes").length
        const pStreamLostCount = pStreamDecided.filter(p => p.won === "No").length
        const pStreamPendingCount = pStreamProposals.filter(p => !p.won || p.won === "Pending").length
        const pStreamWinRate = pStreamDecided.length > 0 ? pStreamWonCount / pStreamDecided.length : 0
        const pStreamDates = pStreamProposals.filter(p => p.date).map(p => new Date(p.date!))
        const pStreamMinDate = pStreamDates.length > 0 ? new Date(Math.min(...pStreamDates.map(d => d.getTime()))) : null
        const pStreamMaxDate = pStreamDates.length > 0 ? new Date(Math.max(...pStreamDates.map(d => d.getTime()))) : null
        const pStreamByCategory: Record<string, number> = {}
        pStreamProposals.forEach(p => { if (p.category) pStreamByCategory[p.category] = (pStreamByCategory[p.category] || 0) + 1 })

        // Set SSE headers
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        // Send metadata event
        const pStreamMetadata = {
          dataUsed: {
            totalProposals: pStreamProposals.length,
            dateRange: { from: pStreamMinDate, to: pStreamMaxDate },
            overallWinRate: pStreamWinRate,
            wonCount: pStreamWonCount,
            lostCount: pStreamLostCount,
            pendingCount: pStreamPendingCount,
            byCategory: pStreamByCategory,
            momentum: "steady",
            rolling6Month: pStreamWinRate,
            rolling12Month: pStreamWinRate,
            yoyChange: null
          },
          refused: false
        }
        res.write(`event: metadata\ndata: ${JSON.stringify(pStreamMetadata)}\n\n`)

        // Build messages with conversation history
        const pStreamMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: pStreamSystemPrompt + (pClientFilterNorm ? `\n\nNOTE: User is focused on client "${pClientFilter}". Analyze patterns specific to this client only.${pClientFocusSection}` : "") }
        ]
        if (pConvHistory && Array.isArray(pConvHistory) && pConvHistory.length > 0) {
          const truncated = truncateHistory(pConvHistory)
          for (const msg of truncated) {
            pStreamMessages.push({ role: msg.role as "user" | "assistant", content: msg.content })
          }
        }
        pStreamMessages.push({ role: "user", content: pStreamQuery })

        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: pStreamMessages,
            max_completion_tokens: getMaxTokens(pResponseLength, 4000),
            stream: true
          })

          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              fullResponse += token
              res.write(`data: ${JSON.stringify({ token })}\n\n`)
            }
          }

          const { cleanResponse: pCleanFU, followUpPrompts: pFollows } = parseFollowUpPrompts(fullResponse, [
            "What's the trend over time?",
            "Break down by category",
            "Show top performers"
          ])
          const { cleanText: pClean, chartData: pStreamChart } = parseChartData(pCleanFU)
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: pClean, followUpPrompts: pFollows, ...(pStreamChart ? { chartData: pStreamChart } : {}) })}\n\n`)
          return res.end()
        } catch (streamErr: any) {
          console.error("Proposals stream error:", streamErr?.message || streamErr)
          res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
          return res.end()
        }
      }

      // Trigger sync - not supported in serverless, return message
      if ((path === "/proposals/sync/trigger" || path === "/proposals/sync/trigger/") && method === "POST") {
        return res.json({
          synced: false,
          message: "Excel file sync is not available in the deployed version. Proposals are synced from the local development server."
        })
      }
    }

    // Unified AI routes (cross-references all data sources)
    if (path.startsWith("/unified-ai")) {
      // GET /unified-ai/stats — stats for the status bar
      if ((path === "/unified-ai/stats" || path === "/unified-ai/stats/") && method === "GET") {
        const clientSuccessData = await getClientSuccessData()
        const allProposals = await db.select().from(proposals)
        const decided = allProposals.filter(p => p.won === "Yes" || p.won === "No")
        const wonCount = decided.filter(p => p.won === "Yes").length
        const winRate = decided.length > 0 ? wonCount / decided.length : 0

        const [answersCount] = await db.select({ count: sql<number>`count(*)::int` }).from(answerItems)
        const [photosCount] = await db.select({ count: sql<number>`count(*)::int` }).from(photoAssets)

        return res.json({
          proposals: { count: allProposals.length, winRate },
          caseStudies: { count: clientSuccessData.caseStudies.length, testimonials: clientSuccessData.testimonials.length },
          library: { answers: answersCount?.count || 0, photos: photosCount?.count || 0 }
        })
      }

      // POST /unified-ai/query — cross-referential AI query
      if ((path === "/unified-ai/query" || path === "/unified-ai/query/") && method === "POST") {
        if (!openai) {
          return res.json({
            response: "",
            dataUsed: {
              proposals: { count: 0, winRate: 0, relevantClients: [] },
              caseStudies: { count: 0, clients: [], testimonials: 0 },
              library: { answers: 0, photos: 0, topics: [] }
            },
            crossReferenceInsights: [],
            followUpPrompts: [],
            refused: true,
            refusalReason: "AI service not configured. Please set OPENAI_API_KEY in your environment."
          })
        }

        const { query: uaiQuery } = req.body || {}
        if (!uaiQuery || typeof uaiQuery !== "string" || uaiQuery.trim().length < 2) {
          return res.status(400).json({ error: "Query must be at least 2 characters" })
        }

        // Load proposals
        const clientSuccessData = await getClientSuccessData()
        const allProposals = await db.select().from(proposals).orderBy(desc(proposals.date))
        const decided = allProposals.filter(p => p.won === "Yes" || p.won === "No")
        const wonProposals = decided.filter(p => p.won === "Yes")
        const winRate = decided.length > 0 ? wonProposals.length / decided.length : 0

        // Search library for relevant answers
        const searchWords = uaiQuery.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2)
        let libraryAnswers: any[] = []
        if (searchWords.length > 0) {
          const wordConditions = searchWords.flatMap((word: string) => [
            ilike(answerItems.question, `%${word}%`),
            ilike(answerItems.answer, `%${word}%`)
          ])
          libraryAnswers = await db.select().from(answerItems)
            .where(or(...wordConditions))
            .limit(10)
        }

        // Date range
        const dates = allProposals.filter(p => p.date).map(p => new Date(p.date!))
        const minDate = dates.length > 0 ? new Date(Math.min(...dates.map(d => d.getTime()))) : null
        const maxDate = dates.length > 0 ? new Date(Math.max(...dates.map(d => d.getTime()))) : null

        // Win rates by school type
        const bySchoolType: Record<string, { won: number; total: number }> = {}
        decided.forEach(p => {
          if (p.schoolType) {
            if (!bySchoolType[p.schoolType]) bySchoolType[p.schoolType] = { won: 0, total: 0 }
            bySchoolType[p.schoolType].total++
            if (p.won === "Yes") bySchoolType[p.schoolType].won++
          }
        })

        // Win rates by service
        const byService: Record<string, { won: number; total: number }> = {}
        decided.forEach(p => {
          ((p.servicesOffered as string[]) || []).forEach(s => {
            if (!byService[s]) byService[s] = { won: 0, total: 0 }
            byService[s].total++
            if (p.won === "Yes") byService[s].won++
          })
        })

        const formatRate = (won: number, total: number) => total > 0 ? `${((won / total) * 100).toFixed(1)}%` : "N/A"

        // Build client results context
        const csSummary = clientSuccessData.caseStudies.map((cs: any) => {
          const metrics = cs.metrics.map((m: any) => `${m.value} ${m.label}`).join("; ")
          const testimonial = cs.testimonial ? `\n  Quote: "${cs.testimonial.quote.slice(0, 100)}..." — ${cs.testimonial.attribution}` : ""
          return `[${cs.client}] (${cs.category}, ${cs.focus})\n  Challenge: ${cs.challenge.slice(0, 150)}...\n  Metrics: ${metrics || "None"}${testimonial}`
        }).join("\n\n")

        const topResults = [...clientSuccessData.topLineResults].sort((a: any, b: any) => b.numericValue - a.numericValue)
          .slice(0, 15)
          .map((r: any) => `- ${r.result} ${r.metric} — ${r.client}`)
          .join("\n")

        const testimonials = clientSuccessData.testimonials.slice(0, 10).map((t: any) => {
          const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
          return `"${t.quote.slice(0, 150)}..." — ${who}`
        }).join("\n\n")

        // Build unified context
        const context = `
━━━ SOURCE 1: PROPOSAL HISTORY ━━━
Total Proposals: ${allProposals.length}
Date Range: ${minDate?.toISOString().split("T")[0] || "N/A"} to ${maxDate?.toISOString().split("T")[0] || "N/A"}
Won: ${wonProposals.length} | Lost: ${decided.length - wonProposals.length} | Win Rate: ${formatRate(wonProposals.length, decided.length)}

WIN RATES BY SCHOOL TYPE:
${Object.entries(bySchoolType).sort((a, b) => b[1].total - a[1].total).slice(0, 8).map(([type, s]) => `- ${type}: ${formatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

WIN RATES BY SERVICE:
${Object.entries(byService).sort((a, b) => b[1].total - a[1].total).slice(0, 10).map(([svc, s]) => `- ${svc}: ${formatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

RECENT WINS (last 20):
${wonProposals.slice(0, 20).map(p => `- ${p.client || "Unknown"} [${p.category || ""}] (${p.date ? new Date(p.date).toISOString().split("T")[0] : "N/A"}) — ${((p.servicesOffered as string[]) || []).slice(0, 3).join(", ") || "N/A"}`).join("\n") || "No recent wins"}

━━━ SOURCE 2: CLIENT RESULTS (${clientSuccessData.caseStudies.length}) ━━━

${csSummary}

TOP-LINE RESULTS (${clientSuccessData.topLineResults.length}):
${topResults}

TESTIMONIALS (${clientSuccessData.testimonials.length}):
${testimonials}

AWARDS (${clientSuccessData.awards.length}):
${clientSuccessData.awards.slice(0, 10).map((a: any) => `- ${a.name} (${a.year}) — ${a.clientOrProject}`).join("\n")}

━━━ SOURCE 3: Q&A LIBRARY ━━━
Relevant Answers Found: ${libraryAnswers.length}
${libraryAnswers.map((a: any, i: number) => `[Answer ${i + 1}]\nQ: ${a.question}\nA: ${a.answer.slice(0, 500)}${a.answer.length > 500 ? "..." : ""}`).join("\n\n") || "No relevant library answers found."}
`

        const systemPrompt = `You are the Unified AI for Stamats, a marketing agency with 100+ years of experience. You have UNIFIED ACCESS to three data sources that you MUST cross-reference:

1. **PROPOSAL HISTORY**: Win/loss records, win rates by school type/service
2. **CLIENT RESULTS**: ${clientSuccessData.caseStudies.length} client results, ${clientSuccessData.testimonials.length} testimonials, ${clientSuccessData.awards.length} awards
3. **Q&A LIBRARY**: Approved answers for RFP responses

YOUR SUPERPOWER: CROSS-REFERENCING — Connect the dots across all sources.

RULES:
1. ALWAYS cross-reference — don't just answer from one source
2. FLAG DISCONNECTS — gaps between wins and client results
3. BE SPECIFIC — real client names, real numbers, real quotes
4. NEVER INVENT — only use provided data
5. Use **bold** for key numbers and insights
6. Keep responses actionable

At the end, include 3-4 follow-ups:
FOLLOW_UP_PROMPTS: ["Question 1?", "Question 2?", "Question 3?"]

VISUALIZATIONS:${CHART_PROMPT}

--- UNIFIED DATA ---
${context}`

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: uaiQuery.trim() }
          ],
          max_completion_tokens: 3000
        })

        const rawResponse = completion.choices[0]?.message?.content || ""

        // Parse follow-up prompts and chart data
        const { cleanResponse: uaiCleanFU, followUpPrompts: uaiFollowUps } = parseFollowUpPrompts(rawResponse, [
          "What gaps exist in our proof points?",
          "Which clients should we ask for testimonials?",
          "Prep me for a proposal based on this insight"
        ])
        const { cleanText: cleanResp, chartData: uaiChartData } = parseChartData(uaiCleanFU)

        // Cross-reference insights
        const caseStudyClients = new Set(clientSuccessData.caseStudies.map((cs: any) => cs.client.toLowerCase().trim()))
        const recentWins = wonProposals.filter(p => {
          if (!p.date) return false
          const twoYearsAgo = new Date()
          twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2)
          return new Date(p.date) >= twoYearsAgo
        })
        const winsWithoutCS = recentWins.filter(p => p.client && !caseStudyClients.has(p.client.toLowerCase().trim()))
        const crossInsights: string[] = []
        if (winsWithoutCS.length >= 3) {
          const clients = [...new Set(winsWithoutCS.map(p => p.client))].slice(0, 5)
          crossInsights.push(`${winsWithoutCS.length} recent wins don't have client results: ${clients.join(", ")}`)
        }

        const recentClients = wonProposals.slice(0, 10).map(p => p.client).filter((c): c is string => !!c)
        const csClients = clientSuccessData.caseStudies.slice(0, 10).map((cs: any) => cs.client)
        const uniqueTopics = [...new Set(libraryAnswers.map((a: any) => a.topicId))]

        return res.json({
          response: cleanResp,
          dataUsed: {
            proposals: { count: allProposals.length, winRate, relevantClients: recentClients },
            caseStudies: { count: clientSuccessData.caseStudies.length, clients: csClients, testimonials: clientSuccessData.testimonials.length },
            library: { answers: libraryAnswers.length, photos: 0, topics: uniqueTopics }
          },
          crossReferenceInsights: crossInsights,
          followUpPrompts: uaiFollowUps,
          chartData: uaiChartData || undefined,
          refused: false
        })
      }

      // Unified AI stream (streaming version of /unified-ai/query)
      if ((path === "/unified-ai/stream" || path === "/unified-ai/stream/") && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service not configured. Please set OPENAI_API_KEY in your environment." })}\n\n`)
          return res.end()
        }

        const { query: uaiStreamQuery, conversationHistory: uaiConvHistory, responseLength: uaiResponseLength } = req.body || {}
        if (!uaiStreamQuery || typeof uaiStreamQuery !== "string" || uaiStreamQuery.trim().length < 2) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "Query must be at least 2 characters" })}\n\n`)
          return res.end()
        }

        // Load proposals (same as non-streaming)
        const clientSuccessData = await getClientSuccessData()
        const uaiStreamProposals = await db.select().from(proposals).orderBy(desc(proposals.date))
        const uaiStreamDecided = uaiStreamProposals.filter(p => p.won === "Yes" || p.won === "No")
        const uaiStreamWon = uaiStreamDecided.filter(p => p.won === "Yes")
        const uaiStreamWinRate = uaiStreamDecided.length > 0 ? uaiStreamWon.length / uaiStreamDecided.length : 0

        // Search library for relevant answers
        const uaiSearchWords = uaiStreamQuery.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2)
        let uaiStreamLibraryAnswers: any[] = []
        if (uaiSearchWords.length > 0) {
          const wordConditions = uaiSearchWords.flatMap((word: string) => [
            ilike(answerItems.question, `%${word}%`),
            ilike(answerItems.answer, `%${word}%`)
          ])
          uaiStreamLibraryAnswers = await db.select().from(answerItems)
            .where(or(...wordConditions))
            .limit(10)
        }

        // Date range
        const uaiStreamDates = uaiStreamProposals.filter(p => p.date).map(p => new Date(p.date!))
        const uaiStreamMinDate = uaiStreamDates.length > 0 ? new Date(Math.min(...uaiStreamDates.map(d => d.getTime()))) : null
        const uaiStreamMaxDate = uaiStreamDates.length > 0 ? new Date(Math.max(...uaiStreamDates.map(d => d.getTime()))) : null

        // Win rates by school type
        const uaiStreamBySchoolType: Record<string, { won: number; total: number }> = {}
        uaiStreamDecided.forEach(p => {
          if (p.schoolType) {
            if (!uaiStreamBySchoolType[p.schoolType]) uaiStreamBySchoolType[p.schoolType] = { won: 0, total: 0 }
            uaiStreamBySchoolType[p.schoolType].total++
            if (p.won === "Yes") uaiStreamBySchoolType[p.schoolType].won++
          }
        })

        // Win rates by service
        const uaiStreamByService: Record<string, { won: number; total: number }> = {}
        uaiStreamDecided.forEach(p => {
          ((p.servicesOffered as string[]) || []).forEach(s => {
            if (!uaiStreamByService[s]) uaiStreamByService[s] = { won: 0, total: 0 }
            uaiStreamByService[s].total++
            if (p.won === "Yes") uaiStreamByService[s].won++
          })
        })

        const uaiFormatRate = (won: number, total: number) => total > 0 ? `${((won / total) * 100).toFixed(1)}%` : "N/A"

        // Build client results context
        const uaiStreamCsSummary = clientSuccessData.caseStudies.map((cs: any) => {
          const metrics = cs.metrics.map((m: any) => `${m.value} ${m.label}`).join("; ")
          const testimonial = cs.testimonial ? `\n  Quote: "${cs.testimonial.quote.slice(0, 100)}..." — ${cs.testimonial.attribution}` : ""
          return `[${cs.client}] (${cs.category}, ${cs.focus})\n  Challenge: ${cs.challenge.slice(0, 150)}...\n  Metrics: ${metrics || "None"}${testimonial}`
        }).join("\n\n")

        const uaiStreamTopResults = [...clientSuccessData.topLineResults].sort((a: any, b: any) => b.numericValue - a.numericValue)
          .slice(0, 15)
          .map((r: any) => `- ${r.result} ${r.metric} — ${r.client}`)
          .join("\n")

        const uaiStreamTestimonials = clientSuccessData.testimonials.slice(0, 10).map((t: any) => {
          const who = [t.name, t.title, t.organization].filter(Boolean).join(", ")
          return `"${t.quote.slice(0, 150)}..." — ${who}`
        }).join("\n\n")

        // Build unified context
        const uaiStreamContext = `
━━━ SOURCE 1: PROPOSAL HISTORY ━━━
Total Proposals: ${uaiStreamProposals.length}
Date Range: ${uaiStreamMinDate?.toISOString().split("T")[0] || "N/A"} to ${uaiStreamMaxDate?.toISOString().split("T")[0] || "N/A"}
Won: ${uaiStreamWon.length} | Lost: ${uaiStreamDecided.length - uaiStreamWon.length} | Win Rate: ${uaiFormatRate(uaiStreamWon.length, uaiStreamDecided.length)}

WIN RATES BY SCHOOL TYPE:
${Object.entries(uaiStreamBySchoolType).sort((a, b) => b[1].total - a[1].total).slice(0, 8).map(([type, s]) => `- ${type}: ${uaiFormatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

WIN RATES BY SERVICE:
${Object.entries(uaiStreamByService).sort((a, b) => b[1].total - a[1].total).slice(0, 10).map(([svc, s]) => `- ${svc}: ${uaiFormatRate(s.won, s.total)} (${s.won}/${s.total})`).join("\n") || "No data"}

RECENT WINS (last 20):
${uaiStreamWon.slice(0, 20).map(p => `- ${p.client || "Unknown"} [${p.category || ""}] (${p.date ? new Date(p.date).toISOString().split("T")[0] : "N/A"}) — ${((p.servicesOffered as string[]) || []).slice(0, 3).join(", ") || "N/A"}`).join("\n") || "No recent wins"}

━━━ SOURCE 2: CLIENT RESULTS (${clientSuccessData.caseStudies.length}) ━━━

${uaiStreamCsSummary}

TOP-LINE RESULTS (${clientSuccessData.topLineResults.length}):
${uaiStreamTopResults}

TESTIMONIALS (${clientSuccessData.testimonials.length}):
${uaiStreamTestimonials}

AWARDS (${clientSuccessData.awards.length}):
${clientSuccessData.awards.slice(0, 10).map((a: any) => `- ${a.name} (${a.year}) — ${a.clientOrProject}`).join("\n")}

━━━ SOURCE 3: Q&A LIBRARY ━━━
Relevant Answers Found: ${uaiStreamLibraryAnswers.length}
${uaiStreamLibraryAnswers.map((a: any, i: number) => `[Answer ${i + 1}]\nQ: ${a.question}\nA: ${a.answer.slice(0, 500)}${a.answer.length > 500 ? "..." : ""}`).join("\n\n") || "No relevant library answers found."}
`

        const uaiStreamSystemPrompt = `You are the Unified AI for Stamats, a marketing agency with 100+ years of experience. You have UNIFIED ACCESS to three data sources that you MUST cross-reference:

1. **PROPOSAL HISTORY**: Win/loss records, win rates by school type/service
2. **CLIENT RESULTS**: ${clientSuccessData.caseStudies.length} client results, ${clientSuccessData.testimonials.length} testimonials, ${clientSuccessData.awards.length} awards
3. **Q&A LIBRARY**: Approved answers for RFP responses

YOUR SUPERPOWER: CROSS-REFERENCING — Connect the dots across all sources.

RULES:
1. ALWAYS cross-reference — don't just answer from one source
2. FLAG DISCONNECTS — gaps between wins and client results
3. BE SPECIFIC — real client names, real numbers, real quotes
4. NEVER INVENT — only use provided data
5. Use **bold** for key numbers and insights
6. Keep responses actionable

At the end, include 3-4 follow-ups:
FOLLOW_UP_PROMPTS: ["Question 1?", "Question 2?", "Question 3?"]

VISUALIZATIONS:${CHART_PROMPT}

--- UNIFIED DATA ---
${uaiStreamContext}`

        // Set SSE headers
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        // Build cross-reference insights (same as non-streaming)
        const uaiStreamCaseStudyClients = new Set(clientSuccessData.caseStudies.map((cs: any) => cs.client.toLowerCase().trim()))
        const uaiStreamRecentWins = uaiStreamWon.filter(p => {
          if (!p.date) return false
          const twoYearsAgo = new Date()
          twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2)
          return new Date(p.date) >= twoYearsAgo
        })
        const uaiStreamWinsWithoutCS = uaiStreamRecentWins.filter(p => p.client && !uaiStreamCaseStudyClients.has(p.client.toLowerCase().trim()))
        const uaiStreamCrossInsights: string[] = []
        if (uaiStreamWinsWithoutCS.length >= 3) {
          const clients = [...new Set(uaiStreamWinsWithoutCS.map(p => p.client))].slice(0, 5)
          uaiStreamCrossInsights.push(`${uaiStreamWinsWithoutCS.length} recent wins don't have client results: ${clients.join(", ")}`)
        }

        const uaiStreamRecentClients = uaiStreamWon.slice(0, 10).map(p => p.client).filter((c): c is string => !!c)
        const uaiStreamCsClients = clientSuccessData.caseStudies.slice(0, 10).map((cs: any) => cs.client)
        const uaiStreamUniqueTopics = [...new Set(uaiStreamLibraryAnswers.map((a: any) => a.topicId))]

        // Send metadata event
        const uaiStreamMetadata = {
          dataUsed: {
            proposals: { count: uaiStreamProposals.length, winRate: uaiStreamWinRate, relevantClients: uaiStreamRecentClients },
            caseStudies: { count: clientSuccessData.caseStudies.length, clients: uaiStreamCsClients, testimonials: clientSuccessData.testimonials.length },
            library: { answers: uaiStreamLibraryAnswers.length, photos: 0, topics: uaiStreamUniqueTopics }
          },
          crossReferenceInsights: uaiStreamCrossInsights,
          refused: false
        }
        res.write(`event: metadata\ndata: ${JSON.stringify(uaiStreamMetadata)}\n\n`)

        // Build messages with conversation history
        const uaiStreamMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: uaiStreamSystemPrompt }
        ]
        if (uaiConvHistory && Array.isArray(uaiConvHistory) && uaiConvHistory.length > 0) {
          const truncated = truncateHistory(uaiConvHistory)
          for (const msg of truncated) {
            uaiStreamMessages.push({ role: msg.role as "user" | "assistant", content: msg.content })
          }
        }
        uaiStreamMessages.push({ role: "user", content: uaiStreamQuery.trim() })

        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: uaiStreamMessages,
            max_completion_tokens: getMaxTokens(uaiResponseLength, 3000),
            stream: true
          })

          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              fullResponse += token
              res.write(`data: ${JSON.stringify({ token })}\n\n`)
            }
          }

          const { cleanResponse: uaiCleanFU, followUpPrompts: uaiFollows } = parseFollowUpPrompts(fullResponse, [
            "What gaps exist in our proof points?",
            "Which clients should we ask for testimonials?",
            "Prep me for a proposal based on this insight"
          ])
          const { cleanText: uaiClean, chartData: uaiStreamChart } = parseChartData(uaiCleanFU)
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: uaiClean, followUpPrompts: uaiFollows, ...(uaiStreamChart ? { chartData: uaiStreamChart } : {}) })}\n\n`)
          return res.end()
        } catch (streamErr: any) {
          console.error("Unified AI stream error:", streamErr?.message || streamErr)
          res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "AI streaming failed" })}\n\n`)
          return res.end()
        }
      }
    }

    // Conversations routes
    if (path.startsWith("/conversations")) {
      if (!db) return res.status(503).json({ error: "Database unavailable" })

      // List conversations
      if ((path === "/conversations" || path === "/conversations/") && method === "GET") {
        const page = (req.query?.page as string) || undefined
        const userId = session?.userId
        const conditions = []
        if (page) conditions.push(eq(conversations.page, page as any))
        if (userId) {
          conditions.push(or(eq(conversations.userId, userId), isNull(conversations.userId)))
        }
        const where = conditions.length > 0 ? and(...conditions) : undefined
        const rows = await db
          .select({
            id: conversations.id,
            page: conversations.page,
            title: conversations.title,
            messageCount: conversations.messages,
            createdAt: conversations.createdAt,
            updatedAt: conversations.updatedAt,
          })
          .from(conversations)
          .where(where)
          .orderBy(desc(conversations.updatedAt))
          .limit(50)
        const result = rows.map(r => ({
          id: r.id,
          page: r.page,
          title: r.title,
          messageCount: Array.isArray(r.messageCount) ? r.messageCount.length : 0,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }))
        return res.json(result)
      }

      // Create conversation
      if ((path === "/conversations" || path === "/conversations/") && method === "POST") {
        const { page, title, messages } = req.body || {}
        if (!page || !title?.trim()) {
          return res.status(400).json({ error: "Page and title are required" })
        }
        const [row] = await db.insert(conversations).values({
          page,
          title: title.trim(),
          messages: messages || [],
          userId: session?.userId || null,
        }).returning()
        return res.status(201).json(row)
      }

      // Get single conversation
      // Every single-conversation operation is scoped to the owner — without the
      // userId predicate any authenticated user could read or delete another
      // user's full AI chat history by guessing a UUID.
      const idMatch = path.match(/^\/conversations\/([^/]+)$/)
      // Mirrors the list query's ownership rule: your own rows, plus legacy rows
      // that predate user attribution (userId IS NULL).
      const ownsConversation = (id: string) => {
        const uid = session?.userId
        return uid
          ? and(eq(conversations.id, id), or(eq(conversations.userId, uid), isNull(conversations.userId)))
          : and(eq(conversations.id, id), isNull(conversations.userId))
      }

      if (idMatch && method === "GET") {
        const [row] = await db.select().from(conversations).where(ownsConversation(idMatch[1]))
        if (!row) return res.status(404).json({ error: "Conversation not found" })
        return res.json(row)
      }

      // Update conversation
      if (idMatch && method === "PATCH") {
        const { title, messages } = req.body || {}
        const updates: Record<string, unknown> = { updatedAt: new Date() }
        if (title !== undefined) updates.title = title.trim()
        if (messages !== undefined) updates.messages = messages
        const [row] = await db
          .update(conversations)
          .set(updates)
          .where(ownsConversation(idMatch[1]))
          .returning()
        if (!row) return res.status(404).json({ error: "Conversation not found" })
        return res.json(row)
      }

      // Delete conversation
      if (idMatch && method === "DELETE") {
        const deleted = await db.delete(conversations).where(ownsConversation(idMatch[1])).returning()
        if (!deleted.length) return res.status(404).json({ error: "Conversation not found" })
        return res.json({ success: true })
      }

      // Generate AI title for a conversation
      const titleMatch = path.match(/^\/conversations\/([^/]+)\/generate-title$/)
      if (titleMatch && method === "POST") {
        if (!openai) return res.status(503).json({ error: "AI service not configured" })
        const { messages } = req.body || {}
        if (!Array.isArray(messages) || messages.length === 0) {
          return res.status(400).json({ error: "messages required" })
        }
        const firstUser = (messages.find((m: { role: string; content: string }) => m.role === "user")?.content ?? "").slice(0, 200)
        const firstAI = (messages.find((m: { role: string; content: string }) => m.role === "assistant")?.content ?? "").slice(0, 200)
        try {
          const completion = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            max_completion_tokens: 20,
            messages: [
              { role: "system", content: "Generate a concise 4-6 word title for this conversation. Return ONLY the title, no quotes, no punctuation at the end." },
              { role: "user", content: `User asked: ${firstUser}\nAI responded about: ${firstAI}` },
            ],
          })
          const title = completion.choices[0]?.message.content?.trim() || firstUser.slice(0, 60)
          const [updated] = await db
            .update(conversations)
            .set({ title, updatedAt: new Date() })
            .where(eq(conversations.id, titleMatch[1]))
            .returning({ id: conversations.id, title: conversations.title })
          if (!updated) return res.status(404).json({ error: "Conversation not found" })
          return res.json({ title: updated.title })
        } catch {
          return res.status(500).json({ error: "Failed to generate title" })
        }
      }
    }

    // Feedback route
    if (path === "/feedback" && method === "POST") {
      const { messageId, score, page, query } = req.body || {}
      if (!messageId || (score !== "up" && score !== "down")) {
        return res.status(400).json({ error: "messageId and score (up/down) required" })
      }
      console.log(`[Feedback] ${score === "up" ? "👍" : "👎"} messageId=${messageId} page=${page || "unknown"} query="${(query || "").slice(0, 80)}"`)
      return res.json({ success: true })
    }

    // ─── Studio Inline Edit (streaming) ───
    if (path === "/studio/inline-edit" && method === "POST") {
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured" })}\n\n`)
        return res.end()
      }

      const { selectedText, action, customInstruction, documentContext } = req.body || {}
      if (!selectedText || typeof selectedText !== "string" || selectedText.trim().length < 1) {
        return res.status(400).json({ error: "Selected text is required" })
      }
      if (!action || typeof action !== "string") {
        return res.status(400).json({ error: "Action is required" })
      }

      const INLINE_EDIT_PROMPTS: Record<string, string> = {
        rewrite: "Rewrite the following text to say the same thing in a different way. Keep the same meaning and tone but use different wording and sentence structure.",
        shorten: "Make the following text more concise while preserving all key information. Remove unnecessary words and tighten the prose.",
        expand: "Expand the following text with more detail, examples, or supporting points. Maintain the same tone and style.",
        grammar: "Fix any grammar, spelling, punctuation, or style issues in the following text. Only correct errors — do not change meaning or tone.",
        "tone-formal": "Rewrite the following text in a more formal, professional tone. Maintain the same meaning.",
        "tone-casual": "Rewrite the following text in a more conversational, approachable tone. Maintain the same meaning.",
        "tone-confident": "Rewrite the following text to sound more confident and authoritative. Remove hedging language and weak phrasing.",
      }

      const instruction = action === "custom" && customInstruction
        ? customInstruction
        : INLINE_EDIT_PROMPTS[action] || INLINE_EDIT_PROMPTS.rewrite

      let systemPrompt = `You are an expert editor for Stamats, a marketing agency specializing in higher education and healthcare. You make precise, targeted edits to selected text within documents.

RULES:
- Output ONLY the edited text — no explanations, no preamble, no quotes around it.
- Do not add markdown formatting unless the original text used it.
- Maintain consistent style with the surrounding document.
- Keep the same approximate length unless the action requires changing it (shorten/expand).`

      if (documentContext) {
        systemPrompt += `\n\nSurrounding document context (for style/tone reference):\n${String(documentContext).slice(0, 2000)}`
      }

      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      res.write(`event: metadata\ndata: ${JSON.stringify({ action })}\n\n`)

      try {
        const stream = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `${instruction}\n\nText to edit:\n${selectedText.trim()}` },
          ],
          max_completion_tokens: 1500,
          stream: true,
        })

        let fullResponse = ""
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            fullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        res.write(`event: done\ndata: ${JSON.stringify({ result: fullResponse.trim() })}\n\n`)
        return res.end()
      } catch (error: any) {
        console.error("Inline edit stream error:", error)
        res.write(`event: error\ndata: ${JSON.stringify({ error: error?.message || "Streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // ─── Studio Autocomplete (streaming AI text completion) ───
    if (path === "/studio/autocomplete" && method === "POST") {
      if (!openai) {
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured" })}\n\n`)
        return res.end()
      }

      const { textBefore, textAfter } = req.body || {}
      if (!textBefore || typeof textBefore !== "string" || textBefore.trim().length < 10) {
        return res.status(400).json({ error: "At least 10 characters of context required" })
      }

      const systemPrompt = `You are an expert writing assistant for Stamats, a marketing agency specializing in higher education and healthcare.

You are completing text inline as the user types. Generate a natural continuation of the text — typically 1-2 sentences.

RULES:
- Output ONLY the completion text. No quotes, no explanation.
- Match the style, tone, and voice of the existing text exactly.
- Be concise — aim for 15-40 words unless the context demands more.
- If the text ends mid-sentence, complete that sentence first.
- Do not repeat words from the end of the existing text.
- Output plain text, no markdown.`

      const userPrompt = textAfter
        ? `Continue writing from where the cursor is.\n\nText before cursor:\n${textBefore.trim().slice(-1500)}\n\nText after cursor:\n${String(textAfter).slice(0, 500)}`
        : `Continue writing from where the cursor is.\n\nText before cursor:\n${textBefore.trim().slice(-1500)}`

      res.setHeader("Content-Type", "text/event-stream")
      res.setHeader("Cache-Control", "no-cache")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")

      res.write(`event: metadata\ndata: ${JSON.stringify({ type: "autocomplete" })}\n\n`)

      try {
        const stream = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          max_completion_tokens: 120,
          stream: true,
        })

        let fullResponse = ""
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content
          if (token) {
            fullResponse += token
            res.write(`data: ${JSON.stringify({ token })}\n\n`)
          }
        }

        res.write(`event: done\ndata: ${JSON.stringify({ result: fullResponse.trim() })}\n\n`)
        return res.end()
      } catch (error: any) {
        console.error("Autocomplete stream error:", error)
        res.write(`event: error\ndata: ${JSON.stringify({ error: error?.message || "Streaming failed" })}\n\n`)
        return res.end()
      }
    }

    // ─── RFP Routes ───
    if (path.startsWith("/rfp")) {
      // POST /rfp/extract — upload & extract document text
      if ((path === "/rfp/extract" || path === "/rfp/extract/") && method === "POST") {
        try {
          const { buffer, mimetype, filename } = await parseMultipartForm(req)
          if (buffer.length > 50 * 1024 * 1024) {
            return res.status(413).json({ error: "File too large (max 50MB)" })
          }
          const result = await extractDocumentText(buffer, mimetype, filename)
          return res.json(result)
        } catch (err: any) {
          console.error("RFP extraction failed:", err?.message)
          return res.status(500).json({ error: err?.message || "Failed to extract document text" })
        }
      }

      // GET /rfp/status
      if ((path === "/rfp/status" || path === "/rfp/status/") && method === "GET") {
        return res.json({ available: true, supportedFormats: ["pdf", "docx", "doc", "txt"], maxFileSize: "50MB" })
      }

      if (!db) return res.status(503).json({ error: "Database unavailable" })

      // POST /rfp/scan — AI scan a document for flags
      if ((path === "/rfp/scan" || path === "/rfp/scan/") && method === "POST") {
        if (!openai) return res.status(503).json({ error: "OpenAI not configured" })
        const { documentId, documentText, documentType, criteria, originalFilename, mimeType: mt, fileSize: fs, pageCount, name } = req.body || {}
        if (!documentText) return res.status(400).json({ error: "Missing documentText" })

        const today = new Date().toISOString().split("T")[0]
        const customCriteria = (criteria || []) as Array<{ id: string; label: string; description?: string }>
        const customCriteriaBlock = customCriteria.length > 0
          ? customCriteria.map((c: any, i: number) => `${i + 1}. ${c.label}${c.description ? `: ${c.description}` : ""}`).join("\n")
          : "None specified."

        const completion = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            {
              role: "system",
              content: `You are a document analyst for Stamats, a marketing agency specializing in higher education and healthcare.

The user has uploaded a ${documentType || "RFP"}. Analyze it against the criteria below and produce a list of flags.

DEFAULT CRITERIA (always check these):
1. Dollar amounts above $500,000 — flag any budget figures, contract values, or cost estimates exceeding $500K. Include the exact amount found.
2. Insurance liability — flag any insurance requirements (general liability, professional liability, E&O, cyber liability) and note the required amounts so Stamats can verify coverage.
3. Deadlines — flag all deadline dates, submission dates, and required timelines. Today is ${today}. Calculate and include how many days remain for any deadline.

CUSTOM CRITERIA:
${customCriteriaBlock}

For each flag, provide:
- id: "flag-1", "flag-2", etc.
- severity: "high" (action needed urgently or critical issue), "medium" (should review), "low" (informational)
- category: descriptive category (e.g., "budget", "insurance", "deadline", "compliance", or a custom one matching the criterion)
- title: brief summary (under 80 chars)
- excerpt: the exact text from the document that triggered this flag (verbatim quote, max 250 chars)
- criterionId: if triggered by a custom criterion, include the criterion's id. Omit for default criteria.

Return JSON: { "flags": [...], "summary": "1-3 sentence overall assessment of the document" }
If nothing matches any criteria, return: { "flags": [], "summary": "No flags found." }
Return ONLY valid JSON, no markdown fencing.`,
            },
            { role: "user", content: (documentText as string).slice(0, 12000) },
          ],
          max_completion_tokens: 4000,
          response_format: { type: "json_object" },
        })

        const raw = completion.choices[0]?.message?.content || "{}"
        const parsed = JSON.parse(raw) as { flags: any[]; summary: string }
        const flags = (parsed.flags || []).map((f: any) => ({ ...f, dismissed: false }))
        const summary = parsed.summary || "Scan complete."
        const scannedAt = new Date().toISOString()

        let savedDocId = documentId
        if (documentId) {
          // Re-scan: update existing document
          await db.update(savedDocuments).set({
            scanResults: flags,
            scanCriteria: customCriteria,
            scanSummary: summary,
            scannedAt: new Date(),
            updatedAt: new Date(),
          }).where(eq(savedDocuments.id, documentId))
        } else {
          // New upload: save document + scan results
          const docName = name || (originalFilename || "Untitled").replace(/\.[^/.]+$/, "")
          const [doc] = await db.insert(savedDocuments).values({
            name: docName,
            type: (documentType as "RFP" | "Proposal") ?? "RFP",
            originalFilename: originalFilename || "uploaded-document",
            mimeType: mt,
            fileSize: fs,
            pageCount,
            extractedText: documentText,
            userId: session?.userId || null,
            uploaderName: session?.userName || null,
            scanResults: flags,
            scanCriteria: customCriteria,
            scanSummary: summary,
            scannedAt: new Date(),
          }).returning()
          savedDocId = doc.id
        }

        return res.json({ documentId: savedDocId, flags, summary, scannedAt })
      }

      // GET /rfp/scan-criteria — list user's criteria + system defaults
      if ((path === "/rfp/scan-criteria" || path === "/rfp/scan-criteria/") && method === "GET") {
        const userId = session?.userId || ""
        // Seed system defaults if they don't exist
        const systemRows = await db.select().from(scanCriteria).where(eq(scanCriteria.userId, "system"))
        if (systemRows.length === 0) {
          await db.insert(scanCriteria).values([
            { userId: "system", label: "Budget over $500K", description: "Flag dollar amounts exceeding $500,000 including budgets, contract values, and cost estimates", isDefault: true, isActive: true },
            { userId: "system", label: "Insurance liability", description: "Flag insurance requirements and liability amounts — note discrepancies with standard coverage", isDefault: true, isActive: true },
            { userId: "system", label: "Deadlines", description: "Flag all deadline dates, submission dates, and required timelines. Note urgency for deadlines within 30 days", isDefault: true, isActive: true },
          ])
        }
        const allCriteria = await db.select().from(scanCriteria).where(
          or(eq(scanCriteria.userId, userId), eq(scanCriteria.userId, "system"))
        ).orderBy(desc(scanCriteria.isDefault), scanCriteria.createdAt)
        const defaults = allCriteria.filter(c => c.isDefault)
        const custom = allCriteria.filter(c => !c.isDefault)
        return res.json({ criteria: custom, defaults })
      }

      // POST /rfp/scan-criteria — add a custom criterion
      if ((path === "/rfp/scan-criteria" || path === "/rfp/scan-criteria/") && method === "POST") {
        const { label, description } = req.body || {}
        if (!label) return res.status(400).json({ error: "Missing label" })
        const [row] = await db.insert(scanCriteria).values({
          userId: session?.userId || "",
          label,
          description: description || null,
          isDefault: false,
          isActive: true,
        }).returning()
        return res.json(row)
      }

      // DELETE /rfp/scan-criteria/:id
      const criteriaMatch = path.match(/^\/rfp\/scan-criteria\/([^/]+)$/)
      if (criteriaMatch && method === "DELETE") {
        const id = criteriaMatch[1]
        // Only allow deleting own criteria (not system defaults)
        const result = await db.delete(scanCriteria).where(
          and(eq(scanCriteria.id, id), eq(scanCriteria.userId, session?.userId || ""))
        ).returning()
        if (result.length === 0) return res.status(404).json({ error: "Criterion not found or not owned by you" })
        return res.json({ success: true })
      }

      // PATCH /rfp/documents/:id/flags — update flags (dismiss, add notes)
      const flagsMatch = path.match(/^\/rfp\/documents\/([^/]+)\/flags$/)
      if (flagsMatch && method === "PATCH") {
        const docId = flagsMatch[1]
        const { flags } = req.body || {}
        if (!Array.isArray(flags)) return res.status(400).json({ error: "flags must be an array" })
        const [doc] = await db.update(savedDocuments).set({
          scanResults: flags,
          updatedAt: new Date(),
        }).where(eq(savedDocuments.id, docId)).returning()
        if (!doc) return res.status(404).json({ error: "Document not found" })
        return res.json({ success: true })
      }

      // POST /rfp/save-images — save extracted images to photo library
      if ((path === "/rfp/save-images" || path === "/rfp/save-images/") && method === "POST") {
        const { images, topicId, documentName } = req.body || {}
        if (!Array.isArray(images) || images.length === 0) {
          return res.status(400).json({ error: "images array is required" })
        }
        if (!topicId) {
          return res.status(400).json({ error: "topicId is required" })
        }
        if (!supabase) {
          return res.status(503).json({ error: "Storage not configured" })
        }

        const results = []
        const baseName = (documentName || "document").replace(/\.[^.]+$/, "")

        for (const img of images) {
          try {
            const match = img.dataUrl?.match(/^data:(image\/(\w+));base64,(.+)$/)
            if (!match) continue

            const mimeType = match[1]!
            const ext = match[2]!
            const buffer = Buffer.from(match[3]!, "base64")
            const storageKey = crypto.randomBytes(16).toString("hex")
            const storagePath = `${storageKey}.${ext}`
            const originalFilename = `${baseName}-${img.name}.${ext}`

            // Upload to Supabase Storage
            const { error: uploadError } = await supabase.storage
              .from("photo-assets")
              .upload(storagePath, buffer, { contentType: mimeType, upsert: true })

            if (uploadError) {
              console.warn(`Supabase upload failed for ${storageKey}: ${uploadError.message}`)
              continue
            }

            // Create DB record
            const [photo] = await db.insert(photoAssets).values({
              originalFilename,
              topicId,
              displayTitle: `${baseName} - ${img.name}`,
              status: "Draft",
              tags: [],
              mimeType,
              fileSize: buffer.length,
              storageKey,
            }).returning()

            if (photo) results.push(photo)
          } catch (err: any) {
            console.warn(`Failed to save image ${img.name}:`, err?.message)
          }
        }

        return res.json({ success: true, saved: results.length, photos: results })
      }

      // POST /rfp/documents — save a document
      if ((path === "/rfp/documents" || path === "/rfp/documents/") && method === "POST") {
        const { name, type, originalFilename, mimeType: mt, fileSize: fs, pageCount, extractedText, notes, tags } = req.body || {}
        if (!name || !extractedText || !originalFilename) {
          return res.status(400).json({ error: "Missing required fields: name, extractedText, originalFilename" })
        }
        const [doc] = await db.insert(savedDocuments).values({
          name, type: type ?? "RFP", originalFilename, mimeType: mt, fileSize: fs, pageCount, extractedText, notes, tags: tags ?? [],
          userId: session?.userId || null, uploaderName: session?.userName || null,
        }).returning()
        return res.status(201).json(doc)
      }

      // GET /rfp/documents — list documents
      if ((path === "/rfp/documents" || path === "/rfp/documents/") && method === "GET") {
        const { type: docType, search, limit, offset } = req.query as Record<string, string>
        const conditions: any[] = []
        if (docType) conditions.push(eq(savedDocuments.type, docType as "RFP" | "Proposal" | "Other"))
        if (search) conditions.push(or(ilike(savedDocuments.name, `%${search}%`), ilike(savedDocuments.originalFilename, `%${search}%`)))
        const where = conditions.length > 0 ? (conditions.length === 1 ? conditions[0] : and(...conditions)) : undefined
        const documents = await db.select().from(savedDocuments).where(where).orderBy(desc(savedDocuments.createdAt)).limit(parseInt(limit || "50")).offset(parseInt(offset || "0"))
        const [countResult] = await db.select({ count: sql<number>`count(*)::int` }).from(savedDocuments).where(where)
        return res.json({ documents, total: countResult?.count ?? 0 })
      }

      // GET/PATCH/DELETE /rfp/documents/:id
      const rfpDocMatch = path.match(/^\/rfp\/documents\/([^/]+)$/)
      if (rfpDocMatch) {
        const docId = rfpDocMatch[1]
        if (method === "GET") {
          const [doc] = await db.select().from(savedDocuments).where(eq(savedDocuments.id, docId))
          if (!doc) return res.status(404).json({ error: "Document not found" })
          return res.json(doc)
        }
        if (method === "PATCH") {
          const { name, type, notes, tags } = req.body || {}
          const updates: Record<string, unknown> = { updatedAt: new Date() }
          if (name !== undefined) updates.name = name
          if (type !== undefined) updates.type = type
          if (notes !== undefined) updates.notes = notes
          if (tags !== undefined) updates.tags = tags
          const [doc] = await db.update(savedDocuments).set(updates).where(eq(savedDocuments.id, docId)).returning()
          if (!doc) return res.status(404).json({ error: "Document not found" })
          return res.json(doc)
        }
        if (method === "DELETE") {
          const result = await db.delete(savedDocuments).where(eq(savedDocuments.id, docId)).returning()
          if (result.length === 0) return res.status(404).json({ error: "Document not found" })
          return res.json({ success: true })
        }
      }
    }

    // ─── Studio Routes (extract, chat, CRUD) ───
    if (path.startsWith("/studio") && path !== "/studio/inline-edit" && path !== "/studio/autocomplete") {
      const userId = session?.userId

      // POST /studio/extract-document — file upload + text extraction
      if ((path === "/studio/extract-document" || path === "/studio/extract-document/") && method === "POST") {
        try {
          const { buffer, mimetype, filename } = await parseMultipartForm(req)
          if (buffer.length > 50 * 1024 * 1024) {
            return res.status(413).json({ error: "File too large (max 50MB)" })
          }
          const result = await extractDocumentText(buffer, mimetype, filename)
          const { isRFP } = detectRFPSignals(result.text)
          return res.json({ ...result, isRFP })
        } catch (err: any) {
          console.error("Studio document extraction failed:", err?.message)
          return res.status(500).json({ error: err?.message || "Failed to extract document text" })
        }
      }

      // Studio chat/stream — full AI document chat
      if ((path === "/studio/chat/stream" || path === "/studio/chat/stream/") && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.setHeader("Cache-Control", "no-cache")
          res.setHeader("Connection", "keep-alive")
          res.setHeader("X-Accel-Buffering", "no")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service is not configured" })}\n\n`)
          return res.end()
        }

        const { query: chatQuery, documentContent, reviewMode, conversationHistory, uploadedFileText } = req.body || {}
        if (!chatQuery || typeof chatQuery !== "string" || chatQuery.trim().length < 2) {
          return res.status(400).json({ error: "Query is required (min 2 characters)" })
        }

        const systemPrompt = reviewMode
          ? `You are a senior editor reviewing copy for Stamats, a marketing agency. Analyze the document critically for clarity, accuracy, completeness, tone, structure, and specificity. Be constructive but honest.\n\nAfter your review, include annotations:\nREVIEW_ANNOTATIONS: [{"id":"ann-1","quote":"exact text","comment":"issue","severity":"suggestion","suggestedFix":"fix"}]\n\nFOLLOW_UP_PROMPTS: ["suggestion 1", "suggestion 2", "suggestion 3"]`
          : `You are an AI writing assistant for Stamats, a marketing agency specializing in higher education and healthcare marketing. Help create professional documents: proposals, RFP responses, case studies, executive summaries.\n\n${CHART_PROMPT}\n\nFOLLOW_UP_PROMPTS: ["suggestion 1", "suggestion 2", "suggestion 3"]`

        let fullSystemPrompt = systemPrompt
        if (documentContent) {
          fullSystemPrompt += `\n\nCurrent document content:\n${String(documentContent).slice(0, 6000)}`
        }
        if (uploadedFileText) {
          fullSystemPrompt += `\n\nUploaded file content:\n${String(uploadedFileText).slice(0, 6000)}`
        }

        const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: fullSystemPrompt },
        ]
        if (conversationHistory && Array.isArray(conversationHistory)) {
          const trimmed = truncateHistory(conversationHistory, 8000)
          for (const msg of trimmed) {
            messages.push({ role: msg.role as "user" | "assistant", content: msg.content })
          }
        }
        messages.push({ role: "user", content: chatQuery.trim() })

        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages,
            max_completion_tokens: 4000,
            stream: true,
          })

          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) {
              fullResponse += token
              res.write(`data: ${JSON.stringify({ token })}\n\n`)
            }
          }

          // Parse follow-ups, annotations, charts
          const { cleanResponse: cr1, followUpPrompts: fuPrompts } = parseFollowUpPrompts(fullResponse, ["Continue writing", "Refine this section", "Add supporting data"])
          const { cleanText: finalText, chartData: streamChart } = parseChartData(cr1)

          // Parse review annotations if in review mode
          let annotations: any[] = []
          let cleanForAnnotations = finalText
          if (reviewMode) {
            const annMatch = finalText.match(/REVIEW_ANNOTATIONS:\s*(\[[\s\S]*?\])\s*$/m)
            if (annMatch?.[1]) {
              try {
                annotations = JSON.parse(annMatch[1])
                cleanForAnnotations = finalText.replace(/REVIEW_ANNOTATIONS:\s*\[[\s\S]*?\]\s*$/m, "").trim()
              } catch { /* ignore */ }
            }
          }

          // Parse SVG data
          let svgData = null
          const svgMatch = cleanForAnnotations.match(/SVG_DATA:\s*(<svg[\s\S]*?<\/svg>)/m)
          if (svgMatch?.[1]) {
            const titleMatch = svgMatch[1].match(/<!--\s*title:\s*(.*?)\s*-->/)
            svgData = { svg: svgMatch[1], title: titleMatch?.[1] || "Diagram" }
            cleanForAnnotations = cleanForAnnotations.replace(/SVG_DATA:\s*<svg[\s\S]*?<\/svg>/m, "").trim()
          }

          const donePayload: any = {
            cleanResponse: cleanForAnnotations,
            followUpPrompts: fuPrompts,
          }
          if (streamChart) donePayload.chartData = streamChart
          if (annotations.length > 0) donePayload.annotations = annotations
          if (svgData) donePayload.svgData = svgData

          res.write(`event: done\ndata: ${JSON.stringify(donePayload)}\n\n`)
          return res.end()
        } catch (streamErr: any) {
          console.error("Studio chat stream error:", streamErr?.message)
          res.write(`event: error\ndata: ${JSON.stringify({ error: streamErr?.message || "Streaming failed" })}\n\n`)
          return res.end()
        }
      }

      // POST /studio/chat/query (non-streaming fallback)
      if ((path === "/studio/chat/query" || path === "/studio/chat/query/") && method === "POST") {
        if (!openai) return res.status(503).json({ error: "AI service not configured" })
        const { query: chatQuery, documentContent, reviewMode, uploadedFileText } = req.body || {}
        if (!chatQuery || typeof chatQuery !== "string") return res.status(400).json({ error: "Query is required" })

        let sysPrompt = reviewMode
          ? "You are a senior editor reviewing copy for Stamats. Be constructive but honest."
          : "You are an AI writing assistant for Stamats."
        if (documentContent) sysPrompt += `\n\nDocument:\n${String(documentContent).slice(0, 6000)}`
        if (uploadedFileText) sysPrompt += `\n\nUploaded file:\n${String(uploadedFileText).slice(0, 6000)}`

        const result = await openai.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: chatQuery.trim() },
          ],
          max_completion_tokens: 4000,
        })
        const response = result.choices[0]?.message?.content || ""
        return res.json({ response, followUpPrompts: [], refused: false })
      }

      // POST /studio/briefing/stream
      if ((path === "/studio/briefing/stream" || path === "/studio/briefing/stream/") && method === "POST") {
        if (!openai) {
          res.setHeader("Content-Type", "text/event-stream")
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI service not configured" })}\n\n`)
          return res.end()
        }
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        try {
          const stream = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              { role: "system", content: "Generate a daily briefing for Stamats, a marketing agency. Include market trends, industry news, and actionable insights." },
              { role: "user", content: "Generate today's briefing." },
            ],
            max_completion_tokens: 2000,
            stream: true,
          })
          let fullResponse = ""
          for await (const chunk of stream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) { fullResponse += token; res.write(`data: ${JSON.stringify({ token })}\n\n`) }
          }
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: fullResponse.trim() })}\n\n`)
          return res.end()
        } catch (err: any) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "Briefing failed" })}\n\n`)
          return res.end()
        }
      }

      // POST /studio/checklist/generate
      if ((path === "/studio/checklist/generate" || path === "/studio/checklist/generate/") && method === "POST") {
        if (!openai) return res.status(503).json({ error: "AI service not configured" })
        const { rfpText } = req.body || {}
        if (!rfpText || typeof rfpText !== "string" || rfpText.trim().length < 50) {
          return res.status(400).json({ error: "RFP text is required (min 50 characters)" })
        }
        try {
          const result = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              { role: "system", content: "Extract a structured checklist of requirements from this RFP. Return JSON: {\"items\":[{\"id\":\"1\",\"category\":\"string\",\"requirement\":\"string\",\"priority\":\"high|medium|low\"}]}" },
              { role: "user", content: rfpText.slice(0, 10000) },
            ],
            max_completion_tokens: 3000,
            response_format: { type: "json_object" },
          })
          const raw = result.choices[0]?.message?.content || "{}"
          return res.json(JSON.parse(raw))
        } catch (err: any) {
          return res.status(500).json({ error: err?.message || "Failed to generate checklist" })
        }
      }

      // POST /studio/checklist/check
      if ((path === "/studio/checklist/check" || path === "/studio/checklist/check/") && method === "POST") {
        if (!openai) return res.status(503).json({ error: "AI service not configured" })
        const { documentContent, checklistItems } = req.body || {}
        if (!documentContent || !checklistItems || !Array.isArray(checklistItems)) {
          return res.status(400).json({ error: "documentContent and checklistItems are required" })
        }
        try {
          const result = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              { role: "system", content: "Check if the document addresses each requirement. Return JSON: {\"results\":[{\"id\":\"string\",\"status\":\"met|partial|missing\",\"evidence\":\"string\"}]}" },
              { role: "user", content: `Document:\n${String(documentContent).slice(0, 8000)}\n\nChecklist:\n${JSON.stringify(checklistItems)}` },
            ],
            max_completion_tokens: 3000,
            response_format: { type: "json_object" },
          })
          const raw = result.choices[0]?.message?.content || "{}"
          return res.json(JSON.parse(raw))
        } catch (err: any) {
          return res.status(500).json({ error: err?.message || "Failed to check compliance" })
        }
      }

      // ─── Studio Document CRUD (requires DB + auth) ───
      if (!db) return res.status(503).json({ error: "Database unavailable" })
      if (!userId) return res.status(401).json({ error: "Not authenticated" })

      // GET /studio/documents
      if ((path === "/studio/documents" || path === "/studio/documents/") && method === "GET") {
        const { mode, search, sourceType } = req.query as Record<string, string>
        const conditions: any[] = [
          or(eq(studioDocuments.userId, userId), sql`${studioDocuments.sharedWith}::jsonb @> ${JSON.stringify([{ userId }])}::jsonb`),
        ]
        if (mode) conditions.push(eq(studioDocuments.mode, mode as any))
        if (sourceType) conditions.push(eq(studioDocuments.sourceType, sourceType as any))
        if (search) conditions.push(ilike(studioDocuments.title, `%${search}%`))
        if (!mode) conditions.push(sql`${studioDocuments.mode} != 'archived'`)
        const rows = await db.select().from(studioDocuments).where(and(...conditions)).orderBy(desc(studioDocuments.updatedAt)).limit(50)
        return res.json(rows)
      }

      // POST /studio/documents
      if ((path === "/studio/documents" || path === "/studio/documents/") && method === "POST") {
        const { title, content, formatSettings, sourceType, tags, metadata } = req.body || {}
        const [row] = await db.insert(studioDocuments).values({
          title: title || "Untitled",
          content: content || "",
          formatSettings: formatSettings || {},
          sourceType: sourceType || "manual",
          tags: tags || [],
          metadata: metadata || {},
          userId,
        }).returning()
        return res.json(row)
      }

      // Studio document by ID routes
      const studioDocMatch = path.match(/^\/studio\/documents\/([^/]+?)(?:\/(.+))?$/)
      if (studioDocMatch) {
        const docId = studioDocMatch[1]
        const subPath = studioDocMatch[2] // e.g. "versions" or "share"

        // GET /studio/documents/:id/versions
        if (subPath === "versions" && method === "GET") {
          const rows = await db.select().from(studioDocumentVersions).where(eq(studioDocumentVersions.documentId, docId)).orderBy(desc(studioDocumentVersions.version)).limit(50)
          return res.json(rows)
        }

        // PATCH /studio/documents/:id/share
        if (subPath === "share" && method === "PATCH") {
          const existing = await db.select().from(studioDocuments).where(eq(studioDocuments.id, docId)).limit(1)
          if (existing.length === 0) return res.status(404).json({ error: "Document not found" })
          if (existing[0]!.userId !== userId) return res.status(403).json({ error: "Only the owner can share" })
          const { sharedWith } = req.body || {}
          const [row] = await db.update(studioDocuments).set({ sharedWith: sharedWith || [], updatedAt: new Date() }).where(eq(studioDocuments.id, docId)).returning()
          return res.json(row)
        }

        // No sub-path — direct document operations
        if (!subPath) {
          // GET /studio/documents/:id
          if (method === "GET") {
            const rows = await db.select().from(studioDocuments).where(eq(studioDocuments.id, docId)).limit(1)
            if (rows.length === 0) return res.status(404).json({ error: "Document not found" })
            const doc = rows[0]!
            const isOwner = doc.userId === userId
            const isShared = (doc.sharedWith as Array<{ userId: string }>)?.some((s) => s.userId === userId)
            if (!isOwner && !isShared) return res.status(403).json({ error: "Access denied" })
            return res.json(doc)
          }

          // PATCH /studio/documents/:id
          if (method === "PATCH") {
            const existing = await db.select().from(studioDocuments).where(eq(studioDocuments.id, docId)).limit(1)
            if (existing.length === 0) return res.status(404).json({ error: "Document not found" })
            const doc = existing[0]!
            const isOwner = doc.userId === userId
            const hasEdit = (doc.sharedWith as Array<{ userId: string; permission: string }>)?.some((s) => s.userId === userId && s.permission === "edit")
            if (!isOwner && !hasEdit) return res.status(403).json({ error: "Access denied" })

            const { title, content, formatSettings, mode, tags, sharedWith, exportHistory, metadata } = req.body || {}
            const updates: Record<string, unknown> = { updatedAt: new Date() }
            if (title !== undefined) updates.title = title
            if (content !== undefined) updates.content = content
            if (formatSettings !== undefined) updates.formatSettings = formatSettings
            if (mode !== undefined) updates.mode = mode
            if (tags !== undefined) updates.tags = tags
            if (sharedWith !== undefined) updates.sharedWith = sharedWith
            if (exportHistory !== undefined) updates.exportHistory = exportHistory
            if (metadata !== undefined) updates.metadata = metadata

            if (content !== undefined && content !== doc.content) {
              updates.version = doc.version + 1
              await db.insert(studioDocumentVersions).values({
                documentId: doc.id, version: doc.version, title: doc.title, content: doc.content, formatSettings: doc.formatSettings, createdBy: userId,
              })
            }

            const [row] = await db.update(studioDocuments).set(updates).where(eq(studioDocuments.id, docId)).returning()
            return res.json(row)
          }

          // DELETE /studio/documents/:id
          if (method === "DELETE") {
            const existing = await db.select().from(studioDocuments).where(eq(studioDocuments.id, docId)).limit(1)
            if (existing.length === 0) return res.status(404).json({ error: "Document not found" })
            if (existing[0]!.userId !== userId) return res.status(403).json({ error: "Only the owner can delete" })
            await db.update(studioDocuments).set({ mode: "archived", updatedAt: new Date() }).where(eq(studioDocuments.id, docId))
            return res.json({ success: true })
          }
        }
      }

      // ─── Studio Templates ───
      if ((path === "/studio/templates" || path === "/studio/templates/") && method === "GET") {
        const { category } = req.query as Record<string, string>
        const conditions: any[] = [
          or(eq(studioTemplates.isSystem, true), eq(studioTemplates.userId, userId)),
        ]
        if (category) conditions.push(eq(studioTemplates.category, category as any))
        const rows = await db.select().from(studioTemplates).where(and(...conditions)).orderBy(desc(studioTemplates.updatedAt))
        return res.json(rows)
      }

      if ((path === "/studio/templates" || path === "/studio/templates/") && method === "POST") {
        const { name, description, content, formatSettings, category } = req.body || {}
        if (!name || !content) return res.status(400).json({ error: "Name and content are required" })
        const [row] = await db.insert(studioTemplates).values({
          name, description: description || null, content, formatSettings: formatSettings || {}, category: category || "custom", userId,
        }).returning()
        return res.json(row)
      }

      const templateMatch = path.match(/^\/studio\/templates\/([^/]+)$/)
      if (templateMatch && method === "DELETE") {
        const tid = templateMatch[1]
        const existing = await db.select().from(studioTemplates).where(eq(studioTemplates.id, tid)).limit(1)
        if (existing.length === 0) return res.status(404).json({ error: "Template not found" })
        if (existing[0]!.isSystem) return res.status(403).json({ error: "Cannot delete system templates" })
        if (existing[0]!.userId !== userId) return res.status(403).json({ error: "Access denied" })
        await db.delete(studioTemplates).where(eq(studioTemplates.id, tid))
        return res.json({ success: true })
      }

      // ─── Studio Assets ───
      if ((path === "/studio/assets" || path === "/studio/assets/") && method === "GET") {
        const { type: assetType, search } = req.query as Record<string, string>
        const conditions: any[] = [eq(studioAssets.userId, userId)]
        if (assetType) conditions.push(eq(studioAssets.type, assetType as any))
        if (search) conditions.push(ilike(studioAssets.name, `%${search}%`))
        const rows = await db.select().from(studioAssets).where(and(...conditions)).orderBy(desc(studioAssets.createdAt)).limit(100)
        return res.json(rows)
      }

      if ((path === "/studio/assets" || path === "/studio/assets/") && method === "POST") {
        const { name, type: assetType, data, thumbnail, mimeType: aMime, fileSize: aSize, tags, metadata } = req.body || {}
        if (!name || !assetType || !data) return res.status(400).json({ error: "Name, type, and data are required" })
        const [row] = await db.insert(studioAssets).values({
          userId, name, type: assetType, data, thumbnail: thumbnail || null, mimeType: aMime || null, fileSize: aSize || null, tags: tags || [], metadata: metadata || {},
        }).returning()
        return res.json(row)
      }

      const assetMatch = path.match(/^\/studio\/assets\/([^/]+)$/)
      if (assetMatch) {
        const aid = assetMatch[1]
        if (method === "GET") {
          const [row] = await db.select().from(studioAssets).where(eq(studioAssets.id, aid)).limit(1)
          if (!row) return res.status(404).json({ error: "Asset not found" })
          return res.json(row)
        }
        if (method === "PATCH") {
          const existing = await db.select().from(studioAssets).where(eq(studioAssets.id, aid)).limit(1)
          if (existing.length === 0) return res.status(404).json({ error: "Asset not found" })
          if (existing[0]!.userId !== userId) return res.status(403).json({ error: "Access denied" })
          const { name, tags, metadata } = req.body || {}
          const updates: Record<string, unknown> = { updatedAt: new Date() }
          if (name !== undefined) updates.name = name
          if (tags !== undefined) updates.tags = tags
          if (metadata !== undefined) updates.metadata = metadata
          const [row] = await db.update(studioAssets).set(updates).where(eq(studioAssets.id, aid)).returning()
          return res.json(row)
        }
        if (method === "DELETE") {
          const existing = await db.select().from(studioAssets).where(eq(studioAssets.id, aid)).limit(1)
          if (existing.length === 0) return res.status(404).json({ error: "Asset not found" })
          if (existing[0]!.userId !== userId) return res.status(403).json({ error: "Access denied" })
          await db.delete(studioAssets).where(eq(studioAssets.id, aid))
          return res.json({ success: true })
        }
      }
    }

    // ═══════════════════════════════════════════════════════════════════
    // MEETING INTAKE ENDPOINTS
    // ═══════════════════════════════════════════════════════════════════

    const MEETING_ANALYSIS_PROMPT = `You are a meeting notes analyst for Stamats, a higher-education and healthcare marketing agency. Analyze the provided meeting transcript and return a structured JSON response.

Context: Stamats helps colleges, universities, and healthcare organizations with enrollment marketing, brand strategy, digital marketing, and communications. When analyzing meetings, pay special attention to:
- Client enrollment challenges, goals, and timelines
- Marketing budget and resource constraints
- Competitive landscape mentions
- Brand positioning discussions
- Digital/web project requirements
- RFP or proposal opportunities

Return valid JSON only with this exact structure:
{
  "summary": "2-3 sentence overview of what was discussed and key outcomes",
  "keyPoints": ["up to 8 key discussion topics or important statements"],
  "actionItems": [{"text": "specific action to take", "assignee": "person responsible if mentioned", "dueDate": "date if mentioned"}],
  "decisions": ["any decisions that were made or agreed upon"],
  "painPoints": ["client challenges, frustrations, or problems mentioned"],
  "opportunities": ["ways Stamats can help, upsell opportunities, or strategic leverage points"],
  "attendees": ["names of people who spoke or were mentioned as present"],
  "pullQuotes": [{"quote": "exact or near-exact words from the client", "speaker": "name of the person who said it", "title": "their job title if mentioned", "context": "brief note on what prompted the quote"}]
}

If a field has no relevant data, return an empty array []. Always extract attendees from speaker labels or introductions. Be thorough with action items.

For pullQuotes: Look for compelling statements from CLIENT-SIDE participants (not Stamats staff) that could serve as testimonials. Great pull quotes include:
- Praise for Stamats work, results, or team
- Statements about positive outcomes or ROI
- Expressions of trust, satisfaction, or enthusiasm about the partnership
- Memorable phrases about challenges overcome or goals achieved
Only include quotes where the client is clearly saying something positive or noteworthy about the work. Use their exact words when possible — do not paraphrase. If no strong pull quotes exist, return an empty array.`

    // Fire-and-forget meeting processing helper
    async function processMeetingVercel(docId: string, audioStorageKey?: string, transcriptText?: string) {
      try {
        let transcript = transcriptText || ""

        // Transcribe audio if needed
        if (audioStorageKey && !transcript && openai && supabase) {
          await queryClient!`UPDATE client_documents SET processing_status = 'transcribing', updated_at = NOW() WHERE id = ${docId}`
          const { data, error: dlErr } = await supabase.storage.from("client-documents").download(audioStorageKey)
          if (dlErr || !data) throw new Error(`Download failed: ${dlErr?.message}`)
          const audioBuffer = Buffer.from(await data.arrayBuffer())
          const ext = audioStorageKey.split(".").pop() || "webm"
          const mimeMap: Record<string, string> = { webm: "audio/webm", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", mp4: "audio/mp4", ogg: "audio/ogg" }
          const file = new File([audioBuffer], `recording.${ext}`, { type: mimeMap[ext] || "audio/webm" })
          const transcription = await openai.audio.transcriptions.create({ model: "whisper-1", file, response_format: "text" })
          transcript = transcription as unknown as string
          await queryClient!`UPDATE client_documents SET extracted_text = ${transcript}, updated_at = NOW() WHERE id = ${docId}`
        }

        if (!transcript?.trim()) {
          await queryClient!`UPDATE client_documents SET processing_status = 'error', processing_error = 'No transcript text available', updated_at = NOW() WHERE id = ${docId}`
          return
        }

        // Analyze transcript
        await queryClient!`UPDATE client_documents SET processing_status = 'analyzing', updated_at = NOW() WHERE id = ${docId}`

        const completion = await openai!.chat.completions.create({
          model: "gpt-5.6-luna",
          messages: [
            { role: "system", content: MEETING_ANALYSIS_PROMPT },
            { role: "user", content: transcript.slice(0, 50000) },
          ],
          response_format: { type: "json_object" },
          max_completion_tokens: 6000,
        })

        const raw = completion.choices[0]?.message?.content || "{}"
        const parsed = JSON.parse(raw)
        const mSummary = typeof parsed.summary === "string" ? parsed.summary : null
        const mKeyPoints = Array.isArray(parsed.keyPoints) ? JSON.stringify(parsed.keyPoints) : null
        const mActionItems = Array.isArray(parsed.actionItems) ? JSON.stringify(parsed.actionItems) : null
        const mDecisions = Array.isArray(parsed.decisions) ? JSON.stringify(parsed.decisions) : null
        const mPainPoints = Array.isArray(parsed.painPoints) ? JSON.stringify(parsed.painPoints) : null
        const mOpportunities = Array.isArray(parsed.opportunities) ? JSON.stringify(parsed.opportunities) : null
        const mAttendees = Array.isArray(parsed.attendees) ? JSON.stringify(parsed.attendees) : null
        const mPullQuotes = Array.isArray(parsed.pullQuotes) ? JSON.stringify(parsed.pullQuotes) : null

        await queryClient!`
          UPDATE client_documents SET
            summary = ${mSummary},
            key_points = ${mKeyPoints}::jsonb,
            meeting_action_items = ${mActionItems}::jsonb,
            meeting_decisions = ${mDecisions}::jsonb,
            meeting_pain_points = ${mPainPoints}::jsonb,
            meeting_opportunities = ${mOpportunities}::jsonb,
            meeting_pull_quotes = ${mPullQuotes}::jsonb,
            meeting_attendees = ${mAttendees}::jsonb,
            processing_status = 'complete',
            processing_error = NULL,
            updated_at = NOW()
          WHERE id = ${docId}
        `

      } catch (err: any) {
        console.error("Meeting processing failed:", err)
        try {
          await queryClient!`UPDATE client_documents SET processing_status = 'error', processing_error = ${err.message || "Processing failed"}, updated_at = NOW() WHERE id = ${docId}`
        } catch { /* ignore */ }
      }
    }

    // POST /meetings/process-audio
    if (path === "/meetings/process-audio" && method === "POST") {
      try {
        const { buffer, mimetype, filename, fields } = await parseMultipartFormFull(req)
        const clientName = (fields.clientName || "").trim().toLowerCase()
        if (!clientName) return res.status(400).json({ error: "Client name is required" })

        const title = (fields.title || "").trim() || `Meeting Recording ${new Date().toLocaleDateString()}`
        const meetingDate = fields.meetingDate ? new Date(fields.meetingDate).toISOString() : new Date().toISOString()
        const durationSecs = fields.durationSecs ? parseInt(fields.durationSecs, 10) : null

        const ext = filename.match(/\.([^.]+)$/)?.[1]?.toLowerCase() || "webm"
        const audioStorageKey = `meeting-audio/${clientName}/${crypto.randomBytes(16).toString("hex")}.${ext}`

        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const { error: uploadErr } = await supabase.storage.from("client-documents").upload(audioStorageKey, buffer, { contentType: mimetype, upsert: true })
        if (uploadErr) return res.status(500).json({ error: "Failed to upload audio" })

        const uploadedBy = session?.userName || "unknown"
        const [row] = await queryClient!`
          INSERT INTO client_documents (client_name, title, doc_type, storage_key, original_filename, file_size, mime_type, audio_storage_key, audio_duration_secs, transcript_source, processing_status, meeting_date, uploaded_by, published)
          VALUES (${clientName}, ${title}, 'meeting-notes', ${audioStorageKey}, ${filename}, ${buffer.length}, ${mimetype}, ${audioStorageKey}, ${durationSecs}, 'whisper', 'uploading', ${meetingDate}::timestamptz, ${uploadedBy}, false)
          RETURNING id, processing_status AS "processingStatus"
        `

        // Fire-and-forget processing
        processMeetingVercel(row.id, audioStorageKey).catch(() => {})

        return res.json({ id: row.id, processingStatus: row.processingStatus })
      } catch (err: any) {
        console.error("Meeting process-audio failed:", err)
        return res.status(500).json({ error: "Failed to process audio" })
      }
    }

    // POST /meetings/analyze-text
    if ((path === "/meetings/analyze-text" || path === "/meetings/analyze-text/") && method === "POST") {
      try {
        let transcriptText = ""
        let clientName = ""
        let title = ""
        let meetingDate = new Date().toISOString()
        let origFilename = "pasted-transcript.txt"

        const contentType = req.headers["content-type"] || ""
        if (contentType.includes("multipart/form-data")) {
          try {
            const { buffer, filename, fields } = await parseMultipartFormFull(req)
            clientName = (fields.clientName || "").trim().toLowerCase()
            title = (fields.title || "").trim()
            meetingDate = fields.meetingDate ? new Date(fields.meetingDate).toISOString() : meetingDate
            transcriptText = fields.text || ""
            if (!transcriptText && buffer) {
              transcriptText = buffer.toString("utf-8").slice(0, 50000)
              origFilename = filename
            }
          } catch {
            // Fall back to body parsing
            const body = req.body || {}
            clientName = (body.clientName || "").trim().toLowerCase()
            title = (body.title || "").trim()
            transcriptText = body.text || ""
            meetingDate = body.meetingDate ? new Date(body.meetingDate).toISOString() : meetingDate
          }
        } else {
          const body = req.body || {}
          clientName = (body.clientName || "").trim().toLowerCase()
          title = (body.title || "").trim()
          transcriptText = body.text || ""
          meetingDate = body.meetingDate ? new Date(body.meetingDate).toISOString() : meetingDate
        }

        if (!clientName) return res.status(400).json({ error: "Client name is required" })
        if (!transcriptText.trim()) return res.status(400).json({ error: "No transcript text provided" })

        const storageKey = `meeting-text/${clientName}/${crypto.randomBytes(16).toString("hex")}.txt`
        const uploadedBy = session?.userName || "unknown"
        const docTitle = title || `Meeting Notes ${new Date().toLocaleDateString()}`

        const [row] = await queryClient!`
          INSERT INTO client_documents (client_name, title, doc_type, storage_key, original_filename, file_size, mime_type, extracted_text, transcript_source, processing_status, meeting_date, uploaded_by, published)
          VALUES (${clientName}, ${docTitle}, 'meeting-notes', ${storageKey}, ${origFilename}, ${Buffer.byteLength(transcriptText, "utf-8")}, 'text/plain', ${transcriptText}, 'manual', 'analyzing', ${meetingDate}::timestamptz, ${uploadedBy}, false)
          RETURNING id, processing_status AS "processingStatus"
        `

        processMeetingVercel(row.id, undefined, transcriptText).catch(() => {})
        return res.json({ id: row.id, processingStatus: row.processingStatus })
      } catch (err: any) {
        console.error("Meeting analyze-text failed:", err)
        return res.status(500).json({ error: "Failed to analyze transcript" })
      }
    }

    // POST /meetings/:id/reanalyze
    if (path.match(/^\/meetings\/[^/]+\/reanalyze$/) && method === "POST") {
      const id = path.split("/")[2]
      const [row] = await queryClient!`SELECT id, extracted_text, audio_storage_key FROM client_documents WHERE id = ${id}`
      if (!row) return res.status(404).json({ error: "Meeting not found" })
      if (!row.extracted_text && !row.audio_storage_key) return res.status(400).json({ error: "No transcript or audio to re-analyze" })

      const newStatus = row.extracted_text ? "analyzing" : "transcribing"
      await queryClient!`UPDATE client_documents SET processing_status = ${newStatus}, processing_error = NULL, updated_at = NOW() WHERE id = ${id}`

      processMeetingVercel(id, !row.extracted_text ? row.audio_storage_key : undefined, row.extracted_text || undefined).catch(() => {})
      return res.json({ id, processingStatus: newStatus })
    }

    // PATCH /meetings/:id/publish (admin only)
    if (path.match(/^\/meetings\/[^/]+\/publish$/) && method === "PATCH") {
      if (session?.role !== "admin") return res.status(403).json({ error: "Write access requires admin role" })
      const id = path.split("/")[2]
      const [row] = await queryClient!`
        UPDATE client_documents SET published = true, updated_at = NOW()
        WHERE id = ${id}
        RETURNING id, published
      `
      if (!row) return res.status(404).json({ error: "Meeting not found" })
      return res.json(row)
    }

    // POST /meetings/:id/diarize — on-demand speaker labeling
    if (path.match(/^\/meetings\/[^/]+\/diarize$/) && method === "POST") {
      const id = path.split("/")[2]
      const [row] = await queryClient!`SELECT id, extracted_text, meeting_attendees FROM client_documents WHERE id = ${id}`
      if (!row) return res.status(404).json({ error: "Meeting not found" })
      if (!row.extracted_text) return res.status(400).json({ error: "No transcript to diarize" })

      const attendeesList = Array.isArray(row.meeting_attendees) ? row.meeting_attendees : []
      const speakerList = attendeesList.length > 0
        ? `Known participants: ${attendeesList.join(", ")}`
        : "No specific participant names are known — use Speaker 1, Speaker 2, etc."

      const diarCompletion = await openai!.chat.completions.create({
        model: "gpt-5.6-luna",
        messages: [
          { role: "system", content: `You are a transcript editor. Your job is to add speaker labels to an unlabeled meeting transcript.\n\n${speakerList}\n\nRules:\n- Attribute each segment of dialogue to the most likely speaker based on context, tone, role, and content\n- Use the format "**Speaker Name:** text" for each turn\n- Preserve the original words exactly — do not rephrase, summarize, or omit anything\n- Insert a blank line between speaker turns\n- If you cannot determine who is speaking, use "**Unknown:**"\n- For Stamats staff, you can infer from context (e.g., presenting capabilities, discussing deliverables)\n- For client-side speakers, infer from context (e.g., asking about timelines, discussing their institution)\n- Keep the full transcript — do not truncate or summarize` },
          { role: "user", content: row.extracted_text.slice(0, 50000) },
        ],
        max_completion_tokens: 12000,
      })
      const diarized = diarCompletion.choices[0]?.message?.content || ""
      if (diarized) {
        await queryClient!`UPDATE client_documents SET diarized_transcript = ${diarized}, updated_at = NOW() WHERE id = ${id}`
      }
      return res.json({ id, diarizedTranscript: diarized })
    }

    // DELETE /meetings/:id
    if (path.match(/^\/meetings\/[^/]+$/) && !path.includes("/status") && !path.includes("/publish") && !path.includes("/reanalyze") && method === "DELETE") {
      const id = path.split("/")[2]
      const [row] = await queryClient!`SELECT id, audio_storage_key FROM client_documents WHERE id = ${id}`
      if (!row) return res.status(404).json({ error: "Meeting not found" })

      // Delete audio from storage if exists
      if (row.audio_storage_key && supabase) {
        await supabase.storage.from("client-documents").remove([row.audio_storage_key]).catch(() => {})
      }

      await queryClient!`DELETE FROM client_documents WHERE id = ${id}`
      return res.json({ success: true })
    }

    // GET /meetings/:id/status
    if (path.match(/^\/meetings\/[^/]+\/status$/) && method === "GET") {
      const id = path.split("/")[2]
      const [row] = await queryClient!`SELECT id, processing_status AS "processingStatus", processing_error AS "processingError" FROM client_documents WHERE id = ${id}`
      if (!row) return res.status(404).json({ error: "Meeting not found" })
      return res.json(row)
    }

    // GET /meetings/:id — full record
    if (path.match(/^\/meetings\/[^/]+$/) && !path.includes("/status") && !path.includes("/publish") && !path.includes("/reanalyze") && method === "GET") {
      const id = path.split("/")[2]
      const [row] = await queryClient!`
        SELECT id, client_name AS "clientName", title, summary,
          key_points AS "keyPoints",
          meeting_date AS "meetingDate",
          meeting_attendees AS "meetingAttendees",
          meeting_action_items AS "meetingActionItems",
          meeting_decisions AS "meetingDecisions",
          meeting_pain_points AS "meetingPainPoints",
          meeting_opportunities AS "meetingOpportunities",
          meeting_pull_quotes AS "meetingPullQuotes",
          processing_status AS "processingStatus",
          processing_error AS "processingError",
          transcript_source AS "transcriptSource",
          extracted_text AS "extractedText",
          diarized_transcript AS "diarizedTranscript",
          audio_duration_secs AS "audioDurationSecs",
          uploaded_by AS "uploadedBy",
          created_at AS "createdAt"
        FROM client_documents WHERE id = ${id}
      `
      if (!row) return res.status(404).json({ error: "Meeting not found" })
      return res.json(row)
    }

    // GET /meetings — list meetings
    if ((path === "/meetings" || path === "/meetings/") && method === "GET") {
      const filterClient = typeof req.query?.clientName === "string" ? req.query.clientName.toLowerCase() : null
      let rows
      if (filterClient) {
        rows = await queryClient!`
          SELECT id, client_name AS "clientName", title, summary,
            meeting_date AS "meetingDate", meeting_attendees AS "meetingAttendees",
            processing_status AS "processingStatus", transcript_source AS "transcriptSource",
            audio_duration_secs AS "audioDurationSecs", meeting_action_items AS "meetingActionItems",
            uploaded_by AS "uploadedBy", created_at AS "createdAt"
          FROM client_documents WHERE doc_type = 'meeting-notes' AND client_name = ${filterClient}
          ORDER BY created_at DESC LIMIT 100
        `
      } else {
        rows = await queryClient!`
          SELECT id, client_name AS "clientName", title, summary,
            meeting_date AS "meetingDate", meeting_attendees AS "meetingAttendees",
            processing_status AS "processingStatus", transcript_source AS "transcriptSource",
            audio_duration_secs AS "audioDurationSecs", meeting_action_items AS "meetingActionItems",
            uploaded_by AS "uploadedBy", created_at AS "createdAt"
          FROM client_documents WHERE doc_type = 'meeting-notes'
          ORDER BY created_at DESC LIMIT 100
        `
      }
      return res.json(rows)
    }

    // ─── DynoMapper Content Matrix (eric.yerke@stamats.com only) ───────────────
    // ─── Migration Matrix (session routes; ingest is handled pre-auth) ───
    // Express twin: packages/server/src/routes/migration.ts. Raw queryClient
    // SQL for mm_* (not in the drizzle schema registration by design).
    if (path.startsWith("/migration")) {
      if (!queryClient) return res.status(500).json({ error: "Database not configured" })
      if (path === "/migration/latest" && method === "GET") {
        const rows = await queryClient`SELECT * FROM mm_snapshots ORDER BY created_at DESC LIMIT 10`
        const latest = rows[0]
        if (!latest) return res.json({ empty: true })
        const prev = rows.find((r) => r.source_hash !== latest.source_hash)
        const hb = await queryClient`SELECT created_at, outcome, detail FROM mm_ingest_log ORDER BY created_at DESC LIMIT 1`
        const archive = await queryClient`SELECT name, archived, archived_by, archived_at FROM mm_projects`
        const latestData = mmParse(latest.data)
        const { syncProblem: mmSyncProblem } = await import("../packages/server/src/services/migrationSync.js")
        return res.json({
          snapshot: { id: latest.id, created_at: latest.created_at, contract: latest.contract,
            source: latest.source, week_label: latest.week_label, data: latestData,
            facts: mmParse(latest.facts), findings: mmParse(latest.findings) },
          seconds_old: Math.round((Date.now() - new Date(latest.created_at).getTime()) / 1000),
          last_heartbeat_seconds: hb[0] ? Math.round((Date.now() - new Date(hb[0].created_at).getTime()) / 1000) : null,
          sync_problem: mmSyncProblem(hb[0]),
          diff: prev ? mmComputeDiff(mmParse(prev.data), latestData) : [],
          archive: archive.map((p) => ({ name: p.name, archived: p.archived,
            archived_by: p.archived_by, archived_at: p.archived_at })),
        })
      }
      if (path === "/migration/history" && method === "GET") {
        const limit = Math.min(Number((req.query as any)?.limit) || 20, 100)
        const rows = await queryClient`SELECT id, created_at, source, week_label FROM mm_snapshots ORDER BY created_at DESC LIMIT ${limit}`
        return res.json(rows)
      }
      if (path === "/migration/archive" && method === "POST") {
        const { project, archived } = (req.body || {}) as { project?: unknown; archived?: unknown }
        if (typeof project !== "string" || !project.trim() || typeof archived !== "boolean")
          return res.status(400).json({ error: "project (string) and archived (boolean) required" })
        const found = await queryClient`SELECT id FROM mm_projects WHERE lower(name) = lower(${project.trim()}) LIMIT 1`
        if (!found.length) return res.status(404).json({ error: "Unknown project" })
        const actor = session?.userName || "unknown"
        await queryClient`UPDATE mm_projects SET archived = ${archived},
          archived_by = ${archived ? actor : null}, archived_at = ${archived ? new Date() : null}
          WHERE id = ${found[0]!.id}`
        return res.json({ ok: true, project: project.trim(), archived })
      }
      // POST /migration/chat/stream — SSE, grounded in the latest snapshot's
      // fact sheet, chart-capable. Express twin: services/migrationAIService.ts.
      if (path === "/migration/chat/stream" && method === "POST") {
        const mmChatBody = (req.body || {}) as { query?: unknown; conversationHistory?: Array<{ role: string; content: string }>; context?: unknown }
        const mmQuery = typeof mmChatBody.query === "string" ? mmChatBody.query.trim() : ""
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")
        if (mmQuery.length < 2 || mmQuery.length > 2000) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: "Query must be 2 to 2000 characters" })}\n\n`)
          return res.end()
        }
        const mmOpenai = getOpenAI()
        if (!mmOpenai) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: "AI is not configured" })}\n\n`)
          return res.end()
        }
        const mmFactRows = await queryClient`SELECT facts, created_at FROM mm_snapshots ORDER BY created_at DESC LIMIT 1`
        if (!mmFactRows.length) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: "No data has synced yet. Once the first snapshot arrives, I can answer." })}\n\n`)
          return res.end()
        }
        const mmCtx = typeof mmChatBody.context === "string" ? mmChatBody.context : "overview"
        let mmSystem = `You are the Migration Matrix assistant for Stamats' content migration team (they call the work "web page builds"). Answer questions about projects, people, capacity, deadlines, and forecasts USING ONLY the fact sheet below. Pages come first: projects_table has total, assigned, done, left_to_build and hours_to_finish per project; weekly_by_person has each person's pages assigned vs completed for the last three weeks. Per-person completion uses the migrator's completion date (column AP) for Migration and the QA completion date (column AS) for QA; team_performance has migration_complete and qa_complete per person. Done (delivered to the client, column BB) is a separate informational field and does not drive remaining, pages/hr, or any other calculation. projects_table.pipeline puts every page in exactly one stage (delivered, in QA, QA done not delivered, building, ready to build, not started) and waiting_on lists who holds pages in QA or still to build, with unassigned meaning nobody's initials are on them; team_performance has pages_in_qa_now and pages_building_now per person. Hours matter only for capacity questions. Every number you state must appear in, or be directly computed from, the fact sheet. If the facts do not cover a question, say so plainly and point to the dashboard or Crystal. Be concise: one to three short sentences or a tight list. Use **bold** for key numbers. Never use em dashes or en dashes anywhere; use a comma, period, or colon instead.

At the end, include 2-3 follow-ups:
FOLLOW_UP_PROMPTS: ["Question 1?", "Question 2?"]

VISUALIZATIONS:${CHART_PROMPT}
Additional chart rule: chart ONLY values present in the fact sheet, never invented or extrapolated numbers.

FACT SHEET (snapshot ${new Date(mmFactRows[0]!.created_at).toISOString()}):
${JSON.stringify(mmParse(mmFactRows[0]!.facts))}`
        if (mmCtx && mmCtx !== "overview") {
          mmSystem += `\n\nCURRENT VIEW: the user is looking at the '${mmCtx}' dashboard. Scope answers to it by default; only go broader when the question clearly asks.`
        }
        const mmMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [{ role: "system", content: mmSystem }]
        if (Array.isArray(mmChatBody.conversationHistory)) {
          for (const m of truncateHistory(mmChatBody.conversationHistory as Array<{ role: "user" | "assistant"; content: string }>)) {
            mmMessages.push({ role: m.role as "user" | "assistant", content: m.content })
          }
        }
        mmMessages.push({ role: "user", content: mmQuery })
        res.write(`event: metadata\ndata: ${JSON.stringify({ context: mmCtx, snapshotAt: mmFactRows[0]!.created_at })}\n\n`)
        try {
          const mmStream = await mmOpenai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: mmMessages,
            max_completion_tokens: 1500,
            stream: true
          })
          let mmFull = ""
          for await (const chunk of mmStream) {
            const token = chunk.choices[0]?.delta?.content
            if (token) { mmFull += token; res.write(`data: ${JSON.stringify({ token })}\n\n`) }
          }
          const { cleanResponse: mmCleanFU, followUpPrompts: mmFollows } = parseFollowUpPrompts(mmFull, [
            "Are we on track overall?",
            "Who did the most pages this week?"
          ])
          const { cleanText: mmClean, chartData: mmChart } = parseChartData(mmCleanFU)
          res.write(`event: done\ndata: ${JSON.stringify({ cleanResponse: mmClean, followUpPrompts: mmFollows, ...(mmChart ? { chartData: mmChart } : {}) })}\n\n`)
          return res.end()
        } catch (mmErr: any) {
          console.error("Migration chat stream error:", mmErr?.message || mmErr)
          res.write(`event: error\ndata: ${JSON.stringify({ error: mmErr?.message || "AI streaming failed" })}\n\n`)
          return res.end()
        }
      }
      if (path === "/migration/reports" && method === "GET") {
        const mmQ = (req.query as any)?.date
        let mmRepQDate = typeof mmQ === "string" && /^\d{4}-\d{2}-\d{2}$/.test(mmQ) ? mmQ : null
        if (!mmRepQDate) {
          // postgres.js returns date columns as JS Date objects; format in SQL
          const mmLatestRep = await queryClient`SELECT to_char(report_date, 'YYYY-MM-DD') AS d FROM mm_reports ORDER BY report_date DESC LIMIT 1`
          mmRepQDate = mmLatestRep[0]?.d ?? null
        }
        if (!mmRepQDate) return res.json({ date: null, reports: [] })
        const mmRepRows = await queryClient`SELECT audience, body, created_at FROM mm_reports WHERE report_date = ${mmRepQDate}`
        mmRepRows.sort((x, y) => (x.audience === "crystal" ? -1 : y.audience === "crystal" ? 1 : String(x.audience).localeCompare(String(y.audience))))
        return res.json({ date: mmRepQDate, reports: mmRepRows })
      }
      // spreadsheet sources in Supabase Storage (mm-sources): the cloud
      // sync Action pulls these. Express twin: routes/migration.ts.
      if (path === "/migration/sources" && method === "GET") {
        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const mmOut: Array<{ kind: string; name: string; size: number; updated_at: string | null }> = []
        for (const kind of ["tracker", "matrices"]) {
          const { data, error } = await supabase.storage.from("mm-sources").list(kind, { limit: 100 })
          if (error) return res.status(500).json({ error: "Failed to list sources" })
          for (const o of data || []) if (o.name && !o.name.startsWith(".")) mmOut.push({ kind, name: o.name, size: Number((o as any).metadata?.size || 0), updated_at: (o as any).updated_at || null })
        }
        return res.json({ sources: mmOut, sync: process.env.GH_DISPATCH_TOKEN ? "on upload + every 10 min" : "every 10 min (weekdays)" })
      }
      if (path === "/migration/sources" && method === "POST") {
        if (!supabase) return res.status(503).json({ error: "Storage unavailable" })
        const mmKind = String((req.query as any)?.kind || "")
        if (!["tracker", "matrix"].includes(mmKind)) return res.status(400).json({ error: "kind must be tracker or matrix" })
        let mmFile: { buffer: Buffer; mimetype: string; filename: string }
        try { mmFile = await parseMultipartForm(req) } catch { return res.status(400).json({ error: "file is required (multipart)" }) }
        const mmBase = (mmFile.filename || "").split(/[\\/]/).pop() || ""
        if (!/\.xlsx$/i.test(mmBase) || mmBase.startsWith("~$")) return res.status(400).json({ error: "Upload an .xlsx file" })
        const mmName = mmBase.replace(/[^A-Za-z0-9 ._()\-]/g, "_").slice(0, 120)
        if (mmKind === "matrix" && !mmName.toLowerCase().includes("content-matrix"))
          return res.status(400).json({ error: "Matrix files must be named content-matrix-<client>.xlsx so they link to their project" })
        const mmFolder = mmKind === "tracker" ? "tracker" : "matrices"
        if (mmKind === "tracker") {
          const { data } = await supabase.storage.from("mm-sources").list("tracker", { limit: 100 })
          const old = (data || []).map((o) => `tracker/${o.name}`).filter((k) => k !== `tracker/${mmName}`)
          if (old.length) await supabase.storage.from("mm-sources").remove(old)
        }
        const { error: mmUpErr } = await supabase.storage.from("mm-sources").upload(`${mmFolder}/${mmName}`, mmFile.buffer, {
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", upsert: true })
        if (mmUpErr) return res.status(500).json({ error: "Upload failed" })
        let mmTriggered = false
        if (process.env.GH_DISPATCH_TOKEN && String((req.query as any)?.nosync || "") !== "1") {
          try {
            const gh = await fetch("https://api.github.com/repos/stamatsit/rfp/dispatches", { method: "POST",
              headers: { Authorization: `Bearer ${process.env.GH_DISPATCH_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
              body: JSON.stringify({ event_type: "mm-sources-updated" }) })
            mmTriggered = gh.status === 204
          } catch { mmTriggered = false }
        }
        return res.status(201).json({ ok: true, kind: mmKind, name: mmName, size: mmFile.buffer.length, by: session?.userName || "unknown", triggered: mmTriggered,
          note: mmTriggered ? "sync started, the dashboard updates in about 2 minutes" : "picked up by the next scheduled sync (within 10 minutes on weekdays)" })
      }
      // "Sync now". requested_at is taken before the dispatch, so the run it
      // starts begins after it; the page polls /migration/sync-status with it.
      if (path === "/migration/sources/sync" && method === "POST") {
        const mmRequestedAt = new Date().toISOString()
        let mmT = false
        if (process.env.GH_DISPATCH_TOKEN) {
          try {
            const gh = await fetch("https://api.github.com/repos/stamatsit/rfp/dispatches", { method: "POST",
              headers: { Authorization: `Bearer ${process.env.GH_DISPATCH_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
              body: JSON.stringify({ event_type: "mm-sources-updated" }) })
            mmT = gh.status === 204
          } catch { mmT = false }
        }
        return res.json({ triggered: mmT, requested_at: mmRequestedAt, note: mmT ? "sync started" : "manual trigger not configured; the schedule runs every 10 minutes on weekdays" })
      }
      if (path === "/migration/sync-status" && method === "GET") {
        const { parseSince, resolveSyncStatus } = await import("../packages/server/src/services/migrationSync.js")
        const mmSince = parseSince((req.query as any)?.since)
        if (mmSince === null) return res.status(400).json({ error: "since must be an ISO time from the last hour" })
        const mmRows = await queryClient`SELECT outcome, created_at, detail, snapshot_id FROM mm_ingest_log
          WHERE created_at >= ${new Date(mmSince)} ORDER BY created_at ASC LIMIT 50`
        return res.json(resolveSyncStatus(mmRows as any, mmSince))
      }
      if (path === "/migration/stats" && method === "GET") {
        const log = await queryClient`SELECT * FROM mm_ingest_log ORDER BY created_at DESC LIMIT 20`
        const count = await queryClient`SELECT count(*)::int AS n FROM mm_snapshots`
        return res.json({ snapshots: count[0]?.n ?? 0, recent: log })
      }
      return res.status(404).json({ error: "Not found" })
    }

    if (path.startsWith("/dynomapper")) {
      if (session?.userEmail !== "eric.yerke@stamats.com") {
        return res.status(403).json({ error: "Access denied" })
      }
      const dyno = await import("../packages/server/src/services/dynomapperService.js")
      try {
        if (path === "/dynomapper/status" && method === "GET") {
          return res.json({
            configured: dyno.isConfigured(),
            aiConfigured: Boolean(process.env.OPENAI_API_KEY),
            aiFields: dyno.AI_FIELD_LABELS,
            maxEnrichRows: dyno.MAX_ENRICH_ROWS,
          })
        }
        if (path === "/dynomapper/projects" && method === "GET") {
          return res.json({ projects: await dyno.listProjects() })
        }
        if (path === "/dynomapper/matrix" && method === "GET") {
          const projectId = Number(req.query?.projectId)
          if (!Number.isFinite(projectId) || projectId <= 0) {
            return res.status(400).json({ error: "projectId is required" })
          }
          return res.json(await dyno.buildMatrix(projectId))
        }
        if (path === "/dynomapper/enrich" && method === "POST") {
          const body = req.body || {}
          const rows = Array.isArray(body.rows) ? body.rows : []
          const fields = Array.isArray(body.fields)
            ? body.fields.filter((f: string) => f in dyno.AI_FIELD_LABELS)
            : []
          if (!rows.length) return res.status(400).json({ error: "rows are required" })
          if (!fields.length) return res.status(400).json({ error: "at least one AI field is required" })
          const clean = rows
            .filter((r: any) => r && typeof r.url === "string" && r.url.trim())
            .map((r: any) => ({
              url: r.url,
              title: typeof r.title === "string" ? r.title : "",
              type: typeof r.type === "string" ? r.type : "",
              issues: Array.isArray(r.issues) ? r.issues.map(String) : [],
            }))
          const enriched = await dyno.enrichRows(clean, fields, {
            domain: typeof body.domain === "string" ? body.domain : null,
            title: typeof body.projectTitle === "string" ? body.projectTitle : null,
          })
          return res.json({ enriched, fields, count: Object.keys(enriched).length })
        }
        // ── Migration Worksheet (editable .xlsx export + non-destructive sync) ──
        if (path === "/dynomapper/worksheet.xlsx" && method === "GET") {
          const projectId = Number(req.query?.projectId)
          if (!Number.isFinite(projectId) || projectId <= 0) {
            return res.status(400).json({ error: "projectId is required" })
          }
          const wsMod = await import("../packages/server/src/services/migrationWorksheet.js")
          const ws = await wsMod.buildWorksheet(projectId, {
            clientName: typeof req.query?.client === "string" ? req.query.client : null,
            withAI: req.query?.ai !== "0",
            withBody: req.query?.body === "1",
            maxDrafts: Math.min(Math.max(0, Number(req.query?.drafts) || 0), 100),
          })
          const buf = wsMod.worksheetToXlsx(ws)
          const slug = (ws.project.domain || ws.project.title || "content-matrix").replace(/^https?:\/\//, "").replace(/[^a-z0-9.-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80)
          res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
          res.setHeader("Content-Disposition", `attachment; filename="migration-worksheet-${slug}.xlsx"`)
          return res.send(buf)
        }
        if (path === "/dynomapper/worksheet/sync" && method === "POST") {
          const { buffer, fields } = await parseMultipartFormFull(req)
          const projectId = Number(fields?.projectId)
          if (!Number.isFinite(projectId) || projectId <= 0) {
            return res.status(400).json({ error: "projectId is required" })
          }
          const wsMod = await import("../packages/server/src/services/migrationWorksheet.js")
          const existing = wsMod.parseWorksheetXlsx(buffer)
          if (existing.size === 0) {
            return res.status(422).json({ error: "Could not find a migration worksheet in that file (no 'Old URL' rows found)." })
          }
          const fresh = await wsMod.buildWorksheet(projectId, {
            clientName: typeof fields?.client === "string" ? fields.client : null,
            withAI: fields?.ai !== "0",
          })
          const { rows, summary } = wsMod.mergeWorksheets(fresh, existing)
          const buf = wsMod.worksheetToXlsx({ ...fresh, rows })
          const slug = (fresh.project.domain || fresh.project.title || "content-matrix").replace(/^https?:\/\//, "").replace(/[^a-z0-9.-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80)
          return res.json({ summary, filename: `migration-worksheet-${slug}.xlsx`, xlsxBase64: buf.toString("base64") })
        }
        if (path === "/dynomapper/worksheet/redirects" && method === "POST") {
          const { buffer, fields } = await parseMultipartFormFull(req)
          const wsMod = await import("../packages/server/src/services/migrationWorksheet.js")
          const parsed = wsMod.parseWorksheetXlsx(buffer)
          let entries = wsMod.buildRedirectMap(parsed)
          if (entries.length === 0) {
            return res.status(422).json({ error: "No Old→New redirect pairs found (fill the 'New URL' column first)." })
          }
          if (fields?.verify === "1" || fields?.verify === "true") entries = await wsMod.verifyRedirects(entries)
          const rendered = wsMod.renderRedirects(entries)
          return res.json({ count: entries.length, unresolved: entries.filter((e: any) => e.resolved === false).length, entries, ...rendered })
        }
        return res.status(404).json({ error: "Not found" })
      } catch (err: any) {
        const status = err?.name === "DynoError" && typeof err?.status === "number" ? err.status : 500
        console.error("[dynomapper] bundle error:", err?.message)
        return res.status(status >= 400 && status < 600 ? status : 502).json({ error: err?.message || "Unexpected error" })
      }
    }

    // ─── Scanner routes (any authenticated user) ───────────────
    if (path.startsWith("/scanner")) {
      if (path === "/scanner/check-access" && method === "GET") {
        return res.json({ hasAccess: true })
      }

      // ── SSE sitemap discovery ──────────────────────────────
      if (path === "/scanner/sitemap-stream" && method === "GET") {
        const rawUrl = (typeof req.query?.url === "string" ? req.query.url : "").trim()
        if (!rawUrl) return res.status(400).json({ error: "url query parameter is required" })

        const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
        if (!isPublicUrl(normalized)) return res.status(400).json({ error: "URL must be a public HTTP/HTTPS address" })

        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        const sendSSE = (event: string, data: Record<string, any>) => {
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        }

        try {
          const parsedBase = new URL(normalized)
          const origin = parsedBase.origin

          // Inline sitemap discovery with SSE progress — mirrors scanner.ts logic
          const SITEMAP_TIMEOUT = 5000

          function decodeXmlEntities(str: string): string {
            return str
              .replace(/&amp;/g, "&").replace(/&#38;/g, "&")
              .replace(/&apos;/g, "'").replace(/&#39;/g, "'")
              .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          }

          const fetchSitemapUrls = async (url: string): Promise<string[]> => {
            if (!isPublicUrl(url)) return []
            const resp = await fetch(url, {
              headers: { "User-Agent": "Mozilla/5.0 (compatible; StamatsScanner/1.0)" },
              signal: AbortSignal.timeout(SITEMAP_TIMEOUT),
            })
            if (!resp.ok) return []
            const text = await resp.text()
            const isSitemapIndex = text.includes("<sitemapindex") || text.includes("<sitemap>")

            if (isSitemapIndex) {
              const childSitemaps: string[] = []
              const sitemapLocRegex = /<sitemap>\s*<loc>\s*(.*?)\s*<\/loc>/gi
              let match
              while ((match = sitemapLocRegex.exec(text)) !== null) {
                childSitemaps.push(decodeXmlEntities(match[1]!.trim()))
              }
              const pageUrls: string[] = []
              for (let i = 0; i < childSitemaps.length; i++) {
                if (pageUrls.length >= 2000) break
                sendSSE("status", { message: `Reading ${i + 1} of ${childSitemaps.length} child sitemaps…` })
                try {
                  const childUrls = await fetchSitemapUrls(childSitemaps[i]!)
                  pageUrls.push(...childUrls)
                } catch { /* skip */ }
              }
              return pageUrls
            }

            const urls: string[] = []
            const locRegex = /<url>\s*<loc>\s*(.*?)\s*<\/loc>/gi
            let match
            while ((match = locRegex.exec(text)) !== null) {
              const u = decodeXmlEntities(match[1]!.trim())
              if (u.startsWith("http") && isPublicUrl(u)) {
                urls.push(u)
                sendSSE("discovered", { url: u, total: urls.length })
              }
            }
            if (urls.length === 0) {
              const plainLocRegex = /<loc>\s*(.*?)\s*<\/loc>/gi
              while ((match = plainLocRegex.exec(text)) !== null) {
                const u = decodeXmlEntities(match[1]!.trim())
                if (u.startsWith("http") && isPublicUrl(u) && !u.endsWith(".xml")) {
                  urls.push(u)
                  sendSSE("discovered", { url: u, total: urls.length })
                }
              }
            }
            return urls
          }

          // 1. Try /sitemap.xml
          sendSSE("status", { message: "Reading sitemap…" })
          let allUrls: string[] = []
          let source: "sitemap" | "robots" | "fallback" = "fallback"
          try {
            allUrls = await fetchSitemapUrls(`${origin}/sitemap.xml`)
            if (allUrls.length > 0) source = "sitemap"
          } catch { /* fall through */ }

          // 2. Try robots.txt
          if (allUrls.length === 0) {
            sendSSE("status", { message: "Checking robots.txt…" })
            try {
              const robotsUrl = `${origin}/robots.txt`
              if (isPublicUrl(robotsUrl)) {
                const rResp = await fetch(robotsUrl, {
                  headers: { "User-Agent": "Mozilla/5.0 (compatible; StamatsScanner/1.0)" },
                  signal: AbortSignal.timeout(SITEMAP_TIMEOUT),
                })
                if (rResp.ok) {
                  const rText = await rResp.text()
                  const smRegex = /^Sitemap:\s*(\S+)/gim
                  let rm
                  while ((rm = smRegex.exec(rText)) !== null) {
                    const candidate = rm[1]!.trim()
                    if (isPublicUrl(candidate)) {
                      sendSSE("status", { message: "Reading sitemap from robots.txt…" })
                      try {
                        const u = await fetchSitemapUrls(candidate)
                        allUrls.push(...u)
                      } catch { /* skip */ }
                    }
                  }
                  if (allUrls.length > 0) source = "robots"
                }
              }
            } catch { /* fall through */ }
          }

          const deduped = [...new Set(allUrls)].slice(0, 2000)
          sendSSE("done", { total: deduped.length, source })
        } catch (err: any) {
          console.error("[Scanner] SSE sitemap discovery failed:", err?.message || err)
          sendSSE("error", { message: err.message ?? "Sitemap discovery failed" })
        }
        return res.end()
      }

      if (path === "/scanner/scan" && method === "POST") {
        const targetUrl = (req.body?.url ?? "").trim()
        if (!targetUrl) return res.status(400).json({ error: "URL is required" })

        const normalized = /^https?:\/\//i.test(targetUrl) ? targetUrl : `https://${targetUrl}`
        if (!isPublicUrl(normalized)) return res.status(400).json({ error: "URL must be a public HTTP/HTTPS address" })

        const clientOpts = req.body?.options ?? req.body ?? {}
        const options = {
          wcagLevel: (["A", "AA", "AAA"].includes(clientOpts.wcagLevel) ? clientOpts.wcagLevel : "AA") as "A" | "AA" | "AAA",
          timeout: typeof clientOpts.timeout === "number" ? Math.min(Math.max(clientOpts.timeout, 5000), 30000) : 15000,
        }

        // SSE streaming
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.setHeader("Connection", "keep-alive")
        res.setHeader("X-Accel-Buffering", "no")

        const sendEvent = (data: Record<string, any>) => {
          res.write(`data: ${JSON.stringify(data)}\n\n`)
        }

        try {
          // Dynamic import to avoid crashing the whole API if deps aren't available
          const { scanUrl: scanUrlFn } = await import("../packages/server/src/services/scannerService.js")
          const report = await scanUrlFn(normalized, options, (step: string, status: string) => {
            sendEvent({ step, status })
          })
          sendEvent({ step: "complete", report })
        } catch (err: any) {
          console.error("[Scanner] Scan failed:", err?.message || err)
          sendEvent({ step: "error", message: err.message ?? "Scan failed" })
        }
        return res.end()
      }

      // ── POST /scanner/ai/fix-issue — AI fix for a single issue ──
      if (path === "/scanner/ai/fix-issue" && method === "POST") {
        const openai = getOpenAI()
        if (!openai) return res.status(503).json({ error: "AI service is not configured" })

        const { url: issueUrl, issue, pageContext } = req.body ?? {}
        if (!issue || typeof issue !== "object" || !issue.ruleId) {
          return res.status(400).json({ error: "issue is required" })
        }

        const fixSystemPrompt = `You are an accessibility expert. Given an accessibility issue found on a web page, return a JSON object with exactly these fields:
- "explanation": A 2-sentence plain-English explanation of why this matters and which users are affected.
- "beforeCode": The problematic HTML code (the element as-is). If no element HTML is provided, write a realistic example that would trigger this issue.
- "afterCode": The corrected HTML code showing the fix applied.
- "watchFor": One related thing to watch for on the same page (1 sentence).

Output ONLY valid JSON. No markdown, no code fences, no extra text.`

        const fixUserContent = [
          `Page URL: ${issueUrl || "unknown"}`,
          `Rule ID: ${issue.ruleId}`,
          `Category: ${issue.category || "unknown"}`,
          `Severity: ${issue.severity || "unknown"}`,
          `Message: ${issue.message || ""}`,
          issue.element ? `Element HTML: ${issue.element}` : "",
          issue.selector ? `Selector: ${issue.selector}` : "",
          issue.suggestion ? `Existing suggestion: ${issue.suggestion}` : "",
          issue.wcagCriteria ? `WCAG Criteria: ${issue.wcagCriteria}${issue.wcagLevel ? ` (Level ${issue.wcagLevel})` : ""}` : "",
          pageContext?.title ? `Page title: ${pageContext.title}` : "",
          pageContext?.lang ? `Page language: ${pageContext.lang}` : "",
        ].filter(Boolean).join("\n")

        try {
          const completion = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              { role: "system", content: fixSystemPrompt },
              { role: "user", content: fixUserContent },
            ],
            max_completion_tokens: 1000,
          })

          const raw = completion.choices[0]?.message?.content ?? ""
          const cleaned = raw.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/, "").trim()

          let parsed: { explanation: string; beforeCode: string; afterCode: string; watchFor: string }
          try {
            parsed = JSON.parse(cleaned)
          } catch {
            return res.status(502).json({ error: "AI returned invalid JSON", raw: cleaned })
          }
          return res.json(parsed)
        } catch (err: any) {
          console.error("[Scanner AI] fix-issue error:", err?.message || err)
          return res.status(502).json({ error: err?.message ?? "AI request failed" })
        }
      }

      // ── POST /scanner/ai/alt-text — AI alt text via vision (gpt-4o) ──
      if (path === "/scanner/ai/alt-text" && method === "POST") {
        const openai = getOpenAI()
        if (!openai) return res.status(503).json({ error: "AI service is not configured" })

        const { pageUrl: altPageUrl, imageUrl: altImageUrl, surroundingText: altSurrText } = req.body ?? {}
        if (!altImageUrl || typeof altImageUrl !== "string") {
          return res.status(400).json({ error: "imageUrl is required" })
        }

        let resolvedImgUrl = altImageUrl
        try {
          if (altPageUrl && !/^https?:\/\//i.test(altImageUrl)) {
            resolvedImgUrl = new URL(altImageUrl, altPageUrl).href
          }
        } catch { /* keep as-is */ }

        if (!isPublicUrl(resolvedImgUrl)) {
          return res.status(400).json({ error: "Image URL must be a public HTTP/HTTPS address" })
        }

        try {
          const completion = await openai.chat.completions.create({
            model: "gpt-5.6-luna",
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `Write concise, descriptive alt text for this image (max 120 characters, no "image of..." prefix, focus on meaningful content). If the image is purely decorative (e.g., a spacer, border, or abstract pattern with no informational value), return an empty string.${altSurrText ? `\n\nSurrounding page text for context: "${altSurrText}"` : ""}\n\nOutput ONLY valid JSON: { "altText": "...", "isDecorative": false }`,
                  },
                  {
                    type: "image_url",
                    image_url: { url: resolvedImgUrl, detail: "low" },
                  },
                ] as any,
              },
            ],
            max_completion_tokens: 200,
          })

          const altRaw = completion.choices[0]?.message?.content ?? ""
          const altCleaned = altRaw.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/, "").trim()

          let altParsed: { altText: string; isDecorative: boolean }
          try {
            altParsed = JSON.parse(altCleaned)
          } catch {
            altParsed = { altText: altRaw.slice(0, 120), isDecorative: false }
          }

          if (altParsed.altText && altParsed.altText.length > 200) {
            altParsed.altText = altParsed.altText.slice(0, 197) + "..."
          }

          return res.json(altParsed)
        } catch (err: any) {
          console.error("[Scanner AI] alt-text error:", err?.message || err)
          return res.status(502).json({ error: err?.message ?? "AI request failed" })
        }
      }

      // ── POST /scanner/headings — lightweight heading-structure checker ──
      if (path === "/scanner/headings" && method === "POST") {
        let headingsTargetUrl: string = (req.body?.url ?? "").trim()
        if (!headingsTargetUrl) return res.status(400).json({ error: "URL is required" })

        if (!/^https?:\/\//i.test(headingsTargetUrl)) {
          headingsTargetUrl = `https://${headingsTargetUrl}`
        }

        if (!isPublicUrl(headingsTargetUrl)) {
          return res.status(400).json({ error: "URL must be a public HTTP/HTTPS address" })
        }

        try {
          const abortCtrl = new AbortController()
          const fetchTimeout = setTimeout(() => abortCtrl.abort(), 15000)

          const pageRes = await fetch(headingsTargetUrl, {
            signal: abortCtrl.signal,
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; BlueprintScanner/1.0; +https://blueprint-ai.co)",
              Accept: "text/html,application/xhtml+xml",
            },
          })
          clearTimeout(fetchTimeout)

          if (!pageRes.ok) {
            return res.status(400).json({ error: `Failed to fetch page (HTTP ${pageRes.status})` })
          }

          const html = await pageRes.text()

          // Use cheerio to parse — dynamic import to avoid top-level bundling issues
          const cheerioMod = await import("cheerio")
          const $ = cheerioMod.load(html)

          const headings: { level: number; text: string }[] = []
          $("h1, h2, h3, h4, h5, h6").each((_i: number, el: any) => {
            const tagName = $(el).prop("tagName")?.toLowerCase() ?? ""
            const level = parseInt(tagName.replace("h", ""), 10)
            if (level >= 1 && level <= 6) {
              const text = $(el).text().trim().slice(0, 200)
              headings.push({ level, text })
            }
          })

          const violations: { index: number; type: string; message: string }[] = []

          if (headings.length === 0) {
            violations.push({
              index: -1,
              type: "no-headings",
              message: "No heading elements found on this page. Every page should have at least one heading to describe its content.",
            })
            return res.json({ url: headingsTargetUrl, headings, violations, hasH1: false, passed: false })
          }

          for (let i = 1; i < headings.length; i++) {
            const prev = headings[i - 1]
            const curr = headings[i]
            const delta = curr.level - prev.level
            if (delta > 1) {
              const missing =
                delta > 2
                  ? `h${prev.level + 1} through h${curr.level - 1} missing in between`
                  : `h${prev.level + 1} missing in between`
              violations.push({
                index: i,
                type: "skip",
                message: `Heading skipped from h${prev.level} to h${curr.level} (${missing})`,
              })
            }
          }

          const hasH1 = headings.some((h: { level: number }) => h.level === 1)
          if (!hasH1) {
            violations.push({
              index: -1,
              type: "missing-h1",
              message: "Page is missing an h1 element entirely. Every page should have exactly one top-level heading.",
            })
          }

          const skipViolations = violations.filter((v) => v.type === "skip")
          const passed = headings.length > 0 && hasH1 && skipViolations.length === 0

          return res.json({ url: headingsTargetUrl, headings, violations, hasH1, passed })
        } catch (err: any) {
          if (err.name === "AbortError") {
            return res.status(400).json({ error: "Request timed out after 15 seconds" })
          }
          return res.status(400).json({ error: err.message ?? "Failed to fetch page" })
        }
      }
    }

    // ─── Screenshot library: most recent capture per page for a domain ──
    // Shared team-wide so the picker can show what was already done.
    if (path === "/screenshot/history" && method === "GET") {
      const rawDomain = String((req.query?.domain as string | undefined) ?? "").trim()
      const domain = screenshotDomainOf(/^https?:\/\//i.test(rawDomain) ? rawDomain : `https://${rawDomain}`)
      if (!domain) return res.status(400).json({ error: "Missing or invalid 'domain'" })
      if (!queryClient) return res.status(503).json({ error: "Database unavailable" })
      try {
        const latest = await queryClient`
          SELECT DISTINCT ON (url_key, viewport)
            id, url, viewport, captured_at, captured_by_name, file_size
          FROM screenshot_captures
          WHERE domain = ${domain}
          ORDER BY url_key, viewport, captured_at DESC
          LIMIT 5000`
        const totals = await queryClient`
          SELECT count(*)::int AS total, max(captured_at) AS last_at
          FROM screenshot_captures WHERE domain = ${domain}`
        const t = totals[0] ?? {}
        return res.json({
          domain,
          captures: latest.map((r: any) => ({
            id: String(r.id),
            url: String(r.url),
            viewport: String(r.viewport),
            capturedAt: new Date(r.captured_at).toISOString(),
            capturedByName: r.captured_by_name ?? null,
            fileSize: Number(r.file_size),
          })),
          totalCaptures: Number(t.total ?? 0),
          lastCapturedAt: t.last_at ? new Date(t.last_at).toISOString() : null,
        })
      } catch (err: any) {
        console.error("[Screenshot] History failed:", err?.message || err)
        return res.status(500).json({ error: "Failed to load capture history" })
      }
    }

    // ─── Screenshot library: stream a stored PNG from the private bucket ─
    if (path.startsWith("/screenshot/captures/") && method === "GET") {
      const captureImageMatch = path.match(/^\/screenshot\/captures\/([0-9a-f-]{36})\/image$/i)
      if (!captureImageMatch) return res.status(404).json({ error: "Not found", path })
      if (!queryClient || !supabase) return res.status(503).json({ error: "Storage unavailable" })
      try {
        const rows = await queryClient`
          SELECT bucket, storage_key, domain, viewport, captured_at
          FROM screenshot_captures WHERE id = ${captureImageMatch[1]!} LIMIT 1`
        const row = rows[0]
        if (!row) return res.status(404).json({ error: "Capture not found" })
        const { data, error } = await supabase.storage.from(String(row.bucket)).download(String(row.storage_key))
        if (error || !data) return res.status(502).json({ error: "Failed to read stored screenshot" })
        const buf = Buffer.from(await data.arrayBuffer())
        const day = new Date(row.captured_at).toISOString().slice(0, 10)
        res.setHeader("Content-Type", "image/png")
        res.setHeader("Content-Length", buf.length.toString())
        res.setHeader("Cache-Control", "private, max-age=3600")
        res.setHeader("Content-Disposition", `inline; filename="${row.domain}-${row.viewport}-${day}.png"`)
        return res.status(200).send(buf)
      } catch (err: any) {
        console.error("[Screenshot] Image fetch failed:", err?.message || err)
        return res.status(500).json({ error: "Failed to load screenshot" })
      }
    }

    // ─── Screenshot route — full-page PNG capture ────────────────────
    // Provider: ScreenshotOne if SCREENSHOTONE_ACCESS_KEY is set,
    // otherwise Microlink free tier as fallback.
    if ((path === "/screenshot" || path === "/screenshot/") && method === "POST") {
      const targetUrl = (req.body?.url ?? "").toString().trim()
      if (!targetUrl) return res.status(400).json({ error: "URL is required" })

      const normalized = /^https?:\/\//i.test(targetUrl) ? targetUrl : `https://${targetUrl}`
      if (!isPublicUrl(normalized)) {
        return res.status(400).json({ error: "URL must be a public HTTP/HTTPS address" })
      }

      // Viewport: desktop (1280x800 @2x) or mobile (390x844 @3x, iPhone 14)
      const viewportRaw = (req.body?.viewport ?? "desktop").toString()
      const isMobile = viewportRaw === "mobile"
      const vpWidth = isMobile ? 390 : 1280
      const vpHeight = isMobile ? 844 : 800
      const vpDpr = isMobile ? 3 : 2

      try {
        let buf: Buffer
        const screenshotOneKey = process.env.SCREENSHOTONE_ACCESS_KEY

        if (screenshotOneKey) {
          // ScreenshotOne — residential IPs, video embeds render correctly.
          //
          // Vimeo's player refuses to render in headless browsers — especially
          // for unlisted/private videos (URLs with ?h=...). We work around it
          // by fetching the page HTML ourselves, calling Vimeo's oEmbed API to
          // get the real poster URL, and injecting JS that swaps the iframes
          // with <img> tags before the screenshot.
          let vimeoScript: string | null = null
          let youvisitScript: string | null = null
          try {
            const htmlResp = await fetch(normalized, {
              headers: {
                "User-Agent":
                  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
              },
              signal: AbortSignal.timeout(8000),
            })
            if (htmlResp.ok) {
              const html = await htmlResp.text()

              // --- YouVisit 360 tour enrichment ---
              const yvRe = /youvisit\.com[^"]*data-inst=(\d+)/g
              const yvSeen = new Set<string>()
              const yvIds: string[] = []
              let yvM: RegExpExecArray | null
              while ((yvM = yvRe.exec(html)) !== null) {
                if (!yvSeen.has(yvM[1]!)) { yvSeen.add(yvM[1]!); yvIds.push(yvM[1]!) }
              }
              if (yvIds.length > 0) {
                const yvThumbs = await Promise.all(
                  yvIds.map(async (instId) => {
                    try {
                      const tourResp = await fetch(`https://www.youvisit.com/tour/${instId}`, { signal: AbortSignal.timeout(5000) })
                      if (!tourResp.ok) return null
                      const tourHtml = await tourResp.text()
                      const ogMatch = tourHtml.match(/og:image[^>]*content="([^"]+)"/)
                      return ogMatch ? { instId, url: ogMatch[1]! } : null
                    } catch { return null }
                  })
                )
                const yvMap = yvThumbs.filter((t): t is { instId: string; url: string } => !!t)
                if (yvMap.length > 0) {
                  const yvLit = JSON.stringify(Object.fromEntries(yvMap.map((t) => [t.instId, t.url])))
                  youvisitScript = `(function(){var tours=${yvLit};document.querySelectorAll('a[href*="youvisit.com"]').forEach(function(a){var m=a.href.match(/data-inst=(\\d+)/);if(!m||!tours[m[1]])return;var img=document.createElement('img');img.src=tours[m[1]];img.style.cssText='width:100%;max-width:100%;height:auto;display:block;border:0;border-radius:8px;margin:0 auto';var container=a.parentNode;if(container){container.replaceChild(img,a)}});})();`
                }
              }

              // --- Vimeo enrichment ---
              const re = /player\.vimeo\.com\/video\/(\d+)(?:\?h=([a-f0-9]+))?/g
              const seen = new Set<string>()
              const videos: { id: string; hash: string | null }[] = []
              let mm: RegExpExecArray | null
              while ((mm = re.exec(html)) !== null) {
                const id = mm[1]!
                const hash = mm[2] ?? null
                const key = `${id}:${hash ?? ""}`
                if (seen.has(key)) continue
                seen.add(key)
                videos.push({ id, hash })
              }
              if (videos.length > 0) {
                const thumbs = await Promise.all(
                  videos.map(async (v) => {
                    try {
                      const pageUrl = v.hash
                        ? `https://vimeo.com/${v.id}/${v.hash}`
                        : `https://vimeo.com/${v.id}`
                      const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(pageUrl)}`
                      const r = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) })
                      if (!r.ok) return null
                      const d = (await r.json()) as { thumbnail_url?: string }
                      if (!d.thumbnail_url) return null
                      const big = d.thumbnail_url.replace(/_\d+x\d+(\?|$)/, "_1280x720$1")
                      return { id: v.id, url: big }
                    } catch { return null }
                  })
                )
                const map = thumbs.filter((t): t is { id: string; url: string } => !!t)
                if (map.length > 0) {
                  const mapLit = JSON.stringify(Object.fromEntries(map.map((t) => [t.id, t.url])))
                  vimeoScript = `(function(){var thumbs=${mapLit};document.querySelectorAll('iframe').forEach(function(f){var s=f.src||'';var m=s.match(/player\\.vimeo\\.com\\/video\\/(\\d+)/);if(!m||!thumbs[m[1]])return;var img=document.createElement('img');img.src=thumbs[m[1]];img.style.cssText='position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block;border:0';if(f.parentNode)f.parentNode.replaceChild(img,f)});})();`
                }
              }
            }
          } catch { /* enrichment is best-effort, never block the screenshot */ }

          const api = new URL("https://api.screenshotone.com/take")
          api.searchParams.set("access_key", screenshotOneKey)
          api.searchParams.set("url", normalized)
          api.searchParams.set("full_page", "true")
          api.searchParams.set("format", "png")
          api.searchParams.set("viewport_width", String(vpWidth))
          api.searchParams.set("viewport_height", String(vpHeight))
          api.searchParams.set("device_scale_factor", String(vpDpr))
          if (isMobile) api.searchParams.set("viewport_mobile", "true")
          api.searchParams.set("block_ads", "true")
          api.searchParams.set("block_cookie_banners", "true")
          api.searchParams.set("block_chats", "true")
          api.searchParams.set("block_trackers", "true")
          api.searchParams.set("wait_until", "networkidle2")
          api.searchParams.set("delay", "7")
          api.searchParams.set("cache", "false")

          // Inline YouTube replacement (no API lookup needed — thumbnail URL
          // is predictable from the video ID).
          const youtubeScript = `document.querySelectorAll('iframe').forEach(function(f){var s=f.src||'';var m=s.match(/(?:youtube\\.com\\/embed|youtube-nocookie\\.com\\/embed)\\/([^?&\\/]+)/);if(!m)return;var img=document.createElement('img');img.src='https://img.youtube.com/vi/'+m[1]+'/hqdefault.jpg';img.style.cssText='position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block;border:0';if(f.parentNode)f.parentNode.replaceChild(img,f)});`
          const fullScript = (vimeoScript ?? "") + youtubeScript + (youvisitScript ?? "")
          if (fullScript) api.searchParams.set("scripts", fullScript)

          const resp = await fetch(api.toString())
          if (!resp.ok) {
            const text = await resp.text().catch(() => "")
            return res.status(502).json({
              error: "Screenshot service failed",
              detail: text.slice(0, 300) || resp.statusText,
            })
          }
          buf = Buffer.from(await resp.arrayBuffer())
        } else {
          // Microlink fallback (free tier, no key)
          const apiUrl = new URL("https://api.microlink.io/")
          apiUrl.searchParams.set("url", normalized)
          apiUrl.searchParams.set("screenshot", "true")
          apiUrl.searchParams.set("fullPage", "true")
          apiUrl.searchParams.set("type", "png")
          apiUrl.searchParams.set("waitUntil", "networkidle0")
          apiUrl.searchParams.set("meta", "false")
          apiUrl.searchParams.set("viewport.width", String(vpWidth))
          apiUrl.searchParams.set("viewport.height", String(vpHeight))
          apiUrl.searchParams.set("viewport.deviceScaleFactor", String(vpDpr))
          if (isMobile) apiUrl.searchParams.set("viewport.isMobile", "true")
          apiUrl.searchParams.set(
            "userAgent",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
          )
          apiUrl.searchParams.set("adblock", "true")
          apiUrl.searchParams.set(
            "hide",
            [
              'iframe[src*="cloudflarestream.com"]',
              'iframe[src*="videodelivery.net"]',
              'iframe[src*="mediadelivery.net"]',
              'iframe[src*="vdocipher"]',
              'iframe[src*="jwplatform"]',
              'iframe[src*="brightcove"]',
            ].join(",")
          )

          const headers: Record<string, string> = {}
          if (process.env.MICROLINK_API_KEY) headers["x-api-key"] = process.env.MICROLINK_API_KEY

          const metaResp = await fetch(apiUrl.toString(), { headers })
          if (!metaResp.ok) {
            const text = await metaResp.text().catch(() => "")
            return res.status(502).json({
              error: "Screenshot service failed",
              detail: text.slice(0, 300) || metaResp.statusText,
            })
          }
          const meta = await metaResp.json() as {
            status: string
            data?: { screenshot?: { url?: string } }
            message?: string
          }
          const shotUrl = meta?.data?.screenshot?.url
          if (meta.status !== "success" || !shotUrl) {
            return res.status(502).json({
              error: "Screenshot service returned no image",
              detail: meta?.message ?? "unknown",
            })
          }
          const imgResp = await fetch(shotUrl)
          if (!imgResp.ok) {
            return res.status(502).json({ error: "Failed to download screenshot image" })
          }
          buf = Buffer.from(await imgResp.arrayBuffer())
        }

        // Screenshot library: upload + record, best-effort. The UI reads
        // X-Capture-Stored to flag a capture that did not make it in.
        const record = await recordScreenshotCapture({
          url: normalized,
          viewport: isMobile ? "mobile" : "desktop",
          buf,
          provider: screenshotOneKey ? "screenshotone" : "microlink",
          userId: session?.userId ?? null,
          userName: session?.userName ?? null,
        })
        res.setHeader("X-Capture-Stored", record ? "true" : "false")
        if (record) res.setHeader("X-Capture-Id", record.id)
        res.setHeader("Access-Control-Expose-Headers", "X-Capture-Stored, X-Capture-Id")

        res.setHeader("Content-Type", "image/png")
        res.setHeader("Content-Length", buf.length.toString())
        res.setHeader("Cache-Control", "no-store")
        return res.status(200).send(buf)
      } catch (err: any) {
        console.error("[Screenshot] Capture failed:", err?.message || err)
        return res.status(502).json({
          error: "Screenshot capture failed",
          detail: err?.message ?? "unknown error",
        })
      }
    }

    // 404 for unmatched routes
    return res.status(404).json({ error: "Not found", path })

  } catch (error: any) {
    console.error("API Error:", error?.message || error, error?.stack)
    return res.status(500).json({ error: "Internal server error" })
  }
}

// Vercel config — disable bodyParser so multipart/form-data arrives as raw Buffer
// (Vercel's built-in parser corrupts binary data in multipart uploads)
// JSON bodies are manually parsed in the handler instead
export const config = {
  api: {
    bodyParser: false,
  },
}
