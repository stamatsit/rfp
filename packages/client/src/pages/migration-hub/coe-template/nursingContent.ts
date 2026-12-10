/**
 * Nursing (BSN) copy written into the Coe "Degree Detail" Figma template
 * (file "Coe-Website", frame 1:2590). Every key maps to a slot in that frame;
 * nothing here exists that the template does not have (no meta description).
 *
 * Sample copy for the mockup, except the testimonial: Cierra Nickerson's photo,
 * name and quote are published on coe.edu's current Nursing page, used verbatim.
 *
 * `*word*` marks an EB Garamond italic accent. Draft values carry deliberate
 * style errors; FIXES holds what each check's fix changes the field to.
 */
import type { LucideIcon } from "lucide-react"
import { Stethoscope, Building2, HeartPulse, GraduationCap, Users, Award, Sprout } from "lucide-react"
import nursingBanner from "./assets/nursing-banner.jpg"
import cierraPhoto from "./assets/cierra-nickerson.jpg"

export type Accent = "crimson" | "gold" | "teal"

export type FacultyCard =
  | { kind: "stat"; value: string; text: string; color: Accent }
  | { kind: "icon"; icon: LucideIcon; text: string; color: Accent }

export interface DegreeContent {
  alert: string
  banner: { format: string; h1: string; description: string; button: string; image: string }
  breadcrumb: { parent: string; current: string }
  intro: { h2: string; body: string }
  facts: { heading: string; description: string; items: { icon: LucideIcon; color: Accent; text: string }[] }
  learn: { heading: string; description: string; items: { title: string; body: string }[] }
  testimonial: { name: string; quote: string; body: string; cta: string; photo: string }
  plan: { heading: string; years: { title: string; courses: string[] }[] }
  careers: { heading: string; h3: string; body: string; pathsHeading: string; paths: string[]; outcomesHeading: string; outcomes: string[] }
  faculty: { heading: string; description: string; cards: FacultyCard[]; link: string }
}

export const NURSING_DRAFT: DegreeContent = {
  alert: "Celebrate the class of 2026. Graduation Weekend Info",
  banner: {
    format: "Format: In-Person",
    h1: "Bachelor *of* Science *in* Nursing",
    description:
      "Prepare for a career in healthcare with a nursing degree that pairs clinical practice at Cedar Rapids hospitals with the close mentorship of a small college.",
    button: "Request Information",
    image: nursingBanner,
  },
  breadcrumb: { parent: "Nursing", current: "Bachelor of Science in Nursing" },
  intro: {
    // ERROR: italic accent on the key noun
    h2: "Become *Nursing* Leader",
    // ERRORS: Oxford comma, "Admissions"
    body:
      "The Nursing program at Coe College prepares students for the NCLEX-RN examination through clinical rotations, faculty mentorship, and community partnerships. Students complete their coursework in four years and enter the workforce ready to serve. Contact the Admissions office to learn more about our program requirements.",
  },
  facts: {
    heading: "Why Study Nursing at Coe?",
    description:
      "Through a combination of rigorous science coursework and supervised clinical practice, Coe's nursing program prepares you to deliver safe, compassionate care in a rapidly changing healthcare system.",
    items: [
      { icon: Stethoscope, color: "crimson", text: "Begin clinical rotations in your junior year at hospitals and clinics across Cedar Rapids" },
      { icon: Building2, color: "gold", text: "Practice patient care in the simulation lab before you work with real patients" },
      { icon: HeartPulse, color: "teal", text: "Develop clinical judgment, communication and leadership skills employers look for in new nurses." },
      // ERROR: % in body copy
      { icon: GraduationCap, color: "crimson", text: "Graduate ready for the NCLEX-RN exam, with a 95% first-time pass rate among recent graduates." },
      { icon: Users, color: "gold", text: "Learn in small cohorts where faculty know your name, your goals and your clinical strengths." },
      { icon: Award, color: "teal", text: "Coe has the #18 Most Accessible Professors in the nation, according to The Princeton Review." },
    ],
  },
  learn: {
    heading: "What *and* How You'll Learn",
    description:
      "Build a strong foundation in the natural and social sciences, then take your learning further through nursing coursework, clinical practice and opportunities to get involved beyond the classroom.",
    items: [
      { title: "Course Requirements", body: "Complete 128 credit hours including biology, chemistry, anatomy and nursing science courses. Clinical rotations begin in your junior year at local hospitals and clinics." },
      { title: "Clinical Experience", body: "Rotate through medical-surgical, pediatric, maternal health, mental health and community settings, supervised by Coe faculty and practicing nurses." },
      { title: "Get Involved", body: "Join the Student Nurses Association, volunteer at community health events and connect with nursing honor society members." },
      { title: "Degree Details", body: "Applicants need a minimum 3.0 GPA, completion of prerequisite courses (Anatomy and Physiology I and II, Microbiology, Statistics) and a successful interview with the nursing faculty." },
    ],
  },
  testimonial: {
    name: "Cierra Nickerson, ’19",
    quote: "“Coe provides me with so many connections and an amazing nursing program, giving me zero fear of an unsuccessful future.”",
    body:
      "Cierra is the 2018 recipient of the Sigma Theta Tau Nursing Education Prize honoring an outstanding junior who has demonstrated excellence in scholarship, leadership potential, commitment to professional nursing and clinical excellence.",
    cta: "Read Cierra’s Story",
    photo: cierraPhoto,
  },
  plan: {
    heading: "Four Year Plan",
    years: [
      { title: "First Year", courses: ["BIO-145 Human Anatomy and Physiology I", "CHM-121 General Chemistry", "PSY-105 Introduction to Psychology"] },
      { title: "Second Year", courses: ["BIO-245 Microbiology", "NUR-200 Foundations of Nursing", "MTH-115 Statistics"] },
      { title: "Third Year", courses: ["NUR-310 Adult Health Nursing I", "NUR-320 Pharmacology", "NUR-330 Maternal and Child Health"] },
      { title: "Fourth Year", courses: ["NUR-410 Community Health Nursing", "NUR-450 Nursing Leadership and Capstone Practicum (Clinical hours at a partner hospital, plus NCLEX-RN review.)"] },
    ],
  },
  careers: {
    heading: "Career & Success Outcomes",
    h3: "Nursing Careers Start in Clinicals",
    body:
      "The combination of classroom learning and hands-on clinical practice prepares Coe nursing students to achieve meaningful career outcomes in hospitals, clinics and communities of all sizes.",
    pathsHeading: "Career Paths",
    paths: ["Registered Nurse", "Critical Care Nurse", "Pediatric Nurse", "Public Health Nurse", "Nurse Educator", "Travel Nurse", "Nurse Practitioner (with graduate study)"],
    // ERROR: "and" in a heading
    outcomesHeading: "Opportunities and Outcomes",
    outcomes: [
      "Scholarships up to Full Tuition Available",
      "Clinical placements at hospitals across Cedar Rapids",
      "Top 25 Best Private Schools for Internships ranked by The Princeton Review",
    ],
  },
  faculty: {
    // ERROR: heading not in title case
    heading: "Faculty: clinical expertise meets classroom mentorship",
    description: "Learn from faculty who bring a combination of academic expertise, clinical experience and a commitment to student success.",
    cards: [
      { kind: "stat", value: "1 on 1", text: "Personalized clinical mentoring", color: "crimson" },
      { kind: "icon", icon: Building2, text: "Practicing nurses in the clinical setting", color: "gold" },
      { kind: "stat", value: "#18", text: "Most accessible professors in the U.S.", color: "teal" },
      { kind: "icon", icon: Sprout, text: "40% of students study off campus.", color: "crimson" },
    ],
    link: "Meet Our Faculty",
  },
}

