/**
 * Live Coe style checks, run on every keystroke against the template fields.
 * Rules come from the Coe content style guide (no Oxford comma, "Admission",
 * spell out percent, & in headings, title case headings, italic accent on one
 * small function word). Each issue knows its field, what to highlight on the
 * page and, where a safe rewrite exists, how to fix it.
 */
import { FIELDS, getText, setText, type FieldDef } from "./fields"
import { NURSING_DRAFT, type DegreeContent } from "./nursingContent"
import type { SectionId } from "./CoeDegreeTemplate"

export type RuleId = "filled" | "italic" | "title-case" | "ampersand" | "oxford" | "admission" | "percent" | "spaces" | "upon" | "sourced"

export const RULES: { id: RuleId; label: string; severity: "error" | "warning" }[] = [
  { id: "filled", label: "Every template field is filled", severity: "error" },
  { id: "italic", label: "Italic accents only on small function words", severity: "error" },
  { id: "title-case", label: "Headings use title case", severity: "error" },
  { id: "ampersand", label: "Headings use & instead of 'and'", severity: "warning" },
  { id: "oxford", label: "No Oxford comma", severity: "warning" },
  { id: "admission", label: "'Admission', never 'Admissions'", severity: "warning" },
  { id: "percent", label: "Body copy spells out 'percent'", severity: "warning" },
  { id: "spaces", label: "No double spaces", severity: "warning" },
  { id: "upon", label: "No 'upon'", severity: "warning" },
  { id: "sourced", label: "Testimonial matches its published source", severity: "warning" },
]

export interface Issue {
  key: string
  rule: RuleId
  severity: "error" | "warning"
  path: string
  field: string
  section: SectionId
  message: string
  /** Text to highlight on the page; "*" outlines the whole element. */
  needle: string
  fixLabel?: string
  fix?: (c: DegreeContent) => DegreeContent
}

const FUNCTION_WORDS = new Set(["a", "an", "the", "to", "of", "in", "for", "and", "or", "our", "your", "at", "on", "is", "with", "by", "from", "as"])
const MINOR_WORDS = new Set(["a", "an", "the", "and", "but", "or", "nor", "for", "so", "yet", "as", "at", "by", "in", "of", "off", "on", "per", "to", "up", "via", "with", "from", "into"])

/** Known good rewrites for italic problems the generic fix can't phrase well. */
const ITALIC_REWRITES: Record<string, string> = {
  "Become *Nursing* Leader": "Become *a* Nursing Leader",
}

