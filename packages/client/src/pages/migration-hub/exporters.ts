/**
 * Every export in the Migration Hub, in one place. Pages are flattened into the same field list
 * (section, field label, plain text, HTML), and each format is a function of that list, so the
 * builder's paste sheet, the HTML, the Omni CMS page file, the spreadsheet and the Word document can
 * never disagree. Template slots only: no meta fields unless the Figma template has them.
 */
import { FIELDS, SECTIONS, getText } from "./coe-template/fields"
import type { DegreeContent } from "./coe-template/nursingContent"
import { SIEMS, CROCKETT, type DirectoryContent } from "./coe-template/directoryContent"
import { NEWS_CONCENTRATIONS, NEWS_GOLDWATER, type NewsContent } from "./coe-template/newsContent"
import { PAGES, STATUS, TEMPLATES, type PageRecord } from "./pages"
import { REDIRECT_PREVIEW } from "./mockData"

// ── The common shape ────────────────────────────────────────────────────────

export type Tag = "h1" | "h2" | "h3" | "h4" | "p" | "ul" | "blockquote" | "small"

export interface ExportField {
  section: string
  label: string
  /** Stable key, e.g. intro.h2. Used by CSV, JSON and the Omni CMS regions. */
  key: string
  tag: Tag
  /** Plain text. Lists are one item per line. `*accent*` markers removed. */
  text: string
  /** Text with the italic accent kept as *word*, for HTML. */
  raw: string
}

export interface ExportPage {
  id: string
  title: string
  template: string
  newUrl: string
  oldUrl: string
  status: string
  approved: boolean
  version: string
  fields: ExportField[]
}

const DONE = new Set(["ready", "built", "fix", "passed", "signed-off"])
const plain = (t: string) => t.replace(/\*([^*]+)\*/g, "$1")

function page(rec: PageRecord, fields: ExportField[]): ExportPage {
  return {
    id: rec.id,
    title: rec.title,
    template: TEMPLATES[rec.template].name,
    newUrl: rec.newUrl,
    oldUrl: rec.oldUrl,
    status: STATUS[rec.status].label,
    approved: DONE.has(rec.status),
    version: rec.version ?? "",
    fields,
  }
}

// ── Flatteners, one per template ────────────────────────────────────────────

function degreeFields(c: DegreeContent): ExportField[] {
  return FIELDS.map((f) => {
    const raw = getText(c, f.path)
    const h = /\bH([1-4])\b/.exec(f.label)?.[1]
    const tag: Tag = f.kind === "list" ? "ul" : f.kind === "quote" ? (f.path.endsWith(".quote") ? "blockquote" : "p") : f.kind === "heading" ? ((h ? `h${h}` : "h3") as Tag) : "p"
    return { section: SECTIONS.find((s) => s.id === f.section)!.title, label: f.label, key: f.path, tag, text: plain(raw), raw }
  })
}

function directoryFields(c: DirectoryContent): ExportField[] {
  const f = (section: string, label: string, key: string, tag: Tag, raw: string): ExportField => ({ section, label, key, tag, text: plain(raw), raw })
  const out = [
    f("Profile Header", "Eyebrow", "profile.kind", "small", c.kind),
    f("Profile Header", "Name", "profile.name", "h1", c.name),
    f("Profile Header", "Department", "profile.department", "p", c.department),
    f("Profile Header", "Job title", "profile.title", "p", c.title),
    f("Profile Header", "Email", "profile.email", "p", c.email),
    f("Profile Header", "Phone", "profile.phone", "p", c.phone),
    f("Profile Header", "Headshot alt text", "profile.photoAlt", "small", c.photoAlt),
    f("About", "Lede", "about.lead", "p", c.aboutLead),
  ]
  if (c.aboutBody) out.push(f("About", "Bio", "about.body", "p", c.aboutBody))
  c.sections.forEach((s, i) => {
    out.push(f(s.heading, "Heading", `sections.${i}.heading`, "h2", s.heading))
    if (s.body) out.push(f(s.heading, "Body", `sections.${i}.body`, "p", s.body))
    if (s.bullets?.length) out.push(f(s.heading, "List", `sections.${i}.bullets`, "ul", s.bullets.join("\n")))
  })
  return out
}

function newsFields(c: NewsContent): ExportField[] {
  const f = (section: string, label: string, key: string, tag: Tag, raw: string): ExportField => ({ section, label, key, tag, text: plain(raw), raw })
  const out = [
    f("Article Header", "Headline", "header.title", "h1", c.title),
    f("Article Header", "Date", "header.date", "small", c.date),
    f("Story", "Intro", "story.intro", "p", c.intro),
    f("Story", "Lead", "story.lead", "p", c.lead),
    f("Story", "Feature photo alt text", "story.rightImage.alt", "small", c.rightImage.alt),
  ]
  let n = 0
  c.body.forEach((b, i) => {
    if (b.kind === "p") out.push(f("Story", `Paragraph ${++n}`, `story.body.${i}`, "p", b.text))
    else if (b.kind === "quote") out.push(f("Story", "Pull quote", `story.body.${i}`, "blockquote", b.text))
    else if (b.kind === "list") out.push(f("Story", "List", `story.body.${i}`, "ul", b.items.join("\n")))
    else {
      out.push(f("Story", "Inline photo alt text", `story.body.${i}.image.alt`, "small", b.image.alt))
      b.paragraphs.forEach((p, j) => out.push(f("Story", `Paragraph ${++n}`, `story.body.${i}.${j}`, "p", p)))
    }
  })
  if (c.categories.length) out.push(f("Categories", "Categories", "categories", "ul", c.categories.join("\n")))
  return out
}

