import { useState } from "react"
import { ChevronDown, Check, AlertTriangle, Hammer, CheckCircle2 } from "lucide-react"
import { useDemo, setDemo } from "./demoStore"
import { QA_FIELDS, QA_STRUCTURAL, NURSING_PAGE } from "./mockData"
import { Panel, PanelHeader, ViewHeader, Status, Btn, type TabId } from "./ui"

// Pattern: Spellbook contract review (issues first, each with what it should be) with passing checks folded away.

/** Approved copy marks the italic accent with <em>; show it as Coe's serif italic. */
function Approved({ html }: { html: string }) {
  const parts = html.split(/<em>|<\/em>/)
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <em key={i} className="font-serif">{p}</em> : <span key={i}>{p}</span>))}
    </>
  )
}

export function QAReport({ onNavigate, notify }: { onNavigate: (tab: TabId) => void; notify: (m: string) => void }) {
  const { build, content } = useDemo()
  const [showPassed, setShowPassed] = useState(false)
  const fixesSent = build === "fix"
  const passed = build === "passed"

  const issues = QA_FIELDS.filter((f) => f.result !== "match").map((f) =>
    f.field === "Intro H2" ? { ...f, approved: content.intro.h2.replace(/\*([^*]+)\*/g, "<em>$1</em>") } : f,
  )
  const sendFixes = () => {
    setDemo({ build: "fix" })
    notify(`${issues.length} fixes sent to Katie E.`)
  }

  if (build === "waiting") {
    return (
      <div>
        <ViewHeader title="QA" meta={`${NURSING_PAGE.title} (BSN)`} />
        <Panel className="max-w-4xl px-6 py-14 flex flex-col items-center text-center gap-2">
          <Hammer size={22} className="text-slate-300" />
          <p className="text-sm text-slate-700 dark:text-slate-300">Nothing to check yet.</p>
          <p className="text-xs text-slate-400 max-w-sm">QA crawls the dev page as soon as the builder marks it built, then compares every field with the approved copy.</p>
          <Btn className="mt-3" onClick={() => onNavigate("queue")}>Open build</Btn>
        </Panel>
      </div>
    )
  }
  const matched = QA_FIELDS.filter((f) => f.result === "match")
  const passedCount = matched.length + QA_STRUCTURAL.filter((s) => s.pass).length
  const warnings = QA_STRUCTURAL.filter((s) => !s.pass)

  return (
    <div>
      <ViewHeader
        title="QA"
        meta={
          <>
            {NURSING_PAGE.title} (BSN) &middot; approved copy v4 vs the staging build at {NURSING_PAGE.newUrl} &middot; crawled 2 min ago
          </>
        }
        actions={
          <>
            <Btn onClick={() => onNavigate("queue")}>Back to build</Btn>
            {passed ? (
              <Status tone="green">Passed, ready for client site review</Status>
            ) : fixesSent ? (
              <Status tone="amber">{issues.length} fixes with Katie E.</Status>
            ) : (
              <Btn kind="primary" onClick={sendFixes}>
                Send {issues.length} fixes to Katie E.
              </Btn>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-4 max-w-4xl">
        {passed ? (
          <Panel className="px-5 py-5 flex items-center gap-3">
            <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">The built page matches the approved copy</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Re-crawled after the fixes. {issues.length} differences resolved.</p>
            </div>
          </Panel>
        ) : (
        <Panel>
          <PanelHeader title="Differences from approved copy" right={<span className="text-xs text-slate-400 tabular-nums">{issues.length}</span>} />
          <ul>
            {issues.map((f) => (
              <li key={f.field} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] px-5 py-4 grid sm:grid-cols-[150px_1fr] gap-x-6 gap-y-2">
                <div>
                  <p className="text-[13px] font-medium text-slate-900 dark:text-white">{f.field}</p>
                  <Status tone="red" className="mt-1 !text-xs">{f.result === "missing" ? "Missing" : "Changed"}</Status>
                </div>
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="grid grid-cols-[64px_1fr] gap-2 text-[13px]">
                    <span className="text-slate-400">Approved</span>
                    <span className="text-slate-900 dark:text-white"><Approved html={f.approved} /></span>
                    <span className="text-slate-400">On page</span>
                    <span className={f.result === "missing" ? "text-slate-400 italic" : "text-slate-500 dark:text-slate-400 line-through decoration-red-400/70"}>{f.built}</span>
                  </div>
                  {f.detail && <p className="text-xs text-slate-500 dark:text-slate-400">{f.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        )}

        {!passed && warnings.map((w) => (
          <div key={w.label} className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400 px-1">
            <AlertTriangle size={14} className="text-amber-500 shrink-0" /> {w.label}
          </div>
        ))}

        <Panel>
          <button
            onClick={() => setShowPassed((v) => !v)}
            aria-expanded={showPassed}
            className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-slate-900 dark:text-white"
          >
            <span className="flex items-center gap-2">
              <Check size={15} className="text-emerald-500" /> {passedCount + (passed ? issues.length + warnings.length : 0)} checks passed
            </span>
            <ChevronDown size={16} className={`text-slate-400 transition ${showPassed ? "rotate-180" : ""}`} />
          </button>
          {showPassed && (
            <div className="border-t border-black/[0.06] dark:border-white/[0.08] px-5 py-4 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-[13px] text-slate-600 dark:text-slate-400">
              {matched.map((f) => (
                <span key={f.field} className="flex gap-2"><Check size={14} className="text-emerald-500 mt-0.5 shrink-0" />{f.field} matches</span>
              ))}
              {QA_STRUCTURAL.filter((s) => s.pass).map((s) => (
                <span key={s.label} className="flex gap-2"><Check size={14} className="text-emerald-500 mt-0.5 shrink-0" />{s.label}</span>
              ))}
              <span className="flex gap-2 sm:col-span-2"><Check size={14} className="text-emerald-500 mt-0.5 shrink-0" />Legacy page unchanged since the Dec 8 content freeze</span>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
