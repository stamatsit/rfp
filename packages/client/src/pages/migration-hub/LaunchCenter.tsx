import { useState } from "react"
import { LAUNCH_CHECKLIST, REDIRECT_PREVIEW, LAUNCH_SIGNOFFS, COE_PROJECT } from "./mockData"

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

type ChecklistItem = { text: string; done: boolean; warning?: boolean }

function CheckColumn({ title, items }: { title: string; items: ChecklistItem[] }) {
  const [checked, setChecked] = useState<Set<number>>(() => new Set(items.map((it, i) => (it.done ? i : -1)).filter((i) => i >= 0)))

  const toggle = (idx: number) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  return (
    <Card className="p-4 flex flex-col gap-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">{title}</p>
      {items.map((it, i) => {
        const isDone = checked.has(i)
        return (
          <button
            key={it.text}
            onClick={() => toggle(i)}
            className="flex gap-2 text-left text-xs text-slate-700 dark:text-slate-300 leading-relaxed group"
          >
            <span className={`font-bold flex-none ${isDone ? "text-emerald-600 dark:text-emerald-400" : it.warning ? "text-amber-600 dark:text-amber-400" : "text-slate-300 dark:text-slate-600"}`}>
              {isDone ? "✓" : it.warning ? "!" : "○"}
            </span>
            <span className={isDone ? "line-through text-slate-400 dark:text-slate-500" : ""}>{it.text}</span>
          </button>
        )
      })}
    </Card>
  )
}

export function LaunchCenter() {
  const allItems = [
    ...LAUNCH_CHECKLIST.sixWeeks,
    ...LAUNCH_CHECKLIST.twoThreeWeeks,
    ...LAUNCH_CHECKLIST.dayOf,
    ...LAUNCH_CHECKLIST.after,
  ]
  const doneCount = allItems.filter((i) => i.done).length
  const totalCount = allItems.length
  const pct = Math.round((doneCount / totalCount) * 100)

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Go-live checklist &middot; Coe College</p>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">Launch center</h2>
        </div>
        <Card className="px-4 py-2.5 flex items-center gap-3">
          <span className="text-2xl font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">{pct}%</span>
          <div className="text-xs text-slate-500 dark:text-slate-400 leading-tight">
            launch ready<br />{COE_PROJECT.goLiveLabel}
          </div>
        </Card>
      </div>

      {/* Checklist columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CheckColumn title="6 weeks out" items={LAUNCH_CHECKLIST.sixWeeks} />
        <CheckColumn title="2 to 3 weeks out" items={LAUNCH_CHECKLIST.twoThreeWeeks} />
        <CheckColumn title={`Day of go-live (${COE_PROJECT.goLiveLabel})`} items={LAUNCH_CHECKLIST.dayOf} />
        <CheckColumn title="After launch" items={LAUNCH_CHECKLIST.after} />
      </div>

      <div className="flex flex-wrap gap-5 items-start">
        {/* Redirect file */}
        <Card className="flex-[999_1_480px] min-w-0 p-4">
          <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Redirect file</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Built from the page registry</span>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-3">
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
              <p className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums">312</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">redirects generated</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
              <p className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums">64</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">archived to parent</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
              <p className="text-xl font-semibold text-amber-700 dark:text-amber-300 tabular-nums">2</p>
              <p className="text-[11px] text-amber-600 dark:text-amber-400">need a target</p>
            </div>
          </div>

          {/* Code preview */}
          <div className="bg-slate-900 dark:bg-slate-800 text-slate-200 rounded-xl p-3 text-xs font-mono leading-loose overflow-x-auto">
            {REDIRECT_PREVIEW.map((r) => (
              <div key={r.from}>
                {r.warning ? (
                  <span className="text-amber-400">{r.from} &rarr; {r.to}</span>
                ) : (
                  <span>{r.from} &rarr; {r.to}</span>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2 flex-wrap mt-3">
            <button className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">
              Export CSV
            </button>
            <button className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
              Export .htaccess
            </button>
            <button className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
              Export nginx
            </button>
          </div>
        </Card>

        {/* Sign-offs + handoff */}
        <div className="flex-[1_1_300px] min-w-0 flex flex-col gap-4">
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Sign-offs</h3>
            <div className="flex flex-col gap-2">
              {LAUNCH_SIGNOFFS.map((s) => (
                <div key={s.label} className="flex justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300">{s.label}</span>
                  <span className={`font-semibold ${s.done ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {s.value}
                  </span>
                </div>
              ))}
            </div>
            <button
              disabled
              className="mt-3 w-full text-sm font-semibold py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
            >
              Approve go-live (blocked by 2 gates)
            </button>
          </Card>

          <Card className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Handoff to client</h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Training library: 4 recordings with transcripts, Modern Campus how-to guides, rulebook export. Client editors get the Training Coach agent.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}
