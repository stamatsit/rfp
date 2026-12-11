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

type Rule = (typeof RULEBOOK_RULES)[number]
type Thread = { q: string; a: string; ruleId?: string; source?: string; open?: boolean }

const STOP = new Set("a an the and or of to in on for is are do does i we what which how can use with my our it this that be at by from".split(" "))
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9& ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w))

/** Local answer: the rule that shares the most words with the question. No AI call in the prototype. */
function answer(q: string, rules: Rule[]): Rule | null {
  const qs = new Set(words(q).map((w) => w.replace(/s$/, "")))
  let best: Rule | null = null
  let score = 0
  for (const r of rules) {
    const rw = new Set(words(`${r.title} ${r.title} ${r.body}`).map((w) => w.replace(/s$/, "")))
    const n = [...qs].filter((w) => rw.has(w)).length
    if (n > score) [best, score] = [r, n]
  }
  return score >= 2 ? best : null
}

const SEED: Thread[] = [
  {
    q: "The photo gallery uses Image Slide Showcase but there is no H2 option. What do I use for the section heading?",
    a: "Add a WYSIWYG block above it with a Title (max 32 characters). This matches the Homepage and What is Coe Like? pages.",
    source: "Image Slide Showcase v1 · used on 3 pages",
  },
  {
    q: 'Two pages are both called "Student Organizations" under different parents. What should I name them?',
    a: "No rule covers this yet. I sent it to Crystal W. as an open question; the answer becomes a rule.",
    open: true,
  },
]

export function RulebookHelp() {
  const [rules, setRules] = useState<Rule[]>(RULEBOOK_RULES)
  const [questions, setQuestions] = useState(RULEBOOK_OPEN_QUESTIONS)
  const [thread, setThread] = useState<Thread[]>(SEED)
  const [selectedRule, setSelectedRule] = useState<Rule>(RULEBOOK_RULES[0]!)
  const [questionInput, setQuestionInput] = useState("")
  const [logging, setLogging] = useState(false)
  const [draft, setDraft] = useState({ title: "", body: "" })

  const ask = () => {
    const q = questionInput.trim()
    if (!q) return
    const r = answer(q, rules)
    if (r) {
      setThread((t) => [{ q, a: r.body, ruleId: r.id, source: `${r.title} ${r.version}` }, ...t])
    } else {
      setThread((t) => [{ q, a: "No rule covers this yet. I sent it to Crystal W. as an open question; the answer becomes a rule.", open: true }, ...t])
      setQuestions((qs) => [{ id: `oq-${Date.now()}`, text: q, assignedTo: "Crystal W.", date: "Today" }, ...qs])
    }
    setQuestionInput("")
  }

  const logDecision = () => {
    if (!draft.title.trim() || !draft.body.trim()) return
    const r = { id: `rule-${Date.now()}`, title: draft.title.trim(), version: "v1", date: "Today", body: draft.body.trim(), source: "Logged by the Migration Manager" } as Rule
    setRules((rs) => [r, ...rs])
    setSelectedRule(r)
    setDraft({ title: "", body: "" })
    setLogging(false)
  }

  const field = "w-full text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-black/[0.1] dark:border-white/[0.12] rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"

  return (
    <div>
      <ViewHeader
        title="Rulebook"
        meta={`${rules.length} rules · ${questions.length} open questions`}
        actions={<Btn onClick={() => setLogging((v) => !v)} aria-expanded={logging}>Log a decision</Btn>}
      />

      <div className="flex flex-col gap-6 max-w-5xl">
        {logging && (
          <Panel className="px-5 py-4 flex flex-col gap-2.5">
            <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Rule title, e.g. Phone number format" className={field} />
            <textarea rows={3} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="The decision, in one or two sentences builders can follow" className={`${field} resize-y`} />
            <div className="flex gap-2 justify-end">
              <Btn kind="ghost" onClick={() => setLogging(false)}>Cancel</Btn>
              <Btn kind="primary" onClick={logDecision} disabled={!draft.title.trim() || !draft.body.trim()}>Add rule</Btn>
            </div>
          </Panel>
        )}

        {/* Ask */}
        <Panel>
          <form
            className="px-5 pt-5 pb-4"
            onSubmit={(e) => {
              e.preventDefault()
              ask()
            }}
          >
            <div className="flex gap-2">
              <input
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask how to build something"
                aria-label="Ask the rulebook"
                className={`flex-1 min-w-0 ${field}`}
              />
              <Btn kind="primary" className="px-4" type="submit" disabled={!questionInput.trim()}>Ask</Btn>
            </div>
            <div className="flex gap-2 flex-wrap mt-2.5">
              {EXAMPLES.map((e) => (
                <button type="button" key={e} onClick={() => setQuestionInput(e)} className="text-xs px-2.5 py-1 rounded-full border border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                  {e}
                </button>
              ))}
            </div>
          </form>

          <div className="border-t border-black/[0.06] dark:border-white/[0.08] px-5 py-5 flex flex-col gap-5 text-[13px] leading-relaxed">
            <p className="text-xs text-slate-400">Recent</p>
            {thread.map((t, i) => (
              <div key={i} className="flex flex-col gap-2">
                <p className="font-medium text-slate-900 dark:text-white">{t.q}</p>
                <div className="flex gap-2.5">
                  <Bot />
                  <div className="min-w-0">
                    <p className="text-slate-700 dark:text-slate-300">{t.a}</p>
                    {t.open ? (
                      <Status tone="amber" className="mt-1.5 !text-xs">Open question, Crystal W.</Status>
                    ) : (
                      <p className="text-xs text-slate-400 mt-1.5">
                        Source: {t.source}
                        {t.ruleId && (
                          <>
                            {" "}&middot;{" "}
                            <button type="button" onClick={() => { const r = rules.find((x) => x.id === t.ruleId); if (r) setSelectedRule(r) }} className="text-indigo-600 dark:text-indigo-400 hover:underline">
                              Open rule
                            </button>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Rules: list and detail */}
        <Panel className="grid md:grid-cols-[240px_1fr] overflow-hidden">
          <div className="border-b md:border-b-0 md:border-r border-black/[0.06] dark:border-white/[0.08] py-2">
            <Label className="px-5 py-2">Rules</Label>
            {rules.map((r) => (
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
          <PanelHeader title="Open questions" right={<span className="text-xs text-slate-400 tabular-nums">{questions.length}</span>} />
          <ul>
            {questions.map((q) => (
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
