/**
 * The composed section stack for each page template. A stack item is either a section from the
 * client's library (`block`), a section built into the page type (`model`, a ContentModel section), or
 * both (Degree Detail's sections are library sections with writer fields). Saved per browser tab.
 */
import { useSyncExternalStore } from "react"
import { COE_TEMPLATE } from "../coeTemplate"
import type { ContentModel, ModelSection } from "../contentModel"

export interface StackItem {
  key: string
  /** Section id in the client's library (coeTemplate). */
  block?: string
  /** Section id in the page type's content model (what writers fill today). */
  model?: string
}

type Stacks = Record<string, StackItem[]>

const KEY = "migration-hub:compositions:v1"

const blockIdByName = (name?: string) => (name ? COE_TEMPLATE.blocks.find((b) => b.name === name)?.id : undefined)

export const newKey = () => `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export function initialStack(m: ContentModel): StackItem[] {
  return m.sections.map((s: ModelSection) => ({ key: `${m.id}:${s.id}`, model: s.id, block: blockIdByName(s.block) }))
}

function load(): Stacks {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "{}") as Stacks
  } catch {
    return {}
  }
}

let stacks: Stacks = typeof sessionStorage === "undefined" ? {} : load()
const listeners = new Set<() => void>()

function emit() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stacks))
  } catch {
    /* storage blocked: still works for this visit */
  }
  listeners.forEach((l) => l())
}

export function useStacks(): Stacks {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => stacks,
    () => stacks,
  )
}

export function stackFor(all: Stacks, m: ContentModel): StackItem[] {
  return all[m.id] ?? initialStack(m)
}

export function setStack(m: ContentModel, fn: (s: StackItem[]) => StackItem[]) {
  stacks = { ...stacks, [m.id]: fn(stackFor(stacks, m)) }
  emit()
}

export function resetStack(id: string) {
  const next = { ...stacks }
  delete next[id]
  stacks = next
  emit()
}

/** True when the stack no longer matches what writers see (the model's sections, in order). */
export function differsFromModel(stack: StackItem[], m: ContentModel): boolean {
  const a = stack.map((s) => s.model ?? `+${s.block}`).join("|")
  const b = m.sections.map((s) => s.id).join("|")
  return a !== b
}
