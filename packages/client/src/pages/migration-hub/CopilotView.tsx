import { useState } from "react"
import { Send } from "lucide-react"
import { NURSING_FIELDS, COE_BRAND } from "./mockData"

type TabId = "process" | "overview" | "editor" | "copilot" | "client" | "queue" | "rulebook" | "qa" | "launch"

export function CopilotView({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const [activeTab, setActiveTab] = useState<"preview" | "fields" | "checks">("preview")

  return (
    <div className="flex flex-wrap gap-4 items-stretch min-h-[700px]">
      {/* Chat sidebar */}
      <div className="flex-[1_1_220px] max-w-[260px] bg-slate-50 dark:bg-slate-800/50 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-4 flex flex-col gap-2">
        <p className="font-semibold text-sm text-slate-900 dark:text-white mb-2">Microsoft 365 Copilot</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mt-2 mb-1">Agents</p>
        <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold text-sm">
          <span className="w-4 h-4 rounded bg-indigo-500 flex-none" />
          Migration Hub
        </div>
        <div className="px-2.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-default">
          Brand Voice QA
        </div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mt-4 mb-1">Recent</p>
        <div className="px-2.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-400 cursor-default">Nursing BSN copy</div>
        <div className="px-2.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-400 cursor-default">My build queue today</div>
        <div className="px-2.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-400 cursor-default">Italic emphasis rules</div>
      </div>

      {/* Main chat area */}
      <div className="flex-[999_1_560px] min-w-0 flex flex-col bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden">
        {/* Agent header */}
        <div className="px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-indigo-500 flex-none" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Migration Hub agent</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Drafting, Word files, sign-off routing, project status</p>
            </div>
          </div>
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
            Coe College
          </span>
        </div>

        {/* Chat messages */}
        <div className="flex-1 px-5 py-5 flex flex-col gap-5 overflow-y-auto">
          {/* User message */}
          <div className="self-end max-w-[560px] bg-indigo-600 text-white px-4 py-3 rounded-2xl rounded-br-sm text-sm leading-relaxed">
            Open the Nursing BSN page. Pull in the Word draft from SharePoint and check it against the template.
          </div>

          {/* Agent response */}
          <div className="flex gap-3 items-start">
            <span className="flex-none w-7 h-7 rounded-lg bg-indigo-500" />
            <div className="flex flex-col gap-3 min-w-0 flex-1">
              <p className="text-sm leading-relaxed text-slate-900 dark:text-white">
                I loaded <b>coe-degree-nursing-bsn-draft-v3.docx</b> into Degree page v2. Two things need you: the meta description is 6 characters over, and the italic emphasis is on the wrong word.
              </p>

              {/* Embedded editor widget */}
              <div className="bg-white dark:bg-slate-800 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-md">
                {/* Widget header */}
                <div className="flex justify-between items-center px-3.5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex-wrap gap-2">
                  <div className="flex gap-1 bg-slate-100 dark:bg-slate-700 p-0.5 rounded-lg">
                    {(["preview", "fields", "checks"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setActiveTab(t)}
                        className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-md transition ${
                          activeTab === t
                            ? "bg-white dark:bg-slate-600 text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {t === "checks" ? "Checks (2)" : t.charAt(0).toUpperCase() + t.slice(1)}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Degree page v2 &middot; Draft v3</span>
                </div>

                {/* Widget body */}
                <div className="flex flex-wrap">
                  {/* Preview */}
                  <div className="flex-[999_1_360px] min-w-0 p-3.5">
                    {activeTab === "preview" && <CopilotPreview />}
                    {activeTab === "fields" && <CopilotFields />}
                    {activeTab === "checks" && <CopilotChecks />}
                  </div>
                </div>

                {/* Widget actions */}
                <div className="flex flex-wrap gap-2 px-3.5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/60">
                  <button className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition">
                    Apply both fixes
                  </button>
                  <button className="text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                    Copy clean HTML
                  </button>
                  <button className="text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                    Save back to Word
                  </button>
                  <button
                    onClick={() => onNavigate("editor")}
                    className="text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    Open full editor &rarr;
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick prompts */}
          <div className="flex flex-wrap gap-2 pl-10">
            <span className="text-xs px-3 py-1.5 rounded-full border border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 cursor-default">
              What's on my build queue?
            </span>
            <span className="text-xs px-3 py-1.5 rounded-full border border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 cursor-default">
              Draft the History BA page
            </span>
            <span className="text-xs px-3 py-1.5 rounded-full border border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 cursor-default">
              Which pages wait on client approval?
            </span>
          </div>
        </div>

        {/* Input area */}
        <div className="px-5 py-4 border-t border-black/[0.06] dark:border-white/[0.08]">
          <div className="flex gap-2 items-center bg-slate-50 dark:bg-slate-800 border border-black/[0.06] dark:border-white/[0.08] rounded-xl px-4 py-2.5">
            <input
              readOnly
              placeholder="Message Migration Hub"
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400"
            />
            <button className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 transition">
              <Send size={14} />
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 text-center">
            Embedded editor runs as an SPFx Copilot UX component. The same editor opens in the browser for clients and mobile.
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Copilot widget sub-views ────────────────────────────────────────────────

function CopilotPreview() {
  const f = NURSING_FIELDS
  return (
    <div className="border border-black/[0.06] dark:border-white/[0.08] rounded-xl overflow-hidden">
      <div className="text-white px-4 py-5" style={{ backgroundColor: COE_BRAND.deepCrimson }}>
        <p className="text-[10px] opacity-80" style={{ fontFamily: COE_BRAND.headingFont }}>
          What Can I Study? / Nursing
        </p>
        <h2
          className="mt-1"
          style={{
            fontFamily: COE_BRAND.headingFont,
            fontSize: 22,
            fontWeight: 600,
            lineHeight: 1.1,
          }}
        >
          Become{" "}
          <span style={{ fontFamily: COE_BRAND.italicAccentFont, fontStyle: "italic", fontSize: 26, color: COE_BRAND.accessibleGold }}>
            a
          </span>{" "}
          Nursing Leader
        </h2>
        <div className="flex gap-1.5 mt-2 flex-wrap">
          <span className="text-[10px] px-2 py-0.5 rounded bg-white/10">{f.eyebrow.value}</span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-white/10">BSN</span>
        </div>
      </div>
      <div className="px-4 py-4">
        <p
          className="text-sm font-semibold"
          style={{ fontFamily: COE_BRAND.headingFont, color: COE_BRAND.crimson }}
        >
          {f.subtext.value}
        </p>
        <p className="text-xs mt-2 leading-relaxed" style={{ color: COE_BRAND.charcoal, fontFamily: COE_BRAND.headingFont }}>
          Prepare for the NCLEX-RN exam with hands-on clinical experience at local hospitals. Finish your prerequisites, then apply to the program.
        </p>
      </div>
    </div>
  )
}

function CopilotFields() {
  const f = NURSING_FIELDS
  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
        <span className="text-slate-500 dark:text-slate-400">Meta description</span>
        <p className="text-slate-900 dark:text-white mt-0.5">{f.metaDescription.value.slice(0, 80)}...</p>
        <span className="text-red-600 dark:text-red-400 text-[10px] font-semibold">{f.metaDescription.charCount} / {f.metaDescription.maxChars}</span>
      </div>
      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
        <span className="text-slate-500 dark:text-slate-400">H1</span>
        <p className="text-slate-900 dark:text-white mt-0.5">{f.h1.value}</p>
      </div>
      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
        <span className="text-slate-500 dark:text-slate-400">Button</span>
        <p className="text-slate-900 dark:text-white mt-0.5">{f.button.value}</p>
      </div>
    </div>
  )
}

function CopilotChecks() {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[12px] leading-relaxed px-2.5 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200">
        <b>Meta 161 / 155.</b> Drop "within nine months of graduation" or shorten to "within 9 months"?
      </div>
      <div className="text-[12px] leading-relaxed px-2.5 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200">
        <b>Italic rule:</b> "Nursing" is a key noun. Use a function word like "a" or "the" instead.
      </div>
      <div className="text-[12px] leading-relaxed px-2.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200">
        {NURSING_FIELDS.accordion.items.length + 4} checks pass, 2 style issues
      </div>
    </div>
  )
}
