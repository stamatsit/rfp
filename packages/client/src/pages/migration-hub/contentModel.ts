/**
 * Content models: the page structure a content strategist plans BEFORE design.
 * Each page type lists its sections and slots, with a character limit, guidance and an example for
 * writers. Purposes, directions and limits come from Coe's content template where it has them; nothing
 * is invented. Examples are the copy in Coe's current Figma templates (Nursing, Kelly Siems, the Goldwater story).
 * Template Studio edits these; the copy editor reads them, so a limit changed in the Studio
 * shows up in the writer's counter straight away. Saved per browser tab (sessionStorage), sample data.
 */
import { useSyncExternalStore } from "react"

export type SlotType = "heading" | "short" | "paragraph" | "list" | "quote" | "stat" | "link" | "image"

export const SLOT_TYPES: { id: SlotType; label: string; hint: string }[] = [
  { id: "heading", label: "Heading", hint: "H1 to H4" },
  { id: "short", label: "Short text", hint: "Labels, names" },
  { id: "paragraph", label: "Paragraph", hint: "Body copy" },
  { id: "list", label: "List", hint: "One item per line" },
  { id: "quote", label: "Quote", hint: "Sourced words" },
  { id: "stat", label: "Stat", hint: "Number and label" },
  { id: "link", label: "Button or link", hint: "Call to action" },
  { id: "image", label: "Image", hint: "Photo and alt text" },
]

export interface ModelSlot {
  id: string
  label: string
  type: SlotType
  /** Character limit (per line for lists). Undefined means no limit. */
  max?: number
  required: boolean
  guidance: string
  example: string
  /** Copy-editor field path this slot drives; `*` matches a repeat index. */
  path?: string
  /** The field's direction, quoted from Coe's content template. */
  direction?: string
  /** Something the team still has to decide, e.g. a limit the template and the Figma design disagree on. */
  note?: string
}

export interface ModelSection {
  id: string
  title: string
  purpose: string
  slots: ModelSlot[]
  /** Name of the matching block in Coe's content template, when the purpose is quoted from it. */
  block?: string
  /** Writing tips from Coe's content template. */
  tips?: string[]
  /** "Repeats 3 to 6 times" style note for card and accordion groups. */
  repeat?: { label: string; min: number; max: number }
}

export type ModelStatus = "draft" | "cm" | "design" | "designed"

export const MODEL_STATUS: Record<ModelStatus, { label: string; tone: "gray" | "blue" | "amber" | "green" }> = {
  draft: { label: "Drafting", tone: "gray" },
  cm: { label: "With CM", tone: "blue" },
  design: { label: "In design", tone: "amber" },
  designed: { label: "Designed", tone: "green" },
}

export interface ContentModel {
  id: string
  name: string
  description: string
  status: ModelStatus
  /** Figma frame once designed. */
  figma?: string
  /** Pages in the Coe registry that use this type. */
  pages: number
  owner: string
  updated: string
  sections: ModelSection[]
}

const s = (id: string, label: string, type: SlotType, max: number | undefined, guidance: string, example: string, path?: string, required = true): ModelSlot => ({
  id,
  label,
  type,
  max,
  required,
  guidance,
  example,
  path,
})

const ITALIC = " Wrap one small word in *asterisks* for the italic accent, never the key noun."

