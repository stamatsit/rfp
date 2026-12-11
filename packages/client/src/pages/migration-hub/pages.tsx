/**
 * The page registry: every page in the migration, its template, where it is in the workflow and,
 * once written, a rendered preview in its real Figma template.
 *
 * Templates register a preview per page in PREVIEWS below. Nursing (BSN) is special: its status and
 * copy come from the live demo state, so it is handled in PagesView.
 */
import type { ReactNode } from "react"
import type { Tone } from "./ui"
import { CoeDirectoryTemplate } from "./coe-template/CoeDirectoryTemplate"
import { SIEMS, CROCKETT } from "./coe-template/directoryContent"
import { CoeNewsTemplate } from "./coe-template/CoeNewsTemplate"
import { NEWS_CONCENTRATIONS, NEWS_GOLDWATER } from "./coe-template/newsContent"

export type TemplateId = "degree-detail" | "directory-detail" | "news-article"

export const TEMPLATES: Record<TemplateId, { name: string; figma: string }> = {
  "degree-detail": { name: "Degree Detail", figma: "1:2590" },
  "directory-detail": { name: "Directory Detail", figma: "1:2070" },
  "news-article": { name: "News Article", figma: "1:1539" },
}

export type PageStatus = "writing" | "cm" | "client" | "ready" | "built" | "fix" | "passed" | "signed-off"

export const STATUS: Record<PageStatus, { label: string; tone: Tone; group: "progress" | "client" | "build" | "done" }> = {
  writing: { label: "Writing", tone: "gray", group: "progress" },
  cm: { label: "In CM review", tone: "blue", group: "progress" },
  client: { label: "With client", tone: "amber", group: "client" },
  ready: { label: "Ready to build", tone: "blue", group: "build" },
  built: { label: "Built, in QA", tone: "blue", group: "build" },
  fix: { label: "Fix requested", tone: "red", group: "build" },
  passed: { label: "QA passed", tone: "green", group: "done" },
  "signed-off": { label: "Signed off", tone: "green", group: "done" },
}

export interface ActivityItem {
  who: string
  what: string
  when: string
}

export interface PageRecord {
  id: string
  title: string
  section: string
  template: TemplateId
  oldUrl: string
  newUrl: string
  status: PageStatus
  owner: string
  updated: string
  version?: string
  activity: ActivityItem[]
}

/** Rendered previews keyed by page id. Each template adds its own entries. */
export const PREVIEWS: Record<string, () => ReactNode> = {
  "dir-siems": () => <CoeDirectoryTemplate content={SIEMS} />,
  "dir-crockett": () => <CoeDirectoryTemplate content={CROCKETT} />,
  "news-new-concentrations": () => <CoeNewsTemplate content={NEWS_CONCENTRATIONS} />,
  "news-goldwater": () => <CoeNewsTemplate content={NEWS_GOLDWATER} />,
}

/** Sample registry rows besides Nursing (BSN). Templates add their own pages here. */
export const PAGES: PageRecord[] = [
  {
    id: "dir-siems",
    title: "Kelly Siems",
    section: "Faculty & Staff Directory",
    template: "directory-detail",
    oldUrl: "/academics/majors-areas-study/nursing/faculty",
    newUrl: "/why-coe/faculty-staff-directory/kelly-siems",
    status: "signed-off",
    owner: "Debbie S.",
    updated: "Dec 4",
    version: "v3",
    activity: [
      { who: "Debbie S.", what: "Drafted from the Nursing faculty page", when: "Nov 24" },
      { who: "Crystal W.", what: "CM review: split bio into Teaching and Research Interests", when: "Nov 26" },
      { who: "Debbie S.", what: "Sent to client for review", when: "Dec 1" },
      { who: "Dr. Jennifer H.", what: "Approved with no changes", when: "Dec 3" },
      { who: "Debbie S.", what: "Signed off", when: "Dec 4" },
    ],
  },
  {
    id: "dir-crockett",
    title: "Katie Crockett",
    section: "Faculty & Staff Directory",
    template: "directory-detail",
    oldUrl: "/academics/majors-areas-study/nursing/faculty",
    newUrl: "/why-coe/faculty-staff-directory/katie-crockett",
    status: "client",
    owner: "Debbie S.",
    updated: "Dec 4",
    version: "v2",
    activity: [
      { who: "Debbie S.", what: "Drafted from the Nursing faculty page", when: "Nov 25" },
      { who: "Crystal W.", what: "CM review: approved", when: "Dec 2" },
      { who: "Debbie S.", what: "Sent to client for review", when: "Dec 4" },
    ],
  },
  {
    id: "news-new-concentrations",
    title: "Coe College adds three new academic concentrations to meet workforce needs",
    section: "News",
    template: "news-article",
    oldUrl: "/why-coe/news/coe-news/coe-college-adds-three-new-academic-concentrations-meet-workforce-needs",
    newUrl: "/news/coe-college-adds-three-new-academic-concentrations",
    status: "signed-off",
    owner: "Brian M.",
    updated: "Dec 5",
    version: "v2",
    activity: [
      { who: "Brian M.", what: "Moved article copy and photo from coe.edu", when: "Nov 21" },
      { who: "Crystal W.", what: "CM review: pulled the Provost quote into the blockquote", when: "Nov 24" },
      { who: "Brian M.", what: "Sent to client for review", when: "Dec 1" },
      { who: "Dr. Jennifer H.", what: "Approved with no changes", when: "Dec 4" },
      { who: "Brian M.", what: "Signed off", when: "Dec 5" },
    ],
  },
  {
    id: "news-goldwater",
    title: "Persistence does pay off: Gabrielsson earns a Goldwater scholarship",
    section: "News",
    template: "news-article",
    oldUrl: "/why-coe/news/coe-news/persistence-does-pay-gabrielsson-earns-goldwater-scholarship",
    newUrl: "/news/persistence-does-pay-gabrielsson-earns-goldwater-scholarship",
    status: "passed",
    owner: "Brian M.",
    updated: "Dec 9",
    version: "v1",
    activity: [
      { who: "Brian M.", what: "Moved article copy and both photos from coe.edu", when: "Dec 2" },
      { who: "Crystal W.", what: "CM review: approved, kept the source spelling in paragraph 8", when: "Dec 3" },
      { who: "Brian M.", what: "Built in the News Article template", when: "Dec 8" },
      { who: "QA", what: "QA passed: links, alt text and headings", when: "Dec 9" },
    ],
  },
]
