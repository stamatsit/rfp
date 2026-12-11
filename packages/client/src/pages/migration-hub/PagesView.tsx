import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { ChevronLeft, Lock, FileText, Download } from "lucide-react"
import { NURSING_PAGE, TEAM } from "./mockData"
import { CoeDegreeTemplate } from "./coe-template/CoeDegreeTemplate"
import { ScaledPage } from "./coe-template/ScaledPage"
import { useDemo, type DemoState } from "./demoStore"
import { PAGES, PREVIEWS, STATUS, TEMPLATES, type PageRecord, type PageStatus } from "./pages"
import { Panel, PanelHeader, ViewHeader, Status, Btn, Label, type TabId } from "./ui"
import { ProjectSummary } from "./ProjectHub"
import { COE_PROJECT } from "./mockData"

// Pattern: PandaDoc documents list with Stripe-style status filter chips; the record opens like an Attio
// record (back link, title, actions, tabs) with the rendered page beside a slim details column.

const EMPTY = new Map<string, string[]>()

export function nursingRecord(s: DemoState): PageRecord {
  const status: PageStatus =
    s.stage === "draft" ? "writing" : s.stage === "cm" ? "cm" : s.stage === "client" ? "client" : s.build === "waiting" ? "ready" : s.build
  const activity = [
    { who: TEAM.writer, what: "Drafted copy v3 in the editor", when: "Dec 8" },
    s.stage !== "draft" && { who: TEAM.writer, what: "Sent for CM review", when: "Today" },
    ["client", "approved"].includes(s.stage) && { who: "Content manager", what: "Approved as CM", when: "Today" },
    s.stage === "approved" && { who: "Coe reviewer", what: "Approved copy v4 with 1 comment", when: "Today" },
    s.build !== "waiting" && { who: "Katie E.", what: "Built the page in Modern Campus", when: "Today" },
    (s.build === "fix" || s.build === "passed") && { who: "QA", what: "Found 3 differences, sent fixes", when: "Today" },
    s.build === "passed" && { who: "Katie E.", what: "Fixed; QA passed", when: "Today" },
  ].filter(Boolean) as PageRecord["activity"]
  return {
    id: "nursing",
    title: "Nursing (BSN)",
    section: "Academic Programs",
    template: "degree-detail",
    oldUrl: "/academics/majors-areas-study/nursing",
    newUrl: NURSING_PAGE.newUrl,
    status,
    owner: TEAM.writer,
    updated: "Today",
    version: s.stage === "approved" ? "v4, locked" : "v3, draft",
    activity: activity.reverse(),
  }
}

const FILTERS: { id: "all" | "progress" | "client" | "build" | "done"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "progress", label: "Writing" },
  { id: "client", label: "With client" },
  { id: "build", label: "Build and QA" },
  { id: "done", label: "Done" },
]

export function PagesView({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const demo = useDemo()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all")
  const rows = useMemo(() => [nursingRecord(demo), ...PAGES], [demo])
  const openId = params.get("page")
  const open = rows.find((r) => r.id === openId)

  const openPage = (id: string | null) => {
    const next = new URLSearchParams({ tab: "pages" })
    if (id) next.set("page", id)
    setParams(next, { replace: false })
    window.scrollTo({ top: 0 })
  }

  if (open) return <PageRecordView page={open} demo={demo} onBack={() => openPage(null)} onNavigate={onNavigate} />

  const visible = rows.filter((r) => filter === "all" || STATUS[r.status].group === filter)
  const count = (id: (typeof FILTERS)[number]["id"]) => (id === "all" ? rows.length : rows.filter((r) => STATUS[r.status].group === id).length)

  return (
    <div>
      <ViewHeader
        title={COE_PROJECT.name}
        meta="Every page in the migration and where it is. Open one to see it built."
        actions={
          <Btn kind="secondary" onClick={() => setParams({ tab: "export" }, { replace: false })}>
            <Download size={14} /> Export
          </Btn>
        }
      />
      <ProjectSummary onNavigate={onNavigate} />

      <div className="flex gap-1.5 flex-wrap mb-4">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`text-[13px] px-3 py-1 rounded-full border transition ${
              filter === f.id
                ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white"
                : "border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
            }`}
          >
            {f.label} <span className="tabular-nums opacity-60 ml-0.5">{count(f.id)}</span>
          </button>
        ))}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead>
              <tr className="text-left text-xs text-slate-400 dark:text-slate-500 border-b border-black/[0.06] dark:border-white/[0.08]">
                <th className="font-normal px-5 py-2.5">Page</th>
                <th className="font-normal px-3 py-2.5">Template</th>
                <th className="font-normal px-3 py-2.5">Status</th>
                <th className="font-normal px-3 py-2.5">Owner</th>
                <th className="font-normal px-5 py-2.5 text-right">Updated</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => openPage(r.id)}
                  onKeyDown={(e) => e.key === "Enter" && openPage(r.id)}
                  tabIndex={0}
                  className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 focus:outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800/50"
                >
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{r.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{r.section} &middot; {r.newUrl}</p>
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-400">{TEMPLATES[r.template].name}</td>
                  <td className="px-3 py-3"><Status tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Status></td>
                  <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{r.owner}</td>
                  <td className="px-5 py-3 text-right text-slate-400 tabular-nums">{r.updated}</td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">No pages here right now.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-slate-400">
          Showing {rows.length} sample {rows.length === 1 ? "page" : "pages"}. The full Coe registry has 398.
        </p>
      </Panel>
    </div>
  )
}

