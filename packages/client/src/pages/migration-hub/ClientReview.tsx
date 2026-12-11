import { useState } from "react"
import { Lock } from "lucide-react"
import { CLIENT_REVIEW, COE_BRAND } from "./mockData"
import coeLogoWhite from "./assets/coe-logo-horizontal-white.svg"
import { CoeDegreeTemplate } from "./coe-template/CoeDegreeTemplate"
import { ScaledPage } from "./coe-template/ScaledPage"
import { useDemo, setDemo } from "./demoStore"
import { ViewHeader, Status, Btn, type TabId } from "./ui"

// Pattern: Aboard document approval (document in the middle, one right column with status, comment and Approve).

const EMPTY = new Map<string, string[]>()
const plain = (t: string) => t.replace(/\*/g, "")

/** What the client sees today on coe.edu, for the Compare view. */
const CURRENT = {
  h1: "Nursing",
  h2: "Nursing at Coe",
  body: "The Nursing program at Coe College prepares students for a Bachelor of Science in Nursing degree. The program requires completion of prerequisite courses prior to application to the nursing major.",
}

export function ClientReview({ notify, onNavigate }: { notify: (m: string) => void; onNavigate: (tab: TabId) => void }) {
  const { content, stage } = useDemo()
  const [mode, setMode] = useState<"page" | "compare">("page")
  const [comment, setComment] = useState("Can the intro heading mention the BSN? Something like \"Earn Your BSN at Coe\".")
  const crimson = COE_BRAND.crimson
  const reviewable = stage === "client"
  const approved = stage === "approved"
  const nursingLabel = approved ? "Approved" : reviewable ? "Ready for you" : "Being written"

  const approve = () => {
    setDemo({ stage: "approved" })
    notify(comment.trim() ? "Approved with 1 comment. Copy locked as v4 and sent to build" : "Approved. Copy locked as v4 and sent to build")
  }
  const requestChanges = () => {
    setDemo({ stage: "draft" })
    notify("Sent back to the writer with your comment")
  }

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

        <div className="px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-black/[0.06] dark:border-white/[0.08]">
          <p className="text-sm text-slate-900 dark:text-white">
            <span className="font-semibold">{CLIENT_REVIEW.pagesWaiting - (reviewable ? 0 : 1)} pages</span> waiting for you
          </p>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="w-32 h-1 rounded-full bg-slate-100 dark:bg-slate-800">
              <span className="block h-1 rounded-full" style={{ width: `${CLIENT_REVIEW.approvedPct}%`, backgroundColor: crimson }} />
            </span>
            {CLIENT_REVIEW.totalApproved + (approved ? 1 : 0)} of {CLIENT_REVIEW.totalPages} approved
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
                    className={`px-5 py-1.5 cursor-default ${p.active ? "bg-slate-100 dark:bg-slate-800" : ""}`}
                  >
                    <p className={`text-[13px] ${p.active ? "text-slate-900 dark:text-white font-medium" : "text-slate-600 dark:text-slate-400"}`}>{p.title}</p>
                    {p.active && <p className="text-[11px] text-slate-400">{nursingLabel}</p>}
                  </div>
                ))}
              </div>
            ))}
          </nav>

          {/* The page */}
          <div className="min-w-0 border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <p className="text-[13px] font-medium text-slate-900 dark:text-white">Nursing (BSN)</p>
              {(reviewable || approved) && (
                <div className="flex gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                  {(["page", "compare"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      aria-pressed={mode === m}
                      className={`text-xs px-2.5 py-1 rounded transition ${
                        mode === m ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {m === "page" ? "New page" : "Compare"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!reviewable && !approved ? (
              <div className="h-[300px] sm:h-[460px] flex flex-col items-center justify-center gap-2 text-center px-8">
                <Lock size={20} className="text-slate-300" />
                <p className="text-sm text-slate-600 dark:text-slate-300">This page is still with the writers.</p>
                <p className="text-xs text-slate-400 max-w-xs">It appears here once the content manager approves it.</p>
                <Btn kind="ghost" className="mt-2" onClick={() => onNavigate("editor")}>Open the editor (staff)</Btn>
              </div>
            ) : mode === "page" ? (
              <div className="h-[560px] overflow-y-auto overflow-x-hidden bg-white">
                <ScaledPage onScale={() => {}}>
                  <CoeDegreeTemplate content={content} highlights={EMPTY} />
                </ScaledPage>
              </div>
            ) : (
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {[
                  ["Page title", CURRENT.h1, plain(content.banner.h1)],
                  ["Heading", CURRENT.h2, plain(content.intro.h2)],
                  ["Introduction", CURRENT.body, content.intro.body],
                ].map(([label, was, now]) => (
                  <div key={label} className="px-5 py-4 grid sm:grid-cols-2 gap-4 text-[13px] leading-relaxed">
                    <div>
                      <p className="text-[11px] text-slate-400 mb-1">{label}, current site</p>
                      <p className="text-slate-400">{was}</p>
                    </div>
                    <div>
                      <p className="text-[11px] mb-1" style={{ color: crimson }}>{label}, new site</p>
                      <p className="text-slate-900 dark:text-white">{now}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Review column */}
          <div className="flex flex-col">
            <div className="px-5 py-4 flex-1 flex flex-col gap-3">
              <p className="text-xs text-slate-400">Copy approval &middot; version {approved ? "4" : "3"}</p>
              {approved ? (
                <>
                  <Status tone="green">Approved, copy locked</Status>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">Stamats builds the page next. You will review it on the dev site.</p>
                </>
              ) : reviewable ? (
                <>
                  <label htmlFor="client-comment" className="text-xs text-slate-500 dark:text-slate-400">Comment (optional)</label>
                  <textarea
                    id="client-comment"
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="w-full text-[13px] leading-relaxed text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-black/[0.1] dark:border-white/[0.12] rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-slate-400/30 resize-y"
                  />
                  <div className="flex flex-col gap-2 mt-1">
                    <button onClick={approve} className="text-[13px] font-medium py-2 rounded-lg text-white hover:opacity-90 transition" style={{ backgroundColor: crimson }}>
                      {comment.trim() ? "Approve with comment" : "Approve"}
                    </button>
                    <Btn className="py-2" onClick={requestChanges} disabled={!comment.trim()}>
                      Request changes
                    </Btn>
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-slate-500 dark:text-slate-400">Nothing to review on this page yet.</p>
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
              <Btn className="mt-3 w-full" onClick={() => notify("Uploads open the client's file picker in the real portal")}>Upload files</Btn>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
