/**
 * First-run welcome and guided tour for the Image Toolkit. A welcome card
 * opens once per browser; the tour then spotlights one part of the editor at
 * a time. Steps whose target isn't on screen are skipped, so the same tour
 * works for staff and for clients with fewer tools.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react"

export interface TourStep {
  /** Matches elements carrying data-tour="<target>". */
  target: string
  title: string
  body: string
}

const SEEN_KEY = "toolkit-tour-v2-seen"

export function tourSeen(): boolean {
  try { return localStorage.getItem(SEEN_KEY) === "1" } catch { return true }
}
export function markTourSeen() {
  try { localStorage.setItem(SEEN_KEY, "1") } catch { /* storage blocked */ }
}

interface Rect { top: number; left: number; width: number; height: number }

function rectOf(target: string): Rect | null {
  const els = [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].filter((el) => el.offsetParent !== null)
  if (!els.length) return null
  let t = Infinity, l = Infinity, b = -Infinity, r = -Infinity
  for (const el of els) {
    const q = el.getBoundingClientRect()
    t = Math.min(t, q.top); l = Math.min(l, q.left); b = Math.max(b, q.bottom); r = Math.max(r, q.right)
  }
  // Keep the highlight on screen when the target is taller than the window.
  const vh = window.innerHeight
  t = Math.max(t, 8); b = Math.min(b, vh - 8)
  return { top: t, left: l, width: r - l, height: Math.max(0, b - t) }
}

const CARD_W = 320

