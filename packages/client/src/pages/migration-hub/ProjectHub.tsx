import { ChevronRight } from "lucide-react"
import { KPIS, PIPELINE, ALERTS, COE_PROJECT } from "./mockData"
import { useDemo } from "./demoStore"
import { Panel, Stat, type TabId } from "./ui"

// The old Overview, folded into the top of Pages so there is one home screen.
// Pattern: Supabase project overview (quiet metric tiles) and Contra/Gorgias action items (one short list of what needs a person).

const ALERT_TARGET: { tab: TabId; action: string }[] = [
  { tab: "qa", action: "Review diff" },
  { tab: "client", action: "View comments" },
]

export function ProjectSummary({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const { build } = useDemo()
  const built = KPIS.built + (build === "waiting" ? 0 : 1)
  const builtPct = Math.round((built / KPIS.pagesInScope) * 100)
  return (
    <div className="flex flex-col gap-3 mb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Pages built" value={`${builtPct}%`} sub={`${built} of ${KPIS.pagesInScope}`} />
        <Stat label="QA first-pass rate" value={`${KPIS.qaFirstPassRate}%`} sub={`Up from ${KPIS.qaLastMonth}% last month`} onClick={() => onNavigate("qa")} />
        <Stat label="Waiting on client" value={KPIS.waitingOnClient} sub={KPIS.waitingDetail} onClick={() => onNavigate("client")} />
        <Stat label="Days to go-live" value={COE_PROJECT.daysToLaunch} sub={COE_PROJECT.goLiveLabel} onClick={() => onNavigate("launch")} />
      </div>

      <Panel className="grid lg:grid-cols-[1fr_minmax(0,380px)] overflow-hidden">
        {/* Pipeline: one thin bar, legend underneath */}
        <div className="px-5 py-4">
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-2.5">Where the {KPIS.pagesInScope} pages are</p>
          <div className="flex h-2 rounded-full overflow-hidden gap-px">
            {PIPELINE.map((p) => (
              <div key={p.label} style={{ flex: p.count, backgroundColor: p.color }} title={`${p.label}: ${p.count}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs text-slate-500 dark:text-slate-400">
            {PIPELINE.map((p) => (
              <span key={p.label} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.label} <span className="tabular-nums text-slate-900 dark:text-white">{p.count}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Needs attention */}
        <div className="border-t lg:border-t-0 lg:border-l border-black/[0.06] dark:border-white/[0.08]">
          <p className="px-5 pt-4 pb-1 text-xs text-slate-400 dark:text-slate-500">Needs attention</p>
          <ul>
            {ALERTS.map((a, i) => {
              const t = ALERT_TARGET[i] ?? { tab: "pages" as TabId, action: "Open" }
              return (
                <li key={i}>
                  <button
                    onClick={() => onNavigate(t.tab)}
                    className="w-full text-left flex gap-3 px-5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <span className={`mt-1.5 size-1.5 rounded-full shrink-0 ${a.severity === "red" ? "bg-red-500" : a.severity === "amber" ? "bg-amber-500" : "bg-slate-300"}`} />
                    <span className="flex-1 min-w-0 text-[13px] leading-snug text-slate-700 dark:text-slate-300">
                      {a.text}{" "}
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {t.action} <ChevronRight size={12} />
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Panel>
    </div>
  )
}
