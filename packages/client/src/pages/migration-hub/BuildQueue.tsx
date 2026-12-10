import { useState } from "react"
import facultyMentoring from "./assets/faculty-mentoring.jpg"
import studentsBellArch from "./assets/students-bell-arch.jpg"
import { BUILD_QUEUE, RULEBOOK_RULES, NURSING_ACCORDION_HTML } from "./mockData"

type TabId = "process" | "overview" | "editor" | "copilot" | "client" | "queue" | "rulebook" | "qa" | "launch"

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

export function BuildQueue({ copyToClipboard, onNavigate }: { copyToClipboard: (text: string, label: string) => void; onNavigate: (tab: TabId) => void }) {
  const [markedBuilt, setMarkedBuilt] = useState(false)
  const q = BUILD_QUEUE

  return (
    <div className="flex flex-col gap-5">
      {/* Queue header */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{q.builder} &middot; {q.pagesToday} pages today</p>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">My build queue</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="text-xs px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300">
            Priority: {q.priority}
          </span>
          <span className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold">
            Auto-assigned by capacity
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-5 items-start">
        {/* Kanban columns */}
        <div className="flex-[999_1_560px] min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Ready to build */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Ready to build</span>
              <span className="text-slate-500 dark:text-slate-400">{q.columns.readyToBuild.length}</span>
            </div>
            {q.columns.readyToBuild.map((p, i) => (
              <Card key={p.title} className={`p-3 ${i === 0 ? "border-2 !border-indigo-500" : ""}`}>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.template}{p.detail ? ` · ${p.detail}` : ""}</p>
                {p.due && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 font-semibold mt-1.5 inline-block">
                    {p.due}
                  </span>
                )}
              </Card>
            ))}
          </div>

          {/* In build */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>In build</span>
              <span className="text-slate-500 dark:text-slate-400">{q.columns.inBuild.length}</span>
            </div>
            {q.columns.inBuild.map((p) => (
              <Card key={p.title} className="p-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.detail}</p>
                <div className="h-1 rounded-full bg-indigo-100 dark:bg-indigo-950/40 mt-2">
                  <div className="h-1 rounded-full bg-indigo-600" style={{ width: `${p.progress}%` }} />
                </div>
              </Card>
            ))}
          </div>

          {/* Fix requested */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Fix requested</span>
              <span className="text-slate-500 dark:text-slate-400">{q.columns.fixRequested.length}</span>
            </div>
            {q.columns.fixRequested.map((p) => (
              <Card key={p.title} className="p-3 !border-red-200 dark:!border-red-900">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">{p.detail}</p>
                <button
                  onClick={() => onNavigate("qa")}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-1 hover:underline"
                >
                  View QA report &rarr;
                </button>
              </Card>
            ))}
          </div>

          {/* Passed today */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Passed today</span>
              <span className="text-slate-500 dark:text-slate-400">{q.columns.passedToday.length}</span>
            </div>
            <Card className="p-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {q.columns.passedToday.join(" · ")}
              </p>
            </Card>
          </div>
        </div>

        {/* Build packet sidebar */}
        <div className="flex-[1_1_360px] max-w-[460px]">
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex justify-between items-center flex-wrap gap-2">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Build packet</p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Nursing (BSN)</h3>
              </div>
              {markedBuilt ? (
                <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  Marked built
                </span>
              ) : (
                <button
                  onClick={() => setMarkedBuilt(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition"
                >
                  Mark built
                </button>
              )}
            </div>

            <div className="px-4 py-3 flex flex-col gap-2.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                New URL <b className="text-slate-900 dark:text-white">/what-can-i-study/nursing</b> &middot; Source: approved copy v3 (locked)
              </p>

              {/* Copyable fields */}
              <BuildField label="Browser title" value="Nursing (BSN) | Coe College" onCopy={copyToClipboard} />
              <BuildField label="Meta description &middot; 154" value="Explore the Nursing program at Coe College. Earn your BSN with hands-on clinical experience, faculty mentorship and 100 percent job placement in 9 months." onCopy={copyToClipboard} />
              <BuildField label="Accordion block &middot; rich text" value="Headline, intro, 3 accordion items" copyValue={NURSING_ACCORDION_HTML} onCopy={copyToClipboard} isHtml />

              {/* Rules that apply */}
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mt-2">Rules that apply</p>
              {RULEBOOK_RULES.slice(0, 2).map((r) => (
                <div key={r.id} className="text-[12px] leading-relaxed px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200">
                  <b>{r.title}:</b> {r.body.length > 100 ? `${r.body.slice(0, 100).replace(/[\s.,;:]+\S*$/, "")}...` : r.body}
                </div>
              ))}

              {/* Images */}
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mt-2">Images &middot; 2 of 3 received</p>
              <div className="grid grid-cols-3 gap-2">
                <img src={facultyMentoring} alt="Faculty member reviewing work with a student" className="aspect-[4/3] w-full rounded-lg object-cover" />
                <img src={studentsBellArch} alt="Students cheering at the bell arch" className="aspect-[4/3] w-full rounded-lg object-cover object-[center_62%]" />
                <div className="aspect-[4/3] rounded-lg border border-dashed border-amber-400 bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center text-[10px] text-amber-600 dark:text-amber-400 text-center px-1">
                  Waiting on client
                </div>
              </div>

              <button
                onClick={() => onNavigate("rulebook")}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1 hover:underline self-start"
              >
                Ask the rulebook a question &rarr;
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function BuildField({ label, value, copyValue, onCopy, isHtml }: { label: string; value: string; copyValue?: string; onCopy: (text: string, label: string) => void; isHtml?: boolean }) {
  return (
    <div className="border border-black/[0.06] dark:border-white/[0.08] rounded-xl px-3 py-2.5 flex justify-between gap-2 items-center">
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: label }} />
        <p className="text-sm text-slate-900 dark:text-white truncate">{value}</p>
      </div>
      <button
        onClick={() => onCopy(copyValue ?? value, label.replace(/<[^>]*>/g, ""))}
        className="flex-none text-[11px] font-semibold px-2.5 py-1 rounded-md border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
      >
        {isHtml ? "Copy HTML" : "Copy"}
      </button>
    </div>
  )
}
