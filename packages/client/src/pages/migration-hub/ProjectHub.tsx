import { KPIS, PIPELINE, SECTIONS, ALERTS, BUILDERS, COE_PROJECT } from "./mockData"

type TabId = "process" | "overview" | "editor" | "copilot" | "client" | "queue" | "rulebook" | "qa" | "launch"

const STATUS_COLORS = {
  red: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
}

const ALERT_STYLES = {
  red: "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200",
  amber: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200",
  neutral: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-5 ${className}`}>
      {children}
    </div>
  )
}

export function ProjectHub({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  return (
    <div className="flex flex-col gap-5">
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <p className="text-xs text-slate-500 dark:text-slate-400">Pages in scope</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">{KPIS.pagesInScope}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{KPIS.scopeBreakdown}</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500 dark:text-slate-400">Built</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {KPIS.built} <span className="text-base text-slate-500 dark:text-slate-400">{KPIS.builtPct}%</span>
          </p>
          <div className="h-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950/40 mt-2">
            <div className="h-1.5 rounded-full bg-indigo-600" style={{ width: `${KPIS.builtPct}%` }} />
          </div>
        </Card>
        <Card>
          <p className="text-xs text-slate-500 dark:text-slate-400">QA first-pass rate</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">{KPIS.qaFirstPassRate}%</p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Up from {KPIS.qaLastMonth}% last month</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500 dark:text-slate-400">Waiting on client</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">{KPIS.waitingOnClient}</p>
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">{KPIS.waitingDetail}</p>
        </Card>
      </div>

      {/* Pipeline bar */}
      <Card>
        <div className="flex justify-between flex-wrap gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Pipeline by stage</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Sign-off gates: template, CM review, client copy, QA, client UAT, go-live
          </span>
        </div>
        <div className="flex h-3 rounded-full overflow-hidden gap-0.5">
          {PIPELINE.map((p) => (
            <div key={p.label} style={{ flex: p.count, backgroundColor: p.color }} />
          ))}
        </div>
        <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-700 dark:text-slate-300">
          {PIPELINE.map((p) => (
            <span key={p.label} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
              {p.label} {p.count}
            </span>
          ))}
        </div>
      </Card>

      {/* Sections + sidebar */}
      <div className="flex flex-wrap gap-5 items-start">
        {/* Sections table */}
        <div className="flex-[999_1_560px] min-w-0 overflow-x-auto">
          <table className="w-full min-w-[560px] bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl text-sm overflow-hidden" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
            <thead>
              <tr>
                <th className="w-[28%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Section</th>
                <th className="w-[10%] text-right px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Pages</th>
                <th className="w-[30%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Progress</th>
                <th className="w-[16%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Status</th>
                <th className="w-[16%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Owner</th>
              </tr>
            </thead>
            <tbody>
              {SECTIONS.map((s) => (
                <tr key={s.name} className="border-b border-slate-100 dark:border-slate-800/50">
                  <th className="text-left px-4 py-3 font-semibold text-slate-900 dark:text-white">{s.name}</th>
                  <td className="text-right px-4 py-3 tabular-nums text-slate-900 dark:text-white">{s.pages}</td>
                  <td className="px-4 py-3">
                    <div className="h-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950/40">
                      <div
                        className={`h-1.5 rounded-full ${s.pct === 100 ? "bg-emerald-500" : "bg-indigo-600"}`}
                        style={{ width: `${s.pct}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`whitespace-nowrap text-[11px] px-2 py-0.5 rounded-full font-semibold ${STATUS_COLORS[s.statusColor]}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{s.owner}</td>
                </tr>
              ))}
              <tr>
                <th className="text-left px-4 py-3 font-normal text-slate-500 dark:text-slate-400">Other sections (6)</th>
                <td className="text-right px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400">
                  {KPIS.pagesInScope - SECTIONS.reduce((n, s) => n + s.pages, 0)}
                </td>
                <td colSpan={3} className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">Collapsed. Open the page registry for the full list.</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Sidebar: Needs attention + builders */}
        <div className="flex-[1_1_300px] min-w-0 flex flex-col gap-4">
          <Card>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Needs attention</h2>
            <div className="flex flex-col gap-2">
              {ALERTS.map((a, i) => (
                <div key={i} className={`text-[13px] leading-relaxed px-3 py-2.5 rounded-xl ${ALERT_STYLES[a.severity]}`}>
                  {a.text}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Builders this week</h2>
            <div className="flex flex-col gap-2">
              {BUILDERS.map((b) => (
                <div key={b.name} className="flex justify-between text-sm">
                  <span className="text-slate-900 dark:text-white">{b.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">{b.pages} pages &middot; {b.qaPct}% QA pass</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Go-live countdown */}
          <Card className="text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Go-live countdown</p>
            <p className="text-4xl font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">{COE_PROJECT.daysToLaunch}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">days to {COE_PROJECT.goLiveLabel}</p>
            <button
              onClick={() => onNavigate("launch")}
              className="mt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open launch center &rarr;
            </button>
          </Card>
        </div>
      </div>
    </div>
  )
}
