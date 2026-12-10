import { describe, expect, it } from "vitest"
import { cleanFilename, groupLibrary, isClientKey, parseCommit, storageKeyFor, toolsOf, exportAllowed, type StoredRow } from "../../../../../api/_portalLib.js"

const CLIENT = "6939d244-fbb7-4cf7-8e83-84ce160c3b71"
const OTHER = "11111111-2222-4333-8444-555555555555"
const U1 = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
const ORIG = "0e0e0e0e-1111-4222-8333-444444444444"

describe("storage keys", () => {
  it("mints keys inside the client folder that the client may commit", () => {
    const key = storageKeyFor(CLIENT, "image/jpeg", U1)
    expect(key).toBe(`${CLIENT}/${U1}.jpg`)
    expect(isClientKey(key, CLIENT)).toBe(true)
  })

  it("refuses another client's folder, traversal and odd shapes", () => {
    expect(isClientKey(`${OTHER}/${U1}.jpg`, CLIENT)).toBe(false)
    expect(isClientKey(`${CLIENT}/../${OTHER}/${U1}.jpg`, CLIENT)).toBe(false)
    expect(isClientKey(`${CLIENT}/${U1}.svg`, CLIENT)).toBe(false)
    expect(isClientKey(`${CLIENT}/photo.jpg`, CLIENT)).toBe(false)
    expect(isClientKey(42, CLIENT)).toBe(false)
  })
})

describe("parseCommit", () => {
  const key = `${CLIENT}/${U1}.webp`

  it("accepts a plain original", () => {
    const r = parseCommit({ key, filename: "campus.webp", role: "original", width: 1200, height: 800 }, CLIENT)
    expect(r).toEqual({ ok: true, value: { key, filename: "campus.webp", role: "original", sourceId: null, edits: null, blockLabel: null, width: 1200, height: 800 } })
  })

  it("defaults the role to original", () => {
    const r = parseCommit({ key, filename: "a.webp" }, CLIENT)
    expect(r.ok && r.value.role).toBe("original")
  })

  it("accepts an export with its source, edits and block label", () => {
    const edits = { v: 1, outputWidth: 1920, outputHeight: 822, format: "webp" }
    const r = parseCommit({ key, filename: "what-is-coe-like.webp", role: "export", sourceId: ORIG, edits, blockLabel: " Image Slide Showcase " }, CLIENT)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.sourceId).toBe(ORIG)
      expect(r.value.edits).toEqual(edits)
      expect(r.value.blockLabel).toBe("Image Slide Showcase")
    }
  })

  it("refuses an edited save without a valid source", () => {
    expect(parseCommit({ key, role: "export" }, CLIENT)).toEqual({ ok: false, error: "An edited save needs the original it came from" })
    expect(parseCommit({ key, role: "working", sourceId: "nope" }, CLIENT).ok).toBe(false)
  })

  it("refuses an original that claims a source or edits", () => {
    expect(parseCommit({ key, role: "original", sourceId: ORIG }, CLIENT).ok).toBe(false)
    expect(parseCommit({ key, role: "original", edits: { v: 1 } }, CLIENT).ok).toBe(false)
  })

  it("refuses unknown roles, foreign keys and oversized or malformed edits", () => {
    expect(parseCommit({ key, role: "thumbnail" }, CLIENT).ok).toBe(false)
    expect(parseCommit({ key: `${OTHER}/${U1}.webp` }, CLIENT)).toEqual({ ok: false, error: "Invalid upload key" })
    expect(parseCommit({ key, role: "export", sourceId: ORIG, edits: [1, 2] }, CLIENT).ok).toBe(false)
    expect(parseCommit({ key, role: "export", sourceId: ORIG, edits: { blob: "x".repeat(25_000) } }, CLIENT)).toEqual({ ok: false, error: "Edits too large" })
  })

  it("drops nonsense dimensions instead of storing them", () => {
    const r = parseCommit({ key, width: -5, height: "abc" }, CLIENT)
    expect(r.ok && [r.value.width, r.value.height]).toEqual([null, null])
  })
})

describe("cleanFilename", () => {
  it("keeps readable names and strips path tricks", () => {
    expect(cleanFilename("what-is-coe-like-get-involved.webp")).toBe("what-is-coe-like-get-involved.webp")
    expect(cleanFilename("../../etc/passwd")).toBe(".._.._etc_passwd")
    expect(cleanFilename("")).toBe("image")
    expect(cleanFilename(undefined)).toBe("image")
  })
})

