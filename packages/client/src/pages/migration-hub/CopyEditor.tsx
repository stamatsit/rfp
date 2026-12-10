import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ClipboardCheck, X, Lock } from "lucide-react"
import { NURSING_PAGE } from "./mockData"
import { CoeDegreeTemplate, type SectionId } from "./coe-template/CoeDegreeTemplate"
import {
  withFixes,
  TEMPLATE_CHECKS,
  TEMPLATE_CHECKS_PASSING,
  type CheckId,
  type DegreeContent,
} from "./coe-template/nursingContent"

const DESIGN_WIDTH = 1280

// ── Clean HTML for the CMS (page body only; header, RFI and footer are global) ──

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const em = (t: string) => esc(t).replace(/\*([^*]+)\*/g, "<em>$1</em>")

function toCleanHtml(c: DegreeContent): string {
  return [
    `<!-- Degree Banner -->`,
    `<p class="eyebrow">${esc(c.banner.format)}</p>`,
    `<h1>${em(c.banner.h1)}</h1>`,
    `<p>${esc(c.banner.description)}</p>`,
    `<a class="button">${esc(c.banner.button.toUpperCase())}</a>`,
    `<!-- Intro -->`,
    `<h2>${em(c.intro.h2)}</h2>`,
    `<p>${esc(c.intro.body)}</p>`,
    `<!-- Fact Feature -->`,
    `<h3>${esc(c.facts.heading)}</h3>`,
    `<p>${esc(c.facts.description)}</p>`,
    `<ul>\n${c.facts.items.map((i) => `  <li>${esc(i.text)}</li>`).join("\n")}\n</ul>`,
    `<!-- Accordions -->`,
    `<h2>${em(c.learn.heading)}</h2>`,
    `<p>${esc(c.learn.description)}</p>`,
    ...c.learn.items.map((i) => `<h3>${esc(i.title)}</h3>\n<p>${esc(i.body)}</p>`),
    `<!-- Testimonial -->`,
    `<blockquote>\n<p>${esc(c.testimonial.quote)}</p>\n<cite>${esc(c.testimonial.name)}</cite>\n</blockquote>`,
    `<!-- Four Year Plan -->`,
    ...c.plan.years.map((y) => `<h4>${esc(y.title)}</h4>\n<ul>${y.courses.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`),
    `<!-- Career & Success Outcomes -->`,
    `<h2>${esc(c.careers.heading)}</h2>`,
    `<h3>${esc(c.careers.h3)}</h3>`,
    `<p>${esc(c.careers.body)}</p>`,
    `<h4>${esc(c.careers.pathsHeading)}</h4>\n<ul>${c.careers.paths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
    `<h4>${esc(c.careers.outcomesHeading)}</h4>\n<ul>${c.careers.outcomes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
    `<!-- Cards -->`,
    `<h3>${esc(c.faculty.heading)}</h3>`,
    `<p>${esc(c.faculty.description)}</p>`,
  ].join("\n")
}

// ── Field groups, one per template section ──────────────────────────────────

interface FieldDef {
  label: string
  value: string
  rows?: number
  checks?: CheckId[]
}

function fieldGroups(c: DegreeContent): { id: SectionId; title: string; fields: FieldDef[] }[] {
  return [
    {
      id: "banner",
      title: "Degree Banner",
      fields: [
        { label: "Format", value: c.banner.format },
        { label: "H1 (degree name)", value: c.banner.h1 },
        { label: "Description", value: c.banner.description, rows: 3 },
        { label: "Button", value: c.banner.button },
      ],
    },
    {
      id: "intro",
      title: "Intro",
      fields: [
        { label: "H2", value: c.intro.h2, checks: ["intro-italic"] },
        { label: "Body", value: c.intro.body, rows: 5, checks: ["oxford-comma", "admission"] },
      ],
    },
    {
      id: "facts",
      title: "Fact Feature",
      fields: [
        { label: "H3", value: c.facts.heading },
        { label: "Description", value: c.facts.description, rows: 3 },
        ...c.facts.items.map((item, i) => ({ label: `Fact ${i + 1}`, value: item.text, rows: 2, checks: i === 3 ? (["percent"] as CheckId[]) : undefined })),
      ],
    },
    {
      id: "learn",
      title: "Accordions",
      fields: [
        { label: "H2", value: c.learn.heading },
        { label: "Description", value: c.learn.description, rows: 3 },
        ...c.learn.items.map((item, i) => ({ label: `Item ${i + 1}: ${item.title}`, value: item.body, rows: 3 })),
      ],
    },
    {
      id: "testimonial",
      title: "Testimonial",
      fields: [
        { label: "Name and class year", value: c.testimonial.name },
        { label: "Quote", value: c.testimonial.quote, rows: 3 },
        { label: "Body", value: c.testimonial.body, rows: 3 },
        { label: "Link text", value: c.testimonial.cta },
      ],
    },
    {
      id: "plan",
      title: "Timeline: Four Year Plan",
      fields: c.plan.years.map((y) => ({ label: y.title, value: y.courses.join("\n"), rows: y.courses.length })),
    },
    {
      id: "careers",
      title: "Career & Success Outcomes",
      fields: [
        { label: "H3", value: c.careers.h3 },
        { label: "Body", value: c.careers.body, rows: 3 },
        { label: c.careers.pathsHeading, value: c.careers.paths.join("\n"), rows: 4 },
        { label: "Outcomes H4", value: c.careers.outcomesHeading, checks: ["ampersand"] },
        { label: "Outcomes list", value: c.careers.outcomes.join("\n"), rows: 3 },
      ],
    },
    {
      id: "faculty",
      title: "Cards: Faculty",
      fields: [
        { label: "H3", value: c.faculty.heading, checks: ["title-case"] },
        { label: "Description", value: c.faculty.description, rows: 2 },
        ...c.faculty.cards.map((card, i) => ({ label: `Card ${i + 1}`, value: card.kind === "stat" ? `${card.value} · ${card.text}` : card.text })),
        { label: "Link text", value: c.faculty.link },
      ],
    },
  ]
}

// ── Editor ──────────────────────────────────────────────────────────────────

export function CopyEditor({ copyToClipboard }: { copyToClipboard: (text: string, label: string) => void }) {
  const [fixed, setFixed] = useState<Set<CheckId>>(new Set())
  const [checksOpen, setChecksOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.6)

  const content = useMemo(() => withFixes(fixed), [fixed])
  const open = TEMPLATE_CHECKS.filter((c) => !fixed.has(c.id))
  const passCount = TEMPLATE_CHECKS_PASSING.length + fixed.size
  const totalChecks = TEMPLATE_CHECKS_PASSING.length + TEMPLATE_CHECKS.length
  const marks = useMemo(() => (checksOpen ? new Set<string>(open.map((c) => c.id)) : new Set<string>()), [checksOpen, open])

  const applyFix = (id: CheckId) => setFixed((prev) => new Set(prev).add(id))

  const scrollToSection = (id: SectionId) => {
    const box = scrollRef.current
    const el = box?.querySelector<HTMLElement>(`[data-section="${id}"]`)
    if (!box || !el) return
    box.scrollTo({ top: Math.max(0, el.offsetTop * scale - 16), behavior: "smooth" })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Editor header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Coe College &middot; Academic Programs</span>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{NURSING_PAGE.title} (BSN)</h2>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold">{NURSING_PAGE.version}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold">Sample copy</span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setChecksOpen((v) => !v)}
            aria-expanded={checksOpen}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border transition ${
              checksOpen
                ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                : "border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <ClipboardCheck size={14} />
            Checks
            <span
              className={`tabular-nums text-[11px] px-1.5 py-px rounded-full ${
                open.length ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
              }`}
            >
              {open.length ? `${open.length} to fix` : "All pass"}
            </span>
          </button>
          <button
            onClick={() => copyToClipboard(toCleanHtml(content), "Clean HTML")}
            className="text-xs font-semibold px-3 py-2 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Copy clean HTML
          </button>
          <button className="text-xs font-semibold px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">Send for CM review</button>
        </div>
      </div>

      <div className="flex gap-4 items-start">
        {/* Fields */}
        <div className="w-[340px] shrink-0 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="flex justify-between items-center px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Fields</h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Template: Degree Detail</span>
          </div>
          <div className="overflow-y-auto h-[calc(100vh-300px)] min-h-[560px] px-4 py-3 flex flex-col gap-5">
            {fieldGroups(content).map((g) => (
              <section key={g.id} className="flex flex-col gap-3">
                <button
                  onClick={() => scrollToSection(g.id)}
                  className="text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                  title="Show this section in the preview"
                >
                  {g.title}
                </button>
                {g.fields.map((f) => (
                  <FieldInput
                    key={f.label}
                    field={f}
                    flagged={checksOpen && !!f.checks?.some((id) => !fixed.has(id))}
                    onCopy={() => copyToClipboard(f.value, f.label)}
                  />
                ))}
              </section>
            ))}
            <p className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500 border-t border-black/[0.06] dark:border-white/[0.08] pt-3">
              Alert bar, breadcrumb, job-data embed, RFI form and footer are site-wide components. They are not edited per page.
            </p>
          </div>
        </div>

        {/* Live preview at true design size, scaled to fit */}
        <div className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-sm">
          <div className="flex items-center gap-3 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/60">
            <div className="flex gap-1.5" aria-hidden>
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-md px-2 py-1">
              <Lock size={10} className="shrink-0" />
              <span className="truncate">coe.edu{NURSING_PAGE.newUrl}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
              Figma: Degree Detail &middot; 1280px at {Math.round(scale * 100)}%
            </span>
          </div>
          <div ref={scrollRef} className="relative overflow-y-auto overflow-x-hidden h-[calc(100vh-300px)] min-h-[560px] bg-white">
            <ScaledPage onScale={setScale}>
              <CoeDegreeTemplate content={content} marks={marks} />
            </ScaledPage>
          </div>
        </div>
      </div>

      {checksOpen && (
        <ChecksPanel
          open={open}
          fixed={fixed}
          passCount={passCount}
          totalChecks={totalChecks}
          onApply={applyFix}
          onShow={scrollToSection}
          onClose={() => setChecksOpen(false)}
        />
      )}
    </div>
  )
}

/** Renders children at the 1280px design width and scales them to the available width. */
function ScaledPage({ children, onScale }: { children: React.ReactNode; onScale: (s: number) => void }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.6)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const s = o.clientWidth / DESIGN_WIDTH
      setScale(s)
      setHeight(i.offsetHeight * s)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [])

  useEffect(() => onScale(scale), [scale, onScale])

  return (
    <div ref={outer} className="w-full" style={{ height }}>
      <div ref={inner} style={{ width: DESIGN_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  )
}

function FieldInput({ field, flagged, onCopy }: { field: FieldDef; flagged: boolean; onCopy: () => void }) {
  const cls = `w-full text-[13px] leading-relaxed text-slate-900 dark:text-white bg-white dark:bg-slate-900 border rounded-lg px-2.5 py-2 resize-none ${
    flagged ? "border-amber-400 dark:border-amber-600 bg-amber-50/60 dark:bg-amber-950/20" : "border-black/[0.06] dark:border-white/[0.08]"
  }`
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">{field.label}</label>
      <div className="relative group">
        {field.rows ? <textarea readOnly rows={field.rows} value={field.value} className={cls} /> : <input readOnly value={field.value} className={cls} />}
        <button
          onClick={onCopy}
          className="absolute top-1.5 right-1.5 text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 transition hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          Copy
        </button>
      </div>
    </div>
  )
}

