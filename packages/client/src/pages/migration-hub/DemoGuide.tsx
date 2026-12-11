import { useState } from "react"
import { Check, ChevronDown, RotateCcw } from "lucide-react"
import { useDemo, guideSteps, resetDemo } from "./demoStore"
import type { TabId } from "./ui"

// Pattern: Square's setup progress in the sidebar: a short checklist with the current step expanded.

export function DemoGuide({ tab, onNavigate, notify }: { tab: TabId; onNavigate: (t: TabId) => void; notify: (m: string) => void }) {
  const demo = useDemo()
  const steps = guideSteps(demo)
  const done = steps.filter((s) => s.done).length
  const current = steps.find((s) => !s.done)
  const [all, setAll] = useState(false)

  return (
    <div className="mt-auto rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-slate-900 p-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-medium text-slate-900 dark:text-white">Demo: one page, end to end</p>
        <span className="text-[11px] tabular-nums text-slate-400">{done}/{steps.length}</span>
      </div>
      <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800 mb-2.5">
        <div className="h-1 rounded-full bg-indigo-500 transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.filter((s) => all || s === current).map((s) => {
          const isCurrent = s === current
          return (
            <li key={s.id}>
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 size-3.5 rounded-full shrink-0 flex items-center justify-center ${
                    s.done ? "bg-emerald-500" : isCurrent ? "border-2 border-indigo-500" : "border border-slate-300 dark:border-slate-600"
                  }`}
                >
                  {s.done && <Check size={9} strokeWidth={3.5} className="text-white" />}
                </span>
                <span className={`text-xs leading-snug ${s.done ? "text-slate-400 line-through" : isCurrent ? "text-slate-900 dark:text-white font-medium" : "text-slate-500 dark:text-slate-400"}`}>
                  {s.title}
                </span>
              </div>
              {isCurrent && (
                <div className="pl-5 mt-1">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{s.hint}</p>
                  {tab !== s.tab && (
                    <button onClick={() => onNavigate(s.tab)} className="mt-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                      Go there
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <button
        onClick={() => setAll((v) => !v)}
        aria-expanded={all}
        className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        <ChevronDown size={11} className={`transition-transform ${all ? "rotate-180" : ""}`} />
        {all ? "Hide steps" : "All steps"}
      </button>
      {!current && <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-2">Done. Open Pages to see the finished page.</p>}
      {done > 0 && (
        <button
          onClick={() => {
            resetDemo()
            notify("Demo reset to the original draft")
          }}
          className="mt-2.5 ml-3 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <RotateCcw size={11} /> Reset demo
        </button>
      )}
    </div>
  )
}
