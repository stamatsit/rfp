import { useSyncExternalStore } from "react"
import type { TabId } from "./ui"

// Each person sees only their part of the flow. The migration manager sees all of it.
// Pattern: Snowflake "Switch role" in the account menu (see the app as another role).

export type RoleId = "mm" | "content" | "builder" | "client"

export const ROLES: { id: RoleId; label: string; who: string; tabs: TabId[] }[] = [
  { id: "mm", label: "Migration manager", who: "Sees the whole flow", tabs: ["pages", "templates", "editor", "client", "queue", "qa", "launch"] },
  { id: "content", label: "Writer or CM", who: "Plans templates and writes copy", tabs: ["pages", "templates", "editor", "client"] },
  { id: "builder", label: "Builder or QA", who: "Builds approved pages and checks them", tabs: ["pages", "queue", "qa"] },
  { id: "client", label: "Client reviewer", who: "Reviews and approves copy", tabs: ["client"] },
]

const KEY = "migration-hub:role:v1"
let role: RoleId = (() => {
  try {
    const r = sessionStorage.getItem(KEY) as RoleId | null
    return r && ROLES.some((x) => x.id === r) ? r : "mm"
  } catch {
    return "mm"
  }
})()
const listeners = new Set<() => void>()

export function useRole(): RoleId {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => role,
    () => role,
  )
}

export function setRole(r: RoleId) {
  role = r
  try {
    sessionStorage.setItem(KEY, r)
  } catch {
    /* storage blocked: still works for this visit */
  }
  listeners.forEach((l) => l())
}

export const roleInfo = (r: RoleId) => ROLES.find((x) => x.id === r) ?? ROLES[0]!
