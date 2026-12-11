/**
 * Export: every way content leaves the Migration Hub, in one place. Pick the pages, pick who the
 * file is for, preview it, download it. All formats come from exporters.ts, so they always agree.
 *
 * Patterns adapted: Typeform "Choose a file to download" (scope and format radios, each with a one
 * line helper), Square item export (the recommended format says who it is for), Plane workspace
 * exports (a table of previous exports with download again).
 */
import { useMemo, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { Check, ChevronDown, Copy, Download, FileArchive, AlertTriangle } from "lucide-react"
import { useDemo } from "./demoStore"
import { nursingRecord } from "./PagesView"
import { FORMATS, exportPages, render, redirectFile, downloadFile, downloadZip, type FormatId, type ExportFile, type RedirectFmt } from "./exporters"
import { ViewHeader, Panel, PanelHeader, Btn } from "./ui"

type Scope = "approved" | "all" | "pick"

interface PastExport {
  when: string
  what: string
  pages: number
  files: ExportFile[]
  zipName?: string
}

let history: PastExport[] = []

export function ExportCenter({ notify, copyToClipboard }: { notify: (m: string) => void; copyToClipboard: (text: string, label: string) => void }) {
  const demo = useDemo()
  const [params] = useSearchParams()
  const preset = params.get("page")
  const all = useMemo(() => exportPages(nursingRecord(demo), demo.content), [demo])
  const approved = all.filter((p) => p.approved)

  const [scope, setScope] = useState<Scope>(preset ? "pick" : "approved")
  const [picked, setPicked] = useState<Set<string>>(() => new Set(preset ? [preset] : ["nursing"]))
  const [format, setFormat] = useState<FormatId>("fields")
  const [moreFormats, setMoreFormats] = useState(false)
  const [fileIdx, setFileIdx] = useState(0)
  const [past, setPast] = useState<PastExport[]>(history)

  const pages = scope === "approved" ? approved : scope === "all" ? all : all.filter((p) => picked.has(p.id))
  const files = useMemo(() => (pages.length ? render(format, pages) : []), [format, pages])
  const file = files[Math.min(fileIdx, files.length - 1)]
  const fmt = FORMATS.find((f) => f.id === format)!
  const drafts = pages.filter((p) => !p.approved)

  const record = (e: PastExport) => {
    history = [e, ...history].slice(0, 8)
    setPast(history)
  }
  const now = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })

  const download = async () => {
    if (!files.length) return
    if (files.length === 1) {
      downloadFile(files[0]!)
      record({ when: now(), what: fmt.name, pages: pages.length, files })
      notify(`Downloaded ${files[0]!.name}`)
    } else {
      const zipName = `coe-${format}-${pages.length}-pages.zip`
      await downloadZip(zipName, files)
      record({ when: now(), what: fmt.name, pages: pages.length, files, zipName })
      notify(`Downloaded ${files.length} files as ${zipName}`)
    }
  }

  const everything = async () => {
    const bundle = [
      ...FORMATS.flatMap((f) => render(f.id, all).map((x) => ({ ...x, name: `${f.id}/${x.name}` }))),
      ...(["CSV", ".htaccess", "nginx"] as RedirectFmt[]).map((r) => ({ ...redirectFile(r), name: `redirects/${redirectFile(r).name}` })),
    ]
    await downloadZip("coe-migration-export.zip", bundle)
    record({ when: now(), what: "Everything", pages: all.length, files: bundle, zipName: "coe-migration-export.zip" })
    notify(`Downloaded every format for ${all.length} pages, plus the redirect map`)
  }

  const togglePick = (id: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="flex flex-col">
      <ViewHeader
        title="Export"
        meta="Every export in one place. Pick the pages, pick who the file is for."
        actions={
          <Btn onClick={everything}>
            <FileArchive size={14} /> Everything (.zip)
          </Btn>
        }
      />

      <div className="grid lg:grid-cols-[380px_1fr] gap-4 items-start">
        <div className="flex flex-col gap-4">
          {/* 1. Pages */}
          <Panel>
            <PanelHeader title="Pages" />
            <div className="p-2 flex flex-col" role="radiogroup" aria-label="Pages to export">
              <Radio checked={scope === "approved"} onClick={() => setScope("approved")} title={`Approved pages (${approved.length})`} sub="Copy the client signed off. Safe to build from." />
              <Radio checked={scope === "all"} onClick={() => setScope("all")} title={`All pages (${all.length})`} sub="Includes drafts and pages still with the client." />
              <Radio checked={scope === "pick"} onClick={() => setScope("pick")} title="Choose pages" sub={scope === "pick" ? `${picked.size} selected` : "Pick one or more."} />
              {scope === "pick" && (
                <div className="ml-9 mr-2 mb-2 flex flex-col gap-0.5">
                  {all.map((p) => (
                    <label key={p.id} className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <input type="checkbox" checked={picked.has(p.id)} onChange={() => togglePick(p.id)} className="mt-0.5 accent-indigo-600" />
                      <span className="min-w-0">
                        <span className="block text-[12px] text-slate-800 dark:text-slate-100 truncate">{p.title}</span>
                        <span className="block text-[11px] text-slate-400">
                          {p.template} &middot; {p.status}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </Panel>

          {/* 2. Format */}
          <Panel>
            <PanelHeader title="Who is it for?" />
            <div className="p-2 flex flex-col" role="radiogroup" aria-label="Format">
              {FORMATS.filter((f) => moreFormats || f.id === "fields" || f.id === format).map((f) => (
                <Radio
                  key={f.id}
                  checked={format === f.id}
                  onClick={() => {
                    setFormat(f.id)
                    setFileIdx(0)
                  }}
                  title={
                    <span className="inline-flex items-center gap-2">
                      {f.name}
                      {f.id === "fields" && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">Recommended</span>}
                      {f.draft && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">Draft</span>}
                    </span>
                  }
                  sub={f.who}
                />
              ))}
              <button
                onClick={() => setMoreFormats((v) => !v)}
                aria-expanded={moreFormats}
                className="self-start mt-1 ml-3 mb-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <ChevronDown size={13} className={`transition-transform ${moreFormats ? "rotate-180" : ""}`} />
                {moreFormats ? "Fewer formats" : `More formats (${FORMATS.length - 1})`}
              </button>
            </div>
          </Panel>

          {/* Launch files */}
          <Panel>
            <PanelHeader title="Redirect map" />
            <div className="px-4 py-3 flex flex-col gap-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Every old URL to its new home, for launch day. Rows still missing a target are left out and listed at the top.</p>
              <div className="flex flex-wrap gap-2">
                {(["CSV", ".htaccess", "nginx"] as RedirectFmt[]).map((r) => (
                  <Btn
                    key={r}
                    onClick={() => {
                      const f = redirectFile(r)
                      downloadFile(f)
                      record({ when: now(), what: `Redirects (${r})`, pages: 0, files: [f] })
                      notify(`Downloaded ${f.name}`)
                    }}
                  >
                    <Download size={13} /> {r}
                  </Btn>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* Preview */}
        <Panel className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {pages.length ? `${fmt.name}: ${pages.length} ${pages.length === 1 ? "page" : "pages"}` : "No pages selected"}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {files.length > 1 ? `${files.length} files, downloaded together as a .zip` : file ? file.name : "Choose at least one page."}
              </p>
            </div>
            <div className="flex gap-2">
              {file && files.length === 1 && (
                <Btn onClick={() => copyToClipboard(file.body, fmt.name)}>
                  <Copy size={13} /> Copy
                </Btn>
              )}
              <Btn kind="primary" onClick={download} disabled={!files.length}>
                <Download size={13} /> {files.length > 1 ? "Download .zip" : "Download"}
              </Btn>
            </div>
          </div>

          {(drafts.length > 0 || fmt.draft) && (
            <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] bg-amber-50/60 dark:bg-amber-950/20 flex flex-col gap-1">
              {drafts.length > 0 && (
                <p className="flex items-start gap-1.5 text-[12px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  Not approved yet: {drafts.map((d) => d.title).join(", ")}. Their copy may still change.
                </p>
              )}
              {fmt.draft && (
                <p className="flex items-start gap-1.5 text-[12px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  {fmt.draft}
                </p>
              )}
            </div>
          )}

          {files.length > 1 && (
            <div className="flex gap-1 px-3 pt-2 overflow-x-auto" role="tablist" aria-label="Files">
              {files.map((f, i) => (
                <button
                  key={f.name}
                  role="tab"
                  aria-selected={i === fileIdx}
                  onClick={() => setFileIdx(i)}
                  className={`shrink-0 text-[11px] px-2.5 py-1 rounded-md ${i === fileIdx ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                >
                  {f.name}
                </button>
              ))}
            </div>
          )}

          {file &&
            (
              <pre className="m-0 px-4 py-3 h-[calc(100vh-280px)] min-h-[420px] overflow-auto text-[11.5px] leading-relaxed font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                {file.body.length > 60000 ? file.body.slice(0, 60000) + "\n\n(preview cut here; the download has everything)" : file.body}
              </pre>
            )}
        </Panel>
      </div>

      {past.length > 0 && (
        <Panel className="mt-4">
          <PanelHeader title="Exports this session" />
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
                <th className="font-medium px-4 py-2">When</th>
                <th className="font-medium px-4 py-2">What</th>
                <th className="font-medium px-4 py-2 hidden sm:table-cell">Pages</th>
                <th className="font-medium px-4 py-2 hidden sm:table-cell">Files</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {past.map((e, i) => (
                <tr key={i} className="border-t border-black/[0.05] dark:border-white/[0.06]">
                  <td className="px-4 py-2 text-slate-500 tabular-nums">{e.when}</td>
                  <td className="px-4 py-2 text-slate-800 dark:text-slate-100">{e.what}</td>
                  <td className="px-4 py-2 text-slate-500 tabular-nums hidden sm:table-cell">{e.pages || "None"}</td>
                  <td className="px-4 py-2 text-slate-500 tabular-nums hidden sm:table-cell">{e.files.length}</td>
                  <td className="px-4 py-2 text-right">
                    <button
                      onClick={() => (e.zipName ? downloadZip(e.zipName, e.files) : e.files.forEach(downloadFile))}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Download size={12} /> Download again
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  )
}

function Radio({ checked, onClick, title, sub }: { checked: boolean; onClick: () => void; title: ReactNode; sub: string }) {
  return (
    <button role="radio" aria-checked={checked} onClick={onClick} className={`flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition ${checked ? "bg-indigo-50/70 dark:bg-indigo-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}>
      <span className={`mt-0.5 size-4 shrink-0 rounded-full border-2 flex items-center justify-center ${checked ? "border-indigo-600 bg-indigo-600" : "border-slate-300 dark:border-slate-600"}`}>
        {checked && <Check size={9} strokeWidth={4} className="text-white" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-slate-900 dark:text-white">{title}</span>
        <span className="block text-[11px] leading-snug text-slate-500 dark:text-slate-400 mt-0.5">{sub}</span>
      </span>
    </button>
  )
}
