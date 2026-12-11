/**
 * Edit one slot: label, type, limit, required, guidance and example. Every change is live, and a
 * Degree Detail slot with a field path changes the Nursing editor's counter straight away.
 */
import { MousePointerClick, PenLine, Trash2 } from "lucide-react"
import { SLOT_TYPES, type ModelSlot, type SlotType } from "../contentModel"
import { Btn, Panel, PanelHeader } from "../ui"
import { SLOT_ICON } from "./shared"

const INPUT =
  "w-full text-[13px] text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-black/[0.1] dark:border-white/[0.12] rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400"

export function SlotInspector({
  slot,
  sectionTitle,
  live,
  onChange,
  onDelete,
  onOpenEditor,
}: {
  slot: ModelSlot | undefined
  sectionTitle?: string
  live: boolean
  onChange: (patch: Partial<ModelSlot>) => void
  onDelete: () => void
  onOpenEditor: () => void
}) {
  if (!slot) {
    return (
      <Panel className="p-5 flex flex-col items-center text-center gap-2">
        <span className="size-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
          <MousePointerClick size={16} />
        </span>
        <p className="text-sm font-medium text-slate-900 dark:text-white">Pick a slot</p>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Click any block in the wireframe or any slot in the list to set its limit, guidance and example.
        </p>
      </Panel>
    )
  }
  const Icon = SLOT_ICON[slot.type]
  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Icon size={14} className="text-slate-400" />
            {slot.label || "Untitled slot"}
          </span>
        }
        right={
          <button onClick={onDelete} aria-label={`Delete ${slot.label}`} className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
            <Trash2 size={14} />
          </button>
        }
        className="!px-4"
      />
      <div className="px-4 py-4 flex flex-col gap-3.5">
        {sectionTitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">In {sectionTitle}</p>}
        {live && (
          <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 px-3 py-2.5 text-[12px] leading-snug flex flex-col gap-2">
            <span className="inline-flex items-start gap-1.5">
              <PenLine size={13} className="mt-0.5 shrink-0" /> Writers see this in the Nursing editor right now.
            </span>
            <Btn onClick={onOpenEditor} className="self-start !text-[12px] !py-1">
              Open in editor
            </Btn>
          </div>
        )}
        <label className="flex flex-col gap-1">
          <span className={LBL}>Label</span>
          <input className={INPUT} value={slot.label} onChange={(e) => onChange({ label: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LBL}>Type</span>
          <select className={INPUT} value={slot.type} onChange={(e) => onChange({ type: e.target.value as SlotType })}>
            {SLOT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`max-${slot.id}`} className={LBL}>
            Character limit{slot.type === "list" ? " per line" : ""}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`max-${slot.id}`}
              type="number"
              min={1}
              placeholder="None"
              className={`${INPUT} !w-24 tabular-nums`}
              value={slot.max ?? ""}
              onChange={(e) => onChange({ max: e.target.value ? Math.max(1, Number(e.target.value)) : undefined })}
            />
            <div className="flex gap-1 flex-wrap">
              {[40, 90, 180, 450].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChange({ max: n })}
                  className={`text-[11px] tabular-nums px-2 py-1 rounded-md border transition ${
                    slot.max === n ? "border-indigo-400 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" : "border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className={LBL}>Required</span>
          <button
            type="button"
            role="switch"
            aria-checked={slot.required}
            onClick={() => onChange({ required: !slot.required })}
            className={`relative h-5 w-9 rounded-full transition ${slot.required ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"}`}
          >
            <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${slot.required ? "left-[18px]" : "left-0.5"}`} />
          </button>
        </label>
        <label className="flex flex-col gap-1">
          <span className={LBL}>Guidance for writers</span>
          <textarea rows={3} className={`${INPUT} resize-y leading-relaxed`} value={slot.guidance} placeholder="What should go here, and what to avoid" onChange={(e) => onChange({ guidance: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LBL}>Example</span>
          <textarea rows={2} className={`${INPUT} resize-y leading-relaxed`} value={slot.example} placeholder="A good example, as it would appear" onChange={(e) => onChange({ example: e.target.value })} />
          {slot.max && slot.example.replace(/\*/g, "").length > slot.max && (
            <span className="text-[11px] text-amber-700 dark:text-amber-400">The example is longer than the limit.</span>
          )}
        </label>
      </div>
    </Panel>
  )
}
