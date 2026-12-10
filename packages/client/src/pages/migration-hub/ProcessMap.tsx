import { PROCESS_STAGES, COMPARISON_TABLE } from "./mockData"

type TabId = "process" | "overview" | "editor" | "client" | "queue" | "rulebook" | "qa" | "launch"

const STAGE_LINKS: Record<string, TabId> = {
  "Copy editor": "editor",
  "Client portal": "client",
  "Build queue": "queue",
  "QA engine": "qa",
  "Launch center": "launch",
}

export function ProcessMap({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  return (
    <div className="flex flex-col gap-6">
      {/* Intro */}
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
          One page record, from template to launch
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
          Every page moves through eight stages in one system. Writers see the real design, builders paste clean output, QA checks the built page against approved copy, and sign-off gates are set per project.
        </p>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2">
        <span className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold">
          Sign-off gate (configurable)
        </span>
        <span className="text-xs px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold">
          AI assist
        </span>
        <span className="text-xs px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border border-black/[0.06] dark:border-white/[0.08]">
          Hub module
        </span>
      </div>

      {/* 8 stage cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PROCESS_STAGES.map((s) => (
          <div
            key={s.num}
            className={`bg-white dark:bg-slate-900 rounded-2xl p-4 flex flex-col gap-2 ${
              s.active
                ? "border-2 border-indigo-500 dark:border-indigo-400"
                : "border border-black/[0.06] dark:border-white/[0.08]"
            }`}
          >
            <div className="flex justify-between items-center">
              <span className={`text-2xl font-semibold tabular-nums ${s.active ? "text-indigo-500" : "text-slate-300 dark:text-slate-600"}`}>
                {s.num}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{s.owner}</span>
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{s.title}</h3>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">{s.desc}</p>

            {/* Module link */}
            {STAGE_LINKS[s.module] ? (
              <button
                onClick={() => onNavigate(STAGE_LINKS[s.module]!)}
                className="text-xs px-2.5 py-1 rounded-md border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-semibold self-start hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                {s.module} &rarr;
              </button>
            ) : (
              <span className="text-xs px-2.5 py-1 rounded-md border border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 font-semibold self-start">
                {s.module}
              </span>
            )}

            {/* AI assist pill */}
            <span className="text-[11px] leading-snug px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
              {s.ai}
            </span>

            {/* Gate pill */}
            {s.gate ? (
              <span className="text-[11px] leading-snug px-2.5 py-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold">
                {s.gate}
              </span>
            ) : (
              <span className="text-[11px] leading-snug px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                No gate
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Comparison section */}
      <div className="flex flex-wrap gap-5 items-start">
        <div className="flex-[999_1_640px] min-w-0 flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Today vs with Migration Hub</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl text-sm overflow-hidden" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
              <thead>
                <tr>
                  <th className="w-[20%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Step</th>
                  <th className="w-[40%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Today</th>
                  <th className="w-[40%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-indigo-600 dark:text-indigo-400 font-semibold text-xs">With Migration Hub</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_TABLE.map((row, i) => (
                  <tr key={row.step} className={i < COMPARISON_TABLE.length - 1 ? "border-b border-slate-100 dark:border-slate-800/50" : ""}>
                    <th className="text-left px-4 py-3 font-semibold text-slate-900 dark:text-white text-sm">{row.step}</th>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{row.today}</td>
                    <td className="px-4 py-3 text-slate-900 dark:text-slate-200">{row.hub}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Where it runs */}
        <div className="flex-[1_1_300px] min-w-0 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl p-5 flex flex-col gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-300">Where it runs</span>
          <p className="text-sm leading-relaxed">
            <b>Staff:</b> everything happens in Migration Hub: templates, writing, review, build, QA and launch.
          </p>
          <p className="text-sm leading-relaxed">
            <b>Clients:</b> their own review portal inside Migration Hub, by invite. Works on mobile.
          </p>
          <p className="text-sm leading-relaxed">
            <b>CMS:</b> no auto-publish. Paste profiles for Modern Campus first, then WordPress and Drupal.
          </p>
          <button
            onClick={() => onNavigate("overview")}
            className="mt-1 self-start text-sm font-semibold text-slate-900 bg-white px-4 py-2.5 rounded-lg hover:bg-slate-100 transition"
          >
            Open the project hub &rarr;
          </button>
        </div>
      </div>
    </div>
  )
}
