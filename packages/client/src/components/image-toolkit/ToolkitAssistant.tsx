/**
 * Image Toolkit assistant. The user says what they want, the AI answers with a
 * plan, and nothing changes until the user presses "Do it". The editor then
 * runs the plan itself, so every result stays editable and "Undo" puts the
 * photos back, even after this panel was closed.
 */
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowUp, Check, FlaskConical, Loader2, Sparkles, Undo2, X } from "lucide-react"
import { describeSteps, type AgentPhotoPlan, type AgentPlan } from "@/lib/toolkitAgent"

export interface AssistantPhoto { name: string; src: string }

type Stage = "ask" | "planning" | "plan" | "running" | "done"

const STARTERS = [
  "Make a square and a 16:9 of each, people centred",
  "Give these clear file names and write alt text",
  "Remove the background of this photo",
  "Erase the sign in the background of this one",
]

/** The photo with the planned cut drawn on it, so the framing can be checked before it happens. */
function PlanThumb({ step, fallback, state }: { step: AgentPhotoPlan; fallback?: string; state: "idle" | "now" | "done" }) {
  const base = step.base
  const rect = step.rect
  const wide = base ? base.width >= base.height : true
  return (
    <span className="relative grid place-items-center w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
      {base && rect ? (
        <span className="relative block overflow-hidden" style={{ aspectRatio: `${base.width} / ${base.height}`, width: wide ? "100%" : undefined, height: wide ? undefined : "100%" }}>
          <img src={base.src} alt="" className="block w-full h-full" />
          <span
            className="absolute rounded-[2px] ring-1 ring-white shadow-[0_0_0_200px_rgba(12,14,19,.55)]"
            style={{ left: `${(rect.x / base.width) * 100}%`, top: `${(rect.y / base.height) * 100}%`, width: `${(rect.width / base.width) * 100}%`, height: `${(rect.height / base.height) * 100}%` }}
          />
        </span>
      ) : (
        fallback && <img src={fallback} alt="" className="w-full h-full object-cover" />
      )}
      {state !== "idle" && (
        <span className="absolute inset-0 grid place-items-center bg-[#0c0e13]/55 text-white">
          {state === "done" ? <Check size={16} /> : <Loader2 size={16} className="animate-spin" />}
        </span>
      )}
    </span>
  )
}

