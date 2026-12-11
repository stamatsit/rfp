import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { FileEdit, Users, Hammer, ClipboardCheck, Rocket, Files, LayoutTemplate, HelpCircle, X, ChevronDown } from "lucide-react"
import { AppHeader } from "@/components/AppHeader"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { COE_PROJECT, CLIENT_REVIEW } from "./mockData"
import { ProcessMap } from "./ProcessMap"
import { CopyEditor } from "./CopyEditor"
import { ClientReview } from "./ClientReview"
import { BuildQueue } from "./BuildQueue"
import { RulebookHelp } from "./RulebookHelp"
import { QAReport } from "./QAReport"
import { LaunchCenter } from "./LaunchCenter"
import { PagesView } from "./PagesView"
import { TemplateStudio } from "./TemplateStudio"
import { ExportCenter } from "./ExportCenter"
import type { TabId } from "./ui"
import { DemoGuide } from "./DemoGuide"
import { useDemo } from "./demoStore"
import { ROLES, useRole, setRole, roleInfo } from "./roles"

type NavItem = { id: TabId; label: string; icon: typeof Files; step?: number }

// One line through the work: Pages is home, then the six steps in order.
// Export, the rulebook and How it works are not destinations: Export is a button where it is needed,
// and the other two live in the Help drawer. Pattern: Zapier numbered step rail, Slack help side panel.
const HOME: NavItem = { id: "pages", label: "Pages", icon: Files }
const STEPS: NavItem[] = [
  { id: "templates", label: "Plan", icon: LayoutTemplate, step: 1 },
  { id: "editor", label: "Write", icon: FileEdit, step: 2 },
  { id: "client", label: "Review", icon: Users, step: 3 },
  { id: "queue", label: "Build", icon: Hammer, step: 4 },
  { id: "qa", label: "QA", icon: ClipboardCheck, step: 5 },
  { id: "launch", label: "Launch", icon: Rocket, step: 6 },
]
const ROUTABLE: TabId[] = ["pages", "export", ...STEPS.map((s) => s.id)]
const HELP_TABS = new Set<TabId>(["rulebook", "process"])

/** Load Coe brand fonts for the preview panes (Montserrat, EB Garamond, Figtree). */
function useCoePreviewFonts() {
  useEffect(() => {
    const id = "coe-preview-fonts"
    if (document.getElementById(id)) return
    const link = document.createElement("link")
    link.id = id
    link.rel = "stylesheet"
    link.href =
      "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,500;0,600;1,400;1,600&family=EB+Garamond:ital,wght@1,400;1,500&family=Figtree:wght@400;500&display=swap"
    document.head.appendChild(link)
  }, [])
}

