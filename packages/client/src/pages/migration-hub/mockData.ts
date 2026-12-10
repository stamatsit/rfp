/**
 * Hard-coded sample data for the Migration Hub mockup.
 * All data is Coe College specific, as specified in the product brief.
 * None of this hits a database or API.
 */

// ── Coe project info ────────────────────────────────────────────────────────

export const COE_PROJECT = {
  name: "Coe College",
  cms: "Modern Campus (Omni CMS)",
  goLive: "2026-12-15",
  goLiveLabel: "Dec. 15, 2026",
  // Counts down live so the demo stays true on any day before launch.
  daysToLaunch: Math.max(0, Math.ceil((new Date(2026, 11, 15).getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000)),
  basecampProjectId: "46645424",
  launchReadyPct: 74,
}

// ── Scope tiers ─────────────────────────────────────────────────────────────

export const SCOPE_TIERS = [
  { label: "Page Build Existing Content", range: "100 to 150", mid: 125 },
  { label: "Level 1 Optimize", range: "80 to 120", mid: 100 },
  { label: "Level 2 Heavy Adjustment", range: "60 to 80", mid: 70 },
  { label: "Level 3 New Page", range: "15 to 20", mid: 18 },
  { label: "Program Pages", range: "65", mid: 65 },
]

// ── KPIs ────────────────────────────────────────────────────────────────────

export const KPIS = {
  pagesInScope: 398,
  scopeBreakdown: "142 rewrite, 256 as-is",
  built: 247,
  builtPct: 62,
  qaFirstPassRate: 78,
  qaLastMonth: 61,
  waitingOnClient: 34,
  waitingDetail: "9 pages missing images",
}

// ── Pipeline stages ─────────────────────────────────────────────────────────

export const PIPELINE = [
  { label: "Client signed off", count: 52, color: "#067647" },
  { label: "QA passed", count: 195, color: "#4F46E5" },
  { label: "In build", count: 46, color: "#818CF8" },
  { label: "Client copy approval", count: 34, color: "#F79009" },
  { label: "Writing", count: 42, color: "#C7D2FE" },
  { label: "Not started", count: 29, color: "#E4E7EC" },
]

// ── Sections table ──────────────────────────────────────────────────────────

export const SECTIONS = [
  { name: "Academic Programs", pages: 65, pct: 72, status: "Template changed", statusColor: "red" as const, owner: "Crystal W." },
  { name: "Admission & Costs", pages: 28, pct: 88, status: "Needs images", statusColor: "amber" as const, owner: "Katie E." },
  { name: "Student Life", pages: 42, pct: 100, status: "Signed off", statusColor: "green" as const, owner: "Debbie S." },
  { name: "About Coe", pages: 36, pct: 54, status: "In build", statusColor: "blue" as const, owner: "Brian M." },
  { name: "Athletics & Recreation", pages: 21, pct: 33, status: "Writing", statusColor: "blue" as const, owner: "Amanda G." },
]

// ── Needs attention alerts ──────────────────────────────────────────────────

export const ALERTS = [
  { text: "Program template v2 approved after build. 24 built pages need the update. Tasks created.", severity: "red" as const },
  { text: "Legacy page changed after content freeze: Nursing Course Requirements. Review the diff.", severity: "amber" as const },
  { text: "3 client comments are missing a screenshot. Client was asked to add them.", severity: "neutral" as const },
]

// ── Builder throughput ──────────────────────────────────────────────────────

export const BUILDERS = [
  { name: "Katie E.", pages: 28, qaPct: 88 },
  { name: "Debbie S.", pages: 24, qaPct: 83 },
  { name: "Brian M.", pages: 21, qaPct: 76 },
  { name: "Amanda G.", pages: 16, qaPct: 81 },
]

// ── Process map stages ──────────────────────────────────────────────────────

export const PROCESS_STAGES = [
  {
    num: "01", title: "Template setup", owner: "BA, CM",
    desc: "Pick base blocks from the shared library, apply the client theme, set fields and limits.",
    module: "Template library",
    ai: "Builds the field schema from the approved page design",
    gate: "Gate: client SME approves template",
  },
  {
    num: "02", title: "Page planning", owner: "Migration Manager",
    desc: "Import sitemap or matrix, declare each page's source, set the content freeze date, assign writers.",
    module: "Page registry",
    ai: "Flags duplicate and vague page names",
    gate: "Gate: scope and page list approved",
  },
  {
    num: "03", title: "Writing", owner: "Writers", active: true,
    desc: "Write in the visual editor and see the real page design live. No Word files to pass around.",
    module: "Copy editor",
    ai: "First draft, typos, brand voice, field QA",
    gate: "Gate: Content Manager review",
  },
  {
    num: "04", title: "Copy approval", owner: "Client",
    desc: "Client reviews in the browser, approves or comments. Approval locks the copy version.",
    module: "Client portal",
    ai: "Turns comments into structured fix items",
    gate: "Gate: client approves copy",
  },
  {
    num: "05", title: "Build", owner: "Page builders",
    desc: "Open the build packet, copy each field or clean HTML, paste into Modern Campus.",
    module: "Build queue",
    ai: "Auto-assigns pages; answers 'how do I build this'",
    gate: null,
  },
  {
    num: "06", title: "Automated QA", owner: "QA",
    desc: "Crawl the dev page, compare each field to approved copy, run structural checks.",
    module: "QA engine",
    ai: "Summarizes mismatches, opens fix tasks",
    gate: "Gate: QA pass",
  },
  {
    num: "07", title: "Site review (UAT)", owner: "Client",
    desc: "Client reviews built pages on dev, side by side with the legacy page.",
    module: "Client portal",
    ai: "Requires page, issue and screenshot",
    gate: "Gate: client signs off section",
  },
  {
    num: "08", title: "Launch", owner: "PM, Dev",
    desc: "Redirect file built from the registry, go-live checklist, post-launch crawl.",
    module: "Launch center",
    ai: "Finds 404s, missing redirects, noindex",
    gate: "Gate: go-live approval",
  },
]

export const COMPARISON_TABLE = [
  { step: "Templates", today: "Rebuilt in Word every project", hub: "Shared block library, themed per client" },
  { step: "Writing", today: "Plain Word doc, blind to design", hub: "Live preview in the real page template" },
  { step: "Tracking", today: "Matrix, DynoMapper, Basecamp, Sheets", hub: "One page record with owner and status" },
  { step: "CMS entry", today: "Paste from Word, styles and typos come along", hub: "Per-field copy and clean HTML" },
  { step: "QA", today: "Manual, late, structure only", hub: "Field checks while writing, automated diff after build" },
  { step: "Builder questions", today: "Buried in to-do comments", hub: "Versioned rulebook with an assistant" },
]

// ── Copy editor fields (Nursing page) with deliberate errors ────────────────

export const NURSING_PAGE = {
  title: "Nursing",
  pageTitle: "Nursing",
  browserTitle: "Nursing | Coe College",
  navTitle: "Nursing",
  currentUrl: "https://www.coe.edu/academics/majors-areas-study/nursing/course-requirements",
  newUrl: "/what-can-i-study/nursing",
  template: "Degree page v2",
  version: "Draft v3",
  status: "draft",
}

export const NURSING_FIELDS = {
  // Meta description: 176 chars (over the 155 limit)
  metaDescription: {
    label: "Meta description",
    value: "Explore the Nursing program at Coe College. Earn your BSN with hands-on clinical experience, faculty mentorship, and 100 percent job placement within nine months of graduation.",
    charCount: 176,
    maxChars: 155,
    hasError: true,
    errorType: "over-limit" as const,
  },
  // Degree Banner eyebrow
  eyebrow: {
    label: "Eyebrow",
    value: "SCHOOL OF NURSING",
    charCount: 17,
    maxChars: 22,
    hasError: false,
  },
  // H1 with BAD italic: "Nursing" is italicized (a key noun, not a function word)
  h1: {
    label: "H1 (with italic emphasis)",
    value: "Become *Nursing* Leader",
    displayValue: "Become <em>Nursing</em> Leader",
    hasError: true,
    errorType: "italic-rule" as const,
    errorDetail: "Italic emphasis should be on a small function word (a, to, the), not on the key noun. Try: Become *a* Nursing Leader",
  },
  // Subtext
  subtext: {
    label: "Subtext (max 30 chars)",
    value: "Start your career in healthcare",
    charCount: 31,
    maxChars: 30,
    hasError: true,
    errorType: "over-limit" as const,
  },
  // Button
  button: {
    label: "Button text",
    value: "Apply to Coe",
    hasError: true,
    errorType: "case" as const,
    errorDetail: "Buttons and CTA links must be ALL UPPERCASE. Should be: APPLY TO COE",
  },
  // Enhanced Intro with Oxford comma error and "Admissions" error
  intro: {
    label: "Enhanced intro",
    value: "The Nursing program at Coe College prepares students for the NCLEX-RN examination through clinical rotations, faculty mentorship, and community partnerships. Students complete their coursework in four years and enter the workforce ready to serve. Contact the Admissions office to learn more about our program requirements.",
    hasError: true,
    errorType: "style" as const,
    errors: [
      { type: "oxford-comma", detail: 'Oxford comma found: "rotations, faculty mentorship, and community". Coe style: no Oxford comma.' },
      { type: "naming", detail: '"Admissions" should be "Admission" per Coe style.' },
    ],
  },
  // Fact Feature
  facts: {
    label: "Fact feature",
    value: [
      { number: "100%", label: "Job placement within 9 months" },
      { number: "12:1", label: "Student to faculty ratio" },
      { number: "95%", label: "NCLEX-RN first-time pass rate" },
    ],
  },
  // Accordion
  accordion: {
    label: "Accordion",
    items: [
      { title: "What You'll Learn", body: "Complete 128 credit hours including biology, chemistry, anatomy and nursing science courses. Clinical rotations begin in your junior year at local hospitals and clinics." },
      { title: "Career Outlook", body: "Registered nurses earn a median salary of $81,220. The Bureau of Labor Statistics projects 6 percent growth through 2032, with strong demand in Iowa and the Midwest." },
      { title: "Admission Requirements", body: "Applicants need a minimum 3.0 GPA, completion of prerequisite courses (Anatomy and Physiology I and II, Microbiology, Statistics) and a successful interview with the nursing faculty." },
    ],
  },
  // Testimonial with quote over 50 chars
  testimonial: {
    label: "Testimonial",
    quote: "The nursing program at Coe changed my life and prepared me for an incredible career in healthcare.",
    quoteCharCount: 98,
    maxChars: 50,
    hasError: true,
    errorType: "over-limit" as const,
    attribution: "Sarah M., BSN '24",
    ctaText: "Read More",
    ctaError: true,
    ctaErrorDetail: "CTA links must be ALL UPPERCASE. Should be: READ MORE",
  },
  // Steps
  steps: {
    label: "Steps feature (application process)",
    items: [
      { step: "1", title: "Apply", body: "Submit your application through the Coe College Admission portal." },
      { step: "2", title: "Prerequisites", body: "Complete all prerequisite coursework with a minimum 3.0 GPA." },
      { step: "3", title: "Interview", body: "Schedule and complete your interview with nursing faculty." },
      { step: "4", title: "Accept", body: "Receive your offer and confirm your spot in the program." },
    ],
  },
}

// ── Checks panel ────────────────────────────────────────────────────────────

export const CHECKS = {
  passing: [
    "H1 uses title case",
    "No typos or double spaces",
    "No 'upon' or other banned terms",
    "Reading level: grade 10",
    "Links use new URLs",
    "& used in headings (not 'and')",
    "Phone numbers use periods",
  ],
  failing: [
    {
      field: "Meta description",
      message: "Meta description is 21 characters over the 155 limit. Suggested: drop the Oxford comma and shorten 'within nine months of graduation' to 'in 9 months' (154 characters).",
      severity: "error" as const,
      fixAction: "Apply suggestion",
    },
    {
      field: "H1 italic",
      message: "Italic emphasis on 'Nursing' breaks the rule. The italic word must be a lowercase function word (a, to, the, our). Suggested: Become *a* Nursing Leader",
      severity: "error" as const,
      fixAction: "Apply fix",
    },
    {
      field: "Button text",
      message: "Button text 'Apply to Coe' is not uppercase. Should be 'APPLY TO COE'.",
      severity: "error" as const,
      fixAction: "Apply fix",
    },
    {
      field: "Oxford comma",
      message: "Oxford comma found in intro: 'mentorship, and community'. Coe style: no Oxford comma.",
      severity: "warning" as const,
      fixAction: "Accept",
    },
    {
      field: "Naming",
      message: "'Admissions' should be 'Admission' per Coe style guide.",
      severity: "warning" as const,
      fixAction: "Accept",
    },
    {
      field: "Testimonial quote",
      message: "Testimonial quote is 98 characters (max 50). Needs to be shortened.",
      severity: "error" as const,
      fixAction: null,
    },
    {
      field: "Testimonial CTA",
      message: "CTA 'Read More' is not uppercase. Should be 'READ MORE'.",
      severity: "warning" as const,
      fixAction: "Apply fix",
    },
    {
      field: "Subtext length",
      message: "Subtext is 31 characters (max 30). Remove one character.",
      severity: "warning" as const,
      fixAction: null,
    },
  ],
}

// ── QA report data ──────────────────────────────────────────────────────────

export const QA_FIELDS = [
  {
    field: "H1",
    approved: 'Become <em>a</em> Nursing Leader',
    built: "Become a Nursing Leader",
    result: "mismatch" as const,
    detail: "Italic emphasis on 'a' was lost in the build",
  },
  {
    field: "Meta description",
    approved: "Explore the Nursing program at Coe College. Earn your BSN with hands-on clinical experience, faculty mentorship and 100 percent job placement in 9 months.",
    built: "Not found on page",
    result: "missing" as const,
    detail: "",
  },
  {
    field: "CTA button",
    approved: "APPLY TO COE",
    built: "LEARN MORE ABOUT COE",
    result: "mismatch" as const,
    detail: "CTA text was edited after approval",
  },
  {
    field: "Eyebrow",
    approved: "SCHOOL OF NURSING",
    built: "SCHOOL OF NURSING",
    result: "match" as const,
    detail: "",
  },
  {
    field: "Subtext",
    approved: "Start your career in healthcare",
    built: "Start your career in healthcare",
    result: "match" as const,
    detail: "",
  },
  {
    field: "Intro paragraph",
    approved: "The Nursing program at Coe College prepares students for the NCLEX-RN examination...",
    built: "The Nursing program at Coe College prepares students for the NCLEX-RN examination...",
    result: "match" as const,
    detail: "",
  },
  {
    field: "Fact feature",
    approved: "100% / 12:1 / 95%",
    built: "100% / 12:1 / 95%",
    result: "match" as const,
    detail: "",
  },
]

export const QA_STRUCTURAL = [
  { label: "One H1, headings in order", pass: true },
  { label: "Breadcrumb and section nav", pass: true },
  { label: "All images have alt text", pass: true },
  { label: "No links to legacy URLs", pass: true },
  { label: "No broken or circular links", pass: true },
  { label: "Unique title and slug", pass: true },
  { label: "Degree banner block present", pass: true },
  { label: "Related programs: 1 from another subject", pass: false, warning: true },
]

// ── Rulebook entries (real Coe rules) ───────────────────────────────────────

export const RULEBOOK_RULES = [
  {
    id: "italic-emphasis",
    title: "Italic emphasis in H1/H2",
    version: "v1",
    date: "Dec 3",
    body: "One or two small connecting words in a headline are set in EB Garamond Italic. Use it on a lowercase function word (a, to, the, our), never on the key noun. Only one italic word per phrase, never two in a row.",
    example: { good: "Welcome *to* the Kohawk Family", bad: "Welcome to the *Kohawk* Family" },
    source: "Coe page building instructions (10/26 training) and Coe brand guide",
  },
  {
    id: "ampersand",
    title: "Ampersand in headings",
    version: "v1",
    date: "Dec 3",
    body: "Use '&' in all headings and CTA links. Use 'and' in body copy.",
    example: { good: "Admission & Costs", bad: "Admission and Costs (in a heading)" },
    source: "Coe content style guidelines",
  },
  {
    id: "no-oxford-comma",
    title: "No Oxford comma",
    version: "v1",
    date: "Dec 3",
    body: "Coe style does not use the Oxford comma (the comma before 'and' or 'or' in a list of three or more).",
    example: { good: "biology, chemistry and nursing", bad: "biology, chemistry, and nursing" },
    source: "Coe content style guidelines",
  },
  {
    id: "button-case",
    title: "Button and CTA text",
    version: "v1",
    date: "Dec 3",
    body: "All buttons and CTA links must be ALL UPPERCASE.",
    example: { good: "APPLY TO COE", bad: "Apply to Coe" },
    source: "Coe content style guidelines",
  },
  {
    id: "title-case",
    title: "Title case for headings",
    version: "v1",
    date: "Dec 3",
    body: "All H-tagged headings use title case. Articles, prepositions under 4 letters, and conjunctions are lowercase unless they start the heading.",
    example: { good: "What Can I Study?", bad: "What can I study?" },
    source: "Coe content style guidelines",
  },
  {
    id: "admission-not-admissions",
    title: "'Admission' not 'Admissions'",
    version: "v1",
    date: "Dec 3",
    body: "The correct term is 'Admission' (singular). Never use 'Admissions'.",
    example: { good: "Admission & Costs", bad: "Admissions & Costs" },
    source: "Coe content style guidelines",
  },
  {
    id: "phone-format",
    title: "Phone number format",
    version: "v1",
    date: "Dec 3",
    body: "Phone numbers use periods, not dashes or parentheses: 319.399.8740",
    example: { good: "319.399.8740", bad: "(319) 399-8740" },
    source: "Coe content style guidelines",
  },
  {
    id: "card-mixing",
    title: "Card type mixing rules",
    version: "v1",
    date: "Dec 5",
    body: "Statistic + icon cards may mix. Image cards only pair with other image cards. Plain cards only pair with other plain cards.",
    source: "Coe page building instructions (10/26 training)",
  },
  {
    id: "divider-color",
    title: "Divider color by background",
    version: "v1",
    date: "Dec 5",
    body: "'Horizontal Line Divider - White' on white backgrounds. Plain divider on red/crimson backgrounds.",
    source: "Coe page building instructions (10/26 training)",
  },
  {
    id: "table-wysiwyg",
    title: "Tables must use WYSIWYG snippet",
    version: "v1",
    date: "Dec 5",
    body: "Use the 'Table - WYSIWYG' snippet, not the toolbar table button. The table must sit inside the WYSIWYG container.",
    source: "Coe page building instructions (10/26 training)",
  },
]

export const RULEBOOK_OPEN_QUESTIONS = [
  { id: "oq-1", text: "Link styling: an existing red link will not switch cleanly to white through Styles. CMS bug or expected?", assignedTo: "Crystal W.", date: "Dec 8" },
  { id: "oq-2", text: "What permission level should the rest of the Stamats page-building team get? Everyone as Level 10 Admin?", assignedTo: "Crystal W.", date: "Dec 7" },
  { id: "oq-3", text: "Interior banner: when to use the full-width image, video or text-only version?", assignedTo: "Ariel K.", date: "Dec 6" },
  { id: "oq-4", text: "What is the 'accessible content section' field for?", assignedTo: "Crystal W.", date: "Dec 5" },
]

export const RULEBOOK_RECENT_DECISIONS = [
  { text: "Card mixing: statistic + icon may pair, images only with images", date: "Dec 5" },
  { text: "Divider snippet on white backgrounds is the white variant", date: "Dec 5" },
  { text: "Tables use the WYSIWYG snippet, never the toolbar button", date: "Dec 5" },
  { text: "Italic emphasis: function words only, one per phrase", date: "Dec 3" },
]

// ── Builder questions from Basecamp (real titles) ───────────────────────────

export const BUILDER_QUESTIONS = [
  "Just learning page diff from word doc, do we change",
  "Testimonial not matching image",
  "Homepage template: extra space when no slides",
  "Pixelated/small testimonial images",
  "Pre Law and Pre-law BA",
  "Links in accordions showing blue",
  "Heading link arrow on its own line",
  "Image slide showcase: no H2 option",
  "Need 3 testimonials for Successful Alumni nursing page",
]

// ── Build queue data ────────────────────────────────────────────────────────

export const BUILD_QUEUE = {
  builder: "Katie E.",
  pagesToday: 5,
  priority: "Academic Programs first",
  columns: {
    readyToBuild: [
      { title: "Nursing (BSN)", template: "Degree page v2", detail: "Approved copy v3", due: "Due today" },
      { title: "History (B.A.)", template: "Degree page v2", detail: "" },
      { title: "Visit Coe", template: "Interior page", detail: "as-is, block map" },
    ],
    inBuild: [
      { title: "Business Administration (B.A.)", template: "Degree page v2", detail: "Started 9:40 am", progress: 60 },
    ],
    fixRequested: [
      { title: "Kinesiology (B.A.)", template: "Degree page v2", detail: "QA: 2 fields differ from approved copy" },
    ],
    passedToday: ["Music (B.A.)", "Study Abroad", "Undergraduate Research", "Career Services"],
  },
}

// ── Launch checklist (Coe, 12/15 go-live) ───────────────────────────────────

export const LAUNCH_CHECKLIST = {
  sixWeeks: [
    { text: "Production IP addresses", done: true },
    { text: "Firewall and allowlist rules", done: true },
    { text: "DNS owner scheduled", done: true },
  ],
  twoThreeWeeks: [
    { text: "SSL certificate prepared", done: true },
    { text: "Redirect file: 2 missing targets", done: false, warning: true },
    { text: "Robots.txt prep", done: false },
  ],
  dayOf: [
    { text: "Lower TTL (3 days before, Dec 12)", done: false },
    { text: "Allow indexing, meta on homepage", done: false },
    { text: "Test forms, analytics, sitemap", done: false },
  ],
  after: [
    { text: "Broken link crawl", done: false },
    { text: "Force lowercase URLs", done: false },
    { text: "SSL 90-day follow-up (Mar 15)", done: false },
  ],
}

export const REDIRECT_PREVIEW = [
  { from: "/academics/majors-areas-study/nursing", to: "/what-can-i-study/nursing" },
  { from: "/admission/visit", to: "/visit-coe" },
  { from: "/about/cedar-rapids", to: "/what-is-coe-like/study-in-cedar-rapids", warning: false },
  { from: "/academics/study-abroad/programs", to: "? (two candidate pages)", warning: true },
  { from: "/admission/costs/financial-aid", to: "/admission-and-costs/financial-aid", warning: false },
]

export const LAUNCH_SIGNOFFS = [
  { label: "All sections signed off by client", value: "3 of 5", done: false },
  { label: "QA pass on all pages", value: "91%", done: false },
  { label: "Client IT go-live meeting", value: "Done", done: true },
]

// ── Client review data ──────────────────────────────────────────────────────

export const CLIENT_REVIEW = {
  pagesWaiting: 11,
  totalApproved: 247,
  totalPages: 398,
  approvedPct: 62,
  reviewer: "Dr. Jennifer H.",
  sections: [
    {
      name: "Academic Programs",
      count: 6,
      pages: [
        { title: "Nursing (BSN)", type: "Copy approval, new page", active: true },
        { title: "History (B.A.)", type: "Copy approval" },
        { title: "Kinesiology (B.A.)", type: "Site review on dev" },
        { title: "Business Administration (B.A.)", type: "Site review on dev" },
      ],
    },
    {
      name: "Admission & Costs",
      count: 5,
      pages: [
        { title: "Visit Coe", type: "Copy approval" },
        { title: "Financial Aid", type: "Copy approval" },
      ],
    },
  ],
  assetRequests: [
    { label: "Photos for Academic Programs", detail: "6", due: "due Fri" },
    { label: "PDFs: Parent info packet", detail: "", due: "due Fri" },
    { label: "Video embed: Virtual tour", detail: "", due: "overdue" },
  ],
}

// ── Model pages (subset from coe-model-pages.xlsx) ──────────────────────────

export const MODEL_PAGES = [
  "What Can I Study?",
  "What is Coe Like?",
  "Admission & Costs",
  "Visit Coe",
  "Homepage",
  "Academic Experience",
  "Why Coe",
  "Study in Cedar Rapids",
  "Explore Academic Pathways",
  "Undergraduate Research",
  "Study Abroad",
  "Career Services",
  "Residence Life",
  "Student Organizations",
  "Creation & Performance",
  "Business Administration & Economics",
  "BA Business Administration - Finance",
  "Music",
  "BA Music",
  "Kinesiology",
  "Kinesiology degree",
  "History",
  "History degree",
  "Nursing",
  "Nursing degree",
]

// ── Team members ────────────────────────────────────────────────────────────

export const TEAM = {
  migrationManager: "Crystal W.",
  playbookOwner: "Ariel K.",
  builders: ["Katie E.", "Debbie S.", "Brian M.", "Amanda G."],
  writer: "Matt",
}

// ── Coe brand tokens (for preview panes only) ──────────────────────────────

export const COE_BRAND = {
  crimson: "#880011",
  deepCrimson: "#700000",
  gold: "#D3902F",
  accessibleGold: "#E3A03F",
  charcoal: "#333333",
  teal: "#00647D",
  green: "#046A38",
  darkGray: "#636466",
  lightGray: "#DCDDDE",
  xlightGray: "#EDEEEF",
  headingFont: "'Montserrat', sans-serif",
  italicAccentFont: "'EB Garamond', serif",
  statFont: "'Figtree', sans-serif",
}

// ── Clean HTML output (what a builder pastes into a WYSIWYG field) ─────────

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

export const NURSING_ACCORDION_HTML = NURSING_FIELDS.accordion.items
  .map((i) => `<h3>${esc(i.title)}</h3>\n<p>${esc(i.body)}</p>`)
  .join("\n")

export const NURSING_CLEAN_HTML = [
  `<p class="lead">${esc(NURSING_FIELDS.intro.value)}</p>`,
  NURSING_ACCORDION_HTML,
  `<blockquote>\n<p>${esc(NURSING_FIELDS.testimonial.quote)}</p>\n<cite>${esc(NURSING_FIELDS.testimonial.attribution)}</cite>\n</blockquote>`,
].join("\n")

/** Render *word* markers (the authoring convention for Coe italic emphasis) as italic text segments. */
export function splitItalics(text: string): { text: string; italic: boolean }[] {
  return text.split(/(\*[^*]+\*)/).filter(Boolean).map((part) =>
    part.startsWith("*") && part.endsWith("*") ? { text: part.slice(1, -1), italic: true } : { text: part, italic: false },
  )
}
