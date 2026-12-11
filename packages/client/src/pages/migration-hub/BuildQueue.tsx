import facultyMentoring from "./assets/faculty-mentoring.jpg"
import studentsBellArch from "./assets/students-bell-arch.jpg"
import { BUILD_QUEUE, RULEBOOK_RULES, NURSING_ACCORDION_HTML, QA_FIELDS } from "./mockData"
import { useSearchParams } from "react-router-dom"
import { useDemo, setDemo } from "./demoStore"
import { Panel, ViewHeader, Status, Btn, Label, type TabId } from "./ui"

// Pattern: HubSpot deals board (stage columns with counts) with a folk-style side record for the selected card.

function Column({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 bg-slate-100/70 dark:bg-slate-800/40 rounded-xl p-2 min-h-[220px]">
      <div className="flex justify-between px-1.5 pt-1 pb-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
        <span>{title}</span>
        <span className="tabular-nums text-slate-400">{count}</span>
      </div>
      {children}
    </div>
  )
}

function Card({ children, active, className = "" }: { children: React.ReactNode; active?: boolean; className?: string }) {
  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-lg px-3 py-2.5 border ${
        active ? "border-indigo-500 ring-2 ring-indigo-500/15" : "border-black/[0.06] dark:border-white/[0.08]"
      } ${className}`}
    >
      {children}
    </div>
  )
}

const em = (t: string) => t.replace(/\*([^*]+)\*/g, "<em>$1</em>")
const FIXES = QA_FIELDS.filter((f) => f.result !== "match")

export function BuildQueue({
  copyToClipboard,
  onNavigate,
  notify,
}: {
  copyToClipboard: (text: string, label: string) => void
  onNavigate: (tab: TabId) => void
  notify: (m: string) => void
}) {
  const { content, stage, build } = useDemo()
  const [, setParams] = useSearchParams()
  const q = BUILD_QUEUE
  const approved = stage === "approved"
  const others = q.columns.readyToBuild.filter((p) => p.title !== "Nursing (BSN)")

  const nursingCard = (extra: React.ReactNode) => (
    <Card active>
      <p className="text-[13px] font-medium text-slate-900 dark:text-white">Nursing (BSN)</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Degree Detail</p>
      {extra}
    </Card>
  )

  const markBuilt = () => {
    setDemo({ build: "built" })
    notify("Marked built. QA is crawling the dev page")
  }
  const fixesDone = () => {
    setDemo({ build: "passed" })
    notify("Fixes done. QA re-ran: all checks pass")
  }

  const fixCount = q.columns.fixRequested.length + (build === "fix" ? 1 : 0)
  const inBuildCount = q.columns.inBuild.length + (build === "built" ? 1 : 0)
  const passedCount = q.columns.passedToday.length + (build === "passed" ? 1 : 0)
  const readyCount = others.length + (build === "waiting" ? 1 : 0)

  return (
    <div>
      <ViewHeader title="Build" meta={`${q.builder} · ${q.pagesToday} pages today · ${q.priority}`} />

      <div className="grid xl:grid-cols-[1fr_380px] gap-6 items-start">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Column title="Ready" count={readyCount}>
            {build === "waiting" &&
              nursingCard(
                approved ? (
                  <Status tone="red" className="mt-1.5 !text-xs">Due today</Status>
                ) : (
                  <Status tone="gray" className="mt-1.5 !text-xs">Waiting on approval</Status>
                ),
              )}
            {others.map((p) => (
              <Card key={p.title}>
                <p className="text-[13px] font-medium text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.template}</p>
              </Card>
            ))}
          </Column>

          <Column title="In build or QA" count={inBuildCount}>
            {build === "built" && nursingCard(<Status tone="blue" className="mt-1.5 !text-xs">Built, in QA</Status>)}
            {q.columns.inBuild.map((p) => (
              <Card key={p.title}>
                <p className="text-[13px] font-medium text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.detail}</p>
                <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800 mt-2">
                  <div className="h-1 rounded-full bg-indigo-500" style={{ width: `${p.progress}%` }} />
                </div>
              </Card>
            ))}
          </Column>

          <Column title="Fix requested" count={fixCount}>
            {build === "fix" && nursingCard(<Status tone="red" className="mt-1.5 !text-xs">{FIXES.length} fixes from QA</Status>)}
            {q.columns.fixRequested.map((p) => (
              <Card key={p.title}>
                <p className="text-[13px] font-medium text-slate-900 dark:text-white">{p.title}</p>
                <p className="mt-1 flex gap-1.5 text-xs text-slate-600 dark:text-slate-400"><span className="mt-[5px] size-1.5 rounded-full bg-red-500 shrink-0" />{p.detail}</p>
              </Card>
            ))}
          </Column>

          <Column title="Passed today" count={passedCount}>
            {build === "passed" && nursingCard(<Status tone="green" className="mt-1.5 !text-xs">QA passed</Status>)}
            {q.columns.passedToday.map((t) => (
              <Card key={t}>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">{t}</p>
              </Card>
            ))}
          </Column>
        </div>

        {/* Selected card: the build packet */}
        <Panel className="overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex justify-between items-start gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Nursing (BSN)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                /what-can-i-study/nursing &middot; {approved ? "copy v4, locked" : "copy not approved yet"}
              </p>
            </div>
            {!approved ? (
              <Btn kind="primary" disabled title="The client has not approved the copy yet">Mark built</Btn>
            ) : build === "waiting" ? (
              <Btn kind="primary" onClick={markBuilt}>Mark built</Btn>
            ) : build === "built" ? (
              <Btn kind="primary" onClick={() => onNavigate("qa")}>Open QA</Btn>
            ) : build === "fix" ? (
              <Btn kind="primary" onClick={fixesDone}>Fixes done</Btn>
            ) : (
              <Status tone="green">QA passed</Status>
            )}
          </div>

          {!approved && (
            <p className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 border-b border-black/[0.06] dark:border-white/[0.08]">
              Build opens when the client approves the copy. Until then the fields below are the current draft.
            </p>
          )}

          {build === "fix" && (
            <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
              <Label className="mb-2">Fixes from QA</Label>
              <ul className="flex flex-col gap-2">
                {FIXES.map((f) => (
                  <li key={f.field} className="text-[13px] flex gap-2">
                    <span className="mt-[7px] size-1.5 rounded-full bg-red-500 shrink-0" />
                    <span><span className="font-medium text-slate-900 dark:text-white">{f.field}:</span> <span className="text-slate-600 dark:text-slate-400">{f.detail}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="px-5 py-4 flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label>Fields</Label>
                <button onClick={() => setParams({ tab: "export", page: "nursing" }, { replace: true })} className="text-[12px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Every field, every format
                </button>
              </div>
              <BuildField label="Banner H1" value={content.banner.h1.replace(/\*/g, "")} copyValue={em(content.banner.h1)} onCopy={copyToClipboard} isHtml />
              <BuildField label="Intro H2" value={content.intro.h2.replace(/\*/g, "")} copyValue={em(content.intro.h2)} onCopy={copyToClipboard} isHtml />
              <BuildField label="Intro body" value={content.intro.body} onCopy={copyToClipboard} />
              <BuildField label="Accordion block" value={`Heading, description, ${content.learn.items.length} items`} copyValue={NURSING_ACCORDION_HTML} onCopy={copyToClipboard} isHtml />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Images &middot; 2 of 3</Label>
              <div className="grid grid-cols-3 gap-2">
                <img src={facultyMentoring} alt="Faculty member reviewing work with a student" className="aspect-[4/3] w-full rounded-md object-cover" />
                <img src={studentsBellArch} alt="Students cheering at the bell arch" className="aspect-[4/3] w-full rounded-md object-cover object-[center_62%]" />
                <div className="aspect-[4/3] rounded-md border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-[11px] text-slate-400 text-center px-1">
                  Waiting on client
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <Label className="mb-1">Rules for this page</Label>
              {RULEBOOK_RULES.slice(0, 2).map((r) => (
                <button key={r.id} onClick={() => onNavigate("rulebook")} className="text-left text-[13px] py-1.5 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400">
                  {r.title}
                </button>
              ))}
              <button onClick={() => onNavigate("rulebook")} className="text-left text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-1 hover:underline">
                Ask a question
              </button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}

function BuildField({ label, value, copyValue, onCopy, isHtml }: { label: string; value: string; copyValue?: string; onCopy: (text: string, label: string) => void; isHtml?: boolean }) {
  return (
    <div className="border border-black/[0.06] dark:border-white/[0.08] rounded-lg px-3 py-2 flex justify-between gap-2 items-center">
      <div className="min-w-0">
        <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
        <p className="text-[13px] text-slate-900 dark:text-white truncate">{value}</p>
      </div>
      <button
        onClick={() => onCopy(copyValue ?? value, label)}
        className="flex-none text-xs font-medium px-2 py-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        {isHtml ? "Copy HTML" : "Copy"}
      </button>
    </div>
  )
}
