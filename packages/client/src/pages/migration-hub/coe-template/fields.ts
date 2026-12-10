/**
 * One registry of every editable slot in the Coe Degree Detail template.
 * The fields panel, the live checks and session persistence all read from it,
 * so a slot exists in the editor only if it exists here (and in Figma).
 */
import { NURSING_DRAFT, type DegreeContent } from "./nursingContent"
import type { SectionId } from "./CoeDegreeTemplate"

export type FieldKind = "heading" | "body" | "short" | "list" | "quote"

export interface FieldDef {
  path: string
  label: string
  section: SectionId
  kind: FieldKind
  rows?: number
  /** Text whose words are published elsewhere (testimonial): never auto-fixed. */
  sourced?: boolean
  /** Stat-card copy: exempt from body-copy rules such as spelling out percent. */
  stat?: boolean
  hint?: string
}

const ITALIC_HINT = "Wrap one small word in *asterisks* for the italic accent."

export const SECTIONS: { id: SectionId; title: string }[] = [
  { id: "banner", title: "Degree Banner" },
  { id: "intro", title: "Intro" },
  { id: "facts", title: "Fact Feature" },
  { id: "learn", title: "Accordions" },
  { id: "testimonial", title: "Testimonial" },
  { id: "plan", title: "Timeline: Four Year Plan" },
  { id: "careers", title: "Career & Success Outcomes" },
  { id: "faculty", title: "Cards: Faculty" },
]

export const FIELDS: FieldDef[] = [
  { path: "banner.format", label: "Format", section: "banner", kind: "short" },
  { path: "banner.h1", label: "H1 (degree name)", section: "banner", kind: "heading", hint: ITALIC_HINT },
  { path: "banner.description", label: "Description", section: "banner", kind: "body", rows: 3 },
  { path: "banner.button", label: "Button", section: "banner", kind: "short" },

  { path: "intro.h2", label: "H2", section: "intro", kind: "heading", hint: ITALIC_HINT },
  { path: "intro.body", label: "Body", section: "intro", kind: "body", rows: 6 },

  { path: "facts.heading", label: "H3", section: "facts", kind: "heading" },
  { path: "facts.description", label: "Description", section: "facts", kind: "body", rows: 3 },
  ...NURSING_DRAFT.facts.items.map((_, i): FieldDef => ({ path: `facts.items.${i}.text`, label: `Fact ${i + 1}`, section: "facts", kind: "body", rows: 2 })),

  { path: "learn.heading", label: "H2", section: "learn", kind: "heading", hint: ITALIC_HINT },
  { path: "learn.description", label: "Description", section: "learn", kind: "body", rows: 3 },
  ...NURSING_DRAFT.learn.items.flatMap((_, i): FieldDef[] => [
    { path: `learn.items.${i}.title`, label: `Item ${i + 1} title`, section: "learn", kind: "heading" },
    { path: `learn.items.${i}.body`, label: `Item ${i + 1} body`, section: "learn", kind: "body", rows: 3 },
  ]),

  { path: "testimonial.name", label: "Name and class year", section: "testimonial", kind: "short", sourced: true },
  { path: "testimonial.quote", label: "Quote", section: "testimonial", kind: "quote", rows: 3, sourced: true },
  { path: "testimonial.body", label: "Body", section: "testimonial", kind: "quote", rows: 3, sourced: true },
  { path: "testimonial.cta", label: "Link text", section: "testimonial", kind: "short" },

  { path: "plan.heading", label: "H2", section: "plan", kind: "heading" },
  ...NURSING_DRAFT.plan.years.map((y, i): FieldDef => ({ path: `plan.years.${i}.courses`, label: `${y.title} (one course per line)`, section: "plan", kind: "list", rows: 3 })),

  { path: "careers.h3", label: "H3", section: "careers", kind: "heading" },
  { path: "careers.body", label: "Body", section: "careers", kind: "body", rows: 3 },
  { path: "careers.pathsHeading", label: "Paths H4", section: "careers", kind: "heading" },
  { path: "careers.paths", label: "Career paths (one per line)", section: "careers", kind: "list", rows: 5 },
  { path: "careers.outcomesHeading", label: "Outcomes H4", section: "careers", kind: "heading" },
  { path: "careers.outcomes", label: "Outcomes (one per line)", section: "careers", kind: "list", rows: 3 },

  { path: "faculty.heading", label: "H3", section: "faculty", kind: "heading" },
  { path: "faculty.description", label: "Description", section: "faculty", kind: "body", rows: 2 },
  ...NURSING_DRAFT.faculty.cards.flatMap((card, i): FieldDef[] => [
    ...(card.kind === "stat" ? [{ path: `faculty.cards.${i}.value`, label: `Card ${i + 1} stat`, section: "faculty" as const, kind: "short" as const }] : []),
    { path: `faculty.cards.${i}.text`, label: `Card ${i + 1} text`, section: "faculty", kind: "body", stat: true },
  ]),
  { path: "faculty.link", label: "Link text", section: "faculty", kind: "short" },
]

// ── Path helpers (immutable; keep icon components by reference) ─────────────

type Node = Record<string, unknown> | unknown[]

export function getText(c: DegreeContent, path: string): string {
  let v: unknown = c
  for (const k of path.split(".")) v = (v as Record<string, unknown>)?.[k]
  return Array.isArray(v) ? v.join("\n") : String(v ?? "")
}

export function setText(c: DegreeContent, path: string, text: string): DegreeContent {
  const keys = path.split(".")
  const write = (node: Node, i: number): Node => {
    const k = keys[i]!
    const copy: Node = Array.isArray(node) ? [...node] : { ...node }
    const cur = (node as Record<string, unknown>)[k]
    ;(copy as Record<string, unknown>)[k] =
      i === keys.length - 1 ? (Array.isArray(cur) ? text.split("\n") : text) : write(cur as Node, i + 1)
    return copy
  }
  return write(c as unknown as Node, 0) as unknown as DegreeContent
}

// ── Session persistence (text only; icons and images come from the draft) ───

const KEY = "migration-hub:coe-nursing-editor:v1"

export interface EditorSnapshot {
  values: Record<string, string>
  stage: Stage
}

export type Stage = "draft" | "cm" | "client" | "approved"

export function loadSnapshot(): { content: DegreeContent; stage: Stage } {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return { content: NURSING_DRAFT, stage: "draft" }
    const snap = JSON.parse(raw) as EditorSnapshot
    let c = NURSING_DRAFT
    for (const f of FIELDS) if (typeof snap.values[f.path] === "string") c = setText(c, f.path, snap.values[f.path]!)
    return { content: c, stage: snap.stage ?? "draft" }
  } catch {
    return { content: NURSING_DRAFT, stage: "draft" }
  }
}

export function saveSnapshot(content: DegreeContent, stage: Stage) {
  const values: Record<string, string> = {}
  for (const f of FIELDS) values[f.path] = getText(content, f.path)
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ values, stage } satisfies EditorSnapshot))
  } catch {
    /* storage full or blocked: the demo still works, it just won't survive a reload */
  }
}

export function clearSnapshot() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
