import { useState } from "react"
import { Monitor, Smartphone } from "lucide-react"
import { NURSING_PAGE, NURSING_FIELDS, CHECKS, COE_BRAND, NURSING_CLEAN_HTML } from "./mockData"

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

export function CopyEditor({ copyToClipboard }: { copyToClipboard: (text: string, label: string) => void }) {
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop")
  const [fixedChecks, setFixedChecks] = useState<Set<string>>(new Set())

  const toggleFix = (field: string) => {
    setFixedChecks((prev) => {
      const next = new Set(prev)
      if (next.has(field)) next.delete(field)
      else next.add(field)
      return next
    })
  }

  const passCount = CHECKS.passing.length + fixedChecks.size
  const totalChecks = CHECKS.passing.length + CHECKS.failing.length

  return (
    <div className="flex flex-col gap-4">
      {/* Editor header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Coe College &middot; Academic Programs</span>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{NURSING_PAGE.title} (BSN)</h2>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold">
            {NURSING_PAGE.version}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold">
            Sample copy
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => copyToClipboard(NURSING_CLEAN_HTML, "Clean HTML")}
            className="text-xs font-semibold px-3 py-2 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Copy clean HTML
          </button>
          <button className="text-xs font-semibold px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">
            Send for CM review
          </button>
        </div>
      </div>

      {/* Three-panel layout */}
      <div className="flex flex-wrap gap-4 items-start">
        {/* Fields panel */}
        <div className="flex-[1_1_300px] max-w-[380px] flex flex-col gap-3">
          <Card className="p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Fields</h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Template: {NURSING_PAGE.template}</span>
            </div>

            <div className="flex flex-col gap-4">
              {/* Meta description */}
              <FieldInput
                label={NURSING_FIELDS.metaDescription.label}
                value={NURSING_FIELDS.metaDescription.value}
                charCount={NURSING_FIELDS.metaDescription.charCount}
                maxChars={NURSING_FIELDS.metaDescription.maxChars}
                hasError={NURSING_FIELDS.metaDescription.hasError}
                rows={3}
                onCopy={() => copyToClipboard(NURSING_FIELDS.metaDescription.value, "Meta description")}
              />

              {/* Eyebrow */}
              <FieldInput
                label={NURSING_FIELDS.eyebrow.label}
                value={NURSING_FIELDS.eyebrow.value}
                charCount={NURSING_FIELDS.eyebrow.charCount}
                maxChars={NURSING_FIELDS.eyebrow.maxChars}
                onCopy={() => copyToClipboard(NURSING_FIELDS.eyebrow.value, "Eyebrow")}
              />

              {/* H1 */}
              <FieldInput
                label={NURSING_FIELDS.h1.label}
                value={NURSING_FIELDS.h1.value}
                hasError={NURSING_FIELDS.h1.hasError}
                errorDetail={NURSING_FIELDS.h1.errorDetail}
                onCopy={() => copyToClipboard(NURSING_FIELDS.h1.value, "H1")}
              />

              {/* Subtext */}
              <FieldInput
                label={NURSING_FIELDS.subtext.label}
                value={NURSING_FIELDS.subtext.value}
                charCount={NURSING_FIELDS.subtext.charCount}
                maxChars={NURSING_FIELDS.subtext.maxChars}
                hasError={NURSING_FIELDS.subtext.hasError}
                onCopy={() => copyToClipboard(NURSING_FIELDS.subtext.value, "Subtext")}
              />

              {/* Button */}
              <FieldInput
                label={NURSING_FIELDS.button.label}
                value={NURSING_FIELDS.button.value}
                hasError={NURSING_FIELDS.button.hasError}
                errorDetail={NURSING_FIELDS.button.errorDetail}
                onCopy={() => copyToClipboard(NURSING_FIELDS.button.value, "Button text")}
              />

              {/* Enhanced Intro */}
              <FieldInput
                label={NURSING_FIELDS.intro.label}
                value={NURSING_FIELDS.intro.value}
                hasError={NURSING_FIELDS.intro.hasError}
                rows={5}
                onCopy={() => copyToClipboard(NURSING_FIELDS.intro.value, "Intro")}
              />

              {/* Testimonial */}
              <FieldInput
                label={NURSING_FIELDS.testimonial.label}
                value={`"${NURSING_FIELDS.testimonial.quote}" - ${NURSING_FIELDS.testimonial.attribution}`}
                charCount={NURSING_FIELDS.testimonial.quoteCharCount}
                maxChars={NURSING_FIELDS.testimonial.maxChars}
                hasError={NURSING_FIELDS.testimonial.hasError}
                rows={3}
                onCopy={() => copyToClipboard(NURSING_FIELDS.testimonial.quote, "Testimonial")}
              />
            </div>
          </Card>
        </div>

        {/* Live preview */}
        <div className="flex-[999_1_480px] min-w-0 flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Live preview</h3>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
              <button
                onClick={() => setPreviewMode("desktop")}
                className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md transition ${
                  previewMode === "desktop"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Monitor size={12} /> Desktop
              </button>
              <button
                onClick={() => setPreviewMode("mobile")}
                className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md transition ${
                  previewMode === "mobile"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Smartphone size={12} /> Mobile
              </button>
            </div>
          </div>

          <CoePreview mode={previewMode} />
        </div>

        {/* Checks panel */}
        <div className="flex-[1_1_260px] max-w-[320px] flex flex-col gap-3">
          <Card className="p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Checks</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold">
                {passCount} of {totalChecks} pass
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {/* Failing checks */}
              {CHECKS.failing.map((c) => {
                const isFixed = fixedChecks.has(c.field)
                if (isFixed) return null
                return (
                  <div
                    key={c.field}
                    className={`text-[12px] leading-relaxed px-3 py-2.5 rounded-xl flex flex-col gap-2 ${
                      c.severity === "error"
                        ? "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200"
                        : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
                    }`}
                  >
                    <span>
                      <b>{c.field}:</b> {c.message}
                    </span>
                    {c.fixAction && (
                      <button
                        onClick={() => toggleFix(c.field)}
                        className={`self-start text-[11px] font-semibold px-2.5 py-1 rounded-md text-white transition ${
                          c.severity === "error"
                            ? "bg-red-600 hover:bg-red-700"
                            : "bg-amber-600 hover:bg-amber-700"
                        }`}
                      >
                        {c.fixAction}
                      </button>
                    )}
                  </div>
                )
              })}

              {/* Passing checks */}
              <div className="flex flex-col gap-1.5 mt-1 text-[12px] text-slate-700 dark:text-slate-300">
                {CHECKS.passing.map((c) => (
                  <div key={c} className="flex gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">&#10003;</span>
                    {c}
                  </div>
                ))}
                {/* Show fixed items as passing */}
                {Array.from(fixedChecks).map((f) => (
                  <div key={f} className="flex gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">&#10003;</span>
                    {f} (fixed)
                  </div>
                ))}
              </div>
            </div>

            {/* Sign-off path */}
            <div className="mt-4 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mb-2">Sign-off path</p>
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between"><span className="text-slate-900 dark:text-white">CM review</span><span className="text-slate-500 dark:text-slate-400">Next</span></div>
                <div className="flex justify-between"><span className="text-slate-900 dark:text-white">Client copy approval</span><span className="text-slate-500 dark:text-slate-400">Then</span></div>
                <div className="flex justify-between"><span className="text-slate-900 dark:text-white">Lock as approved</span><span className="text-slate-500 dark:text-slate-400">Auto</span></div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ── Field input component ───────────────────────────────────────────────────

function FieldInput({
  label,
  value,
  charCount,
  maxChars,
  hasError,
  errorDetail,
  rows,
  onCopy,
}: {
  label: string
  value: string
  charCount?: number
  maxChars?: number
  hasError?: boolean
  errorDetail?: string
  rows?: number
  onCopy: () => void
}) {
  const isOver = charCount != null && maxChars != null && charCount > maxChars

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between items-center">
        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">{label}</label>
        {charCount != null && maxChars != null && (
          <span className={`text-[11px] font-semibold tabular-nums ${isOver ? "text-red-600 dark:text-red-400" : "text-slate-400"}`}>
            {charCount} / {maxChars}
          </span>
        )}
      </div>
      <div className="relative group">
        {rows ? (
          <textarea
            readOnly
            rows={rows}
            value={value}
            className={`w-full text-[13px] leading-relaxed text-slate-900 dark:text-white bg-white dark:bg-slate-900 border rounded-lg px-2.5 py-2 resize-none ${
              hasError
                ? "border-red-300 dark:border-red-700 bg-red-50/50 dark:bg-red-950/20"
                : "border-black/[0.06] dark:border-white/[0.08]"
            }`}
          />
        ) : (
          <input
            readOnly
            value={value}
            className={`w-full text-[13px] text-slate-900 dark:text-white bg-white dark:bg-slate-900 border rounded-lg px-2.5 py-2 ${
              hasError
                ? "border-red-300 dark:border-red-700 bg-red-50/50 dark:bg-red-950/20"
                : "border-black/[0.06] dark:border-white/[0.08]"
            }`}
          />
        )}
        <button
          onClick={onCopy}
          className="absolute top-1.5 right-1.5 text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          Copy
        </button>
      </div>
      {errorDetail && (
        <p className="text-[11px] text-red-600 dark:text-red-400">{errorDetail}</p>
      )}
    </div>
  )
}

// ── Coe-branded preview pane ────────────────────────────────────────────────

function CoePreview({ mode }: { mode: "desktop" | "mobile" }) {
  const isMobile = mode === "mobile"
  const f = NURSING_FIELDS

  return (
    <div
      className={`bg-white border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-md transition-all duration-300 ${
        isMobile ? "max-w-[375px] mx-auto" : ""
      }`}
    >
      {/* Top nav bar */}
      <div
        className="text-white px-4 py-2.5 flex justify-between items-center text-xs"
        style={{ backgroundColor: COE_BRAND.crimson, fontFamily: COE_BRAND.headingFont }}
      >
        <span className="font-semibold tracking-wide uppercase" style={{ letterSpacing: "0.07em", fontSize: isMobile ? 11 : 13 }}>
          Coe College
        </span>
        {!isMobile && (
          <span className="opacity-80 text-[11px] tracking-wide uppercase" style={{ letterSpacing: "0.05em" }}>
            What Can I Study? &middot; What is Coe Like? &middot; Admission & Costs &middot; Visit
          </span>
        )}
      </div>

      {/* Degree Banner */}
      <div className="text-white px-6 py-8 relative" style={{ backgroundColor: COE_BRAND.deepCrimson }}>
        {/* Eyebrow */}
        <p
          className="text-xs uppercase tracking-widest opacity-80 mb-2"
          style={{ fontFamily: COE_BRAND.headingFont, letterSpacing: "0.15em", fontSize: isMobile ? 10 : 12 }}
        >
          {f.eyebrow.value}
        </p>
        {/* H1 with italic emphasis */}
        <h1
          style={{
            fontFamily: COE_BRAND.headingFont,
            fontSize: isMobile ? 28 : 40,
            fontWeight: 600,
            lineHeight: 1.1,
            letterSpacing: "-0.03em",
          }}
        >
          Become{" "}
          <span
            style={{
              fontFamily: COE_BRAND.italicAccentFont,
              fontStyle: "italic",
              fontWeight: 400,
              fontSize: isMobile ? 32 : 46,
              color: COE_BRAND.accessibleGold,
              // Outline to show this is the error
              outline: "2px dashed #F79009",
              outlineOffset: "3px",
            }}
          >
            Nursing
          </span>{" "}
          Leader
        </h1>
        {/* Subtext */}
        <p className="mt-3 text-sm opacity-90" style={{ fontFamily: COE_BRAND.headingFont }}>
          {f.subtext.value}
        </p>
        {/* Button */}
        <button
          className="mt-4 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider rounded"
          style={{
            fontFamily: COE_BRAND.headingFont,
            backgroundColor: "white",
            color: COE_BRAND.crimson,
            letterSpacing: "0.07em",
            // Outline to show this is incorrect (not uppercase in the field)
            outline: "2px dashed #F79009",
            outlineOffset: "3px",
          }}
        >
          {f.button.value}
        </button>
      </div>

      {/* Enhanced intro */}
      <div className="px-6 py-6" style={{ fontFamily: COE_BRAND.headingFont }}>
        <p className="text-sm leading-relaxed" style={{ color: COE_BRAND.charcoal }}>
          {f.intro.value}
        </p>
      </div>

      {/* Fact feature */}
      <div className="px-6 pb-4">
        <div className="grid grid-cols-3 gap-3">
          {f.facts.value.map((fact) => (
            <div
              key={fact.label}
              className="text-center p-3 rounded-xl border"
              style={{ borderColor: COE_BRAND.lightGray }}
            >
              <p
                className="text-2xl font-medium"
                style={{ fontFamily: COE_BRAND.statFont, color: COE_BRAND.crimson }}
              >
                {fact.number}
              </p>
              <p className="text-[11px] mt-1" style={{ color: COE_BRAND.darkGray, fontFamily: COE_BRAND.headingFont }}>
                {fact.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Accordion preview */}
      <div className="px-6 pb-4" style={{ fontFamily: COE_BRAND.headingFont }}>
        <div className="border-t" style={{ borderColor: COE_BRAND.lightGray }}>
          {f.accordion.items.map((item, i) => (
            <div key={item.title} className="border-b py-3" style={{ borderColor: COE_BRAND.lightGray }}>
              <div className="flex justify-between items-center font-semibold text-sm" style={{ color: COE_BRAND.crimson }}>
                <span>{item.title}</span>
                <span>{i === 0 ? "−" : "+"}</span>
              </div>
              {i === 0 && (
                <p className="text-[13px] leading-relaxed mt-2" style={{ color: COE_BRAND.charcoal }}>
                  {item.body}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Testimonial preview */}
      <div className="px-6 pb-6" style={{ fontFamily: COE_BRAND.headingFont }}>
        <div className="p-4 rounded-xl" style={{ backgroundColor: COE_BRAND.xlightGray }}>
          <p className="text-sm italic leading-relaxed" style={{ color: COE_BRAND.charcoal }}>
            &ldquo;{f.testimonial.quote}&rdquo;
          </p>
          <p className="text-xs mt-2 font-semibold" style={{ color: COE_BRAND.crimson }}>
            {f.testimonial.attribution}
          </p>
        </div>
      </div>
    </div>
  )
}