export function ToolkitAssistant({
  photos, photoLimit, onClose, onPlan, onRun, onUndo, canUndo,
}: {
  photos: AssistantPhoto[]
  /** How many photos one request can cover. */
  photoLimit: number
  onClose: () => void
  onPlan: (goal: string) => Promise<AgentPlan>
  onRun: (plan: AgentPlan, stretch: boolean, onStep: (done: number, total: number, label: string) => void) => Promise<{ failed: string[] }>
  onUndo: () => void
  /** The last run can still be put back (it survives closing this panel). */
  canUndo: boolean
}) {
  const [stage, setStage] = useState<Stage>("ask")
  const [text, setText] = useState("")
  const [goal, setGoal] = useState("")
  /** A question the assistant asked back; the next message answers it. */
  const [question, setQuestion] = useState<string | null>(null)
  /** Set while the user is asking for a change to a plan: what that plan said. */
  const [revise, setRevise] = useState<string | null>(null)
  const [plan, setPlan] = useState<AgentPlan | null>(null)
  const [stretch, setStretch] = useState(false)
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

  const ask = async (input: string) => {
    const said = input.trim()
    if (!said || busy) return
    // An answer to the assistant's question rides along with the first request.
    const full = revise
      ? `${goal}\n(Your last plan: ${revise})\nChange it like this: ${said}`
      : question ? `${goal}\n(You asked: ${question})\nAnswer: ${said}` : said
    if (!question) setGoal(said)
    else if (revise) setGoal(full)
    setRevise(null)
    setError(null)
    setText("")
    setStage("planning")
    try {
      const next = await onPlan(full)
      const empty = next.photos.every((p) => describeSteps(p).length === 0) && !next.format && !next.quality && next.finish === "none"
      if (next.needsAnswer) {
        setQuestion(next.reply || "Can you say a bit more about what you want?")
        if (question) setGoal(full)
        setStage("ask")
        return
      }
      setQuestion(null)
      if (empty) {
        setError(next.reply || "I could not find anything to change for that. Try saying it another way.")
        setStage("ask")
        return
      }
      setPlan(next)
      setStretch(false)
      setStage("plan")
    } catch (err: any) {
      setError(err?.message || "The assistant could not make a plan. Try again.")
      setStage("ask")
    }
  }

  const run = async () => {
    if (!plan) return
    setStage("running")
    setError(null)
    setProgress({ done: 0, total: plan.photos.length, label: "" })
    try {
      const result = await onRun(plan, stretch, (done, total, label) => setProgress({ done, total, label }))
      setFailed(result.failed)
    } catch (err: any) {
      setError(err?.message || "Something went wrong part way through.")
      setFailed([])
    }
    setUndone(false)
    setStage("done")
  }

  const reset = () => { setStage("ask"); setText(""); setGoal(""); setQuestion(null); setRevise(null); setPlan(null); setError(null) }

  /** Leave one photo out of the plan. */
  const dropRow = (n: number) => {
    if (!plan) return
    const rest = plan.photos.filter((_, i) => i !== n)
    if (!rest.length && !plan.format && !plan.quality) { reset(); return }
    setPlan({ ...plan, photos: rest })
  }

  const globals: string[] = []
  if (plan?.format) globals.push(`Format: ${plan.format === "jpeg" ? "JPG" : plan.format.toUpperCase()}`)
  if (plan?.quality) globals.push(`Quality: ${plan.quality}`)
  if (plan?.finish === "download") globals.push("Then download everything as a ZIP")
  const tooSmall = plan?.photos.filter((p) => p.fit).length ?? 0
  const shownGoal = goal.split("\n")[0]

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-start justify-center sm:justify-end p-3 sm:p-5 sm:pt-[68px] bg-[#0c0e13]/30 animate-[ta-fade_.15s_ease-out]" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Assistant" data-assistant={stage} className="w-full max-w-[440px] max-h-[calc(100vh-88px)] flex flex-col rounded-[20px] bg-white dark:bg-slate-900 ring-1 ring-black/[0.08] dark:ring-white/10 shadow-[0_30px_80px_-20px_rgba(12,14,19,.55)] overflow-hidden">
        <style>{`@keyframes ta-fade{from{opacity:0}to{opacity:1}}`}</style>
        <div className="flex items-center gap-2.5 px-4 h-[52px] flex-shrink-0 border-b border-black/[0.06] dark:border-white/[0.08]">
          <span className="grid place-items-center w-7 h-7 rounded-lg bg-[#0c0e13] text-white"><Sparkles size={14} /></span>
          <div className="flex-1 min-w-0">
            <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight">
              Assistant
              <span className="rounded-full bg-[#C41230]/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[#a50e27] dark:text-rose-300">Beta</span>
            </p>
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
              {question ? (
                <>
                  <p className="text-[12px] text-slate-400">"{shownGoal}"</p>
                  <p data-assistant-question className="mt-1.5 text-[13.5px] text-slate-900 dark:text-white">{question}</p>
                </>
              ) : (
                <p className="text-[13px] text-slate-600 dark:text-slate-300">Say what you want done with these photos. You will see the plan before anything changes.</p>
              )}
              {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-[12.5px] text-amber-900 dark:text-amber-200">{error}</p>}
              {!question && (
                <div className="mt-3 flex flex-col gap-1.5">
                  {STARTERS.map((s) => (
                    <button key={s} type="button" onClick={() => ask(s)} className="text-left rounded-xl px-3 py-2 text-[12.5px] text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/[0.08] dark:ring-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {canUndo && !question && (
                <button type="button" data-assistant-undo onClick={onUndo} className="mt-3 flex items-center gap-1.5 text-[12.5px] font-medium text-slate-700 dark:text-slate-200 underline underline-offset-2 decoration-black/20 hover:decoration-black/60">
                  <Undo2 size={13} /> Undo what the assistant did last
                </button>
              )}
              {!question && (
                <div data-assistant-notice className="mt-4 flex gap-2.5 rounded-xl bg-black/[0.035] dark:bg-white/[0.06] px-3 py-2.5">
                  <FlaskConical size={14} className="mt-0.5 flex-shrink-0 text-slate-500" />
                  <div className="text-[11.5px] leading-[1.45] text-slate-600 dark:text-slate-300">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">This is in testing.</p>
                    <p className="mt-0.5">It can misread a request or frame a crop badly, so check the plan and the results. Erasing by description is rough: the eraser brush is more exact. It cannot enhance photos or capture from a web page.</p>
                    <p className="mt-1">Small copies of your photos are sent to OpenAI to make the plan. Do not use it on photos that must stay private.</p>
                    <p className="mt-1">Something off? Tell Eric Yerke what you asked for and what happened.</p>
                  </div>
                </div>
              )}
            </>
          )}

          {stage === "planning" && (
            <div className="py-8 flex flex-col items-center gap-3 text-center">
              <Loader2 size={20} className="animate-spin text-[#C41230]" />
              <p className="text-[13px] text-slate-600 dark:text-slate-300">Looking at your photos...</p>
              <p className="text-[12px] text-slate-400 max-w-[280px]">"{shownGoal}"</p>
            </div>
          )}

          {(stage === "plan" || stage === "running") && plan && (
            <>
              <p className="text-[12px] text-slate-400">"{shownGoal}"</p>
              <p className="mt-1.5 text-[13.5px] text-slate-900 dark:text-white">{plan.reply}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {plan.photos.map((p, n) => {
                  const steps = describeSteps(p, stretch)
                  const ph = photos[p.index]
                  const state = stage !== "running" ? "idle" : n < progress.done ? "done" : n === progress.done ? "now" : "idle"
                  return (
                    <li key={n} data-plan-row className="flex gap-3 rounded-xl p-2 ring-1 ring-inset ring-black/[0.07] dark:ring-white/10">
                      <PlanThumb step={p} fallback={ph?.src} state={state} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-slate-900 dark:text-white truncate">{ph?.name ?? `Photo ${p.index + 1}`}</p>
                        <p className="text-[12px] text-slate-600 dark:text-slate-300">{steps.length ? steps.join(", ") : "No change"}</p>
                        {p.altText && <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">Alt: {p.altText}</p>}
                        {p.fit && p.size && (
                          <p className="mt-0.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                            {stretch ? `Too small for ${p.size.width} x ${p.size.height}, so it will be stretched and look soft.` : `Too small for ${p.size.width} x ${p.size.height}, so it stays at its sharpest size.`}
                          </p>
                        )}
                        {p.note && <p className="mt-0.5 text-[11.5px] text-amber-700 dark:text-amber-300">{p.note}</p>}
                      </div>
                      {stage === "plan" && (
                        <button type="button" aria-label={`Leave out ${ph?.name ?? "this photo"}`} title="Leave this one out" onClick={() => dropRow(n)} className="self-start grid place-items-center w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-black/[0.05] dark:hover:bg-white/10">
                          <X size={13} />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              {tooSmall > 0 && (
                <label className="mt-3 flex items-center gap-2 text-[12px] text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={stretch} disabled={busy} onChange={(e) => setStretch(e.target.checked)} className="accent-[#C41230]" />
                  Stretch {tooSmall === 1 ? "the small photo" : `the ${tooSmall} small photos`} to the full size anyway
                </label>
              )}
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
              {!undone && <p className="text-[12px] text-slate-500 dark:text-slate-400 max-w-[300px]">Check the results. Every photo is still editable, and you can undo this later from here too.</p>}
            </div>
          )}
        </div>

        <div className="flex-shrink-0 border-t border-black/[0.06] dark:border-white/[0.08] p-3">
          {stage === "ask" || stage === "planning" ? (
            <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="flex items-end gap-2 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] pl-3.5 pr-2 py-2 focus-within:ring-2 focus-within:ring-[#C41230]/30">
              <textarea
                ref={inputRef}
                aria-label={question ? "Your answer" : "What do you want done?"}
                rows={2}
                maxLength={600}
                value={text}
                disabled={busy}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text) } }}
                placeholder={revise !== null ? "For example: leave out the last one, and make them wider" : question ? "Your answer" : "For example: hero banners for the admissions page"}
                className="flex-1 resize-none bg-transparent text-[13.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none disabled:opacity-60"
              />
              {question && !busy && (
                <button type="button" onClick={reset} className="h-8 px-2 text-[12px] text-slate-500 hover:text-slate-800 dark:hover:text-white">Start over</button>
              )}
              <button type="submit" aria-label="Make a plan" disabled={busy || !text.trim()} className="grid place-items-center w-8 h-8 rounded-full bg-[#C41230] text-white disabled:bg-slate-300 dark:disabled:bg-slate-700 transition-colors">
                <ArrowUp size={16} />
              </button>
            </form>
          ) : stage === "done" ? (
            <div className="flex gap-2">
              {!undone && canUndo && (
                <button type="button" onClick={() => { onUndo(); setUndone(true) }} className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03]">
                  <Undo2 size={14} /> Undo all
                </button>
              )}
              <button type="button" onClick={reset} className="flex-1 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03]">
                Ask for more
              </button>
              <button type="button" onClick={onClose} className="flex-1 h-9 rounded-[10px] text-[13px] font-semibold text-white bg-[#0c0e13] hover:bg-black">
                Close
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => { setRevise(plan?.reply ?? ""); setQuestion("What should I change about this plan?"); setText(""); setError(null); setStage("ask") }} className="flex-1 h-9 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:bg-black/[0.03] disabled:opacity-40">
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
