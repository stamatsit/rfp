import { useState } from "react"
import { RULEBOOK_RULES, RULEBOOK_OPEN_QUESTIONS, RULEBOOK_RECENT_DECISIONS, COE_BRAND, splitItalics } from "./mockData"

function Italicized({ text }: { text: string }) {
  return (
    <>
      {splitItalics(text).map((p, i) =>
        p.italic ? (
          <em key={i} style={{ fontFamily: COE_BRAND.italicAccentFont }} className="text-[13px]">
            {p.text}
          </em>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

export function RulebookHelp() {
  const [selectedRule, setSelectedRule] = useState(RULEBOOK_RULES[0]!)
  const [questionInput, setQuestionInput] = useState("")

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {RULEBOOK_RULES.length} rules &middot; {RULEBOOK_RECENT_DECISIONS.length} decisions this week &middot; {RULEBOOK_OPEN_QUESTIONS.length} open questions
          </p>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">Rulebook and help desk</h2>
        </div>
        <button className="text-xs font-semibold px-3 py-2 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
          Log a decision
        </button>
      </div>

      <div className="flex flex-wrap gap-5 items-start">
        {/* Chat panel */}
        <div className="flex-[999_1_480px] min-w-0">
          <Card className="flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Ask how to build it</h3>
            </div>

            <div className="px-4 py-4 flex flex-col gap-4 max-h-[500px] overflow-y-auto">
              {/* User question 1 */}
              <div className="self-end max-w-[460px] bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 rounded-2xl rounded-br-sm text-sm text-slate-900 dark:text-white leading-relaxed">
                The Visit Coe page has a photo gallery and a video embed. The photo gallery uses Image Slide Showcase but there is no H2 option. What do I use for the section heading?
              </div>

              {/* Agent answer 1 */}
              <div className="flex gap-2.5 items-start">
                <span className="flex-none w-7 h-7 rounded-lg bg-indigo-500" />
                <div className="flex flex-col gap-2.5 min-w-0">
                  <p className="text-sm leading-relaxed text-slate-900 dark:text-white">
                    The Image Slide Showcase block does not have an H2 field. Add a WYSIWYG block above it with a Title (max 32 characters) as the section heading. This matches the pattern on the Homepage and What is Coe Like? pages.
                  </p>
                  <div className="text-[11px] leading-relaxed px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-black/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                    Source: <b className="text-slate-900 dark:text-white">Rule: Image Slide Showcase v1</b> &middot; from builder question "Image slide showcase: no H2 option" &middot; used on 3 pages
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <button className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                      Show example page
                    </button>
                    <button className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                      Still unsure: ask Migration Manager
                    </button>
                  </div>
                </div>
              </div>

              {/* User question 2 */}
              <div className="self-end max-w-[460px] bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 rounded-2xl rounded-br-sm text-sm text-slate-900 dark:text-white leading-relaxed">
                Two pages are both called "Student Organizations" under different parents. What should I name them?
              </div>

              {/* Agent answer 2 (open question) */}
              <div className="flex gap-2.5 items-start">
                <span className="flex-none w-7 h-7 rounded-lg bg-indigo-500" />
                <div className="flex flex-col gap-2.5 min-w-0">
                  <p className="text-sm leading-relaxed text-slate-900 dark:text-white">
                    No rule covers this yet. I sent it to Crystal W. as an open question and linked both pages. You will get a notification when it is decided, and the answer becomes a rule.
                  </p>
                  <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold self-start">
                    Open question &middot; assigned to Crystal W.
                  </span>
                </div>
              </div>
            </div>

            {/* Input area */}
            <div className="mt-auto px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Your question</label>
              <div className="flex gap-2 mt-1.5">
                <input
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="How do I build an Awards and Distinctions page?"
                  className="flex-1 min-w-0 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button className="text-sm font-semibold px-4 py-2.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">
                  Ask
                </button>
              </div>
            </div>
          </Card>

          {/* Open questions */}
          <Card className="p-4 mt-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Open questions</h3>
            <div className="flex flex-col gap-2">
              {RULEBOOK_OPEN_QUESTIONS.map((q) => (
                <div key={q.id} className="flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-slate-900 dark:text-white">{q.text}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Assigned to {q.assignedTo}
                    </p>
                  </div>
                  <span className="flex-none text-xs text-slate-500 dark:text-slate-400">{q.date}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Rule detail sidebar */}
        <div className="flex-[1_1_340px] max-w-[440px] flex flex-col gap-4">
          {/* Selected rule */}
          <Card className="p-4">
            <div className="flex justify-between items-center gap-2 mb-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedRule.title}</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold">
                {selectedRule.version} &middot; {selectedRule.date}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 mb-3">{selectedRule.body}</p>
            {selectedRule.example && (
              <div className="flex flex-col gap-1.5 text-xs">
                <div className="px-2.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200">
                  <b>Use:</b> <Italicized text={selectedRule.example.good} />
                </div>
                <div className="px-2.5 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200">
                  <b>Not:</b> <Italicized text={selectedRule.example.bad} />
                </div>
              </div>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]">
              Source: {selectedRule.source}
            </p>
          </Card>

          {/* Rule list */}
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">All rules</h3>
            <div className="flex flex-col gap-1">
              {RULEBOOK_RULES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRule(r)}
                  className={`text-left text-sm px-2.5 py-2 rounded-lg transition ${
                    selectedRule.id === r.id
                      ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {r.title}
                </button>
              ))}
            </div>
          </Card>

          {/* Recent decisions */}
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Recent decisions</h3>
            <div className="flex flex-col gap-2">
              {RULEBOOK_RECENT_DECISIONS.map((d) => (
                <div key={d.text} className="flex justify-between gap-3 text-xs">
                  <span className="text-slate-700 dark:text-slate-300">{d.text}</span>
                  <span className="flex-none text-slate-500 dark:text-slate-400">{d.date}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