const OTHER_CONTENT: Record<string, () => ExportField[]> = {
  "dir-siems": () => directoryFields(SIEMS),
  "dir-crockett": () => directoryFields(CROCKETT),
  "news-new-concentrations": () => newsFields(NEWS_CONCENTRATIONS),
  "news-goldwater": () => newsFields(NEWS_GOLDWATER),
}

/** Every page the prototype has content for, Nursing first (from the live demo state). */
export function exportPages(nursing: PageRecord, content: DegreeContent): ExportPage[] {
  return [page(nursing, degreeFields(content)), ...PAGES.filter((p) => OTHER_CONTENT[p.id]).map((p) => page(p, OTHER_CONTENT[p.id]!()))]
}

// ── Formats ─────────────────────────────────────────────────────────────────

export type FormatId = "fields" | "html" | "pcf" | "csv" | "json" | "md"

export interface Format {
  id: FormatId
  name: string
  who: string
  ext: string
  mime: string
  /** One file for every page together (true), or one file per page (false). */
  combined: boolean
  draft?: string
}

export const FORMATS: Format[] = [
  { id: "fields", name: "Field by field", who: "Builders pasting into Omni CMS, one field at a time", ext: "txt", mime: "text/plain", combined: true },
  { id: "csv", name: "Spreadsheet (CSV)", who: "The migration tracker, Excel or Google Sheets", ext: "csv", mime: "text/csv", combined: true },
  { id: "pcf", name: "Omni CMS page file", who: "Developers importing pages into Modern Campus", ext: "pcf", mime: "application/xml", combined: false, draft: "Draft format. Region names and the stylesheet path must be confirmed against Coe's Omni CMS templates." },
  { id: "html", name: "Clean HTML", who: "Pasting into a source view, or any other CMS", ext: "html", mime: "text/html", combined: false },
  { id: "json", name: "JSON", who: "Import scripts and integrations", ext: "json", mime: "application/json", combined: true },
  { id: "md", name: "Markdown", who: "Docs, tickets and AI tools", ext: "md", mime: "text/markdown", combined: false },
]

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const em = (t: string) => esc(t).replace(/\*([^*]+)\*/g, "<em>$1</em>")
const bySection = (fs: ExportField[]) => {
  const out: { section: string; fields: ExportField[] }[] = []
  for (const f of fs) {
    const last = out[out.length - 1]
    if (last && last.section === f.section) last.fields.push(f)
    else out.push({ section: f.section, fields: [f] })
  }
  return out
}

/** One field as HTML. Accents become <em>; lists become <ul>. */
export function fieldHtml(f: ExportField): string {
  if (f.tag === "ul") return `<ul>${f.raw.split("\n").filter((l) => l.trim()).map((l) => `<li>${em(l)}</li>`).join("")}</ul>`
  if (f.tag === "blockquote") return `<blockquote><p>${em(f.raw)}</p></blockquote>`
  if (f.tag === "small") return `<p class="small">${em(f.raw)}</p>`
  return `<${f.tag}>${em(f.raw)}</${f.tag}>`
}

const header = (p: ExportPage) => `${p.title}\nTemplate: ${p.template}. New URL: ${p.newUrl}. Status: ${p.status}${p.version ? `, copy ${p.version}` : ""}.`

function fieldsText(pages: ExportPage[]): string {
  return pages
    .map((p) =>
      [
        header(p),
        ...bySection(p.fields).map((s) => [`\n== ${s.section} ==`, ...s.fields.map((f) => `\n${f.label}\n${f.text}`)].join("\n")),
      ].join("\n"),
    )
    .join("\n\n\n")
}

function html(p: ExportPage): string {
  return [
    `<!-- ${esc(p.title)}: ${esc(p.template)} template. New URL ${esc(p.newUrl)}. Page body only: header, alert, RFI form and footer are site-wide. -->`,
    ...bySection(p.fields).map((s) => [`\n<!-- ${esc(s.section)} -->`, ...s.fields.map(fieldHtml)].join("\n")),
  ].join("\n")
}

