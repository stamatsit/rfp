/**
 * Document mode: the whole page as one continuous document, shaped by the template. Headings look like
 * headings, lists like lists, sections are marked, and every keystroke updates the Figma preview.
 * Enter moves to the next block, like a new paragraph in a doc, so a writer can type the page top to
 * bottom without touching the mouse. A filled template (the hub's "Field by field" export, or text
 * written anywhere else in that shape) can be pasted back in and lands in the right fields.
 *
 * Patterns adapted: Notion and Google Docs style block writing (one flowing page, block per field),
 * Attio article layout (quiet labels beside the text, nothing competing with the words).
 */
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { ClipboardPaste, X } from "lucide-react"
import { FIELDS, SECTIONS, type FieldDef } from "./coe-template/fields"
import type { ModelSlot } from "./contentModel"
import type { FieldState } from "./WriterPanel"
import { BlockAbout, SlotNotes } from "./CoeNotes"

export interface DocRow {
  f: FieldDef
  value: string
  slot?: ModelSlot
  over: boolean
  count: number
  max?: number
  state: FieldState
}

const level = (f: FieldDef) => (f.kind === "heading" ? Number(/\bH([1-4])\b/.exec(f.label)?.[1] ?? 3) : 0)

function blockClass(f: FieldDef): string {
  const lv = level(f)
  if (lv === 1) return "text-[28px] leading-tight font-semibold tracking-[-0.02em] text-slate-900 dark:text-white"
  if (lv === 2) return "text-[22px] leading-snug font-semibold tracking-[-0.01em] text-slate-900 dark:text-white"
  if (lv === 3) return "text-[18px] leading-snug font-semibold text-slate-900 dark:text-white"
  if (lv === 4) return "text-[15px] font-semibold text-slate-800 dark:text-slate-100"
  if (f.kind === "quote") return "text-[15px] leading-7 italic text-slate-700 dark:text-slate-200 border-l-[3px] border-[#880011]/60 pl-3"
  if (f.kind === "list") return "text-[15px] leading-7 text-slate-700 dark:text-slate-200 border-l-2 border-slate-200 dark:border-slate-700 pl-3"
  if (f.kind === "short") return "text-[14px] leading-6 text-slate-600 dark:text-slate-300"
  return "text-[15px] leading-7 text-slate-700 dark:text-slate-200"
}