function ChecksPanel({
  open,
  fixed,
  passCount,
  totalChecks,
  onApply,
  onShow,
  onClose,
}: {
  open: typeof TEMPLATE_CHECKS
  fixed: Set<CheckId>
  passCount: number
  totalChecks: number
  onApply: (id: CheckId) => void
  onShow: (id: SectionId) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <aside
      role="dialog"
      aria-label="Checks"
      className="fixed right-4 top-20 bottom-4 z-40 w-[360px] flex flex-col bg-white dark:bg-slate-900 border border-black/[0.08] dark:border-white/[0.1] rounded-2xl shadow-2xl"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Checks</h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold tabular-nums">
            {passCount} of {totalChecks} pass
          </span>
        </div>
        <button onClick={onClose} aria-label="Close checks" className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">Issues are highlighted on the page while this panel is open.</p>
        {open.map((c) => (
          <div
            key={c.id}
            className={`text-[12px] leading-relaxed px-3 py-2.5 rounded-xl flex flex-col gap-2 ${
              c.severity === "error" ? "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200" : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
            }`}
          >
            <span>
              <b>{c.field}:</b> {c.message}
            </span>
            <div className="flex items-center gap-3">
              <button
                onClick={() => onApply(c.id)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-md text-white transition ${c.severity === "error" ? "bg-red-600 hover:bg-red-700" : "bg-amber-600 hover:bg-amber-700"}`}
              >
                {c.fixAction}
              </button>
              <button onClick={() => onShow(c.section)} className="text-[11px] font-semibold underline underline-offset-2 opacity-80 hover:opacity-100">
                Show on page
              </button>
            </div>
          </div>
        ))}

        <div className="flex flex-col gap-1.5 mt-1 text-[12px] text-slate-700 dark:text-slate-300">
          {TEMPLATE_CHECKS_PASSING.map((c) => (
            <div key={c} className="flex gap-2">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">&#10003;</span>
              {c}
            </div>
          ))}
          {TEMPLATE_CHECKS.filter((c) => fixed.has(c.id)).map((c) => (
            <div key={c.id} className="flex gap-2">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">&#10003;</span>
              {c.field} (fixed)
            </div>
          ))}
        </div>

        <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mb-2">Sign-off path</p>
          <div className="flex flex-col gap-1 text-xs">
            <div className="flex justify-between"><span className="text-slate-900 dark:text-white">CM review</span><span className="text-slate-500 dark:text-slate-400">Next</span></div>
            <div className="flex justify-between"><span className="text-slate-900 dark:text-white">Client copy approval</span><span className="text-slate-500 dark:text-slate-400">Then</span></div>
            <div className="flex justify-between"><span className="text-slate-900 dark:text-white">Lock as approved</span><span className="text-slate-500 dark:text-slate-400">Auto</span></div>
          </div>
        </div>
      </div>
    </aside>
  )
}
