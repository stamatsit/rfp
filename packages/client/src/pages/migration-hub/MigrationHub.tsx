import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import {
  Map,
  LayoutDashboard,
  FileEdit,
  Users,
  Hammer,
  BookOpen,
  ClipboardCheck,
  Rocket,
  Files,
  LayoutTemplate,
  Download,
} from "lucide-react"
import { AppHeader } from "@/components/AppHeader"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { COE_PROJECT, CLIENT_REVIEW } from "./mockData"
import { ProcessMap } from "./ProcessMap"
import { ProjectHub } from "./ProjectHub"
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

type NavItem = { id: TabId; label: string; icon: typeof Map; count?: number }

const NAV: { group?: string; items: NavItem[] }[] = [
  {
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "pages", label: "Pages", icon: Files },
      { id: "export", label: "Export", icon: Download },
    ],
  },
  {
    group: "Workflow",
    items: [
      { id: "templates", label: "Plan templates", icon: LayoutTemplate },
      { id: "editor", label: "Write", icon: FileEdit },
      { id: "client", label: "Client review", icon: Users },
      { id: "queue", label: "Build", icon: Hammer },
      { id: "qa", label: "QA", icon: ClipboardCheck },
      { id: "launch", label: "Launch", icon: Rocket },
    ],
  },
  {
    group: "Reference",
    items: [
      { id: "rulebook", label: "Rulebook", icon: BookOpen, count: 4 },
      { id: "process", label: "How it works", icon: Map },
    ],
  },
]
const ALL_IDS = NAV.flatMap((g) => g.items.map((i) => i.id))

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
  const requested = searchParams.get("tab")
  const tab: TabId = ALL_IDS.includes(requested as TabId) ? (requested as TabId) : "overview"

  const setTab = (id: TabId) => {
    setSearchParams({ tab: id }, { replace: true })
    window.scrollTo({ top: 0 })
  }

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
          <nav className="flex flex-col gap-4">
            {NAV.map((g, gi) => (
              <div key={gi} className="flex flex-col gap-0.5">
                {g.group && <p className="px-2 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">{g.group}</p>}
                {g.items.map((t) => {
                  const Icon = t.icon
                  const active = tab === t.id
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[13px] transition ${
                        active
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <Icon size={15} strokeWidth={active ? 2.25 : 1.75} className={active ? "text-indigo-600 dark:text-indigo-400" : ""} />
                      <span className="flex-1 text-left">{t.label}</span>
                      {(liveCount[t.id] ?? t.count) ? <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{liveCount[t.id] ?? t.count}</span> : null}
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
          <DemoGuide tab={tab} onNavigate={setTab} notify={setToastMsg} />
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6">
          {/* Small screens: the same nav as a scrolling row */}
          <div className="md:hidden flex gap-1 overflow-x-auto mb-5 -mx-1">
            {NAV.flatMap((g) => g.items).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap ${tab === t.id ? "bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div key={tab} className="animate-fade-in">
            {tab === "process" && <ProcessMap onNavigate={setTab} />}
            {tab === "overview" && <ProjectHub onNavigate={setTab} />}
            {tab === "pages" && <PagesView onNavigate={setTab} />}
            {tab === "export" && <ExportCenter notify={setToastMsg} copyToClipboard={copyToClipboard} />}
            {tab === "templates" && <TemplateStudio onNavigate={setTab} notify={setToastMsg} />}
            {tab === "editor" && <CopyEditor copyToClipboard={copyToClipboard} notify={setToastMsg} onNavigate={setTab} />}
            {tab === "client" && <ClientReview notify={setToastMsg} onNavigate={setTab} />}
            {tab === "queue" && <BuildQueue copyToClipboard={copyToClipboard} onNavigate={setTab} notify={setToastMsg} />}
            {tab === "rulebook" && <RulebookHelp />}
            {tab === "qa" && <QAReport onNavigate={setTab} notify={setToastMsg} />}
            {tab === "launch" && <LaunchCenter />}
          </div>
        </main>
      </div>

      {/* Copy toast */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[300] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium shadow-lg animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
          {toastMsg}
        </div>
      )}
    </div>
  )
}
