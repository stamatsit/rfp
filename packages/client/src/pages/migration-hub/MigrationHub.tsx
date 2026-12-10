import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import {
  Map,
  LayoutDashboard,
  FileEdit,
  MessageSquare,
  Users,
  Hammer,
  BookOpen,
  ClipboardCheck,
  Rocket,
} from "lucide-react"
import { AppHeader } from "@/components/AppHeader"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { COE_PROJECT } from "./mockData"
import { ProcessMap } from "./ProcessMap"
import { ProjectHub } from "./ProjectHub"
import { CopyEditor } from "./CopyEditor"
import { CopilotView } from "./CopilotView"
import { ClientReview } from "./ClientReview"
import { BuildQueue } from "./BuildQueue"
import { RulebookHelp } from "./RulebookHelp"
import { QAReport } from "./QAReport"
import { LaunchCenter } from "./LaunchCenter"

const TABS = [
  { id: "process", label: "Process", icon: Map },
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "editor", label: "Copy editor", icon: FileEdit },
  { id: "copilot", label: "Copilot", icon: MessageSquare },
  { id: "client", label: "Client review", icon: Users },
  { id: "queue", label: "Build queue", icon: Hammer },
  { id: "rulebook", label: "Rulebook", icon: BookOpen },
  { id: "qa", label: "QA", icon: ClipboardCheck },
  { id: "launch", label: "Launch", icon: Rocket },
] as const

type TabId = (typeof TABS)[number]["id"]

/** Load Coe brand fonts for the preview panes (Montserrat, EB Garamond, Figtree). */
function useCoePreviewFonts() {
  useEffect(() => {
    const id = "coe-preview-fonts"
    if (document.getElementById(id)) return
    const link = document.createElement("link")
    link.id = id
    link.rel = "stylesheet"
    link.href =
      "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;1,400;1,600&family=EB+Garamond:ital,wght@1,400;1,500&family=Figtree:wght@500&display=swap"
    document.head.appendChild(link)
  }, [])
}

export function MigrationHub() {
  useDocumentTitle("Migration Hub")
  useCoePreviewFonts()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = (searchParams.get("tab") as TabId) || "process"

  const setTab = (id: TabId) => {
    setSearchParams({ tab: id }, { replace: true })
  }

  // Toast state for copy-to-clipboard feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  useEffect(() => {
    if (!toastMsg) return
    const t = setTimeout(() => setToastMsg(null), 2000)
    return () => clearTimeout(t)
  }, [toastMsg])

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setToastMsg(`${label} copied`)
    })
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-white to-slate-50/80 dark:from-slate-950 dark:to-slate-900">
      <AppHeader
        breadcrumbs={[
          { label: "Library", href: "/" },
          { label: "Migration Hub" },
        ]}
      />

      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6">
        {/* Page header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-indigo-600 dark:text-indigo-400">
                Migration Hub
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold">
                Sample data
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
              {COE_PROJECT.name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {COE_PROJECT.cms} &middot; Go-live {COE_PROJECT.goLiveLabel} ({COE_PROJECT.daysToLaunch} days)
            </p>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex items-center gap-1 border-b border-black/[0.06] dark:border-white/[0.08] mb-6 mt-4 overflow-x-auto">
          {TABS.map((t) => {
            const Icon = t.icon
            const isActive = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-all duration-200 whitespace-nowrap ${
                  isActive
                    ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                <Icon size={13} strokeWidth={isActive ? 2.5 : 2} />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Tab content */}
        <div className="animate-fade-in">
          {tab === "process" && <ProcessMap onNavigate={setTab} />}
          {tab === "overview" && <ProjectHub onNavigate={setTab} />}
          {tab === "editor" && <CopyEditor copyToClipboard={copyToClipboard} />}
          {tab === "copilot" && <CopilotView onNavigate={setTab} copyToClipboard={copyToClipboard} notify={setToastMsg} />}
          {tab === "client" && <ClientReview />}
          {tab === "queue" && <BuildQueue copyToClipboard={copyToClipboard} onNavigate={setTab} />}
          {tab === "rulebook" && <RulebookHelp />}
          {tab === "qa" && <QAReport onNavigate={setTab} />}
          {tab === "launch" && <LaunchCenter />}
        </div>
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