const DEGREE_DETAIL_BASE: ContentModel = {
  id: "degree-detail",
  name: "Degree Detail",
  description: "One page per major or degree. Answers what you study, why Coe, and where it leads.",
  status: "designed",
  figma: "1:2590",
  pages: 65,
  owner: "Crystal W.",
  updated: "Dec 2",
  sections: [
    {
      id: "banner",
      title: "Degree Banner",
      purpose: "Name the degree and give one reason to keep reading.",
      slots: [
        s("format", "Format", "short", undefined, "Delivery format, starting with \"Format:\".", "Format: In-Person", "banner.format"),
        s("h1", "H1 (degree name)", "heading", undefined, "The official degree name, in title case." + ITALIC, "Bachelor *of* Science *in* Nursing", "banner.h1"),
        s("description", "Description", "paragraph", undefined, "One sentence. What the student gets, in plain words. No program jargon.", "Prepare for a career in healthcare with a nursing degree that pairs clinical practice at Cedar Rapids hospitals with the close mentorship of a small college.", "banner.description"),
        s("button", "Button", "link", undefined, "The primary action. Keep the site standard unless the CM agrees otherwise.", "Request Information", "banner.button"),
        s("image", "Banner photo", "image", undefined, "A real Coe student in the field, not a stock photo. Alt text describes the scene.", "Nursing student in scrubs caring for a patient"),
      ],
    },
    {
      id: "intro",
      title: "Intro",
      purpose: "The promise of the program in a heading and a short paragraph.",
      slots: [
        s("h2", "H2", "heading", undefined, "A short benefit statement, five words or fewer." + ITALIC, "Become *a* Nursing Leader", "intro.h2"),
        s("body", "Body", "paragraph", undefined, "Two to four sentences. Lead with the outcome, then how Coe gets the student there. Say \"Admission\", never \"Admissions\".", "The Nursing program at Coe College prepares students for the NCLEX-RN examination through clinical rotations, faculty mentorship and community partnerships.", "intro.body"),
      ],
    },
    {
      id: "facts",
      title: "Fact Feature",
      purpose: "Six proof points a skimmer can take in at a glance.",
      repeat: { label: "Fact", min: 3, max: 6 },
      slots: [
        s("heading", "H3", "heading", undefined, "A question the student is asking, in title case.", "Why Study Nursing at Coe?", "facts.heading"),
        s("description", "Description", "paragraph", undefined, "One or two sentences that set up the facts below.", "Through a combination of rigorous science coursework and supervised clinical practice, Coe's nursing program prepares you to deliver safe, compassionate care.", "facts.description"),
        s("fact", "Fact", "paragraph", undefined, "One concrete, checkable claim per fact. Spell out \"percent\".", "Practice patient care in the simulation lab before you work with real patients", "facts.items.*.text"),
      ],
    },
    {
      id: "learn",
      title: "Accordions",
      purpose: "What and how the student learns, in expandable detail.",
      repeat: { label: "Accordion item", min: 2, max: 6 },
      slots: [
        s("heading", "H2", "heading", undefined, "Section heading." + ITALIC, "What *and* How You'll Learn", "learn.heading"),
        s("description", "Description", "paragraph", undefined, "One or two sentences introducing the items.", "Build a strong foundation in the natural and social sciences, then take your learning further through nursing coursework and clinical practice.", "learn.description"),
        s("title", "Item title", "heading", undefined, "A short label the student would scan for.", "Course Requirements", "learn.items.*.title"),
        s("body", "Item body", "paragraph", undefined, "Two or three sentences. Link to the catalog instead of listing every course.", "Rotate through medical-surgical, pediatric, maternal health, mental health and community settings, supervised by Coe faculty and practicing nurses.", "learn.items.*.body"),
      ],
    },
    {
      id: "testimonial",
      title: "Testimonial",
      purpose: "One real student or alum, in their own words.",
      slots: [
        s("name", "Name and class year", "short", undefined, "Full name, then the class year with a curly apostrophe.", "Cierra Nickerson, ’19", "testimonial.name"),
        s("quote", "Quote", "quote", undefined, "Their exact words, with permission on file. Never edit a quote.", "“Coe provides me with so many connections and an amazing nursing program, giving me zero fear of an unsuccessful future.”", "testimonial.quote"),
        s("body", "Body", "quote", undefined, "One or two sentences of context: award, job or grad school.", "Cierra is the 2018 recipient of the Sigma Theta Tau Nursing Education Prize.", "testimonial.body"),
        s("cta", "Link text", "link", undefined, "\"Read <first name>’s Story\".", "Read Cierra’s Story", "testimonial.cta"),
      ],
    },
    {
      id: "plan",
      title: "Timeline: Four Year Plan",
      purpose: "A sample path, year by year. Not a contract.",
      repeat: { label: "Year", min: 4, max: 4 },
      slots: [
        s("heading", "H2", "heading", undefined, "Keep \"Four Year Plan\" unless the program is shorter.", "Four Year Plan", "plan.heading"),
        s("courses", "Courses for the year", "list", undefined, "Three to six courses, one per line, code first. Take them from the current catalog.", "NUR-300 Art and Science of Nursing", "plan.years.*.courses"),
      ],
    },
    {
      id: "careers",
      title: "Career & Success Outcomes",
      purpose: "Where graduates go, with proof.",
      slots: [
        s("h3", "H3", "heading", undefined, "An outcome headline in title case.", "Nursing Careers Start in Clinicals", "careers.h3"),
        s("body", "Body", "paragraph", undefined, "Two sentences connecting the program to outcomes.", "The combination of classroom learning and hands-on clinical practice prepares Coe nursing students for meaningful careers.", "careers.body"),
        s("pathsHeading", "Paths H4", "heading", undefined, "Usually \"Career Paths\".", "Career Paths", "careers.pathsHeading"),
        s("paths", "Career paths", "list", undefined, "Five to eight job titles, one per line.", "Registered Nurse", "careers.paths"),
        s("outcomesHeading", "Outcomes H4", "heading", undefined, "No \"and\" in headings: use an ampersand.", "Opportunities & Outcomes", "careers.outcomesHeading"),
        s("outcomes", "Outcomes", "list", undefined, "Two to four proof points with a source.", "Top 25 Best Private Schools for Internships, The Princeton Review", "careers.outcomes"),
      ],
    },
    {
      id: "faculty",
      title: "Cards: Faculty",
      purpose: "Why the faculty matter, in four cards.",
      repeat: { label: "Card", min: 4, max: 4 },
      slots: [
        s("heading", "H3", "heading", undefined, "Title case.", "Faculty: Clinical Expertise Meets Classroom Mentorship", "faculty.heading"),
        s("description", "Description", "paragraph", undefined, "One sentence.", "Learn from faculty who bring a combination of academic expertise, clinical experience and a commitment to student success.", "faculty.description"),
        s("value", "Card stat", "stat", undefined, "A short number or phrase. Stat cards may use % and #.", "#18", "faculty.cards.*.value", false),
        s("text", "Card text", "short", undefined, "What the stat means, in under ten words.", "Most accessible professors in the U.S.", "faculty.cards.*.text"),
        s("link", "Link text", "link", undefined, "Points to the department's faculty list.", "Meet Our Faculty", "faculty.link"),
      ],
    },
  ],
}

