import { describe, expect, it } from "vitest"
import { blockLabelsOf, createLibraryClient, readSavedEdits, sortPhotos, tidyName, type LibraryPhoto } from "../../../../client/src/lib/portalLibrary.js"

describe("tidyName (naming guide)", () => {
  it("turns a page title and description into Coe's style", () => {
    expect(tidyName("What is Coe Like Get Involved")).toBe("what-is-coe-like-get-involved")
    expect(tidyName("what-is-coe-like-get-involved")).toBe("what-is-coe-like-get-involved")
    expect(tidyName("  Admissions: Visit & Tour  ")).toBe("admissions-visit-and-tour")
    expect(tidyName("Coe's Café_hero__image")).toBe("coes-cafe-hero-image")
  })

  it("never returns an empty name", () => {
    expect(tidyName("???")).toBe("???")
  })
})

describe("readSavedEdits", () => {
  const good = { v: 1, fileName: "hero.jpg", outputWidth: 1280, outputHeight: 720, format: "webp", quality: 82, fixedSize: true, cropApplied: true, hasWorking: true, altText: "Students", blockLabel: "Homepage Banner", frame: { borderOn: false } }

  it("reads a valid record", () => {
    expect(readSavedEdits(good)).toEqual(good)
  })

  it("treats junk as no edits rather than crashing", () => {
    expect(readSavedEdits(null)).toBeNull()
    expect(readSavedEdits({ v: 2 })).toBeNull()
    expect(readSavedEdits({ ...good, outputWidth: 0 })).toBeNull()
    expect(readSavedEdits("x")).toBeNull()
  })

  it("clamps and defaults the soft fields", () => {
    const e = readSavedEdits({ ...good, format: "tiff", quality: 400, blockLabel: "", fileName: "" })
    expect(e).toMatchObject({ format: "webp", quality: 100, blockLabel: null, fileName: "image" })
  })
})

describe("blockLabelsOf", () => {
  const photo = (label: string | null): LibraryPhoto => ({
    id: Math.random().toString(), filename: "a.jpg", mimeType: "image/jpeg", sizeBytes: 1, width: 1, height: 1, createdAt: "", url: null,
    mine: true, savedBy: null, updatedAt: "", working: null,
    edited: label === undefined ? null : { id: "e", filename: "a.webp", mimeType: "image/webp", sizeBytes: 1, width: 1, height: 1, createdAt: "", url: null, edits: null, blockLabel: label },
  })
  it("lists used blocks in preset order, then any others", () => {
    const presets = [{ id: "1", label: "Homepage Banner", width: 1, height: 1, note: null }, { id: "2", label: "Card Image", width: 1, height: 1, note: null }]
    expect(blockLabelsOf([photo("Card Image"), photo("Retired Block"), photo("Homepage Banner"), photo(null)], presets))
      .toEqual(["Homepage Banner", "Card Image", "Retired Block"])
  })
})

describe("createLibraryClient.saveFile", () => {
  it("gets a signed URL, uploads straight to storage, then commits", async () => {
    const calls: { path: string; body?: unknown }[] = []
    const puts: { url: string; size: number }[] = []
    const fetcher = async (path: string, init?: RequestInit) => {
      calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      if (path === "/images/upload-url") return new Response(JSON.stringify({ key: "c/u.webp", signedUrl: "https://store/sign" }), { status: 200 })
      if (path === "/images/commit") return new Response(JSON.stringify({ image: { id: "row-1" } }), { status: 201 })
      return new Response("{}", { status: 404 })
    }
    const lib = createLibraryClient(fetcher, async (url, blob) => { puts.push({ url, size: blob.size }); return new Response(null, { status: 200 }) })
    const id = await lib.saveFile(new Blob(["abc"], { type: "image/webp" }), "hero.webp", { role: "export", sourceId: "orig-1", blockLabel: "Homepage Banner", width: 1280, height: 720, clearWorking: true })
    expect(id).toBe("row-1")
    expect(puts).toEqual([{ url: "https://store/sign", size: 3 }])
    expect(calls[0]).toEqual({ path: "/images/upload-url", body: { mime: "image/webp", size: 3 } })
    expect(calls[1]).toEqual({ path: "/images/commit", body: { key: "c/u.webp", filename: "hero.webp", role: "export", sourceId: "orig-1", edits: null, blockLabel: "Homepage Banner", width: 1280, height: 720, clearWorking: true } })
  })

  it("refuses unsupported types before uploading anything", async () => {
    let called = false
    const lib = createLibraryClient(async () => { called = true; return new Response("{}") })
    await expect(lib.saveFile(new Blob(["x"], { type: "image/tiff" }), "a.tiff", { role: "original" })).rejects.toThrow(/JPEG, PNG/)
    expect(called).toBe(false)
  })

  it("surfaces the server's error message and does not commit after a failed upload", async () => {
    const paths: string[] = []
    const lib = createLibraryClient(
      async (path) => { paths.push(path); return new Response(JSON.stringify({ key: "k", signedUrl: "u" }), { status: 200 }) },
      async () => new Response(null, { status: 403 }),
    )
    await expect(lib.saveFile(new Blob(["x"], { type: "image/png" }), "a.png", { role: "original" })).rejects.toThrow("Upload failed (403)")
    expect(paths).toEqual(["/images/upload-url"])
  })
})

describe("sortPhotos", () => {
  const p = (name: string, updatedAt: string, block: string | null = null): LibraryPhoto => ({
    id: name, filename: `${name}.jpg`, mimeType: "image/jpeg", sizeBytes: 1, width: 1, height: 1, createdAt: updatedAt, url: null,
    mine: false, savedBy: null, updatedAt, working: null,
    edited: block ? { id: `e-${name}`, filename: `${name}.webp`, mimeType: "image/webp", sizeBytes: 1, width: 1, height: 1, createdAt: updatedAt, url: null, edits: null, blockLabel: block } : null,
  })
  const presets = [{ id: "1", label: "Homepage Banner", width: 1, height: 1, note: null }, { id: "2", label: "Card Image", width: 1, height: 1, note: null }]
  const photos = [
    p("card-old", "2026-12-01T00:00:00Z", "Card Image"),
    p("Hero-10", "2026-12-05T00:00:00Z", "Homepage Banner"),
    p("raw", "2026-12-09T00:00:00Z"),
    p("hero-9", "2026-12-03T00:00:00Z", "Homepage Banner"),
  ]
  const ids = (l: LibraryPhoto[]) => l.map((x) => x.id)

  it("newest and oldest use the latest save", () => {
    expect(ids(sortPhotos(photos, "newest"))).toEqual(["raw", "Hero-10", "hero-9", "card-old"])
    expect(ids(sortPhotos(photos, "oldest"))).toEqual(["card-old", "hero-9", "Hero-10", "raw"])
  })

  it("name sorts the shown name, case-blind and number-aware", () => {
    expect(ids(sortPhotos(photos, "name"))).toEqual(["card-old", "hero-9", "Hero-10", "raw"])
  })

  it("by block follows the client's preset order, unsized last", () => {
    expect(ids(sortPhotos(photos, "block", presets))).toEqual(["Hero-10", "hero-9", "card-old", "raw"])
  })

  it("does not reorder the caller's array", () => {
    const copy = [...photos]
    sortPhotos(photos, "name")
    expect(photos).toEqual(copy)
  })
})
