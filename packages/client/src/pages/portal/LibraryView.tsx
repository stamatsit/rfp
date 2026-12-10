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
import { Check, CheckSquare, Download, ImageDown, LayoutGrid, List, Search, Square, Trash2, Upload, X } from "lucide-react"
import { LIBRARY_SORTS, blockLabelsOf, displayName, readSavedEdits, sortPhotos, type ClientPreset, type LibraryClient, type LibraryPhoto, type LibrarySort } from "@/lib/portalLibrary"
import type { ToolkitHandoff } from "@/lib/toolkitApi"
import { toast } from "@/hooks/useToast"
import { confirmDialog } from "@/lib/confirmDialog"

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
const VIEW_KEY = "portal-library-view"
type LibraryLayout = "grid" | "list"

function loadView(): LibraryLayout {
  try { if (localStorage.getItem(VIEW_KEY) === "list") return "list" } catch { /* storage blocked */ }
  return "grid"
}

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
  const [query, setQuery] = useState("")
  const [view, setView] = useState<LibraryLayout>(loadView)
  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view) } catch { /* storage blocked */ } }, [view])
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
    const q = query.trim().toLowerCase()
    const matched = q
      ? filtered.filter((p) => `${displayName(p)} ${p.filename} ${p.edited?.blockLabel ?? ""}`.toLowerCase().includes(q))
      : filtered
    return sortPhotos(matched, sort, presets)
  }, [images, filter, sort, presets, query])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of images ?? []) {
      const k = p.edited ? p.edited.blockLabel ?? "" : UNEDITED
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }, [images])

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
    if (!(await confirmDialog({ title: `Delete ${what}?`, body: "This cannot be undone.", confirmLabel: "Delete", danger: true }))) return
    try {
      await library.remove(p.id)
      setImages((cur) => (cur ?? []).filter((i) => i.id !== p.id))
      toast.success("Deleted")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed")
    }
  }

  const [busy, setBusy] = useState(false)
  const downloadMany = async (items: LibraryPhoto[]) => {
    setBusy(true)
    try {
      for (const p of items) {
        const a = document.createElement("a")
        a.href = await library.downloadUrl((p.edited ?? p).id)
        a.download = ""
        document.body.appendChild(a); a.click(); a.remove()
        await new Promise((r) => setTimeout(r, 400))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed")
    } finally { setBusy(false) }
  }
  const removeMany = async (items: LibraryPhoto[]) => {
    if (!items.length) return
    if (!(await confirmDialog({ title: `Delete ${items.length} photo${items.length === 1 ? "" : "s"}?`, body: "Edited versions and their originals are both removed. This cannot be undone.", confirmLabel: "Delete", danger: true }))) return
    setBusy(true)
    let ok = 0
    for (const p of items) {
      try { await library.remove(p.id); ok++ } catch { /* reported below */ }
    }
    setBusy(false)
    if (ok < items.length) toast.error(`${items.length - ok} could not be deleted`)
    if (ok) toast.success(`Deleted ${ok}`)
    await load()
  }

  const count = selected.size
  const allSelected = visible.length > 0 && count === visible.length
  const chip = (key: string, label: string, n: number) => (
    <button
      key={key}
      type="button"
      onClick={() => setFilter(key)}
      aria-pressed={filter === key}
      className={`h-8 pl-3 pr-2.5 rounded-full text-[12.5px] font-medium border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${filter === key
        ? "bg-[#0c0e13] text-white border-[#0c0e13] dark:bg-white dark:text-slate-900 dark:border-white"
        : "bg-white text-slate-700 border-black/[0.08] hover:border-slate-400 dark:bg-slate-900 dark:text-slate-300 dark:border-white/[0.1]"}`}
    >
      {label}
      <span className={`text-[11px] tabular-nums ${filter === key ? "text-white/60 dark:text-slate-500" : "text-slate-400"}`}>{n}</span>
    </button>
  )
  const total = images?.length ?? 0
  const iconBtn = "w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
  const metaOf = (p: LibraryPhoto) => {
    const shown = p.edited ?? p
    return `${shown.width && shown.height ? `${shown.width} × ${shown.height} · ` : ""}${fmtBytes(shown.sizeBytes)}`
  }
  const whenOf = (p: LibraryPhoto) => {
    const shown = p.edited ?? p
    return `${p.edited ? "Saved" : "Uploaded"} ${new Date(p.updatedAt || shown.createdAt).toLocaleDateString()}${p.savedBy ? ` by ${p.mine ? "you" : p.savedBy}` : p.mine ? " by you" : ""}`
  }
  const badge = (p: LibraryPhoto) => p.edited
    ? <span className="max-w-full truncate rounded-md bg-[#0c0e13]/80 backdrop-blur px-1.5 py-0.5 text-[10.5px] font-medium text-white">{p.edited.blockLabel ?? "Edited"}</span>
    : <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 ring-1 ring-black/[0.06]">Not sized yet</span>

  return (
    <main
      className="min-h-[calc(100vh-56px)]"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true) } }}
      onDragLeave={(e) => { if (!e.relatedTarget) setDragOver(false) }}
      onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDragOver(false); void upload(e.dataTransfer.files) }}
    >
      <input ref={inputRef} type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = "" }} />

      <div className="sticky top-14 z-30 bg-[#f3f2ef]/90 dark:bg-slate-950/90 backdrop-blur border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-5 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="min-w-0 mr-auto">
              <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.02em] text-[#0c0e13] dark:text-white">
                {title}
                {total > 0 && <span className="ml-2 text-[14px] font-normal tracking-normal text-slate-400 tabular-nums">{total}</span>}
              </h1>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label className="relative flex-1 sm:flex-none">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search photos"
                  aria-label="Search photos"
                  className="h-9 w-full sm:w-[220px] rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-slate-900 pl-8 pr-3 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#C41230]/60 focus:ring-2 focus:ring-[#C41230]/15"
                />
              </label>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading > 0}
                className="h-9 px-3.5 rounded-lg bg-[#C41230] hover:bg-[#a50e27] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm disabled:opacity-70"
              >
                <Upload size={14} />
                {uploading > 0 ? `Uploading ${uploading}...` : "Upload"}
              </button>
            </div>
          </div>

          {total > 0 && (
            <div className="mt-3 flex items-center gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto -mx-1 px-1 py-0.5 [scrollbar-width:none]" role="group" aria-label="Filter by block">
                {chip(ALL, "All", total)}
                {blocks.map((b) => chip(b, b, counts.get(b) ?? 0))}
                {(counts.get(UNEDITED) ?? 0) > 0 && chip(UNEDITED, "Not sized yet", counts.get(UNEDITED) ?? 0)}
              </div>
              <div className="ml-auto flex items-center gap-2 shrink-0">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as LibrarySort)}
                  aria-label="Sort"
                  className="h-8 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-slate-900 px-2 text-[12.5px] text-slate-800 dark:text-slate-100 outline-none focus:border-[#C41230]/60"
                >
                  {LIBRARY_SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <div className="hidden sm:flex p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08]" role="group" aria-label="Layout">
                  <button type="button" onClick={() => setView("grid")} aria-pressed={view === "grid"} aria-label="Grid" title="Grid" className={`w-8 h-7 rounded-md flex items-center justify-center ${view === "grid" ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500"}`}><LayoutGrid size={14} /></button>
                  <button type="button" onClick={() => setView("list")} aria-pressed={view === "list"} aria-label="List" title="List" className={`w-8 h-7 rounded-md flex items-center justify-center ${view === "list" ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500"}`}><List size={14} /></button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5">
        {error && <p className="text-[13px] text-red-600 mb-4">{error}</p>}
        {images === null && !error && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4" aria-label="Loading">
            {Array.from({ length: 10 }, (_, i) => <div key={i} className="aspect-[4/3] rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}
          </div>
        )}

        {images && images.length === 0 && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 px-6 py-16 text-center hover:border-slate-400 transition-colors"
          >
            <span className="mx-auto mb-4 w-12 h-12 rounded-xl bg-[#0c0e13] text-white flex items-center justify-center"><Upload size={18} /></span>
            <span className="block text-[15px] font-semibold text-slate-900 dark:text-white">Nothing saved yet</span>
            <span className="block mt-1 text-[13px] text-slate-500 dark:text-slate-400">Save a photo from the toolkit, or drop files anywhere on this page. JPEG, PNG, WebP or GIF, up to 25 MB each.</span>
          </button>
        )}

        {images && images.length > 0 && (
          <>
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
                {count > 0 ? `${count} selected` : "Drop files anywhere to upload"}
              </p>
            </div>

            {visible.length === 0 && (
              <p className="py-12 text-center text-[13px] text-slate-500 dark:text-slate-400">
                {query.trim() ? `No photos match "${query.trim()}".` : "No photos in this group."}
              </p>
            )}

            {groups.map((g) => (
              <section key={g.key} className="mb-7">
                {g.label && (
                  <h2 className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 mb-2.5">
                    {g.label} <span className="font-normal text-slate-400 tabular-nums">{g.items.length}</span>
                  </h2>
                )}
                {view === "grid" ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {g.items.map((p) => {
                      const isSelected = selected.has(p.id)
                      const shown = p.edited ?? p
                      return (
                        <div
                          key={p.id}
                          className={`group relative bg-white dark:bg-slate-900 rounded-[14px] overflow-hidden transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 motion-reduce:transform-none ${isSelected ? "ring-2 ring-[#C41230] shadow-md" : "ring-1 ring-black/[0.07] dark:ring-white/[0.08] shadow-[0_1px_2px_rgba(12,14,19,.04)] hover:shadow-[0_10px_28px_-12px_rgba(12,14,19,.28)]"}`}
                        >
                          <div className="relative aspect-[4/3] bg-[#ecebe7] dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => toggle(p.id)}
                              aria-pressed={isSelected}
                              aria-label={`${isSelected ? "Deselect" : "Select"} ${shown.filename}`}
                              className="absolute inset-0 flex items-center justify-center p-2.5"
                            >
                              {shown.url
                                ? <img src={shown.url} alt={shown.filename} className="max-w-full max-h-full object-contain rounded-[3px] shadow-[0_2px_10px_-2px_rgba(12,14,19,.3)] transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transform-none" loading="lazy" />
                                : <span className="text-[11px] text-slate-400">No preview</span>}
                            </button>
                            <span
                              className={`pointer-events-none absolute top-2 left-2 w-[22px] h-[22px] rounded-md flex items-center justify-center border transition-opacity ${isSelected ? "bg-[#C41230] border-[#C41230] text-white" : "bg-white/95 border-black/15 text-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`}
                            >
                              <Check size={13} strokeWidth={3} />
                            </span>
                            <span className="pointer-events-none absolute top-2 right-2 max-w-[68%] flex">{badge(p)}</span>
                            <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                              <button type="button" onClick={() => void openMany([p])} disabled={opening > 0} className="flex-1 h-8 rounded-lg text-[12px] font-semibold bg-[#0c0e13] text-white flex items-center justify-center gap-1.5 shadow-md disabled:opacity-60"><ImageDown size={13} /> {p.edited ? "Edit" : "Open"}</button>
                              <button type="button" onClick={() => void download(shown.id)} aria-label={`Download ${shown.filename}`} title="Download" className={`${iconBtn} bg-white text-slate-700 hover:text-[#C41230] shadow-md`}><Download size={14} /></button>
                              <button type="button" onClick={() => void remove(p)} aria-label={`Delete ${shown.filename}`} title="Delete" className={`${iconBtn} bg-white text-slate-700 hover:text-red-600 shadow-md`}><Trash2 size={14} /></button>
                            </div>
                          </div>
                          <div className="px-3 py-2.5">
                            <p className="text-[12.5px] font-medium text-slate-900 dark:text-white truncate" title={displayName(p)}>{displayName(p)}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">{metaOf(p)}</p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{whenOf(p)}</p>
                            {p.edited && (
                              <button type="button" onClick={() => void download(p.id)} className="mt-1 text-[11px] font-medium text-slate-500 hover:text-[#C41230] dark:text-slate-400 truncate max-w-full">
                                Download original ({p.width && p.height ? `${p.width}×${p.height}` : fmtBytes(p.sizeBytes)})
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-xl ring-1 ring-black/[0.07] dark:ring-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden">
                    {g.items.map((p) => {
                      const isSelected = selected.has(p.id)
                      const shown = p.edited ?? p
                      return (
                        <div key={p.id} className={`flex items-center gap-3 px-3 py-2 ${isSelected ? "bg-[#C41230]/[0.05]" : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"}`}>
                          <button
                            type="button"
                            onClick={() => toggle(p.id)}
                            aria-pressed={isSelected}
                            aria-label={`${isSelected ? "Deselect" : "Select"} ${shown.filename}`}
                            className={`w-[22px] h-[22px] shrink-0 rounded-md flex items-center justify-center border ${isSelected ? "bg-[#C41230] border-[#C41230] text-white" : "bg-white dark:bg-slate-900 border-black/15 dark:border-white/20 text-transparent"}`}
                          >
                            <Check size={13} strokeWidth={3} />
                          </button>
                          <span className="w-14 h-11 shrink-0 rounded-md bg-[#ecebe7] dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                            {shown.url && <img src={shown.url} alt="" className="max-w-full max-h-full object-contain" loading="lazy" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-medium text-slate-900 dark:text-white truncate">{displayName(p)}</span>
                            <span className="block text-[11.5px] text-slate-500 dark:text-slate-400 truncate">{whenOf(p)}</span>
                          </span>
                          <span className="hidden md:flex w-[190px] shrink-0">{badge(p)}</span>
                          <span className="hidden sm:block w-[150px] shrink-0 text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums text-right">{metaOf(p)}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => void openMany([p])} disabled={opening > 0} className="h-8 px-3 rounded-lg text-[12px] font-semibold bg-[#0c0e13] text-white dark:bg-white dark:text-slate-900 inline-flex items-center gap-1.5 disabled:opacity-60"><ImageDown size={13} /> {p.edited ? "Edit" : "Open"}</button>
                            <button type="button" onClick={() => void download(shown.id)} aria-label={`Download ${shown.filename}`} title="Download" className={`${iconBtn} text-slate-600 dark:text-slate-300 hover:text-[#C41230]`}><Download size={14} /></button>
                            <button type="button" onClick={() => void remove(p)} aria-label={`Delete ${shown.filename}`} title="Delete" className={`${iconBtn} text-slate-600 dark:text-slate-300 hover:text-red-600`}><Trash2 size={14} /></button>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            ))}
          </>
        )}
      </div>

      {count > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-xl bg-[#0c0e13] pl-4 pr-2 py-2 shadow-[0_18px_40px_-12px_rgba(12,14,19,.6)]">
          <span className="text-[13px] font-medium text-white whitespace-nowrap">
            {count} photo{count === 1 ? "" : "s"} selected
          </span>
          <button
            type="button"
            onClick={() => void openMany(selectedImages)}
            disabled={opening > 0}
            className="h-8 px-3 rounded-lg text-[12px] font-semibold bg-[#C41230] text-white hover:bg-[#a50e27] disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ImageDown size={13} />
            {opening > 0 ? `Opening ${opening}...` : `Open ${count} in toolkit`}
          </button>
          <button type="button" onClick={() => void downloadMany(selectedImages)} disabled={busy} aria-label="Download selected" title="Download" className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-50"><Download size={14} /></button>
          <button type="button" onClick={() => void removeMany(selectedImages)} disabled={busy} aria-label="Delete selected" title="Delete" className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-50"><Trash2 size={14} /></button>
          <span className="w-px h-5 bg-white/15" />
          <button type="button" onClick={clearSelection} aria-label="Clear selection" className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-[#0c0e13]/60 backdrop-blur-sm flex items-center justify-center">
          <div className="rounded-2xl border-2 border-dashed border-white/70 px-10 py-8 text-center text-white">
            <Upload size={26} className="mx-auto mb-2" />
            <p className="text-[15px] font-semibold">Drop to upload</p>
          </div>
        </div>
      )}
    </main>
  )
}
