/**
 * Content for the Coe "News Article" template (Figma 6rzblHKPITyv01vhYO7Dlb, frame 1:1539).
 * Fields are the template's slots only. Text is verbatim from coe.edu, with two
 * exceptions in the Goldwater article: its two em dashes are a comma and a colon,
 * because dashes are not allowed in Stamats copy.
 *
 * Inline links use `[label](url)` inside any paragraph or list item.
 */
import rizeConcentrations from "./assets/news/rize-concentrations.jpg"
import gabrielssonSelfie from "./assets/news/gabrielsson-selfie.jpg"
import gabrielssonShaw from "./assets/news/gabrielsson-shaw.jpg"

export type NewsImage = {
  src: string
  alt: string
  /** CSS object-position, for photos whose subject is not centred in the slot */
  position?: string
}

export type NewsBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "quote"; text: string }
  /** Left-aligned image; the paragraphs wrap beside it, then under it */
  | { kind: "leftImage"; image: NewsImage; paragraphs: string[] }

export type NewsContent = {
  alert: string
  title: string
  date: string
  /** 28px opening paragraph beside the right-aligned image */
  intro: string
  /** 18px paragraph under the intro */
  lead: string
  rightImage: NewsImage
  body: NewsBlock[]
  categories: string[]
  related: { label: string; href: string }[]
}

const ALERT = "Celebrate the class of 2026. Graduation Weekend Info"

export const NEWS_CONCENTRATIONS: NewsContent = {
  alert: ALERT,
  title: "Coe College adds three new academic concentrations to meet workforce needs",
  date: "Jun 9, 2026",
  intro:
    "Beginning this fall, Coe College will offer programs in healthcare administration, nutrition and supply chain management. The healthcare administration and supply chain management programs will be concentrations within the college’s business administration major, while the nutrition program will be a concentration within the college’s kinesiology major.",
  lead:
    "The three concentrations provide an education for growing career fields, and students within each concentration will take up to six courses online, with remaining coursework in the core curriculum completed in person on campus. The hybrid model combines a robust campus life and in-person learning experience with the flexibility of some online learning.",
  rightImage: { src: rizeConcentrations, alt: "Rize Concentrations" },
  body: [
    {
      kind: "p",
      text: "The new hybrid learning programs will be offered in partnership with Rize Education. Rize will allow Coe to tap into industry expertise and curriculum designed specifically for workforce preparation.",
    },
    {
      kind: "p",
      text: "Each of the new concentrations is designed to prepare students for fast-growing careers while leveraging the college’s built-in benefits.",
    },
    {
      kind: "list",
      items: [
        "[Healthcare administration](https://www.coe.edu/academics/majors-areas-study/business-administration-economics/business/healthcare-administration) will combine economics, management, communication and analytical skills with healthcare-specific expertise to prepare students for leadership roles in administration, consulting, operations, human resources or a pathway to future graduate study. Coe’s location in the MedQuarter Regional Medical District creates a multitude of opportunities for job shadowing, internships and eventually employment. According to the Bureau of Labor Statistics (BLS), the job outlook for medical and health services managers is growing by 23%.",
        "[Nutrition](https://www.coe.edu/academics/majors-areas-study/health-human-performance/nutrition) will integrate a strong science foundation from Coe’s broad offerings across its STEM programs with specialized training and lab work in nutritional science. Students in nutrition will also be able to take advantage of Coe’s MedQuarter location for hands-on field experience.",
        "[Supply chain management](https://www.coe.edu/academics/majors-areas-study/business-administration-economics/business/supply-chain-management) at Coe will be grounded in the human-to-human skills that are essential for success with practical preparation for the Certified Supply Chain Professional (CSCP) exam and credential. Coe students will have the distinct advantage of their close proximity to manufacturing industries in Cedar Rapids reliant on efficient and effective supply chain management. According to the BLS, the job outlook for logisticians is growing by 17%.",
      ],
    },
    {
      kind: "p",
      text: "College officials are excited to add more programs that are in demand from both the student and industry perspectives.",
    },
    {
      kind: "p",
      text: "“It is our goal to continue to open up more opportunities for our students and simultaneously serve workforce needs, so we’re ecstatic about the possibilities these concentrations create,” said Coe College Provost Angela Ziskowski. “The demand for professionals in these areas is growing and we’re in a unique position to equip our students with the necessary technical skills while doubling down on vital skills like critical thinking, problem solving and communication into the curriculum that will be needed to keep pace with evolving needs after graduation.”",
    },
    {
      kind: "quote",
      text: "It is our goal to continue to open up more opportunities for our students and simultaneously serve workforce needs, so we’re ecstatic about the possibilities these concentrations create.",
    },
    {
      kind: "p",
      text: "Students in the concentrations will have access to all of Coe’s support services including the #11 Best Career Services, #14 Student Support & Counseling and #18 Most Accessible Professors as ranked by The Princeton Review. For more than a decade, nearly 100% of reporting Coe graduates have been employed or enrolled in graduate school within nine months of graduation.",
    },
  ],
  categories: ["Latest News", "Academics"],
  related: [
    { label: "Business Administration", href: "https://www.coe.edu/academics/majors-areas-study/business-administration-economics/business" },
    { label: "Kinesiology", href: "https://www.coe.edu/academics/majors-areas-study/health-human-performance" },
    { label: "All Programs", href: "https://www.coe.edu/academics/majors-areas-study" },
  ],
}