describe("groupLibrary", () => {
  const row = (over: Partial<StoredRow>): StoredRow => ({
    id: ORIG, storage_key: `${CLIENT}/${ORIG}.jpg`, filename: "campus.jpg", mime_type: "image/jpeg", size_bytes: 1000,
    width: 4000, height: 3000, created_at: "2026-12-10T00:00:00Z", user_id: U1, role: "original", source_id: null,
    edits: null, block_label: null, staff_email: null, ...over,
  })
  const url = (k: string) => `https://signed/${k}`

  it("nests the export and working file under their original", () => {
    const rows = [
      row({}),
      row({ id: "e1", storage_key: "k-export", filename: "hero.webp", role: "export", source_id: ORIG, edits: { v: 1 }, block_label: "Homepage Banner", width: 1280, height: 720 }),
      row({ id: "w1", storage_key: "k-working", role: "working", source_id: ORIG }),
    ]
    const [photo, ...rest] = groupLibrary(rows, U1, url)
    expect(rest).toEqual([])
    expect(photo!.id).toBe(ORIG)
    expect(photo!.mine).toBe(true)
    expect(photo!.url).toBe(`https://signed/${CLIENT}/${ORIG}.jpg`)
    expect(photo!.edited).toMatchObject({ id: "e1", filename: "hero.webp", blockLabel: "Homepage Banner", edits: { v: 1 }, width: 1280, url: "https://signed/k-export" })
    expect(photo!.working).toMatchObject({ id: "w1", url: "https://signed/k-working" })
  })

  it("treats rows saved before this change as unedited originals", () => {
    const [photo] = groupLibrary([row({})], null, url)
    expect(photo!.edited).toBeNull()
    expect(photo!.working).toBeNull()
    expect(photo!.mine).toBe(false)
  })

  it("labels staff saves as Stamats", () => {
    const [photo] = groupLibrary([row({ user_id: null, staff_email: "eric.yerke@stamats.com" })], null, url)
    expect(photo!.savedBy).toBe("Stamats")
  })

  it("credits and dates the current version, so everyone can sort by latest work", () => {
    const rows = [
      row({ user_name: "Kelly" }),
      row({ id: "e1", storage_key: "k", role: "export", source_id: ORIG, user_name: "Sam", created_at: "2026-12-11T09:00:00Z" }),
    ]
    const [photo] = groupLibrary(rows, null, url)
    expect(photo!.savedBy).toBe("Sam")
    expect(photo!.updatedAt).toBe("2026-12-11T09:00:00Z")
    const [plain] = groupLibrary([row({ user_name: "Kelly" })], null, url)
    expect(plain!.savedBy).toBe("Kelly")
    expect(plain!.updatedAt).toBe("2026-12-10T00:00:00Z")
  })

  it("reads an edit recipe stored as a JSON string by the first build", () => {
    const rows = [
      row({}),
      row({ id: "e1", storage_key: "k", role: "export", source_id: ORIG, edits: '{"v":1,"outputWidth":800}' as unknown as Record<string, unknown> }),
    ]
    const [photo] = groupLibrary(rows, null, url)
    expect(photo!.edited!.edits).toEqual({ v: 1, outputWidth: 800 })
  })
})

describe("client toolkit limits", () => {
  it("means no limits when a client has no settings row", () => {
    expect(toolsOf(undefined)).toEqual({ enhance: true, help: true, altText: true, formats: null })
    expect(toolsOf({ enhance_enabled: true, help_enabled: true, formats: null })).toEqual({ enhance: true, help: true, altText: true, formats: null })
  })

  it("reads Coe's row: WebP only, no enhance, no help, no alt text", () => {
    expect(toolsOf({ enhance_enabled: false, help_enabled: false, alt_text_enabled: false, formats: ["webp"] })).toEqual({ enhance: false, help: false, altText: false, formats: ["webp"] })
  })

  it("ignores unknown formats", () => {
    expect(toolsOf({ formats: ["gif", "webp"] }).formats).toEqual(["webp"])
    expect(toolsOf({ formats: ["gif"] }).formats).toBeNull()
  })

  it("holds only the finished export to the allowed formats", () => {
    const coe = toolsOf({ formats: ["webp"] })
    expect(exportAllowed(coe, "export", "image/webp")).toBe(true)
    expect(exportAllowed(coe, "export", "image/png")).toBe(false)
    expect(exportAllowed(coe, "export", "image/jpeg")).toBe(false)
    expect(exportAllowed(coe, "working", "image/png")).toBe(true)
    expect(exportAllowed(coe, "original", "image/jpeg")).toBe(true)
    expect(exportAllowed(toolsOf(null), "export", "image/png")).toBe(true)
  })
})