// ── Coe's content template (coe-content-template.docx), mapped onto Degree Detail ─────────

/** Where the directions below come from, shown beside them so writers know they are Coe's words. */
export const COE_TEMPLATE_SOURCE = "Coe content template"

const WEB_TIPS = [
  "Short sentences (max 25 syllables)",
  "Short paragraphs (30 to 45 words)",
  "Use subheads (every 3 to 4 paragraphs)",
  "Key ideas in the heads and subheads",
  "Frontload key info",
  "Shorter is better.",
]

/** Each section's matching block in the Coe template, with the template's Block Purpose. */
const COE_BLOCKS: Record<string, { block: string; purpose: string; tips?: string[] }> = {
  banner: { block: "Degree Banner", purpose: "Displays at the top of the page. Holds the banner image and text." },
  intro: {
    block: "Enhanced Intro Block",
    purpose: "Intro copy can be used at the top of pages to provide a strong emphasis on the opening copy. Can use with or without H2. Can include button.",
    tips: WEB_TIPS,
  },
  facts: { block: "Fact Feature", purpose: "This block allows you to present a list of elements visually." },
  learn: {
    block: "Accordion",
    purpose:
      "To present a limited set of categorized content and to hide that content, showing only the categories, until the user takes action to reveal the content. You can use most text styles within an accordion, but tables are problematic. Please check with the business analyst or strategist before putting a table in an accordion.",
    tips: WEB_TIPS,
  },
  testimonial: {
    block: "Testimonial",
    purpose: "Visual feature used to showcase something exciting/important on the page. Also, to break the vertical scroll. Usually includes a CTA button or link but does not need to.",
  },
  plan: { block: "Timeline", purpose: "To show curriculum details." },
  careers: {
    block: "Two or Three Column",
    purpose: "To present a concise list of skills or opportunities that relate to the topic or major described on the current page. Can be used with one-col and a right-aligned element or Lightcast.",
  },
  faculty: { block: "Cards", purpose: "Used to highlight facts about the program, department, topic, etc. May be used without icon, text or link." },
}

/**
 * Field directions from the Coe template. A limit is set only where the template states one AND the
 * Figma design agrees; where they disagree, the limit is a note for the team instead of a red counter.
 */
