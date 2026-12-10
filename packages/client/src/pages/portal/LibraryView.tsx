/**
 * A client's photo library. Used by the client portal (My Photos) and by
 * Stamats staff working in a client's workspace; the caller supplies the
 * library client, so the scoping is decided server-side by who is asking.
 *
 * Each card is one photo: its untouched original plus, once edited and saved,
 * the finished version and the settings that made it. Opening a photo in the
 * toolkit restores those edits; the original underneath never changes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { CheckSquare, Download, ImageDown, Square, Trash2, Upload, X } from "lucide-react"
import { LIBRARY_SORTS, blockLabelsOf, displayName, readSavedEdits, sortPhotos, type ClientPreset, type LibraryClient, type LibraryPhoto, type LibrarySort } from "@/lib/portalLibrary"
import type { ToolkitHandoff } from "@/lib/toolkitApi"
import { toast } from "@/hooks/useToast"

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url) }
    img.onerror = () => { resolve(null); URL.revokeObjectURL(url) }
    img.src = url
  })
}

async function fetchFile(url: string, name: string, type: string): Promise<File> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(name)
  const blob = await res.blob()
  return new File([blob], name, { type: blob.type || type })
}

const ALL = "__all__"
const UNEDITED = "__unedited__"
const SORT_KEY = "portal-library-sort"

function loadSort(): LibrarySort {
  try {
    const v = localStorage.getItem(SORT_KEY)
    if (v && LIBRARY_SORTS.some((s) => s.id === v)) return v as LibrarySort
  } catch { /* storage blocked */ }
  return "newest"
}

export interface LibraryViewProps {
  library: LibraryClient
  presets: ClientPreset[]
  title: string
  subtitle: string
  onOpen: (items: ToolkitHandoff[]) => void
}

