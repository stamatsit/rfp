/**
 * Where the Image Toolkit sends its server calls.
 *
 * Internal (default): /api/ai/* with the app's CSRF header, exactly as before.
 * Portal: /api/portal/ai/* with the portal request header, plus a way to
 * receive files from the toolkit ("Save to My Photos").
 *
 * Files handed INTO the toolkit ("Open in toolkit") go through a module-level
 * queue rather than React state: route transitions remount the shell, so
 * state there would be lost before the toolkit mounts.
 */
import { createContext, useContext, type ReactNode } from "react"
import { addCsrfHeader } from "@/lib/csrfToken"
import type { ClientPresets, LibraryClient, SavedEdits } from "@/lib/portalLibrary"

export interface ToolkitApi {
  mode: "internal" | "portal"
  /** Base for alt-text / enhance endpoints, no trailing slash. */
  aiBase: string
  /** Headers for a mutating call (adds CSRF or the portal marker). */
  headers: (init?: Record<string, string>) => Promise<Record<string, string>>
  /** A client library to save into (client portal, or Stamats in a client workspace). */
  library?: LibraryClient
  /** Where saved work shows up, for button labels ("My Photos", "Coe College library"). */
  libraryName?: string
  /** The client's own sizes and naming guide. When it has presets, only those are offered. */
  clientPresets?: ClientPresets | null
  /** Separate unsaved-work storage (Stamats client workspaces). Omit for the default. */
  sessionKey?: string
  /** Shown under the app header (which client's workspace this is). */
  workspaceBar?: ReactNode
  /** Where the saved photos live, for "Pick from ..." on the start screen. */
  libraryHref?: string
}

const internalApi: ToolkitApi = {
  mode: "internal",
  aiBase: "/api/ai",
  headers: async (init) => (await addCsrfHeader(init ?? {})) as Record<string, string>,
}

const ToolkitApiContext = createContext<ToolkitApi>(internalApi)

export function ToolkitApiProvider({ value, children }: { value: ToolkitApi; children: ReactNode }) {
  return <ToolkitApiContext.Provider value={value}>{children}</ToolkitApiContext.Provider>
}

export function useToolkitApi(): ToolkitApi {
  return useContext(ToolkitApiContext)
}

export const PORTAL_HEADERS: Record<string, string> = { "x-portal-request": "1" }

// ─── Hand-off queue (host -> toolkit) ───────────────────────

const QUEUE_EVENT = "toolkit-files-queued"

/** A file handed to the toolkit, with what it needs to reopen saved work. */
export interface ToolkitHandoff {
  file: File
  library?: {
    /** The original photo's id in the library. */
    photoId: string
    /** Edited pixels from the last save, if they differ from the original. */
    working?: File | null
    edits?: SavedEdits | null
  }
}

let queued: ToolkitHandoff[] = []

/** Queue files for the toolkit; it drains them once its session has restored. */
export function queueToolkitFiles(files: (File | ToolkitHandoff)[]) {
  queued = [...queued, ...files.map((f) => (f instanceof File ? { file: f } : f))]
  window.dispatchEvent(new CustomEvent(QUEUE_EVENT))
}

/** Take everything queued so far (the toolkit calls this). */
export function takeToolkitFiles(): ToolkitHandoff[] {
  const files = queued
  queued = []
  return files
}

export const TOOLKIT_QUEUE_EVENT = QUEUE_EVENT

/** Work in the open toolkit that is not in the library yet, so Sign out can warn first. */
let toolkitWorkNow = { uploads: 0, edits: 0 }
export function setToolkitWork(w: { uploads: number; edits: number }) { toolkitWorkNow = w }
export function toolkitWork() { return toolkitWorkNow }