const COE_FIELDS: Record<string, { direction?: string; max?: number; note?: string }> = {
  "banner.format": { direction: "Eyebrow Text" },
  "banner.h1": { direction: "Banner Text: H1. Italicize word that will be emphasized." },
  "banner.description": {
    direction: "Banner Subtext",
    note: "Limit to confirm: the Coe template says Banner Subtext max 30 characters, but the Figma Degree Detail banner holds a 157 character sentence.",
  },
  "banner.button": { direction: "Button Text" },
  "intro.h2": { direction: "H2. Can use with or without H2." },
  "intro.body": { direction: "Welcome Copy" },
  "facts.heading": { direction: "H2 Text" },
  "facts.description": { direction: "Subtext" },
  "facts.items.*.text": { direction: "Icon Title and Text" },
  "learn.heading": {
    direction: "Feature Title",
    note: "Italics to confirm: Coe's builder instructions say \"and\" is not italicized because subheads use \"&\", but the Figma heading italicizes \"and\".",
  },
  "learn.description": { direction: "Body Copy" },
  "learn.items.*.title": { direction: "Accordion Title" },
  "learn.items.*.body": { direction: "Body Copy" },
  "testimonial.name": { direction: "Eyebrow Text (Max Character Count 22)", max: 22 },
  "testimonial.quote": {
    direction: "Quote/Feature Title",
    note: "Limit to confirm: the Coe template says Quote/Feature Title max 50 characters; the Figma quote runs about 120.",
  },
  "testimonial.body": { direction: "Description Text (Short sentence or two, may include links)" },
  "testimonial.cta": {
    direction: "CTA Button Text",
    note: "Limit to confirm: the Coe template says CTA Button Text max 10 characters; \"Read Cierra’s Story\" in the Figma design is 19.",
  },
  "plan.heading": { direction: "Feature Title (H2)" },
  "plan.years.*.courses": { direction: "Slide Content. Slide titles (First Year to Fourth Year) are set by the template." },
  "careers.h3": { direction: "H3 Text" },
  "careers.body": { direction: "Subtext" },
  "careers.paths": { direction: "Left Column List (indicate header if used)" },
  "careers.outcomes": { direction: "Middle Column List (indicate header if used)" },
  "faculty.heading": { direction: "Feature Title" },
  "faculty.description": { direction: "Description Text (Short sentence or two)" },
  "faculty.cards.*.value": { direction: "Factoid Impact Text" },
  "faculty.cards.*.text": {
    direction: "Factoid Description",
    note: "Limit to confirm: the Coe template says Factoid Description max 30 characters; the Figma cards run up to 38.",
  },
  "faculty.link": { direction: "CTA Button Text (Max Character Count 20)", max: 20 },
}

function withCoeTemplate(m: ContentModel): ContentModel {
  return {
    ...m,
    sections: m.sections.map((sec) => {
      const b = COE_BLOCKS[sec.id]
      return {
        ...sec,
        ...(b ? { purpose: b.purpose, block: b.block, tips: b.tips } : {}),
        slots: sec.slots.map((sl) => {
          const f = sl.path ? COE_FIELDS[sl.path] : undefined
          return f ? { ...sl, direction: f.direction, note: f.note, max: f.max ?? sl.max } : sl
        }),
      }
    }),
  }
}

export const DEGREE_DETAIL: ContentModel = withCoeTemplate(DEGREE_DETAIL_BASE)

const DIRECTORY_DETAIL: ContentModel = {
  id: "directory-detail",
  name: "Directory Detail",
  description: "One page per faculty or staff member. Who they are and how to reach them.",
  status: "designed",
  figma: "1:2070",
  pages: 212,
  owner: "Debbie S.",
  updated: "Nov 21",
  sections: [
    {
      id: "header",
      title: "Profile Header",
      purpose: "Name, role and contact details.",
      slots: [
        s("type", "Eyebrow", "short", undefined, "Faculty or Staff.", "Faculty"),
        s("name", "Name", "heading", undefined, "Preferred full name, no titles.", "Kelly Siems"),
        s("dept", "Department", "short", undefined, "As listed in the directory.", "Nursing"),
        s("title", "Job title", "short", undefined, "Official title from HR.", "Associate Professor of Nursing"),
        s("photo", "Headshot", "image", undefined, "Square headshot, at least 800px.", "Portrait of Dr. Kelly Siems"),
      ],
    },
    {
      id: "about",
      title: "About",
      purpose: "A short, human bio.",
      slots: [
        s("lede", "Lede", "paragraph", undefined, "One sentence in large type: their expertise.", "Kelly’s clinical expertise extends from medical-surgical, dialysis, community health and home health nursing."),
        s("bio", "Bio", "paragraph", undefined, "Two or three short paragraphs. Third person, first name after the first mention.", "She enjoyed serving as a preceptor for new nurses on her unit at Mercy Medical Center as well as participating in the preceptorship program for students from Kirkwood, Mt. Mercy and Coe College."),
      ],
    },
    {
      id: "education",
      title: "Education",
      purpose: "Degrees, newest first.",
      slots: [s("degrees", "Degrees", "list", undefined, "Degree, institution. One per line.", "DNP, Clarke University")],
    },
  ],
}

