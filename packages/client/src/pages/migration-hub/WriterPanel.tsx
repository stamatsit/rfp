/**
 * The writer's side of the copy editor: every Degree Detail field, driven by the content model
 * (limits, guidance, examples) and the old coe.edu page (one-click "use old copy").
 *
 * Patterns adapted: Calendly meeting type editor (collapsible sections beside a live preview),
 * Pi support form (character counts on each field), Square guided fields (one question at a time,
 * for Focus mode), Patreon post editor (quiet "saved" status in the panel header).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ClipboardEvent, type ReactNode } from "react"
import { Check, ChevronDown, ChevronLeft, ChevronRight, CornerDownLeft, History, Lock, Target, MessageCircleQuestion, Sparkles, Wand2, X } from "lucide-react"
import { FIELDS, SECTIONS, getText, type FieldDef } from "./coe-template/fields"
import type { SectionId } from "./coe-template/CoeDegreeTemplate"
import type { Issue } from "./coe-template/checks"
import { LEGACY_BLOCKS, LEGACY_BY_PATH, LEGACY_URL, slotFor, useModels, type ModelSlot } from "./contentModel"
import type { DegreeContent } from "./coe-template/nursingContent"
import type { TabId } from "./ui"
import { DocumentView } from "./DocumentView"
import { BlockAbout, SlotNotes } from "./CoeNotes"
import { askExpert, clearAsk, useDemo, type Ask } from "./demoStore"

// ── Subject experts ─────────────────────────────────────────────────────────

const EXPERTS = [
  { name: "Kelly S.", role: "Nursing faculty" },
  { name: "Admission office", role: "Requirements and deadlines" },
  { name: "Registrar", role: "Courses and credits" },
]

/**
 * What the expert sends back in the demo. Taken from the live coe.edu pages, so the corrections are
 * real: Coe counts course credits, not credit hours, and the old page never claims a 95 percent pass rate.
 * Fields not listed here come back confirmed as written.
 */
const EXPERT_REPLIES: Record<string, string> = {
  "learn.items.0.body": "Complete 32.8 course credits, including biology, chemistry, anatomy and nursing science courses. Clinical rotations begin in your junior year at local hospitals and clinics.",
  "facts.items.3.text": "Graduate ready for the NCLEX-RN exam, with pass rates consistently well above the national benchmark.",
  "plan.years.0.courses": LEGACY_BY_PATH["plan.years.0.courses"]!,
  "plan.years.1.courses": LEGACY_BY_PATH["plan.years.1.courses"]!,
  "plan.years.2.courses": LEGACY_BY_PATH["plan.years.2.courses"]!,
  "plan.years.3.courses": LEGACY_BY_PATH["plan.years.3.courses"]!,
}

// ── Field state ─────────────────────────────────────────────────────────────

export type FieldState = "empty" | "over" | "issue" | "ready"

interface Measure {
  count: number
  max?: number
  over: boolean
  /** For lists: number of lines. */
  lines?: number
}

function measure(value: string, f: FieldDef, slot?: ModelSlot): Measure {
  const max = slot?.max
  if (f.kind === "list") {
    const lines = value.split("\n").filter((l) => l.trim())
    const longest = Math.max(0, ...lines.map((l) => l.length))
    return { count: longest, max, over: max !== undefined && longest > max, lines: lines.length }
  }
  const count = value.replace(/\*/g, "").length
  return { count, max, over: max !== undefined && count > max }
}

function fieldState(value: string, m: Measure, issues: Issue[]): FieldState {
  if (!value.trim()) return "empty"
  if (issues.some((i) => i.severity === "error")) return "issue"
  if (m.over) return "over"
  return "ready"
}

// ── Paste cleanup: what Word, Google Docs and PDFs bring along ─────────────

