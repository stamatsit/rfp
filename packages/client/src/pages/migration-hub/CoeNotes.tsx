/**
 * Coe's own directions (from their content template), shown where a writer needs them and nowhere else:
 * a one-line "How to fill this block" disclosure per section, closed by default, and the field's
 * direction under the field only while it is being written. Open questions (a limit the template and
 * the Figma design disagree on) show in amber so nobody mistakes them for a rule.
 */
import { useState } from "react"
import { BookOpen, ChevronRight, HelpCircle } from "lucide-react"
import { COE_TEMPLATE_SOURCE, useModels, type ModelSection, type ModelSlot } from "./contentModel"

export function useDegreeSection(id: string): ModelSection | undefined {
  return useModels()
    .find((m) => m.id === "degree-detail")
    ?.sections.find((s) => s.id === id)
}

/** "How to fill this block": the template's Block Purpose and writing tips, one click away. */
export function BlockAbout({ sectionId, className = "" }: { sectionId: string; className?: string }) {
  const sec = useDegreeSection(sectionId)
  const [open, setOpen] = useState(false)
  if (!sec?.block) return null
  return (
    <div className={className}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
      >
        <ChevronRight size={11} className={`transition-transform ${open ? "rotate-90" : ""}`} />
        How to fill this block
      </button>
      {open && (
        <div className="mt-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5 flex flex-col gap-1.5">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
            <BookOpen size={10} /> {COE_TEMPLATE_SOURCE}: {sec.block}
          </p>
          <p className="text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{sec.purpose}</p>
          {sec.tips && (
            <ul className="text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400 list-disc pl-4">
              {sec.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** The field's direction from the template, plus any open question. Shown only on the active field. */
export function SlotNotes({ slot, compact = false }: { slot?: ModelSlot; compact?: boolean }) {
  if (!slot?.direction && !slot?.note) return null
  return (
    <div className="flex flex-col gap-1">
      {slot.direction && (
        <p className={`flex items-start gap-1.5 ${compact ? "text-[11px]" : "text-[11.5px]"} leading-snug text-slate-500 dark:text-slate-400`}>
          <BookOpen size={11} className="mt-[2px] shrink-0 text-slate-400" />
          <span>
            <span className="text-slate-400">{COE_TEMPLATE_SOURCE}: </span>
            {slot.direction}
          </span>
        </p>
      )}
      {slot.note && (
        <p className={`flex items-start gap-1.5 ${compact ? "text-[11px]" : "text-[11.5px]"} leading-snug text-amber-700 dark:text-amber-400`}>
          <HelpCircle size={11} className="mt-[2px] shrink-0" />
          {slot.note}
        </p>
      )}
    </div>
  )
}
