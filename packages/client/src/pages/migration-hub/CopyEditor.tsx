import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ClipboardCheck, X, Lock, RotateCcw, Check } from "lucide-react"
import { NURSING_PAGE } from "./mockData"
import { CoeDegreeTemplate, type SectionId } from "./coe-template/CoeDegreeTemplate"
import { NURSING_DRAFT, type DegreeContent } from "./coe-template/nursingContent"
import { FIELDS, SECTIONS, getText, setText, loadSnapshot, saveSnapshot, clearSnapshot, type FieldDef, type Stage } from "./coe-template/fields"
import { runChecks, highlightMap, RULES, type Issue } from "./coe-template/checks"

type TabId = "process" | "overview" | "editor" | "client" | "queue" | "rulebook" | "qa" | "launch"

const DESIGN_WIDTH = 1280
const EMPTY = new Map<string, string[]>()

// ── Clean HTML for the CMS (page body only; header, RFI and footer are global) ──

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const em = (t: string) => esc(t).replace(/\*([^*]+)\*/g, "<em>$1</em>")
const li = (xs: string[]) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`

function toCleanHtml(c: DegreeContent): string {
  return [
    `<!-- Degree Banner -->`,
    `<p class="eyebrow">${esc(c.banner.format)}</p>`,
    `<h1>${em(c.banner.h1)}</h1>`,
    `<p>${esc(c.banner.description)}</p>`,
    `<a class="button">${esc(c.banner.button.toUpperCase())}</a>`,
    `<!-- Intro -->`,
    `<h2>${em(c.intro.h2)}</h2>`,
    `<p>${esc(c.intro.body)}</p>`,
    `<!-- Fact Feature -->`,
    `<h3>${esc(c.facts.heading)}</h3>`,
    `<p>${esc(c.facts.description)}</p>`,
    li(c.facts.items.map((i) => i.text)),
    `<!-- Accordions -->`,
    `<h2>${em(c.learn.heading)}</h2>`,
    `<p>${esc(c.learn.description)}</p>`,
    ...c.learn.items.map((i) => `<h3>${esc(i.title)}</h3>\n<p>${esc(i.body)}</p>`),
    `<!-- Testimonial -->`,
    `<blockquote>\n<p>${esc(c.testimonial.quote)}</p>\n<cite>${esc(c.testimonial.name)}</cite>\n</blockquote>`,
    `<!-- Four Year Plan -->`,
    ...c.plan.years.map((y) => `<h4>${esc(y.title)}</h4>\n${li(y.courses)}`),
    `<!-- Career & Success Outcomes -->`,
    `<h3>${esc(c.careers.h3)}</h3>`,
    `<p>${esc(c.careers.body)}</p>`,
    `<h4>${esc(c.careers.pathsHeading)}</h4>\n${li(c.careers.paths)}`,
    `<h4>${esc(c.careers.outcomesHeading)}</h4>\n${li(c.careers.outcomes)}`,
    `<!-- Cards -->`,
    `<h3>${esc(c.faculty.heading)}</h3>`,
    `<p>${esc(c.faculty.description)}</p>`,
  ].join("\n")
}

// ── Sign-off stages ─────────────────────────────────────────────────────────

const STAGE_META: Record<Stage, { pill: string; pillCls: string; action?: string; locked: boolean }> = {
  draft: { pill: "Draft v3", pillCls: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300", action: "Send for CM review", locked: false },
  cm: { pill: "In CM review", pillCls: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300", action: "Approve as CM", locked: false },
  client: { pill: "With client for approval", pillCls: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300", action: "Client approves", locked: true },
  approved: { pill: "Approved v4 · locked", pillCls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300", locked: true },
}

const STEPS: { stage: Stage; label: string }[] = [
  { stage: "draft", label: "Writer drafts" },
  { stage: "cm", label: "CM review" },
  { stage: "client", label: "Client copy approval" },
  { stage: "approved", label: "Locked as approved, sent to build" },
]

// ── Editor ──────────────────────────────────────────────────────────────────

export function CopyEditor({
  copyToClipboard,
  notify,
  onNavigate,
}: {
  copyToClipboard: (text: string, label: string) => void
  notify: (msg: string) => void
  onNavigate: (tab: TabId) => void
}) {
  const initial = useMemo(loadSnapshot, [])
  const [content, setContent] = useState<DegreeContent>(initial.content)
  const [stage, setStage] = useState<Stage>(initial.stage)
  const [checksOpen, setChecksOpen] = useState(false)
  const [scale, setScale] = useState(0.6)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => saveSnapshot(content, stage), [content, stage])

  const issues = useMemo(() => runChecks(content), [content])
  const errors = issues.filter((i) => i.severity === "error")
  const highlights = useMemo(() => (checksOpen ? highlightMap(issues) : EMPTY), [checksOpen, issues])
  const meta = STAGE_META[stage]
  const edited = useMemo(() => FIELDS.some((f) => getText(content, f.path) !== getText(NURSING_DRAFT, f.path)), [content])

  const scrollToSection = (id: SectionId) => {
    const box = scrollRef.current
    const el = box?.querySelector<HTMLElement>(`[data-section="${id}"]`)
    if (!box || !el) return
    box.scrollTo({ top: Math.max(0, el.offsetTop * scale - 16), behavior: "smooth" })
  }

  const showIssue = (issue: Issue) => {
    scrollToSection(issue.section)
    document.getElementById(`field-${issue.path}`)?.scrollIntoView({ block: "center", behavior: "smooth" })
  }

  const applyFix = (issue: Issue) => {
    if (!issue.fix || meta.locked) return
    setContent((c) => issue.fix!(c))
  }

  const fixAll = () => {
    if (meta.locked) return
    setContent((c) => {
      let next = c
      // re-run after each fix: earlier fixes can change the text later fixes match
      for (let guard = 0; guard < 50; guard++) {
        const fixable = runChecks(next).find((i) => i.fix)
        if (!fixable) break
        next = fixable.fix!(next)
      }
      return next
    })
  }

  const advance = () => {
    if (stage === "draft") {
      if (errors.length) {
        setChecksOpen(true)
        notify(`${errors.length} blocking ${errors.length === 1 ? "check" : "checks"} must be fixed before CM review`)
        return
      }
      setStage("cm")
      notify("Sent to Crystal W. for CM review")
    } else if (stage === "cm") {
      if (errors.length) {
        setChecksOpen(true)
        notify("CM can't approve while blocking checks remain")
        return
      }
      setStage("client")
      notify("CM approved. Sent to the client for copy approval")
    } else if (stage === "client") {
      setStage("approved")
      notify("Client approved. Copy locked as v4 and queued for Katie E. to build")
    }
  }

  const reset = () => {
    clearSnapshot()
    setContent(NURSING_DRAFT)
    setStage("draft")
    setChecksOpen(false)
    scrollRef.current?.scrollTo({ top: 0 })
    notify("Demo reset to the original draft")
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Editor header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Coe College &middot; Academic Programs</span>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{NURSING_PAGE.title} (BSN)</h2>
          <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${meta.pillCls}`}>{meta.pill}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold">Demo</span>
        </div>
        <div className="flex gap-2 flex-wrap">
          {(edited || stage !== "draft") && (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <RotateCcw size={13} /> Reset demo
            </button>
          )}
          <button
            onClick={() => setChecksOpen((v) => !v)}
            aria-expanded={checksOpen}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border transition ${
              checksOpen
                ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                : "border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <ClipboardCheck size={14} />
            Checks
            <span
              className={`tabular-nums text-[11px] px-1.5 py-px rounded-full ${
                errors.length
                  ? "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200"
                  : issues.length
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
              }`}
            >
              {issues.length ? `${issues.length} to fix` : "All pass"}
            </span>
          </button>
          <button
            onClick={() => copyToClipboard(toCleanHtml(content), "Clean HTML")}
            className="text-xs font-semibold px-3 py-2 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Copy clean HTML
          </button>
          {meta.action ? (
            <button onClick={advance} className="text-xs font-semibold px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">
              {meta.action}
            </button>
          ) : (
            <button onClick={() => onNavigate("queue")} className="text-xs font-semibold px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition">
              Open build queue
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-4 items-start">
        {/* Fields */}
        <div className="w-[340px] shrink-0 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Fields</h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Template: Degree Detail</span>
            </div>
            {meta.locked ? (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Lock size={11} /> {stage === "client" ? "Locked while the client reviews." : "Approved copy is locked."}
              </p>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg px-2.5 py-1.5">
                Edit any field and the page updates as you type. Try “Admissions”, “50%” or a lowercase heading, then open Checks.
              </p>
            )}
          </div>
          <div className="overflow-y-auto h-[calc(100vh-330px)] min-h-[530px] px-4 py-3 flex flex-col gap-5">
            {SECTIONS.map((s) => (
              <section key={s.id} className="flex flex-col gap-3">
                <button
                  onClick={() => scrollToSection(s.id)}
                  className="text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                  title="Show this section in the preview"
                >
                  {s.title}
                </button>
                {FIELDS.filter((f) => f.section === s.id).map((f) => (
                  <FieldInput
                    key={f.path}
                    field={f}
                    value={getText(content, f.path)}
                    locked={meta.locked}
                    issues={checksOpen ? issues.filter((i) => i.path === f.path) : []}
                    onChange={(v) => setContent((c) => setText(c, f.path, v))}
                    onFocus={() => scrollToSection(f.section)}
                    onCopy={() => copyToClipboard(getText(content, f.path), f.label)}
                  />
                ))}
              </section>
            ))}
            <p className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500 border-t border-black/[0.06] dark:border-white/[0.08] pt-3">
              Alert bar, breadcrumb, job-data embed, RFI form and footer are site-wide components. They are not edited per page.
            </p>
          </div>
        </div>

        {/* Live preview at true design size, scaled to fit */}
        <div className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-sm">
          <div className="flex items-center gap-3 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/60">
            <div className="flex gap-1.5" aria-hidden>
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-md px-2 py-1">
              <Lock size={10} className="shrink-0" />
              <span className="truncate">coe.edu{NURSING_PAGE.newUrl}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
              Figma: Degree Detail &middot; 1280px at {Math.round(scale * 100)}%
            </span>
          </div>
          <div ref={scrollRef} className="relative overflow-y-auto overflow-x-hidden h-[calc(100vh-300px)] min-h-[560px] bg-white">
            <ScaledPage onScale={setScale}>
              <CoeDegreeTemplate content={content} highlights={highlights} />
            </ScaledPage>
          </div>
        </div>
      </div>

      {checksOpen && (
        <ChecksPanel
          issues={issues}
          stage={stage}
          locked={meta.locked}
          onApply={applyFix}
          onFixAll={fixAll}
          onShow={showIssue}
          onClose={() => setChecksOpen(false)}
          actionLabel={meta.action ?? "Open build queue"}
          onAction={meta.action ? advance : () => onNavigate("queue")}
        />
      )}
    </div>
  )
}

/** Renders children at the 1280px design width and scales them to the available width. */
function ScaledPage({ children, onScale }: { children: React.ReactNode; onScale: (s: number) => void }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.6)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const s = o.clientWidth / DESIGN_WIDTH
      setScale(s)
      setHeight(i.offsetHeight * s)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [])

  useEffect(() => onScale(scale), [scale, onScale])

  return (
    <div ref={outer} className="w-full" style={{ height }}>
      <div ref={inner} style={{ width: DESIGN_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  )
}

function FieldInput({
  field,
  value,
  locked,
  issues,
  onChange,
  onFocus,
  onCopy,
}: {
  field: FieldDef
  value: string
  locked: boolean
  issues: Issue[]
  onChange: (v: string) => void
  onFocus: () => void
  onCopy: () => void
}) {
  const hasError = issues.some((i) => i.severity === "error")
  const cls = `w-full text-[13px] leading-relaxed text-slate-900 dark:text-white border rounded-lg px-2.5 py-2 resize-y outline-none transition focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 ${
    locked ? "bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 cursor-not-allowed" : "bg-white dark:bg-slate-900"
  } ${
    issues.length
      ? hasError
        ? "border-red-300 dark:border-red-700 bg-red-50/40 dark:bg-red-950/20"
        : "border-amber-400 dark:border-amber-600 bg-amber-50/50 dark:bg-amber-950/20"
      : "border-black/[0.08] dark:border-white/[0.1]"
  }`
  return (
    <div id={`field-${field.path}`} className="flex flex-col gap-1.5 scroll-mt-4">
      <label htmlFor={`input-${field.path}`} className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
        <span>{field.label}</span>
        {field.sourced && <span className="font-normal text-slate-400">from coe.edu</span>}
      </label>
      <div className="relative group">
        {field.rows ? (
          <textarea id={`input-${field.path}`} readOnly={locked} rows={field.rows} value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} className={cls} />
        ) : (
          <input id={`input-${field.path}`} readOnly={locked} value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} className={cls} />
        )}
        <button
          onClick={onCopy}
          tabIndex={-1}
          className="absolute top-1.5 right-1.5 text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          Copy
        </button>
      </div>
      {field.hint && !locked && <p className="text-[11px] text-slate-400 dark:text-slate-500">{field.hint}</p>}
      {issues.map((i) => (
        <p key={i.key} className={`text-[11px] leading-snug ${i.severity === "error" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`}>
          {i.message}
        </p>
      ))}
    </div>
  )
}

