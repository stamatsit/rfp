import { useState } from "react"
import { RULEBOOK_RULES, RULEBOOK_OPEN_QUESTIONS, COE_BRAND, splitItalics } from "./mockData"
import { Panel, PanelHeader, ViewHeader, Status, Btn, Label } from "./ui"

function Italicized({ text }: { text: string }) {
  return (
    <>
      {splitItalics(text).map((p, i) =>
        p.italic ? (
          <em key={i} style={{ fontFamily: COE_BRAND.italicAccentFont }} >
            {p.text}
          </em>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}

// Pattern: Resend help page (ask box with example questions, sourced answers) above a docs-style rule list and detail.

const EXAMPLES = ["How do I build an Awards page?", "Which divider goes on a white background?", "Can stats and images mix in cards?"]

function Bot() {
  return <span className="flex-none size-6 rounded-md bg-indigo-600 text-white text-[11px] font-semibold flex items-center justify-center">R</span>
}

export function RulebookHelp() {
  const [selectedRule, setSelectedRule] = useState(RULEBOOK_RULES[0]!)
  const [questionInput, setQuestionInput] = useState("")

  return (
    <div>
      <ViewHeader
        title="Rulebook"
        meta={`${RULEBOOK_RULES.length} rules · ${RULEBOOK_OPEN_QUESTIONS.length} open questions`}
        actions={<Btn>Log a decision</Btn>}
      />

      <div className="flex flex-col gap-6 max-w-5xl">
        {/* Ask */}
        <Panel>
          <div className="px-5 pt-5 pb-4">
            <div className="flex gap-2">
              <input
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask how to build something"
                className="flex-1 min-w-0 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-black/[0.1] dark:border-white/[0.12] rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
              <Btn kind="primary" className="px-4">Ask</Btn>
            </div>
            <div className="flex gap-2 flex-wrap mt-2.5">
              {EXAMPLES.map((e) => (
                <button key={e} onClick={() => setQuestionInput(e)} className="text-xs px-2.5 py-1 rounded-full border border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                  {e}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-black/[0.06] dark:border-white/[0.08] px-5 py-5 flex flex-col gap-5 text-[13px] leading-relaxed">
            <p className="text-xs text-slate-400">Recent</p>
            <div className="flex flex-col gap-2">
              <p className="font-medium text-slate-900 dark:text-white">The photo gallery uses Image Slide Showcase but there is no H2 option. What do I use for the section heading?</p>
              <div className="flex gap-2.5">
                <Bot />
                <div className="min-w-0">
                  <p className="text-slate-700 dark:text-slate-300">
                    Add a WYSIWYG block above it with a Title (max 32 characters). This matches the Homepage and What is Coe Like? pages.
                  </p>
                  <p className="text-xs text-slate-400 mt-1.5">Source: Image Slide Showcase v1 &middot; used on 3 pages</p>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-medium text-slate-900 dark:text-white">Two pages are both called "Student Organizations" under different parents. What should I name them?</p>
              <div className="flex gap-2.5">
                <Bot />
                <div className="min-w-0">
                  <p className="text-slate-700 dark:text-slate-300">No rule covers this yet. I sent it to Crystal W. as an open question; the answer becomes a rule.</p>
                  <Status tone="amber" className="mt-1.5 !text-xs">Open question, Crystal W.</Status>
                </div>
              </div>
            </div>
          </div>
        </Panel>

        {/* Rules: list and detail */}
        <Panel className="grid md:grid-cols-[240px_1fr] overflow-hidden">
          <div className="border-b md:border-b-0 md:border-r border-black/[0.06] dark:border-white/[0.08] py-2">
            <Label className="px-5 py-2">Rules</Label>
            {RULEBOOK_RULES.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRule(r)}
                className={`w-full text-left text-[13px] px-5 py-1.5 transition ${
                  selectedRule.id === r.id
                    ? "text-slate-900 dark:text-white font-medium bg-slate-100 dark:bg-slate-800"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>
          <div className="px-6 py-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{selectedRule.title}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{selectedRule.version} &middot; {selectedRule.date}</p>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 mt-3 max-w-prose">{selectedRule.body}</p>
            {selectedRule.example && (
              <div className="grid grid-cols-[40px_1fr] gap-y-1.5 text-[13px] mt-4">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Use</span>
                <span className="text-slate-900 dark:text-white"><Italicized text={selectedRule.example.good} /></span>
                <span className="text-red-500 font-medium">Not</span>
                <span className="text-slate-500 dark:text-slate-400"><Italicized text={selectedRule.example.bad} /></span>
              </div>
            )}
            <p className="text-xs text-slate-400 mt-5">Source: {selectedRule.source}</p>
          </div>
        </Panel>

        {/* Open questions */}
        <Panel>
          <PanelHeader title="Open questions" right={<span className="text-xs text-slate-400 tabular-nums">{RULEBOOK_OPEN_QUESTIONS.length}</span>} />
          <ul>
            {RULEBOOK_OPEN_QUESTIONS.map((q) => (
              <li key={q.id} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] px-5 py-3 flex justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13px] text-slate-900 dark:text-white">{q.text}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{q.assignedTo}</p>
                </div>
                <span className="flex-none text-xs text-slate-400">{q.date}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
