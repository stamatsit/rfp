import { useState } from "react"
import { CLIENT_REVIEW, COE_BRAND } from "./mockData"

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

export function ClientReview() {
  const [viewMode, setViewMode] = useState<"side-by-side" | "new-only" | "changes">("side-by-side")
  const [approved, setApproved] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      {/* Client portal header (lighter chrome to feel client-facing) */}
      <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: COE_BRAND.crimson }}>
        <div className="px-5 py-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-28 h-9 rounded-md flex items-center justify-center text-[10px] font-semibold"
              style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.7)" }}
            >
              Coe College
            </div>
            <div className="text-white">
              <p className="font-semibold text-sm">Website review</p>
              <p className="text-[11px] opacity-80">Coe College &middot; new site</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-white text-xs">
            <span className="opacity-80">Signed in as {CLIENT_REVIEW.reviewer}</span>
            <span className="text-[10px] opacity-60">Powered by Migration Hub</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        {/* Hero stat cards */}
        <div className="flex-[2_1_420px] min-w-0">
          <Card className="p-5">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              You have {CLIENT_REVIEW.pagesWaiting} pages waiting for review
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Academic Programs is first. Approving a page locks its copy for building.
            </p>
            <div className="h-2 rounded-full mt-3" style={{ backgroundColor: COE_BRAND.xlightGray }}>
              <div
                className="h-2 rounded-full"
                style={{ width: `${CLIENT_REVIEW.approvedPct}%`, backgroundColor: COE_BRAND.crimson }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {CLIENT_REVIEW.totalApproved} of {CLIENT_REVIEW.totalPages} pages approved or signed off
            </p>
          </Card>
        </div>

        {/* Asset requests */}
        <div className="flex-[1_1_260px] min-w-0">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">We need from you</h3>
            <div className="flex flex-col gap-2">
              {CLIENT_REVIEW.assetRequests.map((a) => (
                <div key={a.label} className="flex justify-between text-sm">
                  <span className="text-slate-700 dark:text-slate-300">{a.label}</span>
                  <span className={`font-semibold text-xs ${a.due === "overdue" ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {a.detail ? `${a.detail} · ` : ""}{a.due}
                  </span>
                </div>
              ))}
            </div>
            <button className="mt-3 text-xs font-semibold px-3 py-2 rounded-lg border text-slate-700 dark:text-slate-300 border-black/[0.06] dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-slate-800 transition" style={{ borderColor: COE_BRAND.crimson, color: COE_BRAND.crimson }}>
              Upload files
            </button>
          </Card>
        </div>
      </div>

      {/* Review area */}
      <div className="flex flex-wrap gap-4 items-start">
        {/* Page list sidebar */}
        <div className="flex-[1_1_240px] max-w-[300px]">
          <Card className="p-2">
            {CLIENT_REVIEW.sections.map((s) => (
              <div key={s.name}>
                <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mt-1">
                  {s.name} &middot; {s.count}
                </p>
                {s.pages.map((p) => (
                  <div
                    key={p.title}
                    className={`px-3 py-2.5 rounded-lg flex flex-col gap-0.5 cursor-default ${
                      p.active
                        ? "bg-emerald-50 dark:bg-emerald-950/40"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                    }`}
                  >
                    <span className={`text-sm font-semibold ${p.active ? "text-emerald-800 dark:text-emerald-200" : "text-slate-900 dark:text-white"}`}>
                      {p.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{p.type}</span>
                  </div>
                ))}
              </div>
            ))}
          </Card>
        </div>

        {/* Page review panel */}
        <div className="flex-[999_1_600px] min-w-0">
          <Card className="overflow-hidden">
            {/* Review header */}
            <div className="flex flex-wrap justify-between items-center gap-2 px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Copy approval &middot; version 3</p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Nursing (BSN)</h3>
              </div>
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                {(["side-by-side", "new-only", "changes"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setViewMode(m)}
                    className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-md transition ${
                      viewMode === m
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m === "side-by-side" ? "Side by side" : m === "new-only" ? "New only" : "Changes"}
                  </button>
                ))}
              </div>
            </div>

            {/* Comparison content */}
            <div className="grid grid-cols-2">
              {/* Current site */}
              {viewMode !== "new-only" && (
                <div className="p-4 border-r border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/30">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 mb-2">Current site</p>
                  <h4 className="text-lg font-bold text-slate-700 dark:text-slate-300">Nursing</h4>
                  <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400 mt-2">
                    The Nursing program at Coe College prepares students for a Bachelor of Science in Nursing degree. The program requires completion of prerequisite courses prior to application...
                  </p>
                </div>
              )}
              {/* New site */}
              <div className={`p-4 relative ${viewMode === "new-only" ? "col-span-2" : ""}`}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] mb-2" style={{ color: COE_BRAND.crimson }}>
                  New site
                </p>
                <h4 className="text-lg font-bold" style={{ fontFamily: COE_BRAND.headingFont, color: COE_BRAND.crimson }}>
                  Nursing (BSN)
                </h4>
                <p className="text-base font-semibold mt-2" style={{ fontFamily: COE_BRAND.headingFont, color: COE_BRAND.crimson }}>
                  <span className="bg-amber-100 dark:bg-amber-900/30">Start your career in healthcare</span>
                </p>
                <p className="text-sm leading-relaxed mt-2" style={{ color: COE_BRAND.charcoal }}>
                  Prepare for the NCLEX-RN exam with hands-on clinical experience at local hospitals. Finish your prerequisites, then apply to the program.
                </p>
                {/* Comment pin indicator */}
                <span className="absolute right-4 top-16 w-6 h-6 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center">
                  1
                </span>
              </div>
            </div>

            {/* Comment and actions */}
            <div className="flex flex-wrap gap-4 p-4 border-t border-black/[0.06] dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/30">
              <div className="flex-[999_1_360px] min-w-0 flex flex-col gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Comment on highlighted text</label>
                <textarea
                  readOnly
                  rows={2}
                  value="Can we adjust the subtext to reference BSN specifically? Something like 'Earn your BSN in four years.'"
                  className="w-full text-[13px] text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-lg px-2.5 py-2 resize-none"
                />
                <div className="flex gap-2 items-center">
                  <button className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                    Attach screenshot
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Screenshot is captured automatically for this pin</span>
                </div>
              </div>
              <div className="flex-[1_1_220px] flex flex-col gap-2 justify-end">
                {approved ? (
                  <div className="text-center py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
                    Page approved
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => setApproved(true)}
                      className="text-sm font-semibold py-3 rounded-xl text-white transition"
                      style={{ backgroundColor: COE_BRAND.crimson }}
                    >
                      Approve with 1 comment
                    </button>
                    <button className="text-sm font-semibold py-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                      Request changes
                    </button>
                  </>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