function titleCase(text: string): string {
  let first = true
  return text.replace(/(\*?)([A-Za-z][A-Za-z'’-]*)(\*?)/g, (m, open: string, word: string, close: string) => {
    const lower = word.toLowerCase()
    const isFirst = first
    first = false
    if (open && close) return m // italic accent words stay as written
    if (!isFirst && MINOR_WORDS.has(lower)) return open + lower + close
    if (/^[A-Z0-9]{2,}$/.test(word)) return m // acronyms
    return open + word.charAt(0).toUpperCase() + word.slice(1) + close
  }).replace(/(:\s+)([a-z])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

function plain(text: string) {
  return text.replace(/\*([^*]+)\*/g, "$1")
}

function label(f: FieldDef) {
  const section = { banner: "Banner", intro: "Intro", facts: "Fact feature", learn: "Accordions", testimonial: "Testimonial", plan: "Timeline", careers: "Careers", faculty: "Faculty" }[f.section]
  return `${section} ${f.label.replace(/ \(.*\)$/, "")}`
}

export function runChecks(c: DegreeContent): Issue[] {
  const issues: Issue[] = []
  const add = (f: FieldDef, rule: RuleId, i: Omit<Issue, "key" | "rule" | "severity" | "path" | "field" | "section">) =>
    issues.push({ key: `${rule}:${f.path}:${i.needle}`, rule, severity: RULES.find((r) => r.id === rule)!.severity, path: f.path, field: label(f), section: f.section, ...i })

  for (const f of FIELDS) {
    const v = getText(c, f.path)
    if (!v.trim()) {
      add(f, "filled", { message: "This template slot is empty. The template needs copy here.", needle: "*" })
      continue
    }

    if (f.sourced) {
      const original = getText(NURSING_DRAFT, f.path)
      if (v !== original) {
        add(f, "sourced", {
          message: "Testimonial copy is published on coe.edu and has to match it word for word.",
          needle: "*",
          fixLabel: "Restore original",
          fix: (x) => setText(x, f.path, original),
        })
      }
      continue
    }

    if (f.kind === "heading") {
      // Italic accent: one small function word
      for (const m of v.matchAll(/\*([^*]+)\*/g)) {
        const word = m[1]!.trim()
        if (FUNCTION_WORDS.has(word) && word === word.toLowerCase()) continue
        const rewrite = ITALIC_REWRITES[v] ?? v.replace(m[0], word)
        add(f, "italic", {
          message: `Italic accent is on '${word}'. Coe sets the accent on one small lowercase function word (a, to, the, our). Suggested: ${rewrite}`,
          needle: word,
          fixLabel: "Apply fix",
          fix: (x) => setText(x, f.path, rewrite),
        })
      }
      // & in headings ("and" as an italic accent is a design choice and allowed)
      if (/(^|[^*])\band\b(?!\*)/.test(v.replace(/\*and\*/g, ""))) {
        const fixed = v.replace(/(?<!\*)\band\b(?!\*)/g, "&")
        add(f, "ampersand", { message: `Headings use '&', not 'and'. Suggested: ${plain(fixed)}`, needle: " and ", fixLabel: "Apply fix", fix: (x) => setText(x, f.path, fixed) })
      }
      // Title case
      const tc = titleCase(v)
      if (tc !== v) {
        add(f, "title-case", { message: `Headings use title case. Suggested: ${plain(tc)}`, needle: "*", fixLabel: "Apply fix", fix: (x) => setText(x, f.path, tc) })
      }
    }

    if (f.kind === "body" || f.kind === "list") {
      // Oxford comma: a ", and" / ", or" after an earlier comma in the same sentence
      for (const sentence of v.split(/(?<=[.!?])\s+/)) {
        const m = sentence.match(/,[^,]*,\s(and|or)\s/)
        if (m) {
          const needle = m[0].slice(m[0].lastIndexOf(","))
          const fixedSentence = sentence.replace(needle, needle.slice(1))
          add(f, "oxford", {
            message: `Oxford comma before '${m[1]}'. Coe style: no Oxford comma.`,
            needle: needle.trim(),
            fixLabel: "Accept",
            fix: (x) => setText(x, f.path, getText(x, f.path).replace(sentence, fixedSentence)),
          })
        }
      }
      if (/\bAdmissions\b/.test(v)) {
        add(f, "admission", { message: "'Admissions' should be 'Admission' per the Coe style guide.", needle: "Admissions", fixLabel: "Accept", fix: (x) => setText(x, f.path, getText(x, f.path).replace(/\bAdmissions\b/g, "Admission")) })
      }
      if (!f.stat) {
        for (const m of v.matchAll(/(\d+(?:\.\d+)?)%/g)) {
          add(f, "percent", {
            message: `Body copy spells out 'percent'. Suggested: ${m[1]} percent.`,
            needle: m[0],
            fixLabel: "Accept",
            fix: (x) => setText(x, f.path, getText(x, f.path).replace(m[0], `${m[1]} percent`)),
          })
        }
      }
    }

    if (/ {2,}/.test(v)) {
      add(f, "spaces", { message: "Double space found.", needle: "  ", fixLabel: "Accept", fix: (x) => setText(x, f.path, getText(x, f.path).replace(/ {2,}/g, " ")) })
    }
    if (/\bupon\b/i.test(v)) {
      add(f, "upon", { message: "Coe style avoids 'upon'. Use 'on'.", needle: v.match(/\bupon\b/i)![0], fixLabel: "Accept", fix: (x) => setText(x, f.path, getText(x, f.path).replace(/\bupon\b/g, "on").replace(/\bUpon\b/g, "On")) })
    }
  }
  return issues
}

/** path → highlight needles, for the template preview. */
export function highlightMap(issues: Issue[]): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const i of issues) m.set(i.path, [...(m.get(i.path) ?? []), i.needle])
  return m
}