export function LibraryView({ library, presets, title, subtitle, onOpen }: LibraryViewProps) {
  const [images, setImages] = useState<LibraryPhoto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(0)
  const [dragOver, setDragOver] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [opening, setOpening] = useState(0)
  const [filter, setFilter] = useState(ALL)
  const [sort, setSort] = useState<LibrarySort>(loadSort)
  useEffect(() => { try { localStorage.setItem(SORT_KEY, sort) } catch { /* storage blocked */ } }, [sort])
  const inputRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try {
      setImages(await library.list())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the photos")
    }
  }, [library])

  useEffect(() => { void load() }, [load])

  const blocks = useMemo(() => blockLabelsOf(images ?? [], presets), [images, presets])
  const visible = useMemo(() => {
    const list = images ?? []
    const filtered = filter === ALL ? list
      : filter === UNEDITED ? list.filter((p) => !p.edited)
      : list.filter((p) => p.edited?.blockLabel === filter)
    return sortPhotos(filtered, sort, presets)
  }, [images, filter, sort, presets])

  // "By block" shows a heading per block, so everyone reads the library the same way.
  const groups = useMemo(() => {
    if (sort !== "block") return [{ key: "all", label: null as string | null, items: visible }]
    const out: { key: string; label: string | null; items: LibraryPhoto[] }[] = []
    for (const p of visible) {
      const label = p.edited?.blockLabel ?? "Not sized yet"
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(p)
      else out.push({ key: label, label, items: [p] })
    }
    return out
  }, [visible, sort])

  // A filter whose last photo was deleted falls back to everything.
  useEffect(() => {
    if (filter !== ALL && filter !== UNEDITED && !blocks.includes(filter)) setFilter(ALL)
  }, [blocks, filter])

  // Drop ids that are no longer listed or no longer visible.
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const live = new Set(visible.map((i) => i.id))
      const next = new Set([...prev].filter((id) => live.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [visible])

  const selectedImages = useMemo(() => visible.filter((i) => selected.has(i.id)), [visible, selected])

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const selectAll = () => setSelected(new Set(visible.map((i) => i.id)))
  const clearSelection = () => setSelected(new Set())

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name))
    if (!list.length) return
    setUploading(list.length)
    let ok = 0
    for (const f of list) {
      try {
        const dims = await imageSize(f)
        await library.saveFile(f, f.name, { role: "original", width: dims?.width ?? null, height: dims?.height ?? null })
        ok++
      } catch (err) {
        const msg = err instanceof Error ? err.message : "upload failed"
        toast.error(/JPEG, PNG/.test(msg) ? `${f.name}: open it in the toolkit first to convert it, then save` : `${f.name}: ${msg}`)
      }
      setUploading((n) => n - 1)
    }
    if (ok) toast.success(`Uploaded ${ok} image${ok === 1 ? "" : "s"}`)
    await load()
  }

  /** Fetch each original (and its last edits) and hand them to the toolkit together. */
  const openMany = async (items: LibraryPhoto[]) => {
    const usable = items.filter((i) => i.url)
    if (!usable.length) return
    setOpening(usable.length)
    try {
      const handoffs = await Promise.all(
        usable.map(async (p): Promise<ToolkitHandoff> => {
          const file = await fetchFile(p.url as string, p.filename, p.mimeType)
          const edits = readSavedEdits(p.edited?.edits)
          const working = edits?.hasWorking && p.working?.url
            ? await fetchFile(p.working.url, p.working.filename, p.working.mimeType)
            : null
          return { file, library: { photoId: p.id, working, edits } }
        }),
      )
      clearSelection()
      onOpen(handoffs)
    } catch (err) {
      toast.error(err instanceof Error ? `Could not open ${err.message}` : "Could not open those photos")
    } finally {
      setOpening(0)
    }
  }

  const download = async (id: string) => {
    try {
      window.location.href = await library.downloadUrl(id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed")
    }
  }

  const remove = async (p: LibraryPhoto) => {
    const what = p.edited ? `${p.edited.filename} and its original` : p.filename
    if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return
    try {
      await library.remove(p.id)
      setImages((cur) => (cur ?? []).filter((i) => i.id !== p.id))
      toast.success("Deleted")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed")
    }
  }

  const count = selected.size
  const allSelected = visible.length > 0 && count === visible.length
  const chip = (key: string, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setFilter(key)}
      aria-pressed={filter === key}
      className={`h-7 px-3 rounded-full text-[12px] font-medium border transition-colors ${filter === key
        ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white"
        : "bg-white text-slate-600 border-black/[0.08] hover:border-slate-400 dark:bg-slate-900 dark:text-slate-300 dark:border-white/[0.1]"}`}
    >
      {label}
    </button>
  )

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h1>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); void upload(e.dataTransfer.files) }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors mb-6 ${dragOver ? "border-[#C41230] bg-[#C41230]/5" : "border-slate-300 dark:border-slate-700 hover:border-slate-400"}`}
      >
        <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = "" }} />
        <Upload size={22} className="mx-auto mb-2 text-slate-400" />
        <p className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
          {uploading > 0 ? `Uploading ${uploading}...` : "Drop images here or click to upload"}
        </p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">JPEG, PNG, WebP or GIF, up to 25 MB each</p>
      </div>

      {error && <p className="text-[13px] text-red-600 mb-4">{error}</p>}
      {images === null && !error && <p className="text-[13px] text-slate-500">Loading...</p>}
      {images && images.length === 0 && (
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Nothing saved yet. Save from the toolkit, or upload files above.</p>
      )}

      {images && images.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {blocks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by block">
                {chip(ALL, `All (${images.length})`)}
                {blocks.map((b) => chip(b, b))}
                {chip(UNEDITED, "Not sized yet")}
              </div>
            )}
            <label className="ml-auto inline-flex items-center gap-2 text-[12px] font-medium text-slate-600 dark:text-slate-300">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as LibrarySort)}
                className="h-8 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-slate-900 px-2 text-[12px] text-slate-800 dark:text-slate-100 outline-none focus:border-[#C41230]/60"
              >
                {LIBRARY_SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 mb-3">
            <button
              type="button"
              onClick={() => (allSelected ? clearSelection() : selectAll())}
              disabled={visible.length === 0}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#C41230] disabled:opacity-50"
            >
              {allSelected ? <CheckSquare size={14} /> : <Square size={14} />}
              {allSelected ? "Clear selection" : `Select all ${visible.length}`}
            </button>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              {count > 0 ? `${count} selected` : "Tap a photo to select it"}
            </p>
          </div>

          {count > 0 && (
            <div className="sticky top-16 z-30 mb-4 flex items-center gap-3 rounded-xl bg-slate-900 dark:bg-white px-4 py-2.5 shadow-lg">
              <span className="text-[13px] font-medium text-white dark:text-slate-900">
                {count} photo{count === 1 ? "" : "s"} selected
              </span>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openMany(selectedImages)}
                  disabled={opening > 0}
                  className="h-8 px-3 rounded-lg text-[12px] font-semibold bg-[#C41230] text-white hover:bg-[#a30f28] disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <ImageDown size={13} />
                  {opening > 0 ? `Opening ${opening}...` : `Open ${count} in toolkit`}
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Clear selection"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 dark:text-slate-500 hover:text-white dark:hover:text-slate-900"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {visible.length === 0 && <p className="text-[13px] text-slate-500 dark:text-slate-400">No photos in this group.</p>}

          {groups.map((g) => (
          <section key={g.key} className="mb-6">
          {g.label && (
            <h2 className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mb-2">
              {g.label} <span className="font-normal text-slate-500 dark:text-slate-400">({g.items.length})</span>
            </h2>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {g.items.map((p) => {
              const isSelected = selected.has(p.id)
              const shown = p.edited ?? p
              return (
                <div
                  key={p.id}
                  className={`group bg-white dark:bg-slate-900 rounded-xl border overflow-hidden shadow-sm transition-colors ${isSelected ? "border-[#C41230] ring-2 ring-[#C41230]/30" : "border-black/[0.06] dark:border-white/[0.08]"}`}
                >
                  <button
                    type="button"
                    onClick={() => toggle(p.id)}
                    aria-pressed={isSelected}
                    aria-label={`${isSelected ? "Deselect" : "Select"} ${shown.filename}`}
                    className="relative block w-full aspect-square bg-[repeating-conic-gradient(#e2e8f0_0_25%,transparent_0_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#1e293b_0_25%,transparent_0_50%)] overflow-hidden"
                  >
                    {shown.url
                      ? <img src={shown.url} alt={shown.filename} className="w-full h-full object-contain" loading="lazy" />
                      : <span className="text-[11px] text-slate-400">No preview</span>}
                    <span
                      className={`absolute top-2 left-2 w-6 h-6 rounded-md flex items-center justify-center border transition-all ${isSelected ? "bg-[#C41230] border-[#C41230] text-white" : "bg-white/90 dark:bg-slate-900/90 border-black/10 dark:border-white/20 text-transparent group-hover:text-slate-400"}`}
                    >
                      <CheckSquare size={14} />
                    </span>
                    {p.edited && (
                      <span className="absolute top-2 right-2 max-w-[70%] truncate rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {p.edited.blockLabel ?? "Edited"}
                      </span>
                    )}
                  </button>
                  <div className="p-2.5">
                    <p className="text-[12px] font-medium text-slate-900 dark:text-white truncate" title={displayName(p)}>{displayName(p)}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {fmtBytes(shown.sizeBytes)}{shown.width && shown.height ? ` · ${shown.width}×${shown.height}` : ""}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {p.edited ? "Saved" : "Uploaded"} {new Date(p.updatedAt || shown.createdAt).toLocaleDateString()}
                      {p.savedBy ? ` by ${p.mine ? "you" : p.savedBy}` : p.mine ? " by you" : ""}
                    </p>
                    <div className="flex items-center gap-1 mt-2">
                      <button type="button" onClick={() => void openMany([p])} disabled={opening > 0} className="flex-1 h-8 rounded-lg text-[11px] font-medium bg-slate-900 text-white dark:bg-white dark:text-slate-900 flex items-center justify-center gap-1 disabled:opacity-60"><ImageDown size={12} /> {p.edited ? "Edit" : "Open in toolkit"}</button>
                      <button type="button" onClick={() => void download(shown.id)} aria-label={`Download ${shown.filename}`} title="Download" className="w-8 h-8 rounded-lg border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#C41230]"><Download size={13} /></button>
                      <button type="button" onClick={() => void remove(p)} aria-label={`Delete ${shown.filename}`} title="Delete" className="w-8 h-8 rounded-lg border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-red-600"><Trash2 size={13} /></button>
                    </div>
                    {p.edited && (
                      <button type="button" onClick={() => void download(p.id)} className="mt-1.5 text-[11px] font-medium text-slate-500 hover:text-[#C41230] dark:text-slate-400">
                        Download original ({p.width && p.height ? `${p.width}×${p.height}` : fmtBytes(p.sizeBytes)})
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          </section>
          ))}
        </>
      )}
    </main>
  )
}
