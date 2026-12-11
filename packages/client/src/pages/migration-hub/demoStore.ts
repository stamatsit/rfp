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

/** A field sent to a subject expert. They see only that field and reply with a suggestion or a confirmation. */
export interface Ask {
  who: string
  status: "asked" | "answered" | "confirmed"
  /** Their suggested text, when they changed it. */
  text?: string
  at: number
}

export interface DemoState {
  content: DegreeContent
  stage: Stage
  build: BuildState
  asks: Record<string, Ask>
}

const KEY = "migration-hub:demo:v2"
const INITIAL: DemoState = { content: NURSING_DRAFT, stage: "draft", build: "waiting", asks: {} }

function load(): DemoState {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return INITIAL
    const snap = JSON.parse(raw) as { values?: Record<string, string>; stage?: Stage; build?: BuildState; asks?: Record<string, Ask> }
    let content = NURSING_DRAFT
    for (const f of FIELDS) {
      const v = snap.values?.[f.path]
      if (typeof v === "string") content = setText(content, f.path, v)
    }
    // an ask still "asked" when the tab was closed would never get its reply: drop it
    const asks = Object.fromEntries(Object.entries(snap.asks ?? {}).filter(([, a]) => a.status !== "asked"))
    return { content, stage: snap.stage ?? "draft", build: snap.build ?? "waiting", asks }
  } catch {
    return INITIAL
  }
}

function save(s: DemoState) {
  const values: Record<string, string> = {}
  for (const f of FIELDS) values[f.path] = getText(s.content, f.path)
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ values, stage: s.stage, build: s.build, asks: s.asks }))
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

/**
 * Send one field to an expert. In the prototype they "reply" after a few seconds: with a suggestion
 * when one is given, otherwise confirming the copy as written. Replies never overwrite the copy.
 */
export function askExpert(path: string, who: string, reply: string | undefined, onReply?: (a: Ask) => void) {
  setDemo((s) => ({ asks: { ...s.asks, [path]: { who, status: "asked", at: Date.now() } } }))
  setTimeout(() => {
    const cur = state.asks[path]
    if (!cur || cur.status !== "asked") return // cancelled or demo reset
    const a: Ask = reply ? { who, status: "answered", text: reply, at: Date.now() } : { who, status: "confirmed", at: Date.now() }
    setDemo((s) => ({ asks: { ...s.asks, [path]: a } }))
    onReply?.(a)
  }, 4500)
}

export function clearAsk(path: string) {
  setDemo((s) => {
    const asks = { ...s.asks }
    delete asks[path]
    return { asks }
  })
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
