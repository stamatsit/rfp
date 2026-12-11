import { PROCESS_STAGES, COMPARISON_TABLE } from "./mockData"

import { Panel, PanelHeader, ViewHeader, Btn, type TabId } from "./ui"

const STAGE_LINKS: Record<string, TabId> = {
  "Copy editor": "editor",
  "Client portal": "client",
  "Build queue": "queue",
  "QA engine": "qa",
  "Launch center": "launch",
}

// Pattern: Mercury "nearly there" numbered steps: one vertical list, each step with who and what gates it.

export function ProcessMap({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  return (
    <div className="max-w-4xl">
      <ViewHeader
        title="How it works"
        meta="Every page moves through eight steps in one system. Gates are set per project."
        actions={<Btn kind="primary" onClick={() => onNavigate("overview")}>Open the project</Btn>}
      />

      <Panel>
        <ol>
          {PROCESS_STAGES.map((s, i) => {
            const link = STAGE_LINKS[s.module]
            return (
              <li key={s.num} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] px-5 py-4 grid grid-cols-[28px_1fr_auto] gap-x-4">
                <span className="size-6 rounded-full border border-black/[0.1] dark:border-white/[0.15] text-xs text-slate-500 flex items-center justify-center tabular-nums">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-slate-900 dark:text-white">
                    {s.title} <span className="font-normal text-slate-400 text-[13px]">&middot; {s.owner}</span>
                  </p>
                  <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">{s.desc}</p>
                  <p className="text-xs text-slate-400 mt-1.5">
                    {s.gate ?? "No gate"} &middot; AI: {s.ai.charAt(0).toLowerCase() + s.ai.slice(1)}
                  </p>
                </div>
                {link ? (
                  <button onClick={() => onNavigate(link)} className="self-start text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap">
                    Open
                  </button>
                ) : (
                  <span />
                )}
              </li>
            )
          })}
        </ol>
      </Panel>

      <Panel className="mt-6 overflow-hidden">
        <PanelHeader title="Today vs with Migration Hub" />
        <table className="w-full text-[13px]">
          <tbody>
            {COMPARISON_TABLE.map((row) => (
              <tr key={row.step} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] align-top">
                <td className="px-5 py-3 font-medium text-slate-900 dark:text-white w-[22%]">{row.step}</td>
                <td className="px-3 py-3 text-slate-400 line-through decoration-slate-300 w-[36%]">{row.today}</td>
                <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{row.hub}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-6 leading-relaxed">
        Staff do everything here. Clients get their own review portal by invite. Nothing auto-publishes to the CMS: builders paste clean output into Modern Campus, with WordPress and Cascade next, then Drupal.
      </p>
    </div>
  )
}
