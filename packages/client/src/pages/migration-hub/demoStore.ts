/**
 * One shared demo state for the whole prototype: the Nursing (BSN) page travels through every view.
 * Write edits the copy and moves it through sign-off, Client review approves it, Build marks it built,
 * QA sends fixes back, Build fixes them and it passes. Saved per browser tab (sessionStorage); nothing
 * touches the database.
 */
import { useSyncExternalStore } from "react"
import { NURSING_DRAFT, type DegreeContent } from "./coe-template/nursingContent"
import { FIELDS, getText, setText, type Stage } from "./coe-template/fields"

/** Build status of the Nursing page once its copy is approved. */
export type BuildState = "waiting" | "built" | "fix" | "passed"

export interface DemoState {
  content: DegreeContent
  stage: Stage
  build: BuildState
}

const KEY = "migration-hub:demo:v2"
const INITIAL: DemoState = { content: NURSING_DRAFT, stage: "draft", build: "waiting" }

function load(): DemoState {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return INITIAL
    const snap = JSON.parse(raw) as { values?: Record<string, string>; stage?: Stage; build?: BuildState }
    let content = NURSING_DRAFT
    for (const f of FIELDS) {
      const v = snap.values?.[f.path]
      if (typeof v === "string") content = setText(content, f.path, v)
    }
    return { content, stage: snap.stage ?? "draft", build: snap.build ?? "waiting" }
  } catch {
    return INITIAL
  }
}

function save(s: DemoState) {
  const values: Record<string, string> = {}
  for (const f of FIELDS) values[f.path] = getText(s.content, f.path)
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ values, stage: s.stage, build: s.build }))
  } catch {
    /* storage blocked: the demo still works, it just won't survive a reload */
  }
}

let state: DemoState = typeof sessionStorage === "undefined" ? INITIAL : load()
const listeners = new Set<() => void>()

function emit() {
  save(state)
  listeners.forEach((l) => l())
}

export function setDemo(patch: Partial<DemoState> | ((s: DemoState) => Partial<DemoState>)) {
  const p = typeof patch === "function" ? patch(state) : patch
  state = { ...state, ...p }
  emit()
}

export function resetDemo() {
  state = INITIAL
  emit()
}

export function useDemo(): DemoState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
    () => state,
  )
}

// ── The guided story, derived from the state ────────────────────────────────

export type TabIdLike = "editor" | "client" | "queue" | "qa"

export interface GuideStep {
  id: string
  title: string
  hint: string
  tab: TabIdLike
  done: boolean
}

export function guideSteps(s: DemoState): GuideStep[] {
  const stageIdx = ["draft", "cm", "client", "approved"].indexOf(s.stage)
  return [
    { id: "write", title: "Write and fix checks", hint: "Fix the blocking checks, then send for CM review.", tab: "editor", done: stageIdx >= 1 },
    { id: "cm", title: "CM approves", hint: "Approve as the content manager.", tab: "editor", done: stageIdx >= 2 },
    { id: "client", title: "Client approves", hint: "Approve the page in the client portal.", tab: "client", done: stageIdx >= 3 },
    { id: "build", title: "Build the page", hint: "Copy the fields into the CMS, then mark it built.", tab: "queue", done: s.build !== "waiting" },
    { id: "qa", title: "QA sends fixes", hint: "QA found 3 differences. Send them to the builder.", tab: "qa", done: s.build === "fix" || s.build === "passed" },
    { id: "fix", title: "Fix and pass", hint: "Mark the fixes done; QA passes the page.", tab: "queue", done: s.build === "passed" },
  ]
}
