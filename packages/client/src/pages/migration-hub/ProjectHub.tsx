import { ChevronRight } from "lucide-react"
import { KPIS, PIPELINE, SECTIONS, ALERTS, COE_PROJECT } from "./mockData"
import { useDemo } from "./demoStore"
import { Panel, PanelHeader, Stat, Status, ViewHeader, Btn, type TabId } from "./ui"

// Pattern: Supabase project overview (quiet metric tiles) and Contra/Gorgias action items (one short list of what needs a person).

const ALERT_TARGET: { tab: TabId; action: string }[] = [
  { tab: "queue", action: "Open build" },
  { tab: "qa", action: "Review diff" },
  { tab: "client", action: "View comments" },
]

export function ProjectHub({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const { build } = useDemo()
  const built = KPIS.built + (build === "waiting" ? 0 : 1)
  const builtPct = Math.round((built / KPIS.pagesInScope) * 100)
  const otherPages = KPIS.pagesInScope - SECTIONS.reduce((n, s) => n + s.pages, 0)
  return (
    <div className="flex flex-col gap-6">
      <ViewHeader
        title="Overview"
        meta={`${COE_PROJECT.name} · ${built} of ${KPIS.pagesInScope} pages built`}
        actions={
          <Btn kind="ghost" onClick={() => onNavigate("process")}>
            How it works
          </Btn>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Pages built" value={`${builtPct}%`} sub={`${built} of ${KPIS.pagesInScope}`} onClick={() => onNavigate("pages")} />
        <Stat label="QA first-pass rate" value={`${KPIS.qaFirstPassRate}%`} sub={`Up from ${KPIS.qaLastMonth}% last month`} />
        <Stat label="Waiting on client" value={KPIS.waitingOnClient} sub={KPIS.waitingDetail} onClick={() => onNavigate("client")} />
        <Stat label="Days to go-live" value={COE_PROJECT.daysToLaunch} sub={COE_PROJECT.goLiveLabel} onClick={() => onNavigate("launch")} />
      </div>

      {/* Pipeline: one thin bar, legend underneath */}
      <Panel className="px-5 py-4">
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
      </Panel>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Sections */}
        <Panel className="overflow-hidden">
          <PanelHeader title="Sections" right={<span className="text-xs text-slate-400">{SECTIONS.length + 6} sections</span>} />
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-slate-400 dark:text-slate-500">
                <th className="font-normal px-5 py-2.5">Name</th>
                <th className="font-normal px-3 py-2.5 text-right">Pages</th>
                <th className="font-normal px-3 py-2.5 w-[22%] hidden sm:table-cell">Progress</th>
                <th className="font-normal px-3 py-2.5">Status</th>
                <th className="font-normal px-5 py-2.5 hidden md:table-cell">Owner</th>
              </tr>
            </thead>
            <tbody>
              {SECTIONS.map((s) => (
                <tr key={s.name} className="border-t border-black/[0.05] dark:border-white/[0.06]">
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{s.name}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">{s.pages}</td>
                  <td className="px-3 py-3 hidden sm:table-cell">
                    <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-1 rounded-full bg-slate-900 dark:bg-white" style={{ width: `${s.pct}%` }} />
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Status tone={s.statusColor}>{s.status}</Status>
                  </td>
                  <td className="px-5 py-3 text-slate-500 dark:text-slate-400 hidden md:table-cell">{s.owner}</td>
                </tr>
              ))}
              <tr className="border-t border-black/[0.05] dark:border-white/[0.06] text-slate-400 dark:text-slate-500">
                <td className="px-5 py-3">6 more sections</td>
                <td className="px-3 py-3 text-right tabular-nums">{otherPages}</td>
                <td colSpan={3} className="hidden sm:table-cell" />
              </tr>
            </tbody>
          </table>
        </Panel>

        {/* Needs attention */}
        <Panel>
          <PanelHeader title="Needs attention" right={<span className="text-xs text-slate-400 tabular-nums">{ALERTS.length}</span>} />
          <ul>
            {ALERTS.map((a, i) => {
              const t = ALERT_TARGET[i] ?? { tab: "overview" as TabId, action: "Open" }
              return (
                <li key={i} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06]">
                  <button
                    onClick={() => onNavigate(t.tab)}
                    className="w-full text-left flex gap-3 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group"
                  >
                    <span className={`mt-1.5 size-1.5 rounded-full shrink-0 ${a.severity === "red" ? "bg-red-500" : a.severity === "amber" ? "bg-amber-500" : "bg-slate-300"}`} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] leading-snug text-slate-700 dark:text-slate-300">{a.text}</span>
                      <span className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {t.action} <ChevronRight size={12} />
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