export function ToolkitWelcome({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onSkip() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onSkip])
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#0c0e13]/50 backdrop-blur-[2px] animate-[tt-fade_.2s_ease-out]">
      <div role="dialog" aria-modal="true" aria-label="The Image Toolkit has a new look" className="w-full max-w-[440px] rounded-[22px] bg-white dark:bg-slate-900 overflow-hidden ring-1 ring-black/[0.08] dark:ring-white/[0.1] shadow-[0_40px_90px_-30px_rgba(12,14,19,.6)] animate-[tt-pop_.28s_cubic-bezier(.2,.8,.2,1)]">
        <div className="relative h-[132px] bg-[radial-gradient(120%_120%_at_50%_0%,#2a2c36_0%,#0c0d10_70%)] flex items-center justify-center">
          <div className="absolute inset-0 opacity-60 bg-[radial-gradient(rgba(255,255,255,.07)_1px,transparent_1px)] bg-[length:18px_18px]" />
          <div className="relative flex items-end gap-2">
            <span className="w-9 h-12 rounded-md bg-white/10 ring-1 ring-white/20" />
            <span className="w-20 h-14 rounded-md bg-[#C41230] shadow-[0_12px_30px_-8px_rgba(196,18,48,.8)] flex items-center justify-center text-white"><Sparkles size={20} /></span>
            <span className="w-12 h-12 rounded-md bg-white/10 ring-1 ring-white/20" />
          </div>
        </div>
        <div className="p-6">
          <p className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#C41230]">New</p>
          <h2 className="mt-1 text-[21px] leading-tight font-semibold tracking-[-0.02em] text-[#0c0e13] dark:text-white">The Image Toolkit has a new look</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
            Everything you used before is still here, in a cleaner layout. Take a one-minute tour to see where resizing, converting and exporting live now.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button type="button" onClick={onSkip} className="h-10 px-4 rounded-[11px] text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]">Skip for now</button>
            <button type="button" autoFocus onClick={onStart} className="h-10 px-4 rounded-[11px] text-[13px] font-semibold text-white bg-[#C41230] hover:bg-[#a50e27] inline-flex items-center gap-1.5 shadow-[0_8px_18px_-8px_rgba(196,18,48,.7)]">
              Take the tour <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes tt-fade{from{opacity:0}to{opacity:1}}@keyframes tt-pop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}`}</style>
    </div>,
    document.body,
  )
}

export function ToolkitTour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  // Only steps whose target exists right now.
  const live = useMemo(() => steps.filter((s) => rectOf(s.target)), [steps])
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const step = live[i]

  const measure = useCallback(() => { if (step) setRect(rectOf(step.target)) }, [step])
  useLayoutEffect(() => {
    if (!step) return
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    el?.scrollIntoView({ block: "nearest", inline: "nearest" })
    measure()
    const t = window.setTimeout(measure, 250)
    window.addEventListener("resize", measure)
    window.addEventListener("scroll", measure, true)
    return () => { window.clearTimeout(t); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true) }
  }, [step, measure])

  useEffect(() => { if (live.length === 0) onClose() }, [live.length, onClose])

  const next = useCallback(() => { if (i >= live.length - 1) onClose(); else setI(i + 1) }, [i, live.length, onClose])
  const back = useCallback(() => setI((n) => Math.max(0, n - 1)), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose() }
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); next() }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); back() }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [next, back, onClose])

  if (!step || !rect) return null

  const pad = 6
  const hole = { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
  const vw = window.innerWidth, vh = window.innerHeight
  const cardW = Math.min(CARD_W, vw - 24)
  const estH = 190
  // Prefer the side with the most room: right, left, below, above.
  let left: number, top: number
  if (vw - (hole.left + hole.width) >= cardW + 24) { left = hole.left + hole.width + 14; top = hole.top }
  else if (hole.left >= cardW + 24) { left = hole.left - cardW - 14; top = hole.top }
  else if (vh - (hole.top + hole.height) >= estH + 20) { left = hole.left + hole.width / 2 - cardW / 2; top = hole.top + hole.height + 14 }
  else if (hole.top >= estH + 20) { left = hole.left + hole.width / 2 - cardW / 2; top = hole.top - estH - 14 }
  else { left = vw / 2 - cardW / 2; top = vh - estH - 16 }
  left = Math.max(12, Math.min(left, vw - cardW - 12))
  top = Math.max(12, Math.min(top, vh - estH - 12))

  return createPortal(
    <div className="fixed inset-0 z-[150]" role="dialog" aria-modal="true" aria-label={`Tour, step ${i + 1} of ${live.length}: ${step.title}`}>
      {/* Click-catcher so the page underneath can't be changed mid-tour. */}
      <div className="absolute inset-0" />
      <div
        className="absolute rounded-[12px] pointer-events-none transition-all duration-300 ease-out motion-reduce:transition-none"
        style={{ ...hole, boxShadow: "0 0 0 9999px rgba(12,14,19,.62), 0 0 0 2px rgba(255,255,255,.95), 0 0 0 5px rgba(196,18,48,.55)" }}
      />
      <div
        key={i}
        className="absolute rounded-2xl bg-white dark:bg-slate-900 p-4 ring-1 ring-black/[0.08] dark:ring-white/[0.1] shadow-[0_24px_60px_-18px_rgba(12,14,19,.6)] animate-[tt-pop_.24s_cubic-bezier(.2,.8,.2,1)]"
        style={{ left, top, width: cardW }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold tabular-nums text-[#C41230]">{i + 1} of {live.length}</span>
          <span className="flex-1 flex gap-1">
            {live.map((_, n) => <span key={n} className={`h-[3px] flex-1 rounded-full ${n <= i ? "bg-[#C41230]" : "bg-black/10 dark:bg-white/15"}`} />)}
          </span>
          <button type="button" onClick={onClose} aria-label="End tour" className="-mr-1 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]"><X size={14} /></button>
        </div>
        <h3 className="mt-2.5 text-[15px] font-semibold tracking-[-0.01em] text-[#0c0e13] dark:text-white">{step.title}</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{step.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <button type="button" onClick={back} disabled={i === 0} className="h-8 px-2.5 rounded-lg text-[12.5px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-0 inline-flex items-center gap-1"><ArrowLeft size={13} /> Back</button>
          <button type="button" autoFocus onClick={next} className="h-8 px-3.5 rounded-lg text-[12.5px] font-semibold text-white bg-[#0c0e13] hover:bg-black dark:bg-white dark:text-[#0c0e13] inline-flex items-center gap-1">
            {i === live.length - 1 ? "Done" : "Next"} {i < live.length - 1 && <ArrowRight size={13} />}
          </button>
        </div>
      </div>
      <style>{`@keyframes tt-pop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}`}</style>
    </div>,
    document.body,
  )
}
