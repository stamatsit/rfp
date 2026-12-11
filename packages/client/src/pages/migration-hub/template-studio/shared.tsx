/**
 * Small helpers shared by the Template Studio pieces: slot icons, default limits, the design brief
 * export and a few counters for the summary row.
 */
import { Heading, Type, AlignLeft, List, Quote, Hash, MousePointerClick, Image as ImageIcon, type LucideIcon } from "lucide-react"
import type { ContentModel, ModelSlot, SlotType } from "../contentModel"
import { SLOT_TYPES } from "../contentModel"

export const SLOT_ICON: Record<SlotType, LucideIcon> = {
  heading: Heading,
  short: Type,
  paragraph: AlignLeft,
  list: List,
  quote: Quote,
  stat: Hash,
  link: MousePointerClick,
  image: ImageIcon,
}

export const DEFAULT_MAX: Record<SlotType, number | undefined> = {
  heading: 60,
  short: 40,
  paragraph: 300,
  list: 80,
  quote: 160,
  stat: 20,
  link: 24,
  image: undefined,
}

export const typeLabel = (t: SlotType) => SLOT_TYPES.find((x) => x.id === t)?.label ?? t

export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function newSlot(type: SlotType): ModelSlot {
  return { id: uid(type), label: typeLabel(type), type, max: DEFAULT_MAX[type], required: true, guidance: "", example: "" }
}

export function counts(m: ContentModel) {
  const slots = m.sections.flatMap((s) => s.slots)
  const words = Math.round(slots.filter((s) => (s.type === "paragraph" || s.type === "quote") && s.max).reduce((n, s) => n + (s.max ?? 0) / 6, 0))
  return { slots: slots.length, required: slots.filter((s) => s.required).length, words }
}

/** Plain text with `*word*` accents shown in italics. */
export function Accent({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*)/).filter(Boolean).map((p, i) => (p.startsWith("*") && p.endsWith("*") ? <em key={i}>{p.slice(1, -1)}</em> : <span key={i}>{p}</span>))}
    </>
  )
}

/** A Markdown brief so the designer knows exactly what content has to fit. */
export function designBrief(m: ContentModel): string {
  const lines: string[] = [
    `# ${m.name}: design brief`,
    "",
    m.description,
    "",
    `- Status: ${m.status}`,
    `- Owner: ${m.owner}`,
    `- Pages using this type: ${m.pages}`,
    m.figma ? `- Figma frame: ${m.figma}` : "- Figma frame: not designed yet",
    "",
    "Design every slot to hold its full character limit. Writers cannot go over it.",
    "",
  ]
  m.sections.forEach((sec, i) => {
    lines.push(`## ${i + 1}. ${sec.title}`, "", sec.purpose || "No purpose written yet.", "")
    if (sec.repeat) lines.push(`Repeats ${sec.repeat.min} to ${sec.repeat.max} times (${sec.repeat.label}).`, "")
    lines.push("| Slot | Type | Limit | Required |", "| --- | --- | --- | --- |")
    sec.slots.forEach((s) => lines.push(`| ${s.label} | ${typeLabel(s.type)} | ${s.max ? `${s.max} chars${s.type === "list" ? " per line" : ""}` : "none"} | ${s.required ? "yes" : "no"} |`))
    lines.push("")
    sec.slots.forEach((s) => {
      lines.push(`### ${s.label}`, "")
      if (s.guidance) lines.push(`Guidance: ${s.guidance}`, "")
      if (s.example) lines.push(`Example: ${s.example.replace(/\*/g, "")}`, "")
    })
  })
  return lines.join("\n")
}

export function downloadText(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: "text/markdown" }))
  const a = Object.assign(document.createElement("a"), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}