export function cleanPaste(raw: string, f: FieldDef): { text: string; notes: string[] } {
  const notes: string[] = []
  let t = raw
  const count = (re: RegExp) => (t.match(re) ?? []).length

  const invisible = /[​-‍﻿­]/g
  if (count(invisible)) {
    notes.push("hidden characters")
    t = t.replace(invisible, "")
  }
  if (t.includes(" ")) {
    notes.push("non-breaking spaces")
    t = t.replace(/ /g, " ")
  }
  const bullets = /^[ \t]*(?:[•·▪◦‣*-]|\d+[.)])[ \t]+/gm
  if (f.kind === "list" && count(bullets)) {
    notes.push(`${count(bullets)} bullets`)
    t = t.replace(bullets, "")
  }
  if (!f.rows && /\r?\n/.test(t.trim())) {
    notes.push("line breaks")
    t = t.replace(/\s*\r?\n\s*/g, " ")
  }
  if (f.kind !== "list" && f.rows && /\n{3,}/.test(t)) t = t.replace(/\n{3,}/g, "\n\n")
  if (/[ \t]{2,}/.test(t)) {
    notes.push("double spaces")
    t = t.replace(/[ \t]{2,}/g, " ")
  }
  t = t.replace(/[ \t]+$/gm, "")
  return { text: t.trim(), notes }
}

// ── Panel ───────────────────────────────────────────────────────────────────

type Mode = "fields" | "doc" | "focus" | "old"