export type CheckId = "intro-italic" | "oxford-comma" | "admission" | "percent" | "ampersand" | "title-case"

/** Apply the fixes the user has accepted to the draft. */
export function withFixes(fixed: Set<CheckId>): DegreeContent {
  const c: DegreeContent = structuredClone({ ...NURSING_DRAFT, facts: { ...NURSING_DRAFT.facts, items: [] }, faculty: { ...NURSING_DRAFT.faculty, cards: [] } })
  // structuredClone cannot copy icon components, so lists holding them are copied by hand
  c.facts.items = NURSING_DRAFT.facts.items.map((i) => ({ ...i }))
  c.faculty.cards = NURSING_DRAFT.faculty.cards.map((i) => ({ ...i }))
  if (fixed.has("intro-italic")) c.intro.h2 = "Become *a* Nursing Leader"
  if (fixed.has("oxford-comma")) c.intro.body = c.intro.body.replace("faculty mentorship, and community", "faculty mentorship and community")
  if (fixed.has("admission")) c.intro.body = c.intro.body.replace("the Admissions office", "the Admission office")
  const gradFact = c.facts.items[3]
  if (fixed.has("percent") && gradFact) gradFact.text = gradFact.text.replace("95%", "95 percent")
  if (fixed.has("ampersand")) c.careers.outcomesHeading = "Opportunities & Outcomes"
  if (fixed.has("title-case")) c.faculty.heading = "Faculty: Clinical Expertise Meets Classroom Mentorship"
  return c
}

export interface TemplateCheck {
  id: CheckId
  field: string
  section: "banner" | "intro" | "facts" | "learn" | "testimonial" | "plan" | "careers" | "faculty"
  message: string
  severity: "error" | "warning"
  fixAction: string
}

/** Style checks run against the draft. Only fields the template has are checked. */
export const TEMPLATE_CHECKS: TemplateCheck[] = [
  { id: "intro-italic", field: "Intro heading", section: "intro", severity: "error", fixAction: "Apply fix", message: "Italic accent is on 'Nursing', a key noun. Coe sets the accent on one small function word (a, to, the, our). Suggested: Become *a* Nursing Leader" },
  { id: "title-case", field: "Faculty heading", section: "faculty", severity: "error", fixAction: "Apply fix", message: "Headings use title case. Suggested: Faculty: Clinical Expertise Meets Classroom Mentorship" },
  { id: "oxford-comma", field: "Intro body", section: "intro", severity: "warning", fixAction: "Accept", message: "Oxford comma in 'faculty mentorship, and community'. Coe style: no Oxford comma." },
  { id: "admission", field: "Intro body", section: "intro", severity: "warning", fixAction: "Accept", message: "'Admissions' should be 'Admission' per the Coe style guide." },
  { id: "percent", field: "Fact feature, item 4", section: "facts", severity: "warning", fixAction: "Accept", message: "Body copy spells out 'percent'. Suggested: 95 percent first-time pass rate." },
  { id: "ampersand", field: "Career outcomes heading", section: "careers", severity: "warning", fixAction: "Apply fix", message: "Headings use '&', not 'and'. Suggested: Opportunities & Outcomes" },
]

export const TEMPLATE_CHECKS_PASSING = [
  "Every template field is filled",
  "Banner H1 accents only function words",
  "No typos or double spaces",
  "No 'upon' or other banned terms",
  "Reading level: grade 10",
  "Links use new URLs",
  "Testimonial matches its published source",
]
