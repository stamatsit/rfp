/**
 * Client portal: the only thing an invited client user can reach.
 * Header, two tabs (Toolkit, My Photos), sign out, and a help assistant
 * that knows nothing except how the toolkit works.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import { StaffRedirect } from "./StaffRedirect"
import { Navigate, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom"
import { ImageDown, Image as ImagesIcon, LogOut } from "lucide-react"
import { PortalAuthProvider, portalFetch, usePortalAuth } from "@/contexts/PortalAuthContext"
import { ToolkitApiProvider, PORTAL_HEADERS, queueToolkitFiles, toolkitWork, type ToolkitApi, type ToolkitHandoff } from "@/lib/toolkitApi"
import { confirmDialog } from "@/lib/confirmDialog"
import { createLibraryClient, type ClientPresets, type LibraryClient } from "@/lib/portalLibrary"
import { ImageConverter } from "@/pages/ImageConverter"
import { PortalHelpFab } from "./PortalHelpFab"

export interface PortalOutletContext {
  openInToolkit: (files: (File | ToolkitHandoff)[]) => void
  library: LibraryClient
  clientPresets: ClientPresets | null
}

export function PortalArea() {
  return (
    <PortalAuthProvider>
      <Outlet />
    </PortalAuthProvider>
  )
}

export function usePortalOutlet(): PortalOutletContext {
  return useOutletContext<PortalOutletContext>()
}

export function PortalToolkit() {
  return <ImageConverter />
}

export function PortalShell() {
  const { isLoading, isAuthenticated, isStaff, user, client, logout } = usePortalAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const library = useMemo(() => createLibraryClient(portalFetch), [])
  // The client's own sizes and naming guide. The toolkit waits for these so a
  // client with presets never sees the generic list flash first.
  const [clientPresets, setClientPresets] = useState<ClientPresets | null>(null)
  const [presetsReady, setPresetsReady] = useState(false)
  useEffect(() => {
    if (!isAuthenticated) return
    let alive = true
    library.presets()
      .then((p) => { if (alive) setClientPresets(p) })
      .catch(() => { if (alive) setClientPresets(null) })
      .finally(() => { if (alive) setPresetsReady(true) })
    return () => { alive = false }
  }, [isAuthenticated, library])

  const openInToolkit = useCallback((files: (File | ToolkitHandoff)[]) => {
    queueToolkitFiles(files)
    navigate("/portal")
  }, [navigate])

  const api = useMemo<ToolkitApi>(() => ({
    mode: "portal",
    aiBase: "/api/portal/ai",
    headers: async (init) => ({ ...(init ?? {}), ...PORTAL_HEADERS }),
    library,
    libraryName: "My Photos",
    libraryHref: "/portal/photos",
    clientPresets,
    // Each person's unsaved work is kept apart, and apart from the Stamats toolkit in the same browser.
    sessionKey: user ? `portal:${user.id}` : undefined,
  }), [library, clientPresets, user])

  if (isLoading || (isAuthenticated && !presetsReady)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#C41230] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }
  if (!isAuthenticated && isStaff) return <StaffRedirect />
  if (!isAuthenticated) return <Navigate to="/portal/login" replace state={{ from: location.pathname }} />

  const tab = "px-3 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors"
  const active = "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
  const idle = "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"

  return (
    <ToolkitApiProvider value={api}>
      <div className="min-h-screen bg-[#f3f2ef] dark:bg-slate-950">
        <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="px-4 sm:px-5 h-14 flex items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 shrink-0 rounded-lg bg-[#C41230] flex items-center justify-center">
                <ImageDown size={16} className="text-white" strokeWidth={2.25} />
              </div>
              <div className="hidden sm:block leading-tight min-w-0">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Stamats Image Toolkit</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{client?.name}</p>
              </div>
            </div>
            <nav className="flex items-center gap-1 ml-2">
              <NavLink to="/portal" end className={({ isActive }) => `${tab} ${isActive ? active : idle}`}>
                <span className="flex items-center gap-1.5"><ImageDown size={14} /> Toolkit</span>
              </NavLink>
              <NavLink to="/portal/photos" className={({ isActive }) => `${tab} ${isActive ? active : idle}`}>
                <span className="flex items-center gap-1.5"><ImagesIcon size={14} /> My Photos</span>
              </NavLink>
            </nav>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden sm:block text-[12px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">{user?.name || user?.email}</span>
              <button
                type="button"
                onClick={async () => {
                  const w = toolkitWork()
                  if (w.uploads || w.edits) {
                    const parts = [
                      w.uploads ? `${w.uploads} photo${w.uploads === 1 ? " is" : "s are"} still being saved to My Photos. Signing out now stops ${w.uploads === 1 ? "it" : "them"}.` : "",
                      w.edits ? `${w.edits} photo${w.edits === 1 ? " has" : "s have"} changes that are not in My Photos yet. They stay in this browser, but your team won't see them until you save.` : "",
                    ].filter(Boolean)
                    if (!(await confirmDialog({ title: "Sign out with work not saved?", body: parts.join(" "), confirmLabel: "Sign out anyway" }))) return
                  }
                  await logout(); navigate("/portal/login", { replace: true })
                }}
                className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap text-slate-600 hover:text-[#C41230] dark:text-slate-300"
              >
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </div>
        </header>
        <Outlet context={{ openInToolkit, library, clientPresets } satisfies PortalOutletContext} />
        {clientPresets?.tools?.help !== false && <PortalHelpFab />}
      </div>
    </ToolkitApiProvider>
  )
}
