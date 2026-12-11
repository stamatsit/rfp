/**
 * The content-first page outline (no design): every slot drawn as a gray block sized by its type and
 * character limit, or as its example copy. Plus the writer's view of one section, so the strategist
 * sees exactly what a writer will get.
 */
import type { ContentModel, ModelSection, ModelSlot } from "../contentModel"
import { Accent, SLOT_ICON } from "./shared"

export type Sel = { section: string; slot: string } | null

const BAR = "bg-slate-200 rounded"
const HATCH = {
  backgroundImage: "repeating-linear-gradient(45deg, rgb(226 232 240) 0 8px, rgb(241 245 249) 8px 16px)",
}

const pct = (max: number | undefined, full: number) => `${Math.min(100, Math.max(18, ((max ?? full * 0.6) / full) * 100))}%`

function Lines({ n, h = "h-2.5" }: { n: number; h?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`${BAR} ${h} block`} style={{ width: i === n - 1 && n > 1 ? "62%" : "100%" }} />
      ))}
    </div>
  )
}

function Block({ slot }: { slot: ModelSlot }) {
  switch (slot.type) {
    case "heading":
      return <span className={`${BAR} h-5 block bg-slate-300`} style={{ width: pct(slot.max, 70) }} />
    case "short":
      return <span className={`${BAR} h-3 block`} style={{ width: pct(slot.max, 90) }} />
    case "paragraph":
      return <Lines n={slot.max ? Math.min(8, Math.max(1, Math.ceil(slot.max / 90))) : 6} />
    case "quote":
      return (
        <div className="border-l-4 border-slate-300 pl-3">
          <Lines n={slot.max ? Math.min(4, Math.max(1, Math.ceil(slot.max / 90))) : 2} />
        </div>
      )
    case "list":
      return (
        <div className="flex flex-col gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-slate-300 shrink-0" />
              <span className={`${BAR} h-2.5 block`} style={{ width: pct(slot.max, 100) }} />
            </span>
          ))}
        </div>
      )
    case "image":
      return <span className="block h-36 rounded-lg" style={HATCH} />
    case "link":
      return <span className="block h-8 w-36 rounded-full bg-slate-300" />
    case "stat":
      return (
        <div className="flex flex-col gap-1.5">
          <span className={`${BAR} h-9 w-24 block bg-slate-300`} />
          <span className={`${BAR} h-2.5 w-32 block`} />
        </div>
      )
  }
}

function Example({ slot }: { slot: ModelSlot }) {
  const ex = slot.example || "No example yet"
  const muted = slot.example ? "" : "text-slate-400 italic"
  switch (slot.type) {
    case "heading":
      return <p className={`text-xl font-semibold leading-snug text-slate-900 ${muted}`}><Accent text={ex} /></p>
    case "quote":
      return <p className={`border-l-4 border-slate-300 pl-3 text-[14px] italic text-slate-700 ${muted}`}>{ex}</p>
    case "list":
      return (
        <ul className={`list-disc pl-5 text-[13px] text-slate-700 ${muted}`}>
          {ex.split("\n").map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )
    case "image":
      return (
        <div className="flex flex-col gap-1.5">
          <span className="block h-36 rounded-lg" style={HATCH} />
          <span className={`text-[11px] text-slate-500 ${muted}`}>Alt: {ex}</span>
        </div>
      )
    case "link":
      return <span className={`inline-block text-[12px] font-semibold px-4 py-2 rounded-full bg-slate-800 text-white ${muted}`}>{ex}</span>
    case "stat":
      return <p className={`text-3xl font-semibold text-slate-900 ${muted}`}>{ex}</p>
    default:
      return <p className={`text-[13px] leading-relaxed text-slate-700 ${muted}`}>{ex}</p>
  }
}

export function Wireframe({ model, sel, examples, onSelect }: { model: ContentModel; sel: Sel; examples: boolean; onSelect: (s: Sel) => void }) {
  return (
    <div className="w-full max-w-[640px] mx-auto bg-white rounded-lg border border-black/[0.08] shadow-sm px-8 py-7 flex flex-col gap-7 text-left">
      {model.sections.map((sec) => (
        <section key={sec.id} className="flex flex-col gap-3">
          <div className="flex items-center gap-2 border-b border-dashed border-slate-200 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">{sec.title}</span>
            {sec.repeat && (
              <span className="text-[10px] text-slate-400">
                &middot; {sec.repeat.label} repeats {sec.repeat.min} to {sec.repeat.max} times
              </span>
            )}
          </div>
          {sec.slots.length === 0 && <p className="text-[12px] text-slate-400 italic">No slots yet.</p>}
          {sec.slots.map((slot) => {
            const active = sel?.section === sec.id && sel.slot === slot.id
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => onSelect({ section: sec.id, slot: slot.id })}
                aria-label={`Edit ${sec.title}: ${slot.label}`}
                aria-pressed={active}
                className={`group relative text-left rounded-md p-2 -m-2 outline-none transition ${
                  active ? "ring-2 ring-indigo-500 bg-indigo-50/60" : "hover:ring-1 hover:ring-indigo-300 focus-visible:ring-2 focus-visible:ring-indigo-400"
                }`}
              >
                <span className={`absolute -top-2 right-2 text-[10px] font-medium px-1.5 rounded bg-white border border-slate-200 text-slate-500 transition ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                  {slot.label}
                  {slot.max ? ` · ${slot.max}` : ""}
                </span>
                {examples ? <Example slot={slot} /> : <Block slot={slot} />}
              </button>
            )
          })}
        </section>
      ))}
    </div>
  )
}

/** What a writer sees for one section in the copy editor. */
export function WriterView({ section, sel, onSelect }: { section: ModelSection | undefined; sel: Sel; onSelect: (s: Sel) => void }) {
  if (!section) return <p className="text-sm text-slate-500 p-6">Add a section to see the writer's view.</p>
  return (
    <div className="w-full max-w-[420px] mx-auto flex flex-col gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">{section.title}</p>
        {section.purpose && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{section.purpose}</p>}
      </div>
      {section.slots.map((slot) => {
        const Icon = SLOT_ICON[slot.type]
        const active = sel?.section === section.id && sel.slot === slot.id
        return (
          <button
            key={slot.id}
            type="button"
            onClick={() => onSelect({ section: section.id, slot: slot.id })}
            className={`text-left rounded-xl border px-3.5 py-3 flex flex-col gap-2 transition bg-white dark:bg-slate-900 ${
              active ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-black/[0.08] dark:border-white/[0.1] hover:border-black/[0.15]"
            }`}
          >
            <span className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Icon size={12} className="text-slate-400" />
                {slot.label}
                {slot.required && <span className="text-red-500" aria-label="required">*</span>}
              </span>
              <span className="font-normal tabular-nums text-slate-400">{slot.max ? `0 / ${slot.max}` : "No limit"}</span>
            </span>
            <span className={`block rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-2 text-[12px] text-slate-400 ${slot.type === "paragraph" || slot.type === "list" || slot.type === "quote" ? "min-h-[56px]" : ""}`}>
              {slot.example ? slot.example.replace(/\*/g, "").split("\n")[0] : "Start typing"}
            </span>
            {slot.guidance && <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">{slot.guidance}</span>}
          </button>
        )
      })}
    </div>
  )
}