function PageRecordView({ page, demo, onBack, onNavigate }: { page: PageRecord; demo: DemoState; onBack: () => void; onNavigate: (tab: TabId) => void }) {
  const [tab, setTab] = useState<"preview" | "activity">("preview")
  const isNursing = page.id === "nursing"
  const preview = isNursing ? () => <CoeDegreeTemplate content={demo.content} highlights={EMPTY} /> : PREVIEWS[page.id]
  const [scale, setScale] = useState(0.6)
  const nextAction: { label: string; tab: TabId } | null = isNursing
    ? page.status === "writing" || page.status === "cm"
      ? { label: "Open in editor", tab: "editor" }
      : page.status === "client"
        ? { label: "Open client review", tab: "client" }
        : page.status === "ready" || page.status === "fix"
          ? { label: "Open build", tab: "queue" }
          : page.status === "built"
            ? { label: "Open QA", tab: "qa" }
            : null
    : null

  return (
    <div>
      <button onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-900 dark:hover:text-white mb-3">
        <ChevronLeft size={15} /> Pages
      </button>
      <ViewHeader
        title={page.title}
        meta={
          <span className="inline-flex items-center gap-3 flex-wrap">
            <span>{page.section} &middot; {TEMPLATES[page.template].name}</span>
            <Status tone={STATUS[page.status].tone}>{STATUS[page.status].label}</Status>
          </span>
        }
        actions={nextAction && <Btn kind="primary" onClick={() => onNavigate(nextAction.tab)}>{nextAction.label}</Btn>}
      />

      <div className="flex gap-5 border-b border-black/[0.06] dark:border-white/[0.08] mb-5">
        {(["preview", "activity"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px pb-2.5 text-[13px] border-b-2 transition ${
              tab === t ? "border-slate-900 dark:border-white text-slate-900 dark:text-white font-medium" : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {t === "preview" ? "Page" : `Activity ${page.activity.length}`}
          </button>
        ))}
      </div>

      <div className="grid xl:grid-cols-[1fr_280px] gap-6 items-start">
        {tab === "preview" ? (
          <div className="min-w-0 bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl overflow-hidden">
            <div className="flex items-center gap-3 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/60">
              <div className="flex gap-1.5" aria-hidden>
                <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>
              <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-md px-2 py-1">
                <Lock size={10} className="shrink-0" />
                <span className="truncate">{page.status === "signed-off" ? "coe.edu" : "staging"}{page.newUrl}</span>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">{Math.round(scale * 100)}%</span>
            </div>
            {preview ? (
              <div className="overflow-y-auto overflow-x-hidden h-[calc(100vh-260px)] min-h-[520px] bg-white">
                <ScaledPage onScale={setScale}>{preview()}</ScaledPage>
              </div>
            ) : (
              <div className="h-[420px] flex flex-col items-center justify-center gap-2 text-sm text-slate-400">
                <FileText size={22} />
                No preview for this page yet.
              </div>
            )}
          </div>
        ) : (
          <Panel>
            <ol>
              {page.activity.map((a, i) => (
                <li key={i} className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06] px-5 py-3 flex justify-between gap-4 text-[13px]">
                  <span>
                    <span className="font-medium text-slate-900 dark:text-white">{a.who}</span>{" "}
                    <span className="text-slate-600 dark:text-slate-400">{a.what.charAt(0).toLowerCase() + a.what.slice(1)}</span>
                  </span>
                  <span className="text-xs text-slate-400 whitespace-nowrap">{a.when}</span>
                </li>
              ))}
            </ol>
          </Panel>
        )}

        <Panel>
          <PanelHeader title="Details" />
          <dl className="px-5 py-4 flex flex-col gap-3.5 text-[13px]">
            {[
              ["Owner", page.owner],
              ["Copy", page.version ?? "Approved, locked"],
              ["Template", TEMPLATES[page.template].name],
              ["New URL", page.newUrl],
              ["Old URL", page.oldUrl],
              ["Redirect", `${page.oldUrl} → ${page.newUrl}`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt><Label>{k}</Label></dt>
                <dd className="text-slate-800 dark:text-slate-200 mt-0.5 break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  )
}

