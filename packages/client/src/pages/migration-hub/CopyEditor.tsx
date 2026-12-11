import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { ClipboardCheck, X, Lock, RotateCcw, Check, Download } from "lucide-react"
import { NURSING_PAGE } from "./mockData"
import { CoeDegreeTemplate, type SectionId } from "./coe-template/CoeDegreeTemplate"
import { NURSING_DRAFT, type DegreeContent } from "./coe-template/nursingContent"
import { FIELDS, getText, setText, type Stage } from "./coe-template/fields"
import { WriterPanel } from "./WriterPanel"
import { ScaledPage } from "./coe-template/ScaledPage"
import { useDemo, setDemo, resetDemo } from "./demoStore"
import { runChecks, highlightMap, RULES, type Issue } from "./coe-template/checks"

import { ViewHeader, Status, Btn, type TabId, type Tone } from "./ui"

const STAGE_TONE: Record<Stage, Tone> = { draft: "blue", cm: "blue", client: "amber", approved: "green" }

const EMPTY = new Map<string, string[]>()

// ── Sign-off stages ─────────────────────────────────────────────────────────

const STAGE_META: Record<Stage, { pill: string; pillCls: string; action?: string; locked: boolean }> = {
  draft: { pill: "Draft v3", pillCls: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300", action: "Send for CM review", locked: false },
  cm: { pill: "In CM review", pillCls: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300", action: "Approve as CM", locked: false },
  client: { pill: "With client for approval", pillCls: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300", action: "Open client portal", locked: true },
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
  const { content, stage } = useDemo()
  const [, setParams] = useSearchParams()
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const setContent = (fn: DegreeContent | ((c: DegreeContent) => DegreeContent)) => {
    setDemo((s) => ({ content: typeof fn === "function" ? fn(s.content) : fn }))
    setSavedAt(Date.now())
  }
  const [active, setActive] = useState<string | null>(null)
  const focusNext = useRef(false)
  const setStage = (st: Stage) => setDemo({ stage: st })
  const [checksOpen, setChecksOpen] = useState(false)
  const [scale, setScale] = useState(0.6)
  const scrollRef = useRef<HTMLDivElement>(null)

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

  /** Scroll the preview so a field's text sits in the upper third. */
  const scrollToField = (path: string) => {
    const box = scrollRef.current
    const el = box?.querySelector<HTMLElement>(`[data-field="${path}"]`)
    if (!box || !el) return scrollToSection(FIELDS.find((f) => f.path === path)?.section ?? "banner")
    const top = box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3
    box.scrollTo({ top: Math.max(0, top), behavior: "smooth" })
  }

  const pick = (path: string, opts?: { focus?: boolean }) => {
    setActive(path)
    focusNext.current = !!opts?.focus
    scrollToField(path)
  }

  // move the caret into the picked field once it is on screen (its section may have just opened)
  useEffect(() => {
    if (!active || !focusNext.current) return
    focusNext.current = false
    let tries = 0
    let raf = 0
    const run = () => {
      const el = (document.getElementById(`input-${active}`) ?? document.getElementById(`doc-${active}`)) as HTMLInputElement | HTMLTextAreaElement | null
      if (!el) {
        if (tries++ < 10) raf = requestAnimationFrame(run)
        return
      }
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: "nearest", behavior: "smooth" })
      const end = el.value.length
      el.setSelectionRange?.(end, end)
    }
    run()
    return () => cancelAnimationFrame(raf)
  }, [active])

  const showIssue = (issue: Issue) => {
    pick(issue.path, { focus: true })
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
      notify("Sent to the content manager for review")
    } else if (stage === "cm") {
      if (errors.length) {
        setChecksOpen(true)
        notify("CM can't approve while blocking checks remain")
        return
      }
      setStage("client")
      notify("CM approved. Sent to the client for copy approval")
    } else if (stage === "client") {
      onNavigate("client")
    }
  }

  const reset = () => {
    resetDemo()
    setChecksOpen(false)
    setActive(null)
    setSavedAt(null)
    scrollRef.current?.scrollTo({ top: 0 })
    notify("Demo reset to the original draft")
  }

  return (
    <div className="flex flex-col">
      <ViewHeader
        title={`${NURSING_PAGE.title} (BSN)`}
        meta={
          <span className="inline-flex items-center gap-3 flex-wrap">
            <span>Academic Programs &middot; Degree Detail template</span>
            <Status tone={STAGE_TONE[stage]}>{meta.pill}</Status>
          </span>
        }
        actions={
          <>
            {(edited || stage !== "draft") && (
              <Btn kind="ghost" onClick={reset}>
                <RotateCcw size={13} /> Reset demo
              </Btn>
            )}
            <Btn onClick={() => setParams({ tab: "export", page: "nursing" }, { replace: true })}>
              <Download size={13} /> Export
            </Btn>
            <Btn onClick={() => setChecksOpen((v) => !v)} aria-expanded={checksOpen} className={checksOpen ? "!border-indigo-300 !bg-indigo-50 dark:!bg-indigo-950/40" : ""}>
              <ClipboardCheck size={14} />
              Checks
              <span className={`tabular-nums text-xs ${errors.length ? "text-red-600" : issues.length ? "text-amber-600" : "text-emerald-600"}`}>
                {issues.length || "✓"}
              </span>
            </Btn>
            {meta.action ? (
              <Btn kind="primary" onClick={advance}>{meta.action}</Btn>
            ) : (
              <Btn kind="primary" onClick={() => onNavigate("queue")}>Open build</Btn>
            )}
          </>
        }
      />

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <WriterPanel
          content={content}
          issues={issues}
          showIssues={checksOpen}
          locked={meta.locked}
          lockNote={stage === "client" ? "With the client" : "Approved, locked"}
          active={active}
          onActive={pick}
          onChange={(path, v) => setContent((c) => setText(c, path, v))}
          onCopy={(path) => copyToClipboard(getText(content, path), FIELDS.find((f) => f.path === path)?.label ?? "Field")}
          notify={notify}
          onNavigate={onNavigate}
          savedAt={savedAt}
        />

        {/* Live preview at true design size, scaled to fit */}
        <div className="w-full lg:w-auto flex-1 min-w-0 bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl overflow-hidden">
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
          <div ref={scrollRef} className="relative overflow-y-auto overflow-x-hidden h-[calc(100vh-200px)] min-h-[540px] bg-white">
            <ScaledPage onScale={setScale}>
              <CoeDegreeTemplate content={content} highlights={highlights} active={active ?? undefined} onPick={meta.locked ? undefined : (p) => pick(p, { focus: true })} />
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
