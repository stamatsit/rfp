import { useState } from "react"
import { CLIENT_REVIEW, COE_BRAND } from "./mockData"
import coeLogoWhite from "./assets/coe-logo-horizontal-white.svg"
import { ViewHeader, Status, Btn } from "./ui"

// Pattern: Aboard document approval (document in the middle, one right column with status, comment and Approve).

export function ClientReview() {
  const [viewMode, setViewMode] = useState<"side-by-side" | "new-only">("side-by-side")
  const [approved, setApproved] = useState(false)
  const crimson = COE_BRAND.crimson

  return (
    <div>
      <ViewHeader title="Client review" meta={`The client's portal, as ${CLIENT_REVIEW.reviewer} sees it`} />

      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] overflow-hidden bg-white dark:bg-slate-900">
        {/* Portal bar */}
        <div className="px-5 py-3 flex flex-wrap justify-between items-center gap-3" style={{ backgroundColor: crimson }}>
          <div className="flex items-center gap-3">
            <img src={coeLogoWhite} alt="Coe College" className="h-6 w-auto pr-3 border-r border-white/25" />
            <span className="text-white text-sm font-medium">Website review</span>
          </div>
          <span className="text-white/80 text-xs">{CLIENT_REVIEW.reviewer}</span>
        </div>

        {/* Progress line */}
        <div className="px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-black/[0.06] dark:border-white/[0.08]">
          <p className="text-sm text-slate-900 dark:text-white">
            <span className="font-semibold">{CLIENT_REVIEW.pagesWaiting} pages</span> waiting for you
          </p>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="w-32 h-1 rounded-full bg-slate-100 dark:bg-slate-800">
              <span className="block h-1 rounded-full" style={{ width: `${CLIENT_REVIEW.approvedPct}%`, backgroundColor: crimson }} />
            </span>
            {CLIENT_REVIEW.totalApproved} of {CLIENT_REVIEW.totalPages} approved
          </div>
        </div>

        <div className="grid lg:grid-cols-[220px_1fr_300px]">
          {/* Page list */}
          <nav className="border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.08] py-3">
            {CLIENT_REVIEW.sections.map((s) => (
              <div key={s.name} className="mb-2">
                <p className="px-5 py-1.5 text-[11px] text-slate-400">{s.name}</p>
                {s.pages.map((p) => (
                  <div
                    key={p.title}
                    className={`px-5 py-1.5 text-[13px] cursor-default ${
                      p.active ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium" : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {p.title}
                  </div>
                ))}
              </div>
            ))}
          </nav>

          {/* The page */}
          <div className="min-w-0 border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <p className="text-[13px] font-medium text-slate-900 dark:text-white">Nursing (BSN)</p>
              <div className="flex gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                {(["side-by-side", "new-only"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setViewMode(m)}
                    className={`text-xs px-2.5 py-1 rounded transition ${
                      viewMode === m ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m === "side-by-side" ? "Compare" : "New only"}
                  </button>
                ))}
              </div>
            </div>
            <div className={`grid ${viewMode === "side-by-side" ? "sm:grid-cols-2" : ""}`}>
              {viewMode === "side-by-side" && (
                <div className="px-5 py-5 sm:border-r border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[11px] text-slate-400 mb-3">Current site</p>
                  <h4 className="text-lg font-semibold text-slate-500">Nursing</h4>
                  <p className="text-sm leading-relaxed text-slate-400 mt-2">
                    The Nursing program at Coe College prepares students for a Bachelor of Science in Nursing degree. The program requires completion of prerequisite courses prior to application...
                  </p>
                </div>
              )}
              <div className="px-5 py-5 relative">
                <p className="text-[11px] mb-3" style={{ color: crimson }}>New site</p>
                <h4 className="text-lg font-bold" style={{ fontFamily: COE_BRAND.headingFont, color: crimson }}>
                  Nursing (BSN)
                </h4>
                <p className="text-base font-semibold mt-2" style={{ fontFamily: COE_BRAND.headingFont, color: crimson }}>
                  <span className="bg-amber-100 dark:bg-amber-900/30">Start your career in healthcare</span>
                  <sup className="ml-1 inline-flex size-4 rounded-full bg-amber-500 text-white text-[10px] font-bold items-center justify-center align-middle">1</sup>
                </p>
                <p className="text-sm leading-relaxed mt-2" style={{ color: COE_BRAND.charcoal }}>
                  Prepare for the NCLEX-RN exam with hands-on clinical experience at local hospitals. Finish your prerequisites, then apply to the program.
                </p>
              </div>
            </div>
          </div>

          {/* Review column */}
          <div className="flex flex-col">
            <div className="px-5 py-4 flex-1 flex flex-col gap-3">
              <p className="text-xs text-slate-400">Copy approval &middot; version 3</p>
              <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] p-3">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                  <span className="size-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">1</span>
                  Your comment
                </p>
                <p className="text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed">
                  Can we adjust the subtext to reference BSN specifically? Something like "Earn your BSN in four years."
                </p>
              </div>
              {approved ? (
                <Status tone="green" className="mt-1">Approved with 1 comment</Status>
              ) : (
                <div className="flex flex-col gap-2 mt-1">
                  <button onClick={() => setApproved(true)} className="text-[13px] font-medium py-2 rounded-lg text-white" style={{ backgroundColor: crimson }}>
                    Approve with 1 comment
                  </button>
                  <Btn className="py-2">Request changes</Btn>
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <p className="text-[13px] font-medium text-slate-900 dark:text-white mb-2">We need from you</p>
              <ul className="flex flex-col gap-2">
                {CLIENT_REVIEW.assetRequests.map((r) => (
                  <li key={r.label} className="flex justify-between gap-2 text-[13px]">
                    <span className="text-slate-600 dark:text-slate-400">{r.label}</span>
                    <Status tone={r.due === "overdue" ? "red" : "amber"} className="!text-xs">{r.due}</Status>
                  </li>
                ))}
              </ul>
              <Btn className="mt-3 w-full">Upload files</Btn>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
