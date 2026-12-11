/** The template as Markdown, in Word doc order, with repeat groups expanded back to the doc's numbered rows. */
import { repeatRowLabel, type CoeTemplate, type TField, type TItem } from "../coeTemplate"

function fieldLine(fl: TField, label = fl.label): string {
  let s = `- **${label}**`
  if (fl.direction) s += fl.dirStyle === "paren" ? ` (${fl.direction})` : `: ${fl.direction}`
  if (fl.max && !(fl.direction ?? "").includes(String(fl.max))) s += ` (Max ${fl.max})`
  if (fl.options?.length && !fl.direction) s += ` (${fl.options.join(" / ")})`
  if (fl.value) s += `: ${fl.value}`
  return s
}

export function itemLines(it: TItem): string[] {
  if (it.type === "field") return [fieldLine(it)]
  const lines: string[] = []
  const range = it.min || it.max ? ` _(repeat${it.min ? `, min ${it.min}` : ""}${it.max ? `, max ${it.max}` : ""})_` : ""
  for (let n = 1; n <= Math.max(1, it.shown); n++) it.fields.forEach((fl) => lines.push(fieldLine(fl, repeatRowLabel(it, n, fl))))
  if (range) lines.push(`  ${range.trim()}`)
  return lines
}

export function templateMarkdown(t: CoeTemplate): string {
  const out: string[] = [`# ${t.title}`, ""]
  for (const b of t.blocks) {
    out.push(`## ${b.name}${b.subtitle ? ` (${b.subtitle})` : ""}`, "")
    out.push(b.settings ? `_${b.purpose}_` : `**Block Purpose:** ${b.purpose.split("\n\n").join("\n\n")}`, "")
    for (const g of b.guide ?? []) {
      out.push(`**${g.title}${g.points ? ":" : ""}**`)
      g.points?.forEach((p) => out.push(`- ${p}`))
      g.paragraphs?.forEach((p) => out.push(p))
      out.push("")
    }
    if (b.items.length) {
      b.items.forEach((it) => out.push(...itemLines(it)))
      out.push("")
    }
    if (b.sample?.length) {
      out.push("**Sample formatting**", "", ...b.sample.map((l) => (l.startsWith("•") ? `- ${l.slice(1).trim()}` : l)), "")
    }
  }
  return out.join("\n")
}