function pcf(p: ExportPage): string {
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<?pcf-stylesheet path="/_resources/xsl/${slug(p.template)}.xsl" title="${esc(p.template)}" extension="html"?>`,
    `<!DOCTYPE document SYSTEM "http://commons.omniupdate.com/dtd/standard.dtd">`,
    `<!-- DRAFT: confirm region names and the stylesheet path with Coe's Omni CMS templates. -->`,
    `<!-- ${esc(p.title)}. New URL ${esc(p.newUrl)}. Page properties are set in Omni CMS. -->`,
    `<document xmlns:ouc="http://omniupdate.com/XSL/Variables">`,
    ...bySection(p.fields).map((s) =>
      [
        `  <ouc:div label="${slug(s.section)}" group="Everyone" button-text="${esc(s.section)}">`,
        `    <ouc:editor csspath="/_resources/ou/editor/wysiwyg.css" cssmenu="/_resources/ou/editor/styles.txt" width="1280"/>`,
        ...s.fields.map((f) => `    ${fieldHtml(f)}`),
        `  </ouc:div>`,
      ].join("\n"),
    ),
    `</document>`,
  ].join("\n")
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
function csv(pages: ExportPage[]): string {
  const head = ["page", "template", "new_url", "old_url", "status", "section", "field", "key", "text"]
  const lines = pages.flatMap((p) => p.fields.map((f) => [p.title, p.template, p.newUrl, p.oldUrl, p.status, f.section, f.label, f.key, f.text].map(csvCell).join(",")))
  return [head.join(","), ...lines].join("\n") + "\n"
}

function json(pages: ExportPage[]): string {
  return JSON.stringify(
    {
      client: "Coe College",
      exported: new Date().toISOString(),
      pages: pages.map((p) => ({
        id: p.id,
        title: p.title,
        template: p.template,
        newUrl: p.newUrl,
        oldUrl: p.oldUrl,
        status: p.status,
        approved: p.approved,
        version: p.version,
        sections: bySection(p.fields).map((s) => ({ title: s.section, fields: s.fields.map((f) => ({ key: f.key, label: f.label, text: f.text, html: fieldHtml(f) })) })),
      })),
    },
    null,
    2,
  )
}

function md(p: ExportPage): string {
  const mdText = (f: ExportField) =>
    f.tag === "ul" ? f.text.split("\n").map((l) => `- ${l}`).join("\n") : f.tag === "blockquote" ? `> ${f.text}` : f.raw.replace(/\*([^*]+)\*/g, "_$1_")
  return [`# ${p.title}`, "", `${p.template} template. New URL ${p.newUrl}. Status: ${p.status}.`, ...bySection(p.fields).flatMap((s) => ["", `## ${s.section}`, ...s.fields.flatMap((f) => ["", `**${f.label}**`, "", mdText(f)])])].join("\n") + "\n"
}

export interface ExportFile {
  name: string
  body: string
  mime: string
}

/** The files a format produces for a set of pages. */
export function render(format: FormatId, pages: ExportPage[]): ExportFile[] {
  const fmt = FORMATS.find((f) => f.id === format)!
  const base = pages.length === 1 ? pages[0]!.id : "coe-pages"
  if (format === "fields") return [{ name: `${base}-fields.txt`, body: fieldsText(pages), mime: fmt.mime }]
  if (format === "csv") return [{ name: `${base}.csv`, body: csv(pages), mime: fmt.mime }]
  if (format === "json") return [{ name: `${base}.json`, body: json(pages), mime: fmt.mime }]
  const one = { html, pcf, md }[format]
  return pages.map((p) => ({ name: `${p.id}.${fmt.ext}`, body: one(p), mime: fmt.mime }))
}

// ── Launch: redirect map ────────────────────────────────────────────────────

export type RedirectFmt = "CSV" | ".htaccess" | "nginx"

/** Built from the registry rows. Rows still missing a target are left out and listed in a comment. */
export function redirectFile(fmt: RedirectFmt): ExportFile {
  const ok = REDIRECT_PREVIEW.filter((r) => !r.warning)
  const todo = REDIRECT_PREVIEW.filter((r) => r.warning).map((r) => r.from)
  const note = todo.length ? `needs a target: ${todo.join(", ")}` : ""
  if (fmt === "CSV") return { name: "coe-redirects.csv", body: ["from,to,status", ...ok.map((r) => `${r.from},${r.to},301`)].join("\n") + "\n", mime: "text/csv" }
  if (fmt === ".htaccess")
    return { name: "coe-redirects.htaccess", body: [note && `# ${note}`, ...ok.map((r) => `Redirect 301 ${r.from} ${r.to}`)].filter(Boolean).join("\n") + "\n", mime: "text/plain" }
  return { name: "coe-redirects.nginx.conf", body: [note && `# ${note}`, ...ok.map((r) => `rewrite ^${r.from}/?$ ${r.to} permanent;`)].filter(Boolean).join("\n") + "\n", mime: "text/plain" }
}

// ── Delivery ────────────────────────────────────────────────────────────────

export function downloadFile(f: ExportFile) {
  const url = URL.createObjectURL(new Blob([f.body], { type: f.mime }))
  const a = Object.assign(document.createElement("a"), { href: url, download: f.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Several files as one zip (jszip loads only when needed). */
export async function downloadZip(name: string, files: ExportFile[]) {
  const { default: JSZip } = await import("jszip")
  const zip = new JSZip()
  for (const f of files) zip.file(f.name, f.body)
  const blob = await zip.generateAsync({ type: "blob" })
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement("a"), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