function Block({
  row,
  active,
  locked,
  onFocus,
  onChange,
  onNext,
  onPrev,
  onPaste,
}: {
  row: DocRow
  active: boolean
  locked: boolean
  onFocus: () => void
  onChange: (v: string) => void
  onNext: () => void
  onPrev: () => void
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  // grow with the text, like a document
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.height = "0px"
      el.style.height = `${el.scrollHeight}px`
    }
    fit()
    // re-fit when the column changes width (switching modes, resizing the window)
    let w = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth
        fit()
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [row.value])

  // headings show the *accent* word in Coe crimson: a colour-only copy sits behind transparent text,
  // so every character keeps its width and the caret lines up
  const accent = row.f.kind === "heading" && row.value.includes("*")

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const isList = row.f.kind === "list"
    if (e.key === "Enter" && !e.shiftKey && (!isList || e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      onNext()
    } else if (e.key === "ArrowDown" && el.selectionStart === el.value.length && !e.shiftKey) {
      e.preventDefault()
      onNext()
    } else if ((e.key === "ArrowUp" && el.selectionStart === 0 && !e.shiftKey) || (e.key === "Backspace" && !el.value && el.selectionStart === 0)) {
      e.preventDefault()
      onPrev()
    }
  }

  return (
    <div className={`group relative rounded-md -mx-2 px-2 py-1 transition ${active ? "bg-indigo-50/50 dark:bg-indigo-950/20" : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}`}>
      <div className={`flex items-baseline justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.06em] transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
        <span className="text-slate-400">{row.f.label}</span>
        {row.max !== undefined && (
          <span className={`normal-case tracking-normal tabular-nums ${row.over ? "text-red-600 dark:text-red-400 font-semibold" : "text-slate-400"}`}>
            {row.f.kind === "list" ? "longest line " : ""}
            {row.count}/{row.max}
          </span>
        )}
      </div>
      <div className="relative">
      {accent && (
        <div aria-hidden className={`pointer-events-none absolute inset-0 whitespace-pre-wrap break-words ${blockClass(row.f)}`}>
          {row.value.split(/(\*[^*]+\*)/).map((part, i) =>
            /^\*[^*]+\*$/.test(part) ? (
              <span key={i}>
                <span className="text-slate-300 dark:text-slate-600">*</span>
                <span className="text-[#880011] dark:text-rose-300">{part.slice(1, -1)}</span>
                <span className="text-slate-300 dark:text-slate-600">*</span>
              </span>
            ) : (
              <span key={i}>{part}</span>
            ),
          )}
        </div>
      )}
      <textarea
        ref={ref}
        id={`doc-${row.f.path}`}
        aria-label={row.f.label}
        rows={1}
        readOnly={locked}
        value={row.value}
        placeholder={row.slot?.example?.replace(/\*/g, "") ?? row.f.label}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        className={`block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600 ${row.over ? "decoration-red-400 underline decoration-wavy underline-offset-4" : ""} ${blockClass(row.f)} ${accent ? "relative !text-transparent caret-slate-900 dark:caret-white" : ""}`}
      />
      </div>
      {active && !locked && (
        <div className="mt-1 flex flex-col gap-1">
          {row.slot?.guidance && <p className="text-[11px] leading-relaxed text-slate-400">{row.slot.guidance}</p>}
          <SlotNotes slot={row.slot} compact />
        </div>
      )}
    </div>
  )
}

// ── Paste a filled template back in ─────────────────────────────────────────

/**
 * Reads the "Field by field" shape: "== Section ==" lines, then each field label on its own line
 * followed by its text (lists one item per line). "Label<TAB>Text" lines from a pasted table work too.
 */
export function parseFilledTemplate(text: string): Map<string, string> {
  const out = new Map<string, string>()
  const lines = text.replace(/\r/g, "").split("\n")
  let section: string | null = null
  let current: FieldDef | null = null
  let buf: string[] = []
  const flush = () => {
    if (current) out.set(current.path, buf.join("\n").trim())
    current = null
    buf = []
  }
  const inSection = (label: string) =>
    FIELDS.find((f) => f.label.toLowerCase() === label.toLowerCase() && (!section || SECTIONS.find((s) => s.id === f.section)?.title.toLowerCase() === section.toLowerCase()))
  for (const line of lines) {
    const sec = /^==\s*(.+?)\s*==$/.exec(line.trim())
    if (sec) {
      flush()
      section = sec[1]!
      continue
    }
    const tab = line.split("\t")
    if (tab.length === 2) {
      const f = inSection(tab[0]!.trim())
      if (f) {
        flush()
        out.set(f.path, tab[1]!.trim())
        continue
      }
    }
    const f = line.trim() ? inSection(line.trim()) : undefined
    if (f && section) {
      flush()
      current = f
      continue
    }
    if (current) buf.push(line)
  }
  flush()
  return out
}

function ImportBox({ onImport, onClose }: { onImport: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("")
  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">
          Paste a filled template: the <b>Field by field</b> export, filled in anywhere, or a page written in the same shape (a <code>== Section ==</code> line, then each field name on its own line with its text below).
        </p>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800">
          <X size={14} />
        </button>
      </div>
      <textarea
        autoFocus
        rows={7}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"== Intro ==\n\nH2\nBecome *a* Nursing Leader\n\nBody\nThe Nursing program at Coe College..."}
        className="w-full text-[12px] font-mono leading-relaxed rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-slate-900 p-2 outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
      <button onClick={() => onImport(text)} disabled={!text.trim()} className="self-end text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40">
        Fill the page
      </button>
    </div>
  )
}

// ── The document ────────────────────────────────────────────────────────────

export function DocumentView({
  rows,
  active,
  locked,
  onActive,
  onChange,
  onPaste,
  onImport,
}: {
  rows: DocRow[]
  active: string | null
  locked: boolean
  onActive: (path: string, opts?: { focus?: boolean }) => void
  onChange: (path: string, value: string) => void
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>, f: FieldDef) => void
  onImport: (values: Map<string, string>) => void
}) {
  const [importing, setImporting] = useState(false)
  const focusDoc = (i: number) => {
    const r = rows[Math.max(0, Math.min(rows.length - 1, i))]
    if (!r) return
    onActive(r.f.path)
    const el = document.getElementById(`doc-${r.f.path}`) as HTMLTextAreaElement | null
    el?.focus()
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }

  return (
    <div className="overflow-y-auto h-[calc(100vh-300px)] min-h-[440px] bg-slate-50/60 dark:bg-slate-950/40">
      <div className="mx-auto max-w-[620px] px-4 py-5 flex flex-col gap-3">
        {!locked &&
          (importing ? (
            <ImportBox
              onClose={() => setImporting(false)}
              onImport={(text) => {
                onImport(parseFilledTemplate(text))
                setImporting(false)
              }}
            />
          ) : (
            <button onClick={() => setImporting(true)} className="self-end inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400">
              <ClipboardPaste size={13} /> Paste a filled template
            </button>
          ))}
        <article className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-black/[0.06] dark:border-white/[0.08] px-8 py-8 flex flex-col gap-1">
          {SECTIONS.map((s) => {
            const sec = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.f.section === s.id)
            return (
              <section key={s.id} className="flex flex-col gap-1 [&:not(:first-child)]:mt-6">
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#880011]/80 dark:text-rose-300/80 whitespace-nowrap">{s.title}</span>
                  <span className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
                </div>
                {!locked && <BlockAbout sectionId={s.id} className="mb-1" />}
                {sec.map(({ r, i }) => (
                  <Block
                    key={r.f.path}
                    row={r}
                    active={r.f.path === active}
                    locked={locked}
                    onFocus={() => r.f.path !== active && onActive(r.f.path)}
                    onChange={(v) => onChange(r.f.path, v)}
                    onNext={() => focusDoc(i + 1)}
                    onPrev={() => focusDoc(i - 1)}
                    onPaste={(e) => onPaste(e, r.f)}
                  />
                ))}
              </section>
            )
          })}
        </article>
        <p className="text-[11px] text-slate-400 text-center">Enter goes to the next block. Shift Enter for a line break. In lists, Enter starts a new item.</p>
      </div>
    </div>
  )
}