export function WriterPanel({
  content,
  issues,
  showIssues,
  locked,
  lockNote,
  active,
  onActive,
  onChange,
  onCopy,
  notify,
  onNavigate,
  savedAt,
}: {
  content: DegreeContent
  issues: Issue[]
  showIssues: boolean
  locked: boolean
  lockNote: string
  active: string | null
  onActive: (path: string, opts?: { focus?: boolean }) => void
  onChange: (path: string, value: string) => void
  onCopy: (path: string) => void
  notify: (m: string) => void
  onNavigate: (tab: TabId) => void
  savedAt: number | null
}) {
  const models = useModels()
  const { asks } = useDemo()
  const waiting = Object.values(asks).filter((a) => a.status === "asked").length
  const [mode, setMode] = useState<Mode>("fields")
  const toggleFocusRef = useRef<() => void>(() => {})
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault()
        toggleFocusRef.current()
      }
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [])
  const [open, setOpen] = useState<Set<SectionId>>(() => new Set<SectionId>(["banner"]))
  const listRef = useRef<HTMLDivElement>(null)

  const rows = useMemo(
    () =>
      FIELDS.map((f) => {
        const value = getText(content, f.path)
        const slot = slotFor(models, f.path)
        const fIssues = issues.filter((i) => i.path === f.path)
        const m = measure(value, f, slot)
        return { f, value, slot, m, issues: fIssues, state: fieldState(value, m, fIssues) }
      }),
    [content, models, issues],
  )
  const ready = rows.filter((r) => r.state === "ready").length
  const activeIdx = rows.findIndex((r) => r.f.path === active)
  const activeRow = activeIdx >= 0 ? rows[activeIdx] : undefined

  // keep the active field's section open
  useEffect(() => {
    const sec = activeRow?.f.section
    if (sec && !open.has(sec)) setOpen((o) => new Set(o).add(sec))
  }, [activeRow?.f.section]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (delta: number) => {
    const from = activeIdx < 0 ? (delta > 0 ? -1 : rows.length) : activeIdx
    const next = rows[Math.min(rows.length - 1, Math.max(0, from + delta))]
    if (next) onActive(next.f.path, { focus: true })
  }

  const nextNeedsWork = () => {
    const order = [...rows.slice(activeIdx + 1), ...rows.slice(0, activeIdx + 1)]
    const target = order.find((r) => r.state !== "ready")
    if (target) onActive(target.f.path, { focus: true })
    else notify("Every field is ready")
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, multiline: boolean) => {
    if ((e.altKey && e.key === "ArrowDown") || (e.key === "Enter" && (!multiline ? !e.shiftKey : e.metaKey || e.ctrlKey))) {
      e.preventDefault()
      go(1)
    } else if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault()
      go(-1)
    }
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>, f: FieldDef) => {
    if (locked) return
    const raw = e.clipboardData.getData("text/plain")
    const { text, notes } = cleanPaste(raw, f)
    if (!notes.length) return
    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? el.value.length
    onChange(f.path, el.value.slice(0, start) + text + el.value.slice(end))
    notify(`Pasted and cleaned up: removed ${notes.join(", ")}`)
  }

  const useOld = (path: string, label: string) => {
    const old = LEGACY_BY_PATH[path]
    if (old === undefined || locked) return
    onChange(path, old)
    notify(`${label}: old copy pulled in from coe.edu. Edit it to fit.`)
  }

  const fieldProps = (r: (typeof rows)[number]) => ({
    field: r.f,
    value: r.value,
    slot: r.slot,
    m: r.m,
    state: r.state,
    issues: showIssues ? r.issues : [],
    locked,
    active: r.f.path === active,
    old: LEGACY_BY_PATH[r.f.path],
    onChange: (v: string) => onChange(r.f.path, v),
    onFocus: () => r.f.path !== active && onActive(r.f.path),
    onKeyDown,
    onPaste: (e: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => onPaste(e, r.f),
    onUseOld: () => useOld(r.f.path, r.f.label),
    onCopy: () => onCopy(r.f.path),
    ask: asks[r.f.path],
    onAsk: (who: string) => {
      askExpert(r.f.path, who, EXPERT_REPLIES[r.f.path], (a) =>
        notify(a.status === "answered" ? `${a.who} suggested a change to ${r.f.label}` : `${a.who} confirmed ${r.f.label} as written`),
      )
      notify(`Sent ${r.f.label} to ${who}. They see only this field.`)
    },
    onAccept: (text: string) => {
      onChange(r.f.path, text)
      clearAsk(r.f.path)
      notify(`${r.f.label} updated with the expert's suggestion`)
    },
  })

  const toggleFocus = () => {
    if (mode === "focus") return setMode("fields")
    setMode("focus")
    if (activeIdx < 0) {
      const first = rows.find((r) => r.state !== "ready") ?? rows[0]
      if (first) onActive(first.f.path)
    }
  }
  toggleFocusRef.current = toggleFocus

  return (
    <div className={`w-full ${mode === "doc" ? "lg:w-[600px]" : "lg:w-[380px]"} shrink-0 bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl overflow-hidden flex flex-col`}>
      {/* Header: progress, saved state, modes */}
      <div className="px-4 pt-3 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Page copy</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums" data-testid="ready-count">
              {ready} of {rows.length} ready
            </span>
            {waiting > 0 && <span className="text-[11px] text-amber-600 dark:text-amber-400">{waiting} with experts</span>}
          </div>
          {locked ? (
            <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Lock size={11} /> {lockNote}
            </span>
          ) : (
            <SavedBadge savedAt={savedAt} />
          )}
        </div>
        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" aria-hidden>
          <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${(ready / rows.length) * 100}%` }} />
        </div>
        {/* Two ways to write. Focus and the old page are tools on top, not more modes to learn. */}
        <div className="flex items-center gap-1.5">
          <div role="tablist" aria-label="Writing mode" className="flex-1 grid grid-cols-2 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
            {(
              [
                ["fields", "Fields"],
                ["doc", "Document"],
              ] as [Mode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={mode === id || (id === "fields" && (mode === "focus" || mode === "old"))}
                onClick={() => setMode(id)}
                className={`py-1.5 rounded-md transition ${mode === id || (id === "fields" && (mode === "focus" || mode === "old")) ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ToolToggle label="Focus" title="One field at a time (Cmd Shift F)" on={mode === "focus"} onClick={() => toggleFocus()}>
            <Target size={13} />
          </ToolToggle>
          <ToolToggle label="Old page" title="The page on coe.edu today" on={mode === "old"} onClick={() => setMode((m) => (m === "old" ? "fields" : "old"))}>
            <History size={13} />
          </ToolToggle>
        </div>
      </div>

      {mode === "fields" && (
        <div ref={listRef} className="overflow-y-auto h-[calc(100vh-300px)] min-h-[440px] px-3 py-3 flex flex-col gap-2">
          {SECTIONS.map((s) => {
            const sec = rows.filter((r) => r.f.section === s.id)
            const secReady = sec.filter((r) => r.state === "ready").length
            const isOpen = open.has(s.id)
            const tone = secReady === sec.length ? "bg-emerald-500" : sec.some((r) => r.state === "issue" || r.state === "over") ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-600"
            return (
              <section key={s.id} className={`rounded-xl border ${isOpen ? "border-black/[0.08] dark:border-white/[0.1]" : "border-transparent"} transition`}>
                <button
                  onClick={() => setOpen((o) => {
                    const n = new Set(o)
                    if (n.has(s.id)) n.delete(s.id)
                    else n.add(s.id)
                    return n
                  })}
                  aria-expanded={isOpen}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                >
                  <span className={`size-2 rounded-full shrink-0 ${tone}`} aria-hidden />
                  <span className="flex-1 text-[13px] font-semibold text-slate-800 dark:text-slate-100">{s.title}</span>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    {secReady}/{sec.length}
                  </span>
                  <ChevronDown size={14} className={`text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 pt-1 flex flex-col gap-4">
                    <BlockAbout sectionId={s.id} className="-mt-1" />
                    {sec.map((r) => (
                      <FieldCard key={r.f.path} {...fieldProps(r)} />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500 px-1">
            Limits and guidance come from the Degree Detail template.{" "}
            <button onClick={() => onNavigate("templates")} className="underline underline-offset-2 hover:text-indigo-600">
              Edit in Plan
            </button>
            . Alert bar, breadcrumb, RFI form and footer are site-wide.
          </p>
        </div>
      )}

      {mode === "doc" && (
        <DocumentView
          rows={rows.map((r) => ({ f: r.f, value: r.value, slot: r.slot, over: r.m.over, count: r.m.count, max: r.m.max, state: r.state }))}
          active={active}
          locked={locked}
          onActive={onActive}
          onChange={onChange}
          onPaste={onPaste}
          onImport={(values) => {
            let changed = 0
            values.forEach((v, path) => {
              if (v !== getText(content, path)) {
                onChange(path, v)
                changed++
              }
            })
            notify(values.size ? `Read ${values.size} fields from the template. ${changed} changed on the page.` : "No template fields found. Check the section and field names.")
          }}
        />
      )}

      {mode === "focus" && activeRow && (
        <div className="overflow-y-auto h-[calc(100vh-300px)] min-h-[440px] px-4 py-4 flex flex-col gap-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold uppercase tracking-[0.06em]">{SECTIONS.find((s) => s.id === activeRow.f.section)?.title}</span>
            <span className="tabular-nums">
              Field {activeIdx + 1} of {rows.length}
            </span>
          </div>
          <BlockAbout sectionId={activeRow.f.section} />
          <FieldCard {...fieldProps(activeRow)} big />
          <div className="flex items-center gap-2">
            <button
              onClick={() => go(-1)}
              disabled={activeIdx <= 0}
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Back
            </button>
            <button
              onClick={() => go(1)}
              disabled={activeIdx >= rows.length - 1}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              Next field <ChevronRight size={14} />
            </button>
          </div>
          <button onClick={nextNeedsWork} className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            <Sparkles size={13} /> Jump to the next field that needs work
          </button>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
            <CornerDownLeft size={11} /> Enter goes to the next field (Cmd Enter in paragraphs). Option and the arrow keys move up and down.
          </p>
        </div>
      )}

      {mode === "old" && (
        <div className="overflow-y-auto h-[calc(100vh-300px)] min-h-[440px] px-4 py-4 flex flex-col gap-3">
          <div className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <History size={12} /> The page on coe.edu today
            </p>
            <p className="mt-0.5 break-all">{LEGACY_URL}</p>
            <p className="mt-1">
              {activeRow ? (
                <>
                  Inserting into <b className="text-slate-700 dark:text-slate-200">{activeRow.f.label}</b> ({SECTIONS.find((s) => s.id === activeRow.f.section)?.title}). Click a field on the page to change it.
                </>
              ) : (
                "Click a field on the page, then pull text from here."
              )}
            </p>
          </div>
          {LEGACY_BLOCKS.map((b, i) => (
            <div key={i} className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] p-3 flex flex-col gap-2">
              {b.heading && <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100">{b.heading}</p>}
              <p className="text-[12px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">{b.text}</p>
              {activeRow && !locked && (
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      onChange(activeRow.f.path, b.text)
                      notify(`Replaced ${activeRow.f.label} with old copy`)
                    }}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
                  >
                    Replace {activeRow.f.label}
                  </button>
                  <button
                    onClick={() => {
                      const cur = activeRow.value.trim()
                      onChange(activeRow.f.path, cur ? `${cur}${activeRow.f.kind === "list" ? "\n" : " "}${b.text}` : b.text)
                      notify(`Added old copy to ${activeRow.f.label}`)
                    }}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Add to end
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SavedBadge({ savedAt }: { savedAt: number | null }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 15000)
    return () => clearInterval(id)
  }, [])
  if (!savedAt) return <span className="text-[11px] text-slate-400">Draft v3</span>
  const secs = Math.round((Date.now() - savedAt) / 1000)
  return (
    <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400" aria-live="polite">
      <Check size={12} strokeWidth={3} /> {secs < 10 ? "Saved" : `Saved ${secs < 60 ? `${secs}s` : `${Math.round(secs / 60)} min`} ago`}
    </span>
  )
}

// ── One field ───────────────────────────────────────────────────────────────

function Counter({ m, kind }: { m: Measure; kind: FieldDef["kind"] }) {
  if (m.max === undefined) return <span className="tabular-nums text-slate-400">{kind === "list" ? `${m.lines ?? 0} lines` : m.count}</span>
  const pct = m.count / m.max
  const cls = m.over ? "text-red-600 dark:text-red-400 font-semibold" : pct > 0.9 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"
  return (
    <span className={`tabular-nums ${cls}`} title={kind === "list" ? "Longest line, against the per-line limit" : "Characters, against the template limit"}>
      {kind === "list" ? `${m.lines ?? 0} lines · longest ` : ""}
      {m.count}/{m.max}
    </span>
  )
}

function FieldCard({
  field,
  value,
  slot,
  m,
  state,
  issues,
  locked,
  active,
  old,
  big,
  onChange,
  onFocus,
  onKeyDown,
  onPaste,
  onUseOld,
  onCopy,
  ask,
  onAsk,
  onAccept,
}: {
  ask?: Ask
  onAsk: (who: string) => void
  onAccept: (text: string) => void
  field: FieldDef
  value: string
  slot?: ModelSlot
  m: Measure
  state: FieldState
  issues: Issue[]
  locked: boolean
  active: boolean
  old?: string
  big?: boolean
  onChange: (v: string) => void
  onFocus: () => void
  onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, multiline: boolean) => void
  onPaste: (e: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  onUseOld: () => void
  onCopy: () => void
}) {
  const hasError = issues.some((i) => i.severity === "error")
  const ring = issues.length
    ? hasError
      ? "border-red-300 dark:border-red-700 bg-red-50/40 dark:bg-red-950/20"
      : "border-amber-400 dark:border-amber-600 bg-amber-50/50 dark:bg-amber-950/20"
    : m.over
      ? "border-red-300 dark:border-red-700"
      : "border-black/[0.08] dark:border-white/[0.1]"
  const cls = `w-full ${big ? "text-[15px]" : "text-[13px]"} leading-relaxed text-slate-900 dark:text-white border rounded-lg px-2.5 py-2 resize-y outline-none transition focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 ${
    locked ? "bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 cursor-not-allowed" : "bg-white dark:bg-slate-900"
  } ${ring}`
  const multiline = !!field.rows
  const rows = big ? Math.max(4, (field.rows ?? 1) + 2) : field.rows
  const guidance = slot?.guidance ?? field.hint
  const showOld = old !== undefined && old !== value && !locked

  return (
    <div id={`field-${field.path}`} className={`flex flex-col gap-1.5 scroll-mt-4 ${active && !big ? "-mx-2 px-2 py-2 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/20" : ""}`}>
      <label htmlFor={`input-${field.path}`} className={`flex justify-between items-baseline gap-2 ${big ? "text-[13px]" : "text-[11px]"} font-semibold text-slate-700 dark:text-slate-300`}>
        <span className="flex items-center gap-1.5">
          {state === "ready" ? <Check size={11} strokeWidth={3} className="text-emerald-500" aria-label="Ready" /> : <span className="size-[11px] rounded-full border-[1.5px] border-slate-300 dark:border-slate-600" aria-hidden />}
          {field.label}
          {field.sourced && <span className="font-normal text-slate-400">from coe.edu</span>}
        </span>
        <span className="text-[11px] font-normal">
          <Counter m={m} kind={field.kind} />
        </span>
      </label>
      <div className="relative group">
        {multiline ? (
          <textarea
            id={`input-${field.path}`}
            readOnly={locked}
            rows={rows}
            value={value}
            placeholder={slot?.example}
            onChange={(e) => onChange(e.target.value)}
            onFocus={onFocus}
            onKeyDown={(e) => onKeyDown(e, true)}
            onPaste={onPaste}
            className={cls}
          />
        ) : (
          <input
            id={`input-${field.path}`}
            readOnly={locked}
            value={value}
            placeholder={slot?.example}
            onChange={(e) => onChange(e.target.value)}
            onFocus={onFocus}
            onKeyDown={(e) => onKeyDown(e, false)}
            onPaste={onPaste}
            className={cls}
          />
        )}
        <button
          onClick={onCopy}
          tabIndex={-1}
          className="absolute top-1.5 right-1.5 text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          Copy
        </button>
      </div>

      {issues.map((i) => (
        <p key={i.key} className={`text-[11px] leading-snug ${i.severity === "error" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`}>
          {i.message}
        </p>
      ))}
      <AskStatus path={field.path} ask={ask} locked={locked} onAccept={onAccept} />
      {m.over && <p className="text-[11px] leading-snug text-red-600 dark:text-red-400">Over the template limit by {m.count - (m.max ?? 0)} characters{field.kind === "list" ? " on the longest line" : ""}. The design may break.</p>}

      {(active || big) && (
        <div className="flex flex-col gap-2 mt-0.5">
          {guidance && !locked && <p className={`${big ? "text-[12px]" : "text-[11px]"} leading-relaxed text-slate-600 dark:text-slate-400`}>{guidance}</p>}
          {!locked && <SlotNotes slot={slot} compact={!big} />}
          {slot?.example && big && (
            <p className="text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Example: </span>
              <span className="italic">{slot.example.replace(/\*/g, "")}</span>
            </p>
          )}
          {!locked && !ask && <AskButton onAsk={onAsk} />}
          {showOld && (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 px-2.5 py-2 flex flex-col gap-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400 flex items-center gap-1">
                <History size={10} /> On the old page
              </p>
              <p className={`text-[12px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line ${big ? "" : "line-clamp-3"}`}>{old}</p>
              <button onClick={onUseOld} className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                <Wand2 size={11} /> Use old copy
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Ask an expert ───────────────────────────────────────────────────────────

function AskButton({ onAsk }: { onAsk: (who: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400">
        <MessageCircleQuestion size={12} /> Ask an expert to check this
      </button>
    )
  return (
    <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] p-2 flex flex-col gap-1">
      <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">Who should check it?</p>
      {EXPERTS.map((e) => (
        <button
          key={e.name}
          onClick={() => {
            onAsk(e.name)
            setOpen(false)
          }}
          className="flex items-baseline justify-between gap-2 px-2 py-1.5 rounded-md text-left hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100">{e.name}</span>
          <span className="text-[11px] text-slate-400">{e.role}</span>
        </button>
      ))}
      <button onClick={() => setOpen(false)} className="self-end px-2 text-[11px] text-slate-400 hover:text-slate-600">
        Cancel
      </button>
    </div>
  )
}

function AskStatus({ path, ask, locked, onAccept }: { path: string; ask?: Ask; locked: boolean; onAccept: (text: string) => void }) {
  if (!ask) return null
  if (ask.status === "asked")
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
        <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" aria-hidden />
        Waiting on {ask.who}. They see only this field.
        <button onClick={() => clearAsk(path)} className="ml-auto underline underline-offset-2 text-slate-400 hover:text-slate-600" aria-label="Cancel the request">
          Cancel
        </button>
      </p>
    )
  if (ask.status === "confirmed")
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
        <Check size={11} strokeWidth={3} /> Confirmed by {ask.who}
      </p>
    )
  return (
    <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 px-2.5 py-2 flex flex-col gap-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-indigo-700 dark:text-indigo-300">{ask.who} suggests</p>
      <p className="text-[12px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">{ask.text}</p>
      {!locked && (
        <div className="flex gap-2">
          <button onClick={() => onAccept(ask.text ?? "")} className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">
            Accept
          </button>
          <button onClick={() => clearAsk(path)} className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800">
            <X size={11} /> Keep mine
          </button>
        </div>
      )}
    </div>
  )
}

function ToolToggle({ label, title, on, onClick, children }: { label: string; title: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      title={title}
      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition ${
        on
          ? "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
          : "border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
      }`}
    >
      {children}
      {label}
    </button>
  )
}
