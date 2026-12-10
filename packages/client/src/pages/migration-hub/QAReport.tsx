import { useState } from "react"
import { QA_FIELDS, QA_STRUCTURAL, NURSING_PAGE } from "./mockData"

type TabId = "process" | "overview" | "editor" | "copilot" | "client" | "queue" | "rulebook" | "qa" | "launch"

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

const RESULT_STYLES = {
  match: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  mismatch: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  missing: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
}

export function QAReport({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const [fixesSent, setFixesSent] = useState(false)

  const mismatches = QA_FIELDS.filter((f) => f.result !== "match").length
  const passed = QA_FIELDS.filter((f) => f.result === "match").length + QA_STRUCTURAL.filter((s) => s.pass).length

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">QA report &middot; crawled 2 min ago, no cache</p>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{NURSING_PAGE.title} (BSN)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
            Approved copy v3 (locked Dec 8) vs dev.coe.edu/what-can-i-study/nursing
          </p>
        </div>
        <div className="flex gap-2.5">
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-2.5 text-center">
            <p className="text-2xl font-semibold text-red-700 dark:text-red-300 tabular-nums">{mismatches}</p>
            <p className="text-[11px] text-red-600 dark:text-red-400">copy mismatches</p>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-2.5 text-center">
            <p className="text-2xl font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">{passed}</p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">checks passed</p>
          </div>
        </div>
      </div>

      {/* Field comparison table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl text-sm overflow-hidden" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
          <thead>
            <tr>
              <th className="w-[14%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Field</th>
              <th className="w-[33%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Approved copy</th>
              <th className="w-[33%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Built page</th>
              <th className="w-[20%] text-left px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-xs">Result</th>
            </tr>
          </thead>
          <tbody>
            {QA_FIELDS.map((f, i) => (
              <tr key={f.field} className={i < QA_FIELDS.length - 1 ? "border-b border-slate-100 dark:border-slate-800/50" : ""}>
                <th className="text-left px-4 py-3.5 font-semibold text-slate-900 dark:text-white align-top">{f.field}</th>
                <td className="px-4 py-3.5 align-top">
                  {f.result !== "match" ? (
                    <span dangerouslySetInnerHTML={{ __html: highlightApproved(f.approved) }} />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-300">{f.approved}</span>
                  )}
                </td>
                <td className={`px-4 py-3.5 align-top ${f.result === "missing" ? "text-red-600 dark:text-red-400 italic" : ""}`}>
                  {f.result !== "match" && f.result !== "missing" ? (
                    <span dangerouslySetInnerHTML={{ __html: highlightBuilt(f.built) }} />
                  ) : (
                    <span className="text-slate-700 dark:text-slate-300">{f.built}</span>
                  )}
                </td>
                <td className="px-4 py-3.5 align-top">
                  <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${RESULT_STYLES[f.result]}`}>
                    {f.result === "match" ? "Match" : f.result === "mismatch" ? "Mismatch" : "Missing"}
                  </span>
                  {f.detail && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{f.detail}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-5 items-start">
        {/* Structural checks */}
        <Card className="flex-[999_1_480px] min-w-0 p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Structural checks</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
            {QA_STRUCTURAL.map((s) => (
              <div key={s.label} className="flex gap-2">
                <span className={`font-bold ${s.pass ? "text-emerald-600 dark:text-emerald-400" : s.warning ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400"}`}>
                  {s.pass ? "✓" : s.warning ? "!" : "✗"}
                </span>
                {s.label}
              </div>
            ))}
          </div>
          <div className="text-[12px] leading-relaxed px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 mt-3">
            <b>Legacy page check:</b> coe.edu/academics/majors-areas-study/nursing has not changed since the Dec 8 content freeze.
          </div>
        </Card>

        {/* Resolve panel */}
        <Card className="flex-[1_1_300px] min-w-0 p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Resolve</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
            Pick the source of truth for each mismatch. Every choice is logged.
          </p>
          <div className="flex flex-col gap-2">
            {fixesSent ? (
              <div className="text-center py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
                {mismatches} fixes sent to Katie E.
              </div>
            ) : (
              <button
                onClick={() => setFixesSent(true)}
                className="text-sm font-semibold py-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition"
              >
                Send {mismatches} fixes to Katie E.
              </button>
            )}
            <button className="text-sm font-semibold py-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
              Keep built headline, update approved copy
            </button>
            <button
              onClick={() => onNavigate("qa")}
              className="text-sm font-semibold py-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Re-run after fixes
            </button>
          </div>
        </Card>
      </div>
    </div>
  )
}

/** Highlight approved text with green spans for diff context. */
function highlightApproved(html: string): string {
  return html
    .replace(/<em>/g, '<span class="italic font-serif bg-emerald-100 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200 px-0.5 rounded">')
    .replace(/<\/em>/g, "</span>")
}

/** Highlight built text with red spans for diff context. */
function highlightBuilt(html: string): string {
  // The built text is just plain; color it normally unless it differs
  return `<span class="text-slate-700 dark:text-slate-300">${html}</span>`
}