function ChecksPanel({
  issues,
  stage,
  locked,
  onApply,
  onFixAll,
  onShow,
  onClose,
  actionLabel,
  onAction,
}: {
  actionLabel: string
  onAction: () => void
  issues: Issue[]
  stage: Stage
  locked: boolean
  onApply: (i: Issue) => void
  onFixAll: () => void
  onShow: (i: Issue) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const sorted = [...issues].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))
  const failingRules = new Set(issues.map((i) => i.rule))
  const passing = RULES.filter((r) => !failingRules.has(r.id))
  const errors = issues.filter((i) => i.severity === "error").length
  const stepIndex = STEPS.findIndex((s) => s.stage === stage)

  return (
    <aside
      role="dialog"
      aria-label="Checks"
      className="fixed right-4 top-20 bottom-4 z-40 w-[360px] flex flex-col bg-white dark:bg-slate-900 border border-black/[0.08] dark:border-white/[0.1] rounded-2xl shadow-2xl"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Checks</h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold tabular-nums">
            {passing.length} of {RULES.length} rules pass
          </span>
        </div>
        <button onClick={onClose} aria-label="Close checks" className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 mb-1">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {issues.length ? `Running live. ${errors ? `${errors} blocking, ` : ""}highlighted on the page.` : "Running live. Nothing to fix."}
          </p>
          {issues.some((i) => i.fix) && !locked && (
            <button onClick={onFixAll} className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
              Fix all
            </button>
          )}
        </div>
        {sorted.map((i) => (
          <div
            key={i.key}
            className={`text-[12px] leading-relaxed px-3 py-2.5 rounded-xl flex flex-col gap-2 ${
              i.severity === "error" ? "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200" : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
            }`}
          >
            <span>
              <b>{i.field}:</b> {i.message}
            </span>
            <div className="flex items-center gap-3">
              {i.fix && !locked && (
                <button
                  onClick={() => onApply(i)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md text-white transition ${i.severity === "error" ? "bg-red-600 hover:bg-red-700" : "bg-amber-600 hover:bg-amber-700"}`}
                >
                  {i.fixLabel}
                </button>
              )}
              <button onClick={() => onShow(i)} className="text-[11px] font-semibold underline underline-offset-2 opacity-80 hover:opacity-100">
                Show me
              </button>
            </div>
          </div>
        ))}

        <div className="flex flex-col gap-1.5 mt-1 text-[12px] text-slate-700 dark:text-slate-300">
          {passing.map((r) => (
            <div key={r.id} className="flex gap-2">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">&#10003;</span>
              {r.label}
            </div>
          ))}
        </div>

        <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mb-2">Sign-off path</p>
          <ol className="flex flex-col gap-1.5 text-xs">
            {STEPS.map((s, idx) => (
              <li key={s.stage} className="flex items-center gap-2">
                <span
                  className={`size-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                    idx < stepIndex || stage === "approved"
                      ? "bg-emerald-500 text-white"
                      : idx === stepIndex
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-500"
                  }`}
                >
                  {idx < stepIndex || stage === "approved" ? <Check size={10} strokeWidth={3} /> : idx + 1}
                </span>
                <span className={idx === stepIndex && stage !== "approved" ? "font-semibold text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}>{s.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">Blocking checks (red) stop CM review. Warnings can go through.</p>
        </div>
      </div>
      <div className="px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.08]">
        <button
          onClick={onAction}
          className={`w-full text-xs font-semibold px-3 py-2.5 rounded-lg text-white transition ${
            stage === "approved" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-indigo-600 hover:bg-indigo-700"
          }`}
        >
          {actionLabel}
        </button>
      </div>
    </aside>
  )
}
