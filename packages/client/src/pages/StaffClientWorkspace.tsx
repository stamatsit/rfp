/**
 * Stamats working inside one client's portal workspace, from the main app.
 * Reached only from Settings > Client Portal > a client > "Open workspace"
 * (no nav entry). Same library and presets the client sees, same toolkit,
 * with saves attributed to Stamats. Server routes: /api/portal/admin/clients/:id/*.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ImageDown, Image as ImagesIcon } from "lucide-react"
import { AppHeader } from "@/components/AppHeader"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { addCsrfHeader } from "@/lib/csrfToken"
import { ToolkitApiProvider, queueToolkitFiles, type ToolkitApi, type ToolkitHandoff } from "@/lib/toolkitApi"
import { createLibraryClient, type ClientPresets } from "@/lib/portalLibrary"
import { ImageConverter } from "@/pages/ImageConverter"
import { LibraryView } from "@/pages/portal/LibraryView"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function staffFetcher(clientId: string) {
  return async (path: string, init: RequestInit = {}) => {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) }
    const mutating = init.method && init.method !== "GET"
    const finalHeaders = mutating ? ((await addCsrfHeader(headers)) as Record<string, string>) : headers
    return fetch(`/api/portal/admin/clients/${clientId}${path}`, { credentials: "include", ...init, headers: finalHeaders })
  }
}

export function StaffClientWorkspace({ tab }: { tab: "photos" | "toolkit" }) {
  const { clientId = "" } = useParams()
  const navigate = useNavigate()
  const valid = UUID.test(clientId)
  const [clientName, setClientName] = useState<string | null>(null)
  const [clientPresets, setClientPresets] = useState<ClientPresets | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useDocumentTitle(clientName ? `${clientName} workspace` : "Client workspace")

  const library = useMemo(() => createLibraryClient(staffFetcher(clientId)), [clientId])

  useEffect(() => {
    if (!valid) return
    let alive = true
    setReady(false)
    Promise.all([
      staffFetcher(clientId)("").then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as { client?: { name: string }; error?: string }
        if (!r.ok) throw new Error(d.error || `Could not load client (${r.status})`)
        return d.client?.name ?? "Client"
      }),
      library.presets(),
    ])
      .then(([name, presets]) => { if (alive) { setClientName(name); setClientPresets(presets); setError(null) } })
      .catch((err) => { if (alive) setError(err instanceof Error ? err.message : "Could not load the workspace") })
      .finally(() => { if (alive) setReady(true) })
    return () => { alive = false }
  }, [clientId, valid, library])

  const base = `/portal-admin/${clientId}`
  const openInToolkit = (items: ToolkitHandoff[]) => {
    queueToolkitFiles(items)
    navigate(`${base}/toolkit`)
  }

  const tabCls = (on: boolean) => `px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 ${on
    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`

  const bar = (
    <div className="border-b border-black/[0.06] dark:border-white/[0.08] bg-amber-50/80 dark:bg-amber-950/20">
      <div className="max-w-5xl mx-auto px-6 h-12 flex items-center gap-3">
        <Link to="/portal-admin" className="text-slate-500 hover:text-slate-900 dark:hover:text-white" aria-label="Back to Client Portal"><ArrowLeft size={16} /></Link>
        <p className="text-[13px] text-slate-700 dark:text-slate-200 truncate">
          Working in <span className="font-semibold">{clientName ?? "client"}</span>'s workspace. They see what you save here.
        </p>
        <nav className="ml-auto flex items-center gap-1">
          <Link to={`${base}/toolkit`} className={tabCls(tab === "toolkit")}><ImageDown size={14} /> Toolkit</Link>
          <Link to={base} className={tabCls(tab === "photos")}><ImagesIcon size={14} /> Photos</Link>
        </nav>
      </div>
    </div>
  )

  const api = useMemo<ToolkitApi>(() => ({
    mode: "internal",
    aiBase: "/api/ai",
    headers: async (init) => (await addCsrfHeader(init ?? {})) as Record<string, string>,
    library,
    libraryName: clientName ? `${clientName} library` : "the client library",
    libraryHref: base,
    clientPresets,
    sessionKey: `workspace:${clientId}`,
    workspaceBar: bar,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [library, clientName, clientPresets, clientId, tab])

  if (!valid) return <Shell><p className="text-[13px] text-slate-500">That workspace link isn't valid. <Link to="/portal-admin" className="text-[#C41230] hover:underline">Back to Client Portal</Link></p></Shell>
  if (!ready) return <Shell><p className="text-[13px] text-slate-500">Loading workspace...</p></Shell>
  if (error) return <Shell><p className="text-[13px] text-red-600">{error}. <Link to="/portal-admin" className="text-[#C41230] hover:underline">Back to Client Portal</Link></p></Shell>

  if (tab === "toolkit") {
    return (
      <ToolkitApiProvider value={api}>
        {/* Keyed by client so switching workspaces never carries images across. */}
        <ImageConverter key={clientId} />
      </ToolkitApiProvider>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-slate-50/80 dark:from-slate-950 dark:to-slate-900">
      <AppHeader />
      {bar}
      <LibraryView
        library={library}
        presets={clientPresets?.presets ?? []}
        title={`${clientName} photos`}
        subtitle="Everything this client's team has saved, plus anything Stamats saves here. Originals are always kept."
        onOpen={openInToolkit}
      />
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-slate-50/80 dark:from-slate-950 dark:to-slate-900">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-6 py-8">{children}</main>
    </div>
  )
}
