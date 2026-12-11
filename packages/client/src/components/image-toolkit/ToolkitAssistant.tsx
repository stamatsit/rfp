/**
 * Image Toolkit assistant. The user says what they want, the AI answers with a
 * plan, and nothing changes until the user presses "Do it". The editor then
 * runs the plan itself, so every result stays editable and "Undo all" puts
 * the photos back.
 */
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowUp, Check, Loader2, Sparkles, Undo2, X } from "lucide-react"
import { describeSteps, type AgentPlan } from "@/lib/toolkitAgent"

export interface AssistantPhoto { name: string; src: string }

type Stage = "ask" | "planning" | "plan" | "running" | "done"

const STARTERS = [
  "Make these all square, keep the people centred",
  "Crop each to 16:9 and give them clear file names",
  "Remove the backgrounds and write alt text",
]

export function ToolkitAssistant({
  photos, photoLimit, onClose, onPlan, onRun, onUndo,
}: {
  photos: AssistantPhoto[]
  /** How many photos one request can cover. */
  photoLimit: number
  onClose: () => void
  onPlan: (goal: string) => Promise<AgentPlan>
  onRun: (plan: AgentPlan, onStep: (done: number, total: number, label: string) => void) => Promise<{ failed: string[] }>
  onUndo: () => void
}) {
  const [stage, setStage] = useState<Stage>("ask")
  const [goal, setGoal] = useState("")
  const [plan, setPlan] = useState<AgentPlan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0, label: "" })
  const [failed, setFailed] = useState<string[]>([])
  const [undone, setUndone] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const busy = stage === "planning" || stage === "running"

  useEffect(() => { if (stage === "ask") inputRef.current?.focus() }, [stage])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [busy, onClose])

  const ask = async (text: string) => {
    const g = text.trim()
    if (!g || busy) return
    setGoal(g)
    setError(null)
    setStage("planning")
    try {
      const next = await onPlan(g)
      setPlan(next)
      if (next.needsAnswer || next.photos.every((p) => describeSteps(p).length === 0) && !next.format && !next.quality && next.finish === "none") {
        // Nothing to run: show what the assistant said and let the user rephrase.
        setError(next.reply || "I could not find anything to change for that. Try saying it another way.")
        setStage("ask")
        return
      }
      setStage("plan")
    } catch (err: any) {
      setError(err?.message || "The assistant could not make a plan. Try again.")
      setStage("ask")
    }
  }

  const run = async () => {
    if (!plan) return
    setStage("running")
    setProgress({ done: 0, total: plan.photos.length, label: "" })
    try {
      const result = await onRun(plan, (done, total, label) => setProgress({ done, total, label }))
      setFailed(result.failed)
      setUndone(false)
      setStage("done")
    } catch (err: any) {
      setError(err?.message || "Something went wrong part way through. Undo all puts the photos back.")
      setFailed([])
      setStage("done")
    }
  }

  const globals: string[] = []
  if (plan?.format) globals.push(`Format: ${plan.format === "jpeg" ? "JPG" : plan.format.toUpperCase()}`)
  if (plan?.quality) globals.push(`Quality: ${plan.quality}`)
  if (plan?.finish === "download") globals.push("Then download everything as a ZIP")

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-start justify-center sm:justify-end p-3 sm:p-5 sm:pt-[68px] bg-[#0c0e13]/30 animate-[ta-fade_.15s_ease-out]" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Assistant" data-assistant={stage} className="w-full max-w-[420px] max-h-[calc(100vh-88px)] flex flex-col rounded-[20px] bg-white dark:bg-slate-900 ring-1 ring-black/[0.08] dark:ring-white/10 shadow-[0_30px_80px_-20px_rgba(12,14,19,.55)] overflow-hidden">
        <style>{`@keyframes ta-fade{from{opacity:0}to{opacity:1}}`}</style>
        <div className="flex items-center gap-2.5 px-4 h-[52px] flex-shrink-0 border-b border-black/[0.06] dark:border-white/[0.08]">
          <span className="grid place-items-center w-7 h-7 rounded-lg bg-[#0c0e13] text-white"><Sparkles size={14} /></span>
          <div className="flex-1 min-w-0">
            <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight">Assistant</p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-tight">
              {photos.length > photoLimit ? `Works on the first ${photoLimit} of ${photos.length} photos` : `${photos.length} photo${photos.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <button type="button" aria-label="Close assistant" onClick={onClose} disabled={busy} className="grid place-items-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
          {stage === "ask" && (
            <>
              <p className="text-[13px] text-slate-600 dark:text-slate-300">Say what you want done with these photos. You will see the plan before anything changes.</p>
              {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-[12.5px] text-amber-900 dark:text-amber-200">{error}</p>}
              <div className="mt-3 flex flex-col gap-1.5">
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => ask(s)} className="text-left rounded-xl px-3 py-2 text-[12.5px] text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/[0.08] dark:ring-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors">
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}

          {stage === "planning" && (
            <div className="py-8 flex flex-col items-center gap-3 text-center">
              <Loader2 size={20} className="animate-spin text-[#C41230]" />
              <p className="text-[13px] text-slate-600 dark:text-slate-300">Looking at your photos...</p>
              <p className="text-[12px] text-slate-400 max-w-[280px]">"{goal}"</p>
            </div>
          )}

          {(stage === "plan" || stage === "running") && plan && (
            <>
              <p className="text-[12px] text-slate-400">"{goal}"</p>
              <p className="mt-1.5 text-[13.5px] text-slate-900 dark:text-white">{plan.reply}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {plan.photos.map((p, n) => {
                  const steps = describeSteps(p)
                  const ph = photos[p.index]
                  const isDone = stage === "running" && n < progress.done
                  const isNow = stage === "running" && n === progress.done
                  return (
                    <li key={p.index} data-plan-row className="flex gap-3 rounded-xl p-2 ring-1 ring-inset ring-black/[0.07] dark:ring-white/10">
                      <span className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                        {ph && <img src={ph.src} alt="" className="w-full h-full object-cover" />}
                        {(isDone || isNow) && (
                          <span className="absolute inset-0 grid place-items-center bg-[#0c0e13]/55 text-white">
                            {isDone ? <Check size={16} /> : <Loader2 size={16} className="animate-spin" />}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-slate-900 dark:text-white truncate">{ph?.name ?? `Photo ${p.index + 1}`}</p>
                        <p className="text-[12px] text-slate-600 dark:text-slate-300">{steps.length ? steps.join(", ") : "No change"}</p>
                        {p.altText && <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">Alt: {p.altText}</p>}
                        {p.note && <p className="mt-0.5 text-[11.5px] text-amber-700 dark:text-amber-300">{p.note}</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {globals.length > 0 && <p className="mt-3 text-[12px] text-slate-600 dark:text-slate-300">{globals.join(". ")}.</p>}
              {stage === "running" && <p aria-live="polite" className="mt-3 text-[12px] text-slate-500">{progress.label || "Working..."}</p>}
            </>
          )}

          {stage === "done" && (
            <div className="py-5 flex flex-col items-center gap-2 text-center">
              <span className={`grid place-items-center w-9 h-9 rounded-full ${undone ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>{undone ? <Undo2 size={17} /> : <Check size={18} />}</span>
              <p data-assistant-result className="text-[13.5px] font-medium text-slate-900 dark:text-white">
                {undone ? "Put back the way it was" : error ? "Stopped part way" : failed.length ? "Done, with some left out" : "Done"}
              </p>
              {!undone && error && <p className="text-[12.5px] text-amber-800 dark:text-amber-200">{error}</p>}
              {!undone && failed.length > 0 && <p className="text-[12.5px] text-amber-800 dark:text-amber-200">Could not finish: {failed.join(", ")}.</p>}
              {!undone && <p className="text-[12px] text-slate-500 dark:text-slate-400 max-w-[300px]">Every photo is still editable. Nothing was saved or sent anywhere.</p>}
            </div>
          )}
        </div>

        <div className="flex-shrink-0 border-t border-black/[0.06] dark:border-white/[0.08] p-3">
          {stage === "ask" || stage === "planning" ? (
            <form onSubmit={(e) => { e.preventDefault(); ask(goal) }} className="flex items-end gap-2 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] pl-3.5 pr-2 py-2 focus-within:ring-2 focus-within:ring-[#C41230]/30">
              <textarea
                ref={inputRef}
                aria-label="What do you want done?"
                rows={2}
                maxLength={1200}
                value={goal}
                disabled={busy}
                onChange={(e) => setGoal(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(goal) } }}
                placeholder="For example: hero banners for the admissions page"
                className="flex-1 resize-none bg-transparent text-[13.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none disabled:opacity-60"
              />
              <button type="submit" aria-label="Make a plan" disabled={busy || !goal.trim()} className="grid place-items-center w-8 h-8 rounded-full bg-[#C41230] text-white disabled:bg-slate-300 dark:disabled:bg-slate-700 transition-colors">
                <ArrowUp size={16} />
              </button>
            </form>
          ) : stage === "done" ? (
            <div className="flex gap-2">
              {!undone && (
                <button type="button" onClick={() => { onUndo(); setUndone(true) }} className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03]">
                  <Undo2 size={14} /> Undo all
                </button>
              )}
              <button type="button" onClick={() => { setStage("ask"); setGoal(""); setPlan(null); setError(null) }} className="flex-1 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03]">
                Ask for more
              </button>
              <button type="button" onClick={onClose} className="flex-1 h-9 rounded-[10px] text-[13px] font-semibold text-white bg-[#0c0e13] hover:bg-black">
                Close
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => { setStage("ask"); setError(null) }} className="flex-1 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03] disabled:opacity-40">
                Change
              </button>
              <button type="button" disabled={busy} onClick={run} className="flex-[2] flex items-center justify-center gap-2 h-9 rounded-[10px] text-[13px] font-semibold text-white bg-gradient-to-b from-[#d21a3a] to-[#b40f2a] hover:from-[#c41230] hover:to-[#a50e27] disabled:opacity-70">
                {stage === "running" ? <><Loader2 size={14} className="animate-spin" /> {progress.done} of {progress.total}</> : "Do it"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