export const NEWS_GOLDWATER: NewsContent = {
  alert: ALERT,
  title: "Persistence does pay off: Gabrielsson earns a Goldwater scholarship",
  date: "Apr 21, 2026",
  intro:
    "For Rebecca Gabrielsson ’27, the path to one of the nation’s most prestigious undergraduate awards was an exercise in persistence.",
  lead:
    "In April, the Barry Goldwater Scholarship and Excellence in Education Foundation announced Gabrielsson as a 2026 Goldwater Scholar. A mathematics and physics double major from Ankeny, Iowa, Gabrielsson joins an elite group of students recognized for their potential to become the next generation of research leaders in STEM fields.",
  rightImage: { src: gabrielssonSelfie, alt: "Rebecca Gabrielsson selfie", position: "50% 30%" },
  body: [
    {
      kind: "p",
      text: "The news was equal parts shocking and sweet for Gabrielsson, who first applied for the scholarship during her sophomore year. While she didn't receive the award then, she used the experience to bolster her academic standing and deepen her research portfolio.",
    },
    {
      kind: "p",
      text: "“I put a lot of effort into my application both last year and this year, so it felt really good to be rewarded for that effort,” Gabrielsson shared. “Honestly, I was in shock. It didn’t fully hit me until later that day... Once it hit me, I was pretty excited.”",
    },
    {
      kind: "p",
      text: "The Goldwater Scholarship is widely considered the most preeminent undergraduate award in the natural sciences, mathematics and engineering. This year, 454 scholarships were awarded out of more than 5,000 applicants and Gabrielsson was one of only five students from an Iowa college or university to earn the honor.",
    },
    {
      kind: "p",
      text: "Gabrielsson sought out a college with a strong physics program, city location where she could find the amenities she wanted and robust financial support. Coe College was the perfect fit.",
    },
    {
      kind: "p",
      text: "“The incredible faculty of the physics and mathematics departments have made my experience just as amazing as I hoped,” Gabrielsson said.",
    },
    {
      kind: "quote",
      text: "The incredible faculty of the physics and mathematics departments have made my experience just as amazing as I hoped.",
    },
    {
      kind: "p",
      // "Gabielsson" is the source's own spelling, kept verbatim.
      text: "Her journey to the Goldwater was especially fueled by Coe’s emphasis on early undergraduate research. Gabielsson has worked closely with [physics](https://www.coe.edu/academics/majors-areas-study/physics) and [mathematics](https://www.coe.edu/academics/majors-areas-study/mathematics-computer-science) faculty including Associate Professor of Mathematics Brittney Miller, Fran Allison and Francis Halpin Professor of Physics Mario Affatigato ’89 and the late Professor of Physics Steve Feller, all who also provided direct support in regards to her Goldwater application.",
    },
    {
      kind: "p",
      text: "She has already completed academic literature reviews, co-authored a paper for publication and conducted discrete mathematics research in a [REU (Research Experience for Undergraduates)](https://www.coe.edu/why-coe/news/coe-news/coe-colleges-reu-site-renewed) setting. She presented her findings in Cambridge, England and at the Joint Mathematics Meeting in Washington D.C., the premier conference in her field.",
    },
    {
      kind: "leftImage",
      image: { src: gabrielssonShaw, alt: "Goldwater Rebecca Gabrielsson with Amber Shaw", position: "50% 25%" },
      paragraphs: [
        "She credits Coe’s faculty for not only providing these research opportunities but also for guiding her through the grueling four-month Goldwater application process. Coe’s National Fellowship Advisor Amber Shaw was instrumental in assisting Gabrielsson through the application process, which lasted from October through January. Shaw is also an official Goldwater Scholarship Mentor as selected by the Goldwater Foundation.",
        "“One of the reasons Rebecca was a quality candidate for the Goldwater is her range of experiences, which have helped Rebecca refine her educational and career plans post-Coe. One of her goals over the past couple of years has been figuring out how to marry mathematics and physics in a way that best fits her interests and talents. Applications like the Goldwater often ask applicants to outline their future plans, and Rebecca's deliberate work in this area has definitely set her apart,” Shaw said.",
      ],
    },
    {
      kind: "p",
      text: "Beyond the prestige, the Goldwater provides vital financial support for Gabrielsson’s future education, and it also grants her access to a powerful network of past recipients as she prepares for the next phase of her career.",
    },
    {
      kind: "p",
      text: "This summer, Gabrielsson will participate in the Summer Undergraduate Research Fellowship (SURF) program at the National Institute of Standards and Technology (NIST), focusing on chemometrics through mathematics and data science.",
    },
    {
      kind: "p",
      text: "Following her graduation from Coe, she plans to pursue a Ph.D. in applied mathematics with a focus on physical applications.",
    },
    {
      kind: "p",
      text: "“The Goldwater Scholarship has created a network of past recipients that I plan to take full advantage of,” Gabrielsson said. “This scholarship will help me to finish my undergraduate studies in a financially secure place and allow me to save money in order to pay for grad school application fees.”",
    },
    {
      kind: "p",
      text: "Gabrielsson’s achievement continues Coe’s strong legacy with the Goldwater Foundation, following 2024 winner Tyler Salrin ’25 and it reinforces the college’s reputation as a powerhouse for student-led research.",
    },
    {
      kind: "p",
      text: "Coe students’ high qualifications are evident: since 1985, 100% of chemistry and physics majors accepted to grad school have earned full scholarships or stipends from their graduate institution to attend. Coe is also one of just a few small colleges hosting a National Science Foundation Research Experiences for Undergraduates Program, which creates a wealth of qualified, research-oriented undergraduates to apply for the Goldwater Scholarship.",
    },
  ],
  categories: ["Latest News", "Academics"],
  related: [
    { label: "Physics", href: "https://www.coe.edu/academics/majors-areas-study/physics" },
    { label: "Mathematics", href: "https://www.coe.edu/academics/majors-areas-study/mathematics-computer-science" },
    { label: "All Programs", href: "https://www.coe.edu/academics/majors-areas-study" },
  ],
}