const NEWS_ARTICLE: ContentModel = {
  id: "news-article",
  name: "News Article",
  description: "Stories for the newsroom. Written by Marketing, published weekly.",
  status: "designed",
  figma: "1:1539",
  pages: 96,
  owner: "Brian M.",
  updated: "Nov 18",
  sections: [
    {
      id: "header",
      title: "Article Header",
      purpose: "Headline and date.",
      slots: [
        s("headline", "Headline", "heading", undefined, "Sentence case. Lead with the news, not the college name.", "Persistence does pay off: Gabrielsson earns a Goldwater scholarship"),
        s("date", "Date", "short", undefined, "Month, day, year.", "Apr 21, 2026"),
      ],
    },
    {
      id: "body",
      title: "Story",
      purpose: "The article itself.",
      slots: [
        s("lede", "Lede", "paragraph", undefined, "One or two sentences. Who, what and why it matters.", "For Rebecca Gabrielsson ’27, the path to one of the nation’s most prestigious undergraduate awards was an exercise in persistence."),
        s("photo", "Feature photo", "image", undefined, "Landscape or portrait, with a caption and alt text.", "Rebecca Gabrielsson selfie"),
        s("body", "Body", "paragraph", undefined, "Short paragraphs. Subheads every four or five paragraphs.", "In April, the Barry Goldwater Scholarship and Excellence in Education Foundation announced Gabrielsson as a 2026 Goldwater Scholar."),
      ],
    },
  ],
}

/** A page type still being planned: no design yet. This is where Template Studio starts. */
const SCHOLARSHIP_DETAIL: ContentModel = {
  id: "scholarship-detail",
  name: "Scholarship Detail",
  description: "One page per named scholarship. Who qualifies, how much and how to apply.",
  status: "draft",
  pages: 25,
  owner: "Crystal W.",
  updated: "Today",
  sections: [
    {
      id: "banner",
      title: "Banner",
      purpose: "Name the scholarship and its value.",
      slots: [
        s("name", "Scholarship name", "heading", undefined, "The official name, in title case.", "Trustee Scholarship"),
        s("amount", "Award amount", "stat", undefined, "A range or a fixed amount, per year.", "Up to $26,000 a year"),
      ],
    },
    {
      id: "eligibility",
      title: "Who Qualifies",
      purpose: "The criteria, in a scannable list.",
      slots: [
        s("intro", "Intro", "paragraph", undefined, "One sentence on who this is for.", "For first-year students with a strong academic record."),
        s("criteria", "Criteria", "list", undefined, "Three to five criteria, one per line.", "Minimum 3.5 high school GPA"),
      ],
    },
  ],
}

const INITIAL: ContentModel[] = [DEGREE_DETAIL, DIRECTORY_DETAIL, NEWS_ARTICLE, SCHOLARSHIP_DETAIL]

// ── Store ───────────────────────────────────────────────────────────────────

const KEY = "migration-hub:models:v2"

function load(): ContentModel[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ContentModel[]) : INITIAL
  } catch {
    return INITIAL
  }
}

let models: ContentModel[] = typeof sessionStorage === "undefined" ? INITIAL : load()
const listeners = new Set<() => void>()

function emit() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(models))
  } catch {
    /* storage blocked: still works for this visit */
  }
  listeners.forEach((l) => l())
}

export function useModels(): ContentModel[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => models,
    () => models,
  )
}

export function setModels(fn: (m: ContentModel[]) => ContentModel[]) {
  models = fn(models)
  emit()
}

export function updateModel(id: string, fn: (m: ContentModel) => ContentModel) {
  setModels((ms) => ms.map((m) => (m.id === id ? fn(m) : m)))
}

export function resetModels() {
  models = INITIAL
  emit()
}

// ── Lookups for the copy editor ─────────────────────────────────────────────

const matches = (pattern: string, path: string) => {
  const a = pattern.split(".")
  const b = path.split(".")
  return a.length === b.length && a.every((k, i) => k === "*" || k === b[i])
}

/** The Degree Detail slot that governs a copy-editor field path. */
export function slotFor(ms: ContentModel[], path: string): ModelSlot | undefined {
  const model = ms.find((m) => m.id === "degree-detail")
  for (const sec of model?.sections ?? []) for (const slot of sec.slots) if (slot.path && matches(slot.path, path)) return slot
  return undefined
}

// ── What the Nursing page says today (coe.edu, fetched Dec 10, 2026) ────────

