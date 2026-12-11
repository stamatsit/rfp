/**
 * Coe's Standard Content Template (coe-content-template.docx), transcribed one for one: Page Details,
 * then 19 blocks in document order, each with its Block Purpose, fields, directions and stated limits.
 * Repeating rows (List Item 1 to 4, Icon 1 to 6...) are stored once as a repeat group so the editor can
 * show them compactly; the document view expands them back to the Word wording.
 * Edits are saved per browser tab (sessionStorage). Sample data for the prototype.
 */
import { useSyncExternalStore } from "react"

export type FieldKind = "text" | "heading" | "paragraph" | "list" | "url" | "image" | "choice" | "yesno"

export const FIELD_KINDS: { id: FieldKind; label: string; hint: string }[] = [
  { id: "heading", label: "Heading", hint: "H1 to H4, titles" },
  { id: "text", label: "Short text", hint: "Labels, button text" },
  { id: "paragraph", label: "Paragraph", hint: "Body copy" },
  { id: "list", label: "List", hint: "Column lists" },
  { id: "url", label: "Link", hint: "URL or destination" },
  { id: "image", label: "Image or video", hint: "Asset details" },
  { id: "choice", label: "Choice", hint: "One of a few options" },
  { id: "yesno", label: "Yes or no", hint: "A setting" },
]

export interface TField {
  id: string
  label: string
  kind: FieldKind
  /** The template's direction for this field, in its own words. */
  direction?: string
  /** "paren": the doc prints it in parentheses under the label; "inline": right after the label. */
  dirStyle?: "paren" | "inline"
  /** Max Character Count, when the template states one. */
  max?: number
  options?: string[]
  /** Default value printed in the doc (e.g. "No"). */
  value?: string
}

export interface TRepeat {
  id: string
  /** Row name as the doc numbers it, e.g. "List Item" for "List Item 1 Text". */
  label: string
  /** How the doc numbers rows: "List Item 1 Text" (after) or "Accordion Title No. 1" (no). */
  numbering: "after" | "no"
  min?: number
  max?: number
  /** How many numbered rows the Word doc prints. */
  shown: number
  fields: TField[]
}

export type TItem = ({ type: "field" } & TField) | ({ type: "repeat" } & TRepeat)

export interface TGuide {
  title: string
  points?: string[]
  paragraphs?: string[]
  /** Image keys shown with this guide (e.g. the pull quote example). */
  images?: string[]
}

export interface TBlock {
  id: string
  name: string
  subtitle?: string
  /** Page Details: page settings, not a block on the page. */
  settings?: boolean
  purpose: string
  /** Design example image keys from the Word doc, in doc order (files in assets/coe-template). */
  images: string[]
  /**
   * The matching frame in Figma "Coe-Website" (rendered to assets/coe-template/figma). Shown as the main
   * example when present. null: no frame was found for this block. Absent: not a block (Page Details).
   */
  figma?: { image: string; node: string; note?: string } | null
  items: TItem[]
  /** Explainer text, kept out of the way in "How to use this block". */
  guide?: TGuide[]
  /** The doc's lorem sample, shown collapsed. */
  sample?: string[]
  /** Planned in the composer, not in Coe's design yet: the hand-off to Figma. */
  draft?: boolean
}

export interface CoeTemplate {
  title: string
  blocks: TBlock[]
}

// ── Builders ────────────────────────────────────────────────────────────────

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
const f = (label: string, kind: FieldKind, extra: Partial<TField> = {}): TItem => ({ type: "field", id: slug(label), label, kind, ...extra })
const rf = (label: string, kind: FieldKind, extra: Partial<TField> = {}): TField => ({ id: slug(label), label, kind, ...extra })
const rep = (label: string, numbering: "after" | "no", shown: number, fields: TField[], extra: Partial<TRepeat> = {}): TItem => ({
  type: "repeat",
  id: slug(label) + "-rows",
  label,
  numbering,
  shown,
  max: shown,
  fields,
  ...extra,
})
const SHARED = () => f("Shared Block Reference Name to Use", "text")
const ITALIC = { direction: "Italicize word that will be emphasized", dirStyle: "inline" as const }
const SHORT = { direction: "Short sentence or two", dirStyle: "paren" as const }

