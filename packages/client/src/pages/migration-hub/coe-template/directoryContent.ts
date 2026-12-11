/**
 * Sample content for the Coe "Directory Detail" template (Figma 1:2070).
 *
 * Both profiles are real Coe nursing faculty. Text is their published bio from
 * https://www.coe.edu/academics/majors-areas-study/nursing/faculty, split into the template's
 * sections without rewording (whitespace normalized only). Phone, email and office come from
 * https://www.coe.edu/why-coe/faculty-staff-directory. Photos are the ones Coe publishes on those pages.
 */
import siemsPhoto from "./assets/directory/siems.jpg"
import crockettPhoto from "./assets/directory/crockett.jpg"

/** A heading with body text, bullets, or both (the template's H2/H3 + Body and bullet list blocks). */
export interface DirectorySection {
  heading: string
  body?: string
  bullets?: string[]
}

export interface DirectoryContent {
  /** Eyebrow above the name, e.g. FACULTY or STAFF. */
  kind: string
  name: string
  department: string
  title: string
  email: string
  phone: string
  photo: string
  photoAlt: string
  /** Shown as the WATCH VIDEO INTERVIEW button only when the person has one. */
  videoUrl?: string
  /** The 28px lead paragraph under "About". */
  aboutLead: string
  aboutBody?: string
  sections: DirectorySection[]
}

export const SIEMS: DirectoryContent = {
  kind: "Faculty",
  name: "Kelly Siems",
  department: "Nursing",
  title: "Associate Professor of Nursing",
  email: "ksiems@coe.edu",
  phone: "319.399.8869",
  photo: siemsPhoto,
  photoAlt: "Portrait of Dr. Kelly Siems",
  aboutLead: "Kelly’s clinical expertise extends from medical-surgical, dialysis, community health and home health nursing.",
  aboutBody:
    "She enjoyed serving as a preceptor for new nurses on her unit at Mercy Medical Center as well as participating in the preceptorship program for students from Kirkwood, Mt. Mercy and Coe College. Dr. Siems has a Doctorate in Nursing Practice from Clarke University, graduate degrees in Nursing Administration and Health Care Education. She enjoys spending time with her three children, traveling and completing projects at home.",
  sections: [
    {
      heading: "Teaching Interests",
      body: "Dr. Kelly Siems teaches courses in the areas of pathophysiology, medical-surgical, pharmacology, legal & ethical Issues & information literacy.",
    },
    {
      heading: "Research Interests",
      body: "Her research interests are medication adherence in the community setting as well as advances in nursing curriculum and innovative techniques of new graduate nurse mentoring.",
    },
    {
      heading: "Education",
      bullets: ["BSN, Mt. Mercy College", "MSN, Regis University", "MSN, Kaplan University", "DNP, Clarke University"],
    },
    {
      heading: "Leadership & Awards",
      body: "Dr. Siems received certification as a certified nurse educator (CNE) by the National League of Nursing in 2011, as well as a certification as a Certified Healthcare Simulation Expert (CHSE), she is a member of Sigma Theta Tau International, American Association of Colleges of Nursing and American Nurses Association.",
    },
  ],
}

export const CROCKETT: DirectoryContent = {
  kind: "Faculty",
  name: "Katie Crockett",
  department: "Nursing",
  title: "Assistant Professor of Nursing",
  email: "kcrockett@coe.edu",
  phone: "319.399.8122",
  photo: crockettPhoto,
  photoAlt: "Portrait of Katie Crockett",
  aboutLead: "Katie’s clinical expertise extends from her time in Emergency Medicine.",
  aboutBody:
    "She enjoys serving as a preceptor in her department at Mercy Medical Center. She obtained her Master of Science in Nursing from Mount Mercy University.",
  sections: [
    {
      heading: "Teaching Interests",
      body: "Katie Crockett teaches courses in the areas of Critical Care and the Art and Science of Nursing.",
    },
    {
      heading: "Education",
      bullets: ["BSN, Coe College", "MSN, Mount Mercy University"],
    },
    {
      heading: "Leadership & Awards",
      body: "She is a member of Sigma Theta Tau International, the American Association of Colleges of Nursing and the American Nurses Association. She serves as a member of the Hopeful Mama Foundation and 100+ Who Care community organization.",
    },
  ],
}