export function MigrationHub() {
  const demo = useDemo()
  // Live counts in the sidebar follow the demo page.
  const liveCount: Partial<Record<TabId, number>> = {
    queue: 3 + (demo.stage === "approved" && demo.build === "waiting" ? 1 : 0) + (demo.build === "fix" ? 1 : 0),
    qa: demo.build === "built" ? 3 : 0,
    client: CLIENT_REVIEW.pagesWaiting - (demo.stage === "client" ? 0 : 1),
  }
  useDocumentTitle("Migration Hub")
  useCoePreviewFonts()
  const [searchParams, setSearchParams] = useSearchParams()
  const role = useRole()
  const allowed = roleInfo(role).tabs
  const requested = searchParams.get("tab") as TabId | null
  // Old links keep working: overview is now the top of Pages, rulebook and process open Help.
  const mapped: TabId | null = requested === "overview" ? "pages" : requested
  const wanted: TabId = mapped && ROUTABLE.includes(mapped) ? mapped : (allowed[0] ?? "pages")
  const tab: TabId = wanted === "export" || allowed.includes(wanted) ? wanted : (allowed[0] ?? "pages")
  const [help, setHelp] = useState<null | "rulebook" | "process">(
    requested === "rulebook" || requested === "process" ? requested : null,
  )

  const setTab = (id: TabId) => {
    if (HELP_TABS.has(id)) {
      setHelp(id as "rulebook" | "process")
      return
    }
    setSearchParams({ tab: id === "overview" ? "pages" : id }, { replace: true })
    window.scrollTo({ top: 0 })
  }

  const changeRole = (r: typeof role) => {
    setRole(r)
    const tabs = roleInfo(r).tabs
    if (!tabs.includes(tab)) setSearchParams({ tab: tabs[0] ?? "pages" }, { replace: true })
  }

  const items = [HOME, ...STEPS].filter((i) => allowed.includes(i.id))

  // Toast state for copy-to-clipboard feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  useEffect(() => {
    if (!toastMsg) return
    const t = setTimeout(() => setToastMsg(null), 3200)
    return () => clearTimeout(t)
  }, [toastMsg])

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setToastMsg(`${label} copied`)
    })
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/60 dark:bg-slate-950">
      <AppHeader
        breadcrumbs={[
          { label: "Library", href: "/" },
          { label: "Migration Hub" },
        ]}
      />

      <div className="flex-1 flex w-full max-w-[1440px] mx-auto">
        {/* Sidebar: project, then the workflow in order, then reference */}
        <aside className="hidden md:flex w-56 shrink-0 flex-col gap-5 px-3 py-6 border-r border-black/[0.06] dark:border-white/[0.08] sticky top-[57px] self-start h-[calc(100vh-57px)] overflow-y-auto">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{COE_PROJECT.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{COE_PROJECT.cms}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              Go-live {COE_PROJECT.goLiveLabel} &middot; <span className="text-slate-900 dark:text-white font-medium">{COE_PROJECT.daysToLaunch} days</span>
            </p>
          </div>
          <RoleSwitch role={role} onChange={changeRole} />
          <nav className="flex flex-col gap-0.5" aria-label="Migration steps">
            {items.map((t) => {
              const Icon = t.icon
              const active = tab === t.id
              const count = liveCount[t.id]
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[13px] transition ${
                    active
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                  } ${t.id === "pages" && items.length > 1 ? "mb-2" : ""}`}
                >
                  {t.step ? (
                    <span
                      className={`size-[18px] rounded-full grid place-items-center text-[10px] tabular-nums shrink-0 ${
                        active ? "bg-indigo-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {t.step}
                    </span>
                  ) : (
                    <Icon size={15} strokeWidth={active ? 2.25 : 1.75} className={active ? "text-indigo-600 dark:text-indigo-400" : ""} />
                  )}
                  <span className="flex-1 text-left">{t.label}</span>
                  {count ? <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{count}</span> : null}
                </button>
              )
            })}
          </nav>
          <button
            onClick={() => setHelp("process")}
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[13px] text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
          >
            <HelpCircle size={15} strokeWidth={1.75} />
            <span className="flex-1 text-left">Help and rules</span>
          </button>
          <DemoGuide tab={tab} onNavigate={setTab} notify={setToastMsg} />
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6">
          {/* Small screens: role, then the same steps as a scrolling row */}
          <div className="md:hidden mb-5 flex flex-col gap-2">
            <RoleSwitch role={role} onChange={changeRole} />
            <div className="flex gap-1 overflow-x-auto -mx-1">
              {items.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap ${tab === t.id ? "bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
                >
                  {t.step ? `${t.step}. ` : ""}
                  {t.label}
                </button>
              ))}
              <button onClick={() => setHelp("process")} className="px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap text-slate-500">
                Help
              </button>
            </div>
          </div>
          <div key={tab} className="animate-fade-in">
            {tab === "pages" && <PagesView onNavigate={setTab} />}
            {tab === "export" && <ExportCenter notify={setToastMsg} copyToClipboard={copyToClipboard} />}
            {tab === "templates" && <TemplateStudio onNavigate={setTab} notify={setToastMsg} />}
            {tab === "editor" && <CopyEditor copyToClipboard={copyToClipboard} notify={setToastMsg} onNavigate={setTab} />}
            {tab === "client" && <ClientReview notify={setToastMsg} onNavigate={setTab} />}
            {tab === "queue" && <BuildQueue copyToClipboard={copyToClipboard} onNavigate={setTab} notify={setToastMsg} />}
            {tab === "qa" && <QAReport onNavigate={setTab} notify={setToastMsg} />}
            {tab === "launch" && <LaunchCenter />}
          </div>
        </main>
      </div>

      {help && <HelpDrawer view={help} onView={setHelp} onClose={() => {
            setHelp(null)
            if (requested && HELP_TABS.has(requested)) setSearchParams({ tab }, { replace: true })
          }} onNavigate={setTab} />}

      {/* Copy toast */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[300] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium shadow-lg animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
          {toastMsg}
        </div>
      )}
    </div>
  )
}

function RoleSwitch({ role, onChange }: { role: ReturnType<typeof useRole>; onChange: (r: ReturnType<typeof useRole>) => void }) {
  const info = roleInfo(role)
  return (
    <label className="relative block px-2 md:px-0">
      <span className="sr-only">Viewing as</span>
      <span className="pointer-events-none absolute left-4 md:left-2.5 top-1.5 text-[10px] text-slate-400 dark:text-slate-500">Viewing as</span>
      <select
        value={role}
        onChange={(e) => onChange(e.target.value as typeof role)}
        title={info.who}
        className="w-full appearance-none rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-slate-900 pl-2.5 pr-7 pt-[18px] pb-1.5 text-[13px] font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        {ROLES.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-4 md:right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
    </label>
  )
}

/** Help opens beside the work instead of replacing it. Pattern: Slack help side panel. */
function HelpDrawer({
  view,
  onView,
  onClose,
  onNavigate,
}: {
  view: "rulebook" | "process"
  onView: (v: "rulebook" | "process") => void
  onClose: () => void
  onNavigate: (t: TabId) => void
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[200]">
      <button aria-label="Close help" onClick={onClose} className="absolute inset-0 bg-slate-900/20 dark:bg-black/40" />
      <aside
        role="dialog"
        aria-label="Help and rules"
        className="absolute right-0 top-0 h-full w-full sm:w-[640px] bg-white dark:bg-slate-950 border-l border-black/[0.06] dark:border-white/[0.08] shadow-xl flex flex-col animate-in slide-in-from-right-4 duration-200"
      >
        <div className="flex items-center gap-2 px-5 h-14 border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
          <div className="flex gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                ["process", "How it works"],
                ["rulebook", "Rulebook"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => onView(id)}
                aria-pressed={view === id}
                className={`px-3 py-1 rounded-md text-[13px] ${view === id ? "bg-white dark:bg-slate-900 shadow-sm font-medium text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button onClick={onClose} aria-label="Close" className="ml-auto p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {view === "process" ? (
            <ProcessMap
              onNavigate={(t) => {
                onClose()
                onNavigate(t)
              }}
            />
          ) : (
            <RulebookHelp />
          )}
        </div>
      </aside>
    </div>
  )
}