// ── The template, in Word doc order ─────────────────────────────────────────

export const COE_TEMPLATE: CoeTemplate = {
  title: "Standard Content Template",
  blocks: [
    {
      id: "page-details",
      name: "Page Details",
      settings: true,
      purpose: "Page settings. Set in Omni CMS, not on the page.",
      images: [],
      items: [
        f("Page Title", "text", { direction: "Used for item name in CMS and URL", dirStyle: "paren" }),
        f("Browser Title", "text"),
        f("Navigation Title", "text", { direction: "Populates the breadcrumb and section menu", dirStyle: "paren" }),
        f("Hide from Section Nav", "yesno", { value: "No" }),
        f("Hide Section nav menu", "yesno", { value: "No" }),
        f("Current URL", "url"),
        f("New URL", "url"),
        f("Page Template for Migration", "text"),
        f("Meta Description", "paragraph", { direction: "Character Count 155", dirStyle: "paren", max: 155 }),
        f("SEO Keywords", "text"),
        f("Content Template", "text"),
        f("Audience", "text"),
        f("Next Journey Stop", "text"),
      ],
    },
    {
      id: "pathways-banner",
      figma: { image: "pathways-banner", node: "1:1856", note: `The closest frame is the "Interior Page, Kitchen Sink" header, not a video banner.` },
      name: "Pathways Banner",
      purpose: "At the top of each page. Holds the banner videos and short impact text.",
      images: ["pathways-banner"],
      items: [f("Video, Image, and Video Title", "image"), f("Banner Text: H1", "heading", ITALIC), f("Banner Subtext", "text", { max: 30 })],
    },
    {
      id: "image-banner",
      figma: { image: "image-banner", node: "1:2488" },
      name: "Image Banner",
      purpose: "Displays at the top of the page. Holds the banner image and text.",
      images: ["image-banner"],
      items: [f("Banner Image Details", "image"), f("Banner Text: H1", "heading", ITALIC)],
    },
    {
      id: "degree-banner",
      figma: { image: "degree-banner", node: "1:2593" },
      name: "Degree Banner",
      purpose: "Displays at the top of the page. Holds the banner image and text.",
      images: ["degree-banner"],
      items: [
        f("Banner Image Details", "image"),
        f("Eyebrow Text", "text"),
        f("Banner Text: H1", "heading", ITALIC),
        f("Banner Subtext", "text", { max: 30 }),
        f("Button Text", "text"),
        f("Button Link", "url"),
      ],
    },
    {
      id: "enhanced-intro",
      figma: { image: "enhanced-intro", node: "1:2110" },
      name: "Enhanced Intro Block",
      subtitle: "Likely Part of WYSIWYG",
      purpose:
        "Intro copy can be used at the top of pages to provide a strong emphasis on the opening copy. This might be a setting in the basic content block and not a separate component. Can use with or without H2. Can include button.",
      images: ["enhanced-intro-1", "enhanced-intro-2"],
      items: [f("H2", "heading"), f("Welcome Copy", "paragraph"), f("Button Text", "text"), f("Button URL", "url")],
    },
    {
      id: "basic-content",
      figma: { image: "basic-content", node: "1:2020" },
      name: "Basic Content Block/WYSIWYG",
      purpose: "Used to add headings, paragraphs, and lists outside of custom blocks.",
      images: [],
      items: [],
      guide: [
        {
          title: "Formatting within this field",
          points: [
            "[H#] Use brackets and note the heading level to be selected. Remove extra spaces.",
            "Text is entered and formatted using basic editor formatting (paragraphs, lists).",
            "Links are underlined with directions for the destination included in brackets",
          ],
        },
        {
          title: "Best practices for web content",
          points: ["Short sentences (max 25 syllables)", "Short paragraphs (30-45 words)", "Use subheads (every 3-4 paragraphs)", "Key ideas in the heads & subheads", "Frontload key info", "Shorter is better."],
        },
        { title: "Can include pull quote", images: ["basic-content-pull-quote"] },
      ],
      sample: [
        "[H2] This is a sample of an h2 heading",
        "Body Copy Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore sample external link [Link to: https://www.google.com] magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
        "• This is a sample of an unordered list",
        "• List item 2",
        "• List item 3",
        "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
        "[H3] Next heading level",
        "Body Copy Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore sample internal link [Link to: 2.0 Admissions] magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
        "• This is a sample of an unordered list",
        "• List item 2",
        "• List item 3",
        "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
        "[H4] Final heading",
        "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
      ],
    },
    {
      id: "program-card-set",
      figma: { image: "program-card-set", node: "1:1933" },
      name: "Program Card Set",
      purpose: "Provides a visual, easy way to highlight and navigate a selection of items. Add rows as needed.",
      images: ["program-card-set"],
      items: [
        SHARED(),
        f("Page H2", "heading", ITALIC),
        f("Optional Description Text", "paragraph"),
        rep("List Item", "after", 4, [rf("Text", "text"), rf("URL", "url")], { max: undefined, min: 1 }),
        f("Optional Special Link Text", "text"),
        f("Special Link URL", "url"),
      ],
    },
    {
      id: "two-three-column",
      figma: { image: "two-three-column", node: "1:1825" },
      name: "Two or Three Column",
      purpose:
        "To present a concise list of skills or opportunities that relate to the topic or major described on the current page. Can be used with one-col and a right-aligned element or lightcast.",
      images: ["two-three-column-1", "two-three-column-2", "two-three-column-3"],
      items: [
        SHARED(),
        f("H2 Text", "heading", { direction: "Italicize emphasized word", dirStyle: "inline" }),
        f("H3 Text", "heading"),
        f("Subtext", "paragraph"),
        f("Left Column List/Copy", "list", { direction: "indicate header if used", dirStyle: "paren" }),
        f("Middle Column List/Copy", "list", { direction: "indicate header if used", dirStyle: "paren" }),
        f("Right Column List/Copy", "list", { direction: "indicate header if used", dirStyle: "paren" }),
      ],
    },
    {
      id: "background-image-randomizer",
      figma: { image: "bg-randomizer", node: "1:1970" },
      name: "Background Image Randomizer",
      purpose: "Delivers a brand message with a rotating image and text highlight. Image is optional.",
      images: ["background-image-randomizer-1", "background-image-randomizer-2"],
      items: [
        SHARED(),
        f("Primary message", "text", { direction: "the words that do not change", dirStyle: "inline" }),
        rep("Rotating Term", "after", 2, [rf("Image Detail", "image"), rf("Text", "text")]),
        f("Button Text", "text"),
        f("Button Link", "url"),
      ],
    },
    {
      id: "image-showcase",
      figma: null,
      name: "Image Showcase",
      purpose:
        "Visual feature used to showcase something exciting/important on the page. Also, to break the vertical scroll. Usually includes a CTA button or link but does not need to. Up to three image links may be included.",
      images: ["image-showcase"],
      items: [
        SHARED(),
        f("Background Image Details", "image"),
        f("Feature Title", "heading", { max: 32 }),
        f("Description Text", "paragraph", SHORT),
        f("CTA Button Text", "text", { max: 20 }),
        f("CTA Button URL", "url"),
      ],
    },
    {
      id: "testimonial",
      figma: { image: "testimonial", node: "1:1972" },
      name: "Testimonial",
      purpose:
        "Visual feature used to showcase something exciting/important on the page. Also, to break the vertical scroll. Usually includes a CTA button or link but does not need to. An optional small image link may be included.",
      images: ["testimonial-1", "testimonial-2"],
      items: [
        SHARED(),
        f("Media Alignment", "choice", { options: ["Left", "Right"] }),
        f("Thumbnail Image Details", "image"),
        f("Quote/Feature Title", "heading", { max: 50 }),
        f("Description Text", "paragraph", { direction: "Short sentence or two, may include links", dirStyle: "paren" }),
        f("CTA Button Text", "text", { max: 10 }),
        f("CTA Button URL", "url"),
        f("Eyebrow Text", "text", { max: 22 }),
        f("Thumbnail URL", "url"),
      ],
    },
    {
      id: "timeline",
      figma: { image: "timeline", node: "1:1976" },
      name: "Timeline",
      purpose: "To show curriculum details",
      images: ["timeline"],
      items: [SHARED(), f("Feature Title (H2)", "heading"), f("Timeline Title (H3)", "heading"), rep("Slide No.", "after", 4, [rf("Title", "text", { max: 10 }), rf("Content", "paragraph")])],
    },
    {
      id: "accordion",
      figma: { image: "accordion", node: "1:2019" },
      name: "Accordion",
      purpose:
        "To present a limited set of categorized content and to hide that content, showing only the categories, until the user takes action to reveal the content. You can use most text styles within an accordion, but tables are problematic. Please check with the business analyst or strategist before putting a table in an accordion.",
      images: ["accordion"],
      items: [SHARED(), f("Feature Title", "heading"), f("Body Copy", "paragraph"), rep("Accordion", "no", 4, [rf("Accordion Title", "heading"), rf("Body Copy", "paragraph")])],
    },
    {
      id: "steps-feature",
      figma: { image: "steps-feature", node: "1:1967" },
      name: "Steps Feature",
      purpose: "To present a step-by-step process in an easily scannable way. Max number is five, minimum is two.",
      images: ["steps-feature"],
      items: [
        SHARED(),
        f("Feature Title", "heading"),
        f("Body Copy", "paragraph"),
        f("URL Text", "text"),
        rep("Step", "no", 4, [rf("Step Title", "heading"), rf("Body Copy", "paragraph")], { min: 2, max: 5 }),
      ],
    },
    {
      id: "vertical-video-feature",
      figma: { image: "vertical-video", node: "1:1962" },
      name: "Vertical Video Feature",
      purpose: "Can show one, two or three videos",
      images: ["vertical-video-feature"],
      items: [
        SHARED(),
        f("Feature Title", "heading"),
        f("Copy", "paragraph"),
        f("Button Text", "text"),
        f("Button Link", "url"),
        rep("Video", "after", 3, [rf("Details (with image)", "image"), rf("Text", "text")], { min: 1 }),
      ],
    },
    {
      id: "fact-feature",
      figma: { image: "fact-feature", node: "1:1975" },
      name: "Fact Feature",
      purpose: "This block allows you to present a list of elements visually.",
      images: ["fact-feature"],
      items: [SHARED(), f("H2 Text", "heading"), f("Subtext", "paragraph"), rep("Icon No.", "after", 6, [rf("Image Details", "image"), rf("Title and Text", "paragraph")])],
    },
    {
      id: "checkerboard",
      figma: { image: "checkerboard", node: "1:2016" },
      name: "Checkerboard",
      purpose: "Visual feature used to showcase something exciting/important on the page. Also, to break the vertical scroll. Usually includes a CTA button or link but does not need to.",
      images: ["checkerboard"],
      items: [
        SHARED(),
        f("Media Alignment", "choice", { options: ["Left", "Right"] }),
        f("Image Details", "image"),
        f("Feature Title", "heading", { max: 40 }),
        f("Description Text", "paragraph", SHORT),
        f("CTA Link Text", "text", { max: 22 }),
        f("CTA Link URL", "url"),
      ],
    },
    {
      id: "image-slide-showcase",
      figma: { image: "image-slide-showcase", node: "1:1958" },
      name: "Image Slide Showcase",
      purpose: "Affords a navigable interface for a set of images and copy. Feature title with optional subtext, links and eyebrow",
      images: ["image-slide-showcase"],
      items: [
        SHARED(),
        rep(
          "Slide",
          "after",
          1,
          [rf("Image Details", "image"), rf("Eyebrow Text", "text"), rf("Headline", "heading"), rf("Subtext", "paragraph"), rf("Link Text", "text"), rf("URL", "url")],
          { min: 1, max: undefined },
        ),
      ],
    },
    {
      id: "cards",
      figma: { image: "cards", node: "1:1938" },
      name: "Cards",
      purpose: "Used to highlight facts about the program, department, topic, etc. May be used without icon, text or link.",
      images: ["cards-1", "cards-2", "cards-3", "cards-4"],
      items: [
        SHARED(),
        f("Feature Title", "heading"),
        f("Description Text", "paragraph", SHORT),
        f("CTA Button Text", "text", { max: 20 }),
        f("CTA Button URL", "url"),
        rep("Factoid", "after", 2, [rf("Icon, Impact Text, or Image", "image"), rf("Description", "text", { max: 30 }), rf("Link Text", "text"), rf("Link URL", "url")], { max: undefined }),
      ],
    },
    {
      id: "table",
      figma: { image: "table", node: "1:1646" },
      name: "Table - WYSIWYG",
      purpose:
        "Matrix table uses both row and column headings (i.e., the user should read across a row and down a column to find the data at the intersection, for example, a final exam schedule where each row is a class meeting time, and each column is a class meeting day)\n\nVertical table uses column headings (i.e., the user should read down each column to find a coherent set of data, for example, Seminar Two’s reading list). Use only when row headings (labels) are not needed to understand the info that is read down from the column heading.\n\nHorizontal table uses row headings (i.e., the user should read across each row, for example, the date, time, and location of the event specified in the row header.) Use only when column headings (labels) are not needed to understand the info that is read across from the row heading.\n\nSimple Schedule uses row headers (i.e., the user should read across each row)",
      images: ["table"],
      items: [
        SHARED(),
        f("Table Type", "choice", { options: ["Matrix", "Vertical", "Horizontal", "Schedule"], direction: "Matrix, Vertical, Horizontal, Schedule", dirStyle: "paren" }),
        f("Title", "heading", { direction: "Max Character Count", dirStyle: "paren" }),
        f("Body Copy", "paragraph", { direction: "Max Character Count", dirStyle: "paren" }),
      ],
    },
  ],
}