export const LEGACY_URL = "coe.edu/academics/majors-areas-study/nursing"

/** Old copy mapped to the field it most likely feeds. Writers pull it in with one click. */
export const LEGACY_BY_PATH: Record<string, string> = {
  "banner.h1": "Nursing",
  "banner.description": "Coe’s nursing program is elite, selective, connected and known for educating outstanding nurses.",
  "banner.button": "Request Info",
  "intro.h2": "Why Nursing at Coe College?",
  "intro.body":
    "As a nursing student earning a Bachelor of Science in Nursing, you will complete three full terms of 1:1 clinical practice with a registered nurse and meet on-site with faculty to discuss your clinical experience in real time.",
  "facts.description":
    "Nursing class sizes are small, allowing for individual attention and learning. Classrooms are highly interactive, promoting opportunities for critical thinking. Nursing faculty have doctoral degrees and are experienced educators and health care providers.",
  "facts.items.3.text": "Our program offers a new ATI comprehensive review course to prepare for the NCLEX exam and produces consistent pass rates well above the national benchmark.",
  "learn.items.0.body": "This is a sample four-year Bachelor of Science in Nursing course list. 32.8 Course Credits for graduation.",
  "learn.items.1.body":
    "In addition to the two high quality hospitals within walking distance of Coe (and many within a 30-minute commute), clinical experiences take place in a variety of settings in specialty units such as intensive care, emergency, surgical, mental health, NICU, peds, labor & delivery, care coordinator as well as health-focused study abroad opportunities.",
  "testimonial.name": "Cierra Nickerson ’19",
  "testimonial.quote": "“Coe provides me with so many connections and an amazing nursing program, giving me zero fear of an unsuccessful future.”",
  "testimonial.body":
    "Cierra is the 2018 recipient of the Sigma Theta Tau Nursing Education Prize honoring an outstanding junior who has demonstrated excellence in scholarship, leadership potential, commitment to professional nursing and clinical excellence.",
  "plan.years.0.courses": "FYS Course (Writing Emphasis)\nBIO-100 Human Biology\nPSY-100 Introductory Psychology\nCHM-111 Introduction to Organic and Biological Chemistry\nSOC-107 Introductory Sociology",
  "plan.years.1.courses": "BIO-215 Human Anatomy and Lab\nBIO-225 Human Physiology\nSTA-100 and STA-110 Statistical Reasoning I and II\nNUR-200 Nursing Issues II",
  "plan.years.2.courses": "NUR-315 Pathophysiology and Assessment\nNUR-300 Art and Science of Nursing\nNUR-355 Introductory Concepts in Nursing\nNUR-345 Mental Health Nursing\nNUR-360 Pharmacological Principles",
  "plan.years.3.courses": "NUR-415 Advanced Concepts in Nursing\nNUR-430 Community and Population Oriented Nursing\nNUR-455 Leadership and Contemporary Issues in Nursing\nNUR-495 Maternal Newborn Nursing",
  "careers.body":
    "Coe's nursing program is uniquely designed to facilitate a smooth transition into an RN position, nurse residency or graduate school. Our graduates are highly sought after because of outstanding clinical experience and professionalism.",
}

/** The whole old page, in reading order, for the "Old page" panel. */
export const LEGACY_BLOCKS: { heading: string; text: string }[] = [
  { heading: "Why Nursing at Coe College?", text: "Coe’s nursing program is elite, selective, connected and known for educating outstanding nurses." },
  { heading: "", text: LEGACY_BY_PATH["intro.body"]! + " " + LEGACY_BY_PATH["learn.items.1.body"]! },
  { heading: "", text: LEGACY_BY_PATH["facts.description"]! },
  { heading: "", text: LEGACY_BY_PATH["facts.items.3.text"]! + " " + LEGACY_BY_PATH["careers.body"]! },
  {
    heading: "Coe College Nursing Core Values",
    text: "Excellence: evidence based, competence, safety\nProfessionalism: accountability, civility, communication\nSocial Justice: access, student belonging, community\nHealth: well-being, advocacy, person centered\nInnovation: curiosity, learning, open mindedness",
  },
  { heading: "Ready for Success", text: LEGACY_BY_PATH["testimonial.quote"]! + " " + LEGACY_BY_PATH["testimonial.body"]! },
  { heading: "Course Requirements", text: "This is a sample four-year Bachelor of Science in Nursing course list. 32.8 Course Credits for graduation. A minimum of one elective course must be a writing emphasis course." },
]