export const FIGMA_FILE = "https://www.figma.com/design/6rzblHKPITyv01vhYO7Dlb/Coe-Website"
export const figmaUrl = (node: string) => `${FIGMA_FILE}?node-id=${node.replace(":", "-")}`

/** The blocks the Degree Detail page type is built from (Figma Degree Detail 1:2590). */
export const DEGREE_DETAIL_BLOCKS = ["degree-banner", "enhanced-intro", "fact-feature", "accordion", "testimonial", "timeline", "two-three-column", "cards"]

/** Rows a repeat group expands to in the Word doc wording. */
export function repeatRowLabel(r: TRepeat, n: number, field: TField): string {
  return r.numbering === "no" ? `${field.label} No. ${n}` : `${r.label} ${n} ${field.label}`
}

export function fieldCount(b: TBlock): number {
  return b.items.reduce((n, it) => n + (it.type === "field" ? 1 : it.fields.length), 0)
}

// ── Store ───────────────────────────────────────────────────────────────────

const KEY = "migration-hub:coe-template:v1"

function load(): CoeTemplate {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as CoeTemplate) : COE_TEMPLATE
  } catch {
    return COE_TEMPLATE
  }
}

let template: CoeTemplate = typeof sessionStorage === "undefined" ? COE_TEMPLATE : load()
const listeners = new Set<() => void>()

function emit() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(template))
  } catch {
    /* storage blocked: still works for this visit */
  }
  listeners.forEach((l) => l())
}

export function useCoeTemplate(): CoeTemplate {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => template,
    () => template,
  )
}

export function setCoeTemplate(fn: (t: CoeTemplate) => CoeTemplate) {
  template = fn(template)
  emit()
}

export function updateBlock(id: string, fn: (b: TBlock) => TBlock) {
  setCoeTemplate((t) => ({ ...t, blocks: t.blocks.map((b) => (b.id === id ? fn(b) : b)) }))
}

/** A new section planned in the composer. It joins the library flagged "Needs design". */
export function addDraftSection(name: string, purpose: string): string {
  const id = `new-${slug(name) || "section"}-${Date.now().toString(36).slice(-4)}`
  setCoeTemplate((t) => ({
    ...t,
    blocks: [...t.blocks, { id, name, purpose: purpose || "Purpose to be written.", images: [], items: [], draft: true }],
  }))
  return id
}

export function resetCoeTemplate() {
  template = COE_TEMPLATE
  emit()
}
