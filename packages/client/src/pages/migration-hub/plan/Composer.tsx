/**
 * Section composer: build a page template by stacking the client's sections, before design.
 * Left, the client's section library (search, groups, drag in or press +). Middle, the page as gray
 * wireframes between the site-wide header and footer; drag to reorder, or use the up, down and remove
 * buttons on the selected section (keyboard and phone). Right, the selected section's fields.
 * Export PNG flattens the wireframe page; Download (.md) gives the same plan as text.
 *
 * Patterns (AOS UI library, adapted to the hub's slate and indigo system):
 *  - Relume, "Flow: adding a section from the picker" (hover plus, open the section list, drag into place)
 *  - Relume, "Home page card with described sections" (each section carries a one-line purpose)
 *  - Relume, "Flow: moving a section within a page" (drag by the handle, the stack reflows)
 *  - Shopify, "Theme editor with section tree" (Header, Template and Footer, Add section)
 *  - Wix, "Add section picker by purpose" (sections grouped by what they do)
 */
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  Download,
  GripVertical,
  ImageDown,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react"
import { MODEL_STATUS, updateModel, type ContentModel, type ModelStatus } from "../contentModel"
import { addDraftSection, fieldCount, updateBlock, useCoeTemplate, type TBlock } from "../coeTemplate"
import { Btn, type TabId } from "../ui"
import { FieldList, Chip } from "../block-library/FieldList"
import { SlotInspector } from "../template-studio/SlotInspector"
import { SLOT_ICON, downloadText, newSlot } from "../template-studio/shared"
import { differsFromModel, newKey, resetStack, setStack, stackFor, useStacks, type StackItem } from "./compositions"
import { blockShape, fieldShape, wireframePng, type Shape } from "./shapes"
import { Wire } from "./Wire"
import { figmaFor } from "../block-library/images"

// Wireframe is the default because planning is pre-design. "Coe design" swaps in the real section
// from Coe's Figma file where one exists, so you can sanity check a plan against what is already built.
type CanvasView = "wire" | "design"
const VIEW_KEY = "migration-hub:plan-view:v1"
const loadView = (): CanvasView => {
  try {
    return sessionStorage.getItem(VIEW_KEY) === "design" ? "design" : "wire"
  } catch {
    return "wire"
  }
}

function ViewSwitch({ view, onChange }: { view: CanvasView; onChange: (v: CanvasView) => void }) {
  return (
    <div role="radiogroup" aria-label="Canvas view" className="inline-flex p-0.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] text-[12px] font-medium">
      {(
        [
          ["wire", "Wireframe"],
          ["design", "Coe design"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={view === id}
          onClick={() => onChange(id)}
          className={`px-2.5 py-1 rounded-md transition ${view === id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ── Section groups (palette) ────────────────────────────────────────────────

const GROUPS: { label: string; ids: string[] }[] = [
  { label: "Banners", ids: ["degree-banner", "image-banner", "pathways-banner", "background-image-randomizer"] },
  { label: "Intros and text", ids: ["enhanced-intro", "basic-content", "two-three-column"] },
  { label: "Features", ids: ["testimonial", "steps-feature", "fact-feature", "checkerboard"] },
  { label: "Lists and cards", ids: ["program-card-set", "cards", "accordion", "timeline"] },
  { label: "Media", ids: ["image-showcase", "vertical-video-feature", "image-slide-showcase"] },
  { label: "Data", ids: ["table"] },
]
const BANNERS = new Set(GROUPS[0]!.ids)

interface Info {
  name: string
  sub?: string
  purpose: string
  shape: Shape
  draft?: boolean
  block?: TBlock
  pageOnly?: boolean
}

function useInfo(model: ContentModel) {
  const t = useCoeTemplate()
  return (it: StackItem): Info => {
    const b = it.block ? t.blocks.find((x) => x.id === it.block) : undefined
    const ms = it.model ? model.sections.find((s) => s.id === it.model) : undefined
    const name = ms?.title ?? b?.name ?? "Missing section"
    return {
      name,
      sub: b && ms && b.name !== ms.title ? b.name : undefined,
      purpose: ms?.purpose || b?.purpose || "",
      shape: b ? blockShape(b) : fieldShape(ms?.slots.map((s) => s.type) ?? []),
      draft: b?.draft,
      block: b,
      pageOnly: !b,
    }
  }
}

// ── Palette ─────────────────────────────────────────────────────────────────

function PaletteItem({ b, onAdd, draggable }: { b: TBlock; onAdd: () => void; draggable: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `pal:${b.id}`, disabled: !draggable })
  return (
    <li ref={setNodeRef} className={`group flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50 dark:hover:bg-white/[0.04] ${isDragging ? "opacity-40" : ""}`}>
      <span {...(draggable ? listeners : {})} {...(draggable ? attributes : {})} tabIndex={-1} className={`w-16 shrink-0 ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`} aria-hidden>
        <Wire shape={blockShape(b)} draft={b.draft} className="border border-black/[0.06] dark:border-white/[0.08]" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[12.5px] font-medium text-slate-800 dark:text-slate-200 truncate">{b.name}</span>
        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">{b.draft ? "Needs design" : fieldCount(b) ? `${fieldCount(b)} fields` : "Free text"}</span>
      </span>
      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add ${b.name}`}
        className="size-7 shrink-0 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <Plus size={15} />
      </button>
    </li>
  )
}

function NewSectionForm({ onCreate }: { onCreate: (name: string, purpose: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [purpose, setPurpose] = useState("")
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-black/[0.15] dark:border-white/[0.15] text-[12.5px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600"
      >
        <Sparkles size={13} /> New section
      </button>
    )
  const submit = () => {
    if (!name.trim()) return
    onCreate(name.trim(), purpose.trim())
    setName("")
    setPurpose("")
    setOpen(false)
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="rounded-lg border border-amber-300/70 dark:border-amber-500/40 bg-amber-50/60 dark:bg-amber-500/10 p-2.5 flex flex-col gap-2"
    >
      <p className="text-[11.5px] text-amber-800 dark:text-amber-200">A section Coe's design does not have yet. It goes to Figma flagged "Needs design".</p>
      <input
        autoFocus
        aria-label="New section name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name, e.g. Scholarship Amounts"
        className="text-[12.5px] px-2 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
      <input
        aria-label="New section purpose"
        value={purpose}
        onChange={(e) => setPurpose(e.target.value)}
        placeholder="What it does for the reader, one line"
        className="text-[12.5px] px-2 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
      <div className="flex gap-1.5 justify-end">
        <Btn kind="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Btn>
        <Btn kind="primary" type="submit" disabled={!name.trim()}>
          Add to page
        </Btn>
      </div>
    </form>
  )
}

function Palette({ onAdd, onCreate, draggable }: { onAdd: (id: string) => void; onCreate: (n: string, p: string) => void; draggable: boolean }) {
  const t = useCoeTemplate()
  const [q, setQ] = useState("")
  const needle = q.trim().toLowerCase()
  const lib = t.blocks.filter((b) => !b.settings)
  const match = (b: TBlock) => !needle || b.name.toLowerCase().includes(needle) || b.purpose.toLowerCase().includes(needle)
  const known = new Set(GROUPS.flatMap((g) => g.ids))
  const groups = [
    ...GROUPS.map((g) => ({ label: g.label, items: g.ids.map((id) => lib.find((b) => b.id === id)).filter((b): b is TBlock => !!b && match(b)) })),
    { label: "Other", items: lib.filter((b) => !b.draft && !known.has(b.id) && match(b)) },
    { label: "New sections (need design)", items: lib.filter((b) => b.draft && match(b)) },
  ].filter((g) => g.items.length)
  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search sections"
          aria-label="Search sections"
          className="w-full text-[13px] pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-transparent text-slate-900 dark:text-white outline-none focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
        />
      </label>
      <div className="flex flex-col gap-2">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-1.5 pt-1 pb-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">{g.label}</p>
            <ul>
              {g.items.map((b) => (
                <PaletteItem key={b.id} b={b} draggable={draggable} onAdd={() => onAdd(b.id)} />
              ))}
            </ul>
          </div>
        ))}
        {groups.length === 0 && <p className="px-2 py-4 text-center text-[12.5px] text-slate-500">Nothing matches "{q}".</p>}
      </div>
      <NewSectionForm onCreate={onCreate} />
    </div>
  )
}

// ── Canvas ──────────────────────────────────────────────────────────────────

function FixedBar({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-slate-200/70 dark:bg-slate-800 px-3 py-2.5 text-[12px] font-medium text-slate-500 dark:text-slate-400">{children}</div>
}

function SectionCard({
  it,
  info,
  index,
  total,
  selected,
  onSelect,
  onMove,
  onRemove,
  design,
}: {
  design: boolean
  it: StackItem
  info: Info
  index: number
  total: number
  selected: boolean
  onSelect: () => void
  onMove: (d: -1 | 1) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: it.key })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: transform ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)` : undefined, transition }}
      data-section={it.key}
      className={`relative rounded-xl border bg-white dark:bg-slate-900 transition-shadow ${
        selected ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-black/[0.07] dark:border-white/[0.08] hover:border-black/[0.15] dark:hover:border-white/[0.18]"
      } ${isDragging ? "z-10 shadow-lg opacity-90" : ""}`}
    >
      <div className="flex items-start gap-1.5 px-2 pt-2 pb-1.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag ${info.name}. Press space, then the arrow keys, to move it.`}
          className="mt-0.5 p-1 rounded text-slate-300 dark:text-slate-600 hover:text-slate-500 cursor-grab active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-indigo-500/40 touch-none"
        >
          <GripVertical size={15} />
        </button>
        <button type="button" onClick={onSelect} aria-pressed={selected} className="flex-1 min-w-0 text-left">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="text-[11.5px] tabular-nums text-slate-400">{index + 1}</span>
            <span className="text-[13px] font-semibold text-slate-900 dark:text-white">{info.name}</span>
            {info.sub && <span className="text-[11.5px] text-slate-500 dark:text-slate-400">Coe section: {info.sub}</span>}
            {info.draft && <Chip tone="amber">Needs design</Chip>}
            {info.pageOnly && <Chip>Built into this page type</Chip>}
          </span>
          {info.purpose && <span className="text-[12px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{info.purpose}</span>}
        </button>
        {selected && (
          <span className="flex items-center shrink-0">
            <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Move ${info.name} up`} className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30">
              <ArrowUp size={14} />
            </button>
            <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} aria-label={`Move ${info.name} down`} className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30">
              <ArrowDown size={14} />
            </button>
            <button type="button" onClick={onRemove} aria-label={`Remove ${info.name}`} className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
              <Trash2 size={14} />
            </button>
          </span>
        )}
      </div>
      <button type="button" onClick={onSelect} tabIndex={-1} aria-hidden className="block w-full px-3 pb-3 text-left">
        {(() => {
          const fig = design && info.block && !info.draft ? figmaFor(info.block) : undefined
          if (fig)
            return (
              <>
                <img src={fig.src} alt="" loading="lazy" className="w-full rounded-lg border border-black/[0.06] dark:border-white/[0.08]" />
                <span className="mt-1.5 block text-[11px] text-slate-400">Existing Coe design &middot; {fig.caption}</span>
              </>
            )
          return (
            <>
              <Wire shape={info.shape} draft={info.draft} className="border border-black/[0.05] dark:border-white/[0.06] max-w-[460px]" />
              {design && (
                <span className={`mt-1.5 block text-[11px] ${info.draft ? "text-amber-700 dark:text-amber-300" : "text-slate-400"}`}>
                  {info.draft ? "New section: no design yet, shown as a wireframe" : info.pageOnly ? "Built into this page type: no Coe section to show" : "No Coe design found for this section"}
                </span>
              )}
            </>
          )
        })()}
      </button>
    </li>
  )
}

function EndZone({ empty }: { empty: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: "canvas-end" })
  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border border-dashed px-3 text-center text-[12px] transition ${empty ? "py-10" : "py-3"} ${
        isOver ? "border-indigo-400 bg-indigo-50/60 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300" : "border-black/[0.12] dark:border-white/[0.14] text-slate-400"
      }`}
    >
      {empty ? "Drag a section here, or press + beside one" : "Drop here to add at the end"}
    </div>
  )
}

// ── Fields panel ────────────────────────────────────────────────────────────

function FieldsPanel({
  model,
  it,
  info,
  onNavigate,
  onUndoable,
  onSaved,
}: {
  model: ContentModel
  it: StackItem | undefined
  info: Info | undefined
  onNavigate: (t: TabId) => void
  onUndoable: (m: string, undo: () => void) => void
  onSaved: () => void
}) {
  const [slotId, setSlotId] = useState<string | null>(null)
  const [, setParams] = useSearchParams()
  useEffect(() => setSlotId(null), [it?.key])
  if (!it || !info)
    return (
      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-slate-900 p-5 text-center">
        <p className="text-[13px] font-medium text-slate-900 dark:text-white">Pick a section</p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1">Click any section on the page to see and edit its fields.</p>
      </div>
    )
  const ms = it.model ? model.sections.find((s) => s.id === it.model) : undefined
  const slot = ms?.slots.find((s) => s.id === slotId)
  const patchSlot = (patch: Record<string, unknown>) => {
    if (!ms || !slot) return
    updateModel(model.id, (m) => ({
      ...m,
      updated: "Today",
      sections: m.sections.map((s) => (s.id === ms.id ? { ...s, slots: s.slots.map((x) => (x.id === slot.id ? { ...x, ...patch } : x)) } : s)),
    }))
    onSaved()
  }
  const addSlot = () => {
    if (!ms) return
    const ns = newSlot("short")
    updateModel(model.id, (m) => ({ ...m, sections: m.sections.map((s) => (s.id === ms.id ? { ...s, slots: [...s.slots, ns] } : s)) }))
    setSlotId(ns.id)
    onSaved()
  }
  const deleteSlot = () => {
    if (!ms || !slot) return
    const before = ms.slots
    updateModel(model.id, (m) => ({ ...m, sections: m.sections.map((s) => (s.id === ms.id ? { ...s, slots: s.slots.filter((x) => x.id !== slot.id) } : s)) }))
    setSlotId(null)
    onUndoable(`Deleted ${slot.label}`, () => updateModel(model.id, (m) => ({ ...m, sections: m.sections.map((s) => (s.id === ms.id ? { ...s, slots: before } : s)) })))
  }
  const openInSections = () => {
    if (!info.block) return
    setParams({ tab: "templates", plan: "sections", block: info.block.id }, { replace: false })
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 pt-3.5 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">Selected section</p>
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{info.name}</h3>
        {info.purpose && <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-3">{info.purpose}</p>}
        {info.draft && (
          <p className="mt-2 text-[12px] rounded-lg px-2.5 py-2 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200">
            Needs design. Hand-off to Figma: add its fields here, and the designer gets the name, purpose and fields.
          </p>
        )}
        {info.block && (
          <button type="button" onClick={openInSections} className="mt-2 text-[12px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
            Open in Sections
          </button>
        )}
      </div>
      {ms ? (
        <div>
          <p className="px-4 pt-3 text-[12px] font-semibold text-slate-900 dark:text-white">What writers fill on {model.name}</p>
          <ul className="px-2 py-2">
            {ms.slots.map((s) => {
              const Icon = SLOT_ICON[s.type]
              const on = s.id === slotId
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSlotId(on ? null : s.id)}
                    aria-pressed={on}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left ${on ? "bg-indigo-50 dark:bg-indigo-500/15" : "hover:bg-slate-50 dark:hover:bg-white/[0.04]"}`}
                  >
                    <Icon size={13} className="text-slate-400 shrink-0" aria-hidden />
                    <span className="flex-1 min-w-0 truncate text-[12.5px] text-slate-800 dark:text-slate-200">{s.label}</span>
                    <span className="text-[10.5px] tabular-nums px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">{s.max ? `max ${s.max}` : "no limit"}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="px-4 pb-3">
            <button type="button" onClick={addSlot} className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              <Plus size={12} /> Add field
            </button>
          </div>
          {slot && (
            <div className="border-t border-black/[0.06] dark:border-white/[0.08] p-2">
              <SlotInspector slot={slot} sectionTitle={ms.title} live={model.id === "degree-detail" && !!slot.path} onChange={patchSlot} onDelete={deleteSlot} onOpenEditor={() => onNavigate("editor")} />
            </div>
          )}
        </div>
      ) : info.block ? (
        <div>
          <p className="px-4 pt-3 text-[12px] text-slate-500 dark:text-slate-400">Fields from Coe's section library. Changes apply wherever this section is used.</p>
          <FieldList
            key={info.block.id}
            block={info.block}
            onChange={(fn) => {
              updateBlock(info.block!.id, fn)
              onSaved()
            }}
            onUndoable={onUndoable}
          />
        </div>
      ) : null}
    </div>
  )
}

// ── Markdown ────────────────────────────────────────────────────────────────

function planMarkdown(model: ContentModel, items: { it: StackItem; info: Info }[]): string {
  const out = [`# ${model.name}`, "", `Coe College page template. ${items.length} sections, in order. Status: ${MODEL_STATUS[model.status].label}.`, "", "Site header (site-wide)", ""]
  items.forEach(({ it, info }, i) => {
    out.push(`## ${i + 1}. ${info.name}${info.draft ? " (needs design)" : ""}`, "")
    if (info.sub) out.push(`Coe section: ${info.sub}`, "")
    if (info.purpose) out.push(info.purpose, "")
    const ms = it.model ? model.sections.find((s) => s.id === it.model) : undefined
    const fields = ms
      ? ms.slots.map((s) => `- ${s.label}${s.max ? ` (max ${s.max})` : ""}${s.required ? "" : " (optional)"}`)
      : (info.block?.items ?? []).flatMap((x) =>
          x.type === "field" ? [`- ${x.label}${x.max ? ` (max ${x.max})` : ""}`] : x.fields.map((f) => `- ${x.label}: ${f.label}${f.max ? ` (max ${f.max})` : ""} (repeats)`),
        )
    out.push(...(fields.length ? fields : ["- Fields to be planned"]), "")
  })
  out.push("Footer (site-wide)", "")
  return out.join("\n")
}

// ── Composer ────────────────────────────────────────────────────────────────

export function Composer({ model, onBack, onNavigate, notify }: { model: ContentModel; onBack: () => void; onNavigate: (t: TabId) => void; notify: (m: string) => void }) {
  const stacks = useStacks()
  const stack = stackFor(stacks, model)
  const infoFor = useInfo(model)
  const t = useCoeTemplate()
  const [sel, setSel] = useState<string | null>(stack[0]?.key ?? null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [toast, setToast] = useState<{ message: string; undo: () => void } | null>(null)
  const [sheet, setSheet] = useState(false)
  const [dragging, setDragging] = useState<string | null>(null)
  const [view, setViewState] = useState<CanvasView>(loadView)
  const setView = (v: CanvasView) => {
    setViewState(v)
    try {
      sessionStorage.setItem(VIEW_KEY, v)
    } catch {
      /* storage blocked */
    }
  }
  const isWide = useWide()

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(id)
  }, [toast])

  const items = stack.map((it) => ({ it, info: infoFor(it) }))
  const selItem = items.find((x) => x.it.key === sel)
  const saved = () => setSavedAt(Date.now())
  const change = (fn: (s: StackItem[]) => StackItem[]) => {
    setStack(model, fn)
    saved()
  }

  const add = (blockId: string, at?: number, label?: string) => {
    const key = newKey()
    change((s) => {
      const i = at ?? (sel ? s.findIndex((x) => x.key === sel) + 1 : s.length)
      const next = s.slice()
      next.splice(i < 0 ? s.length : i, 0, { key, block: blockId })
      return next
    })
    setSel(key)
    setSheet(false)
    notify(`Added ${label ?? t.blocks.find((b) => b.id === blockId)?.name ?? "section"}`)
    requestAnimationFrame(() => document.querySelector(`[data-section="${key}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }))
  }
  const create = (name: string, purpose: string) => {
    const id = addDraftSection(name, purpose)
    add(id, undefined, name)
  }
  const move = (key: string, d: -1 | 1) =>
    change((s) => {
      const i = s.findIndex((x) => x.key === key)
      const j = i + d
      return j < 0 || j >= s.length ? s : arrayMove(s, i, j)
    })
  const remove = (key: string) => {
    const before = stack
    const name = items.find((x) => x.it.key === key)?.info.name
    change((s) => s.filter((x) => x.key !== key))
    setSel(null)
    setToast({ message: `Removed ${name}`, undo: () => setStack(model, () => before) })
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragStart = (e: DragStartEvent) => setDragging(String(e.active.id))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    const a = String(active.id)
    if (!over) return
    const o = String(over.id)
    if (a.startsWith("pal:")) {
      const at = o === "canvas-end" ? stack.length : stack.findIndex((x) => x.key === o)
      add(a.slice(4), at < 0 ? stack.length : at)
      return
    }
    if (a !== o && o !== "canvas-end") {
      const from = stack.findIndex((x) => x.key === a)
      const to = stack.findIndex((x) => x.key === o)
      if (from >= 0 && to >= 0) change((s) => arrayMove(s, from, to))
    }
  }

  // Soft rules: warn, never block.
  const warnings = useMemo(() => {
    const w: string[] = []
    if (!items.length) return ["Add a section to start."]
    const first = items[0]!
    const isBanner = (first.it.block && BANNERS.has(first.it.block)) || first.it.model === "banner" || first.it.model === "header"
    if (!isBanner) w.push(`Coe pages open with a banner. ${first.info.name} is first.`)
    items.forEach((x, i) => {
      const prev = items[i - 1]
      if (prev && x.it.block && prev.it.block === x.it.block) w.push(`${x.info.name} is used twice in a row.`)
      if (x.info.draft && x.info.block && fieldCount(x.info.block) === 0) w.push(`${x.info.name} needs fields before it goes to design.`)
      x.info.block?.items.forEach((r) => {
        if (r.type === "repeat" && r.min !== undefined && r.max !== undefined && r.min > r.max) w.push(`${x.info.name}: ${r.label} repeats at least ${r.min} but at most ${r.max}.`)
      })
    })
    return w
  }, [items])

  const differs = model.id === "degree-detail" && differsFromModel(stack, model)
  const st = MODEL_STATUS[model.status]

  const exportPng = async () => {
    const design = view === "design"
    const load = (src: string) =>
      new Promise<HTMLImageElement | undefined>((res) => {
        const img = new Image()
        img.onload = () => res(img)
        img.onerror = () => res(undefined)
        img.src = src
      })
    const sections = await Promise.all(
      items.map(async ({ info }) => {
        const fig = design && info.block && !info.draft ? figmaFor(info.block) : undefined
        return {
          name: info.name,
          note: info.draft ? "Needs design" : info.sub ? `Coe section: ${info.sub}` : undefined,
          shape: info.shape,
          draft: info.draft,
          image: fig ? await load(fig.src) : undefined,
        }
      }),
    )
    const blob = await wireframePng(
      model.name,
      design
        ? `Coe College page template · ${items.length} sections · existing Coe design, wireframes where none exists yet`
        : `Coe College page template · ${items.length} sections · wireframe, not design`,
      sections,
    )
    if (!blob) return notify("Could not draw the PNG in this browser")
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${model.id}-${design ? "coe-design" : "wireframe"}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    notify(design ? "Design PNG downloaded" : "Wireframe PNG downloaded")
  }

  const activeBlock = dragging?.startsWith("pal:") ? t.blocks.find((b) => b.id === dragging.slice(4)) : undefined

  return (
    <div>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white mb-3">
        <ChevronLeft size={14} /> Templates
      </button>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{model.name}</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
            <span>
              {items.length} sections · {model.pages} pages
            </span>
            <SavedBadge at={savedAt} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            <span className="sr-only sm:not-sr-only">Status</span>
            <select
              aria-label="Template status"
              value={model.status}
              onChange={(e) => {
                const s = e.target.value as ModelStatus
                updateModel(model.id, (m) => ({ ...m, status: s }))
                notify(`Status: ${MODEL_STATUS[s].label}`)
              }}
              className={`text-[12.5px] font-medium rounded-lg px-2 py-1.5 border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 ${
                st.tone === "green" ? "text-emerald-700 dark:text-emerald-300" : st.tone === "amber" ? "text-amber-700 dark:text-amber-300" : st.tone === "blue" ? "text-blue-700 dark:text-blue-300" : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {(Object.keys(MODEL_STATUS) as ModelStatus[]).map((s) => (
                <option key={s} value={s}>
                  {MODEL_STATUS[s].label}
                </option>
              ))}
            </select>
          </label>
          <Btn onClick={exportPng}>
            <ImageDown size={14} /> Export PNG
          </Btn>
          <Btn
            onClick={() => {
              downloadText(`${model.id}-template.md`, planMarkdown(model, items))
              notify("Template downloaded")
            }}
          >
            <Download size={14} /> Download (.md)
          </Btn>
          <Btn
            kind="ghost"
            onClick={() => {
              const before = stack
              resetStack(model.id)
              setToast({ message: `${model.name} reset`, undo: () => setStack(model, () => before) })
            }}
          >
            <RotateCcw size={14} /> Reset
          </Btn>
        </div>
      </div>

      {(warnings.length > 0 || differs) && (
        <div className="mb-4 flex flex-col gap-1.5">
          {differs && (
            <p className="text-[12px] rounded-lg px-3 py-2 bg-slate-100/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
              Saved as a draft. Writers keep the approved Degree Detail until this version is approved.
            </p>
          )}
          {warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-[12px] rounded-lg px-3 py-2 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden /> {w}
            </p>
          ))}
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="grid gap-4 items-start lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_320px]">
          {isWide && (
            <aside aria-label="Section library" className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-slate-900 p-2.5 lg:sticky lg:top-4 max-h-[calc(100vh-120px)] overflow-y-auto">
              <p className="px-1.5 pb-2 text-[12px] text-slate-500 dark:text-slate-400">Coe's sections. Drag onto the page, or press +.</p>
              <Palette onAdd={(id) => add(id)} onCreate={create} draggable />
            </aside>
          )}

          <section aria-label="Page" className="min-w-0 rounded-xl bg-slate-100/70 dark:bg-slate-950/50 border border-black/[0.04] dark:border-white/[0.05] p-3 sm:p-4 flex flex-col gap-3">
            {!isWide && (
              <Btn kind="primary" onClick={() => setSheet(true)} className="self-start">
                <Plus size={14} /> Add section
              </Btn>
            )}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <ViewSwitch view={view} onChange={setView} />
              {view === "design" && <span className="text-[11px] text-slate-500 dark:text-slate-400">Reference only. Plan the content, not the look.</span>}
            </div>
            <FixedBar>Site header (site-wide)</FixedBar>
            <SortableContext items={stack.map((x) => x.key)} strategy={verticalListSortingStrategy}>
              <ol className="flex flex-col gap-3" aria-label="Sections on this page">
                {items.map(({ it, info }, i) => (
                  <SectionCard
                    key={it.key}
                    it={it}
                    info={info}
                    index={i}
                    total={items.length}
                    selected={sel === it.key}
                    onSelect={() => setSel(it.key)}
                    onMove={(d) => move(it.key, d)}
                    onRemove={() => remove(it.key)}
                    design={view === "design"}
                  />
                ))}
              </ol>
            </SortableContext>
            {isWide && <EndZone empty={!items.length} />}
            {!isWide && !items.length && <p className="text-center text-[12.5px] text-slate-500 py-6">No sections yet. Press Add section.</p>}
            <FixedBar>Footer (site-wide)</FixedBar>
          </section>

          <div className="lg:col-start-2 xl:col-start-auto xl:sticky xl:top-4 xl:max-h-[calc(100vh-120px)] xl:overflow-y-auto min-w-0">
            <FieldsPanel model={model} it={selItem?.it} info={selItem?.info} onNavigate={onNavigate} onUndoable={(message, undo) => setToast({ message, undo })} onSaved={saved} />
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {activeBlock ? (
            <div className="w-56 rounded-lg border border-indigo-300 bg-white dark:bg-slate-900 shadow-lg p-2">
              <p className="text-[12.5px] font-medium text-slate-900 dark:text-white mb-1">{activeBlock.name}</p>
              <Wire shape={blockShape(activeBlock)} draft={activeBlock.draft} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {sheet && (
        <div role="dialog" aria-modal="true" aria-label="Add section" className="fixed inset-0 z-50 bg-slate-950/40 flex items-end" onClick={() => setSheet(false)}>
          <div className="w-full max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white dark:bg-slate-900 p-3 pb-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-1 pb-2">
              <p className="text-[14px] font-semibold text-slate-900 dark:text-white">Add section</p>
              <button type="button" onClick={() => setSheet(false)} aria-label="Close" className="size-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={16} />
              </button>
            </div>
            <Palette onAdd={(id) => add(id)} onCreate={create} draggable={false} />
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 pl-4 pr-2 py-2 rounded-xl bg-slate-900 text-white text-[13px] shadow-lg max-w-[calc(100vw-2rem)]">
          <span className="truncate">{toast.message}</span>
          <button
            type="button"
            onClick={() => {
              toast.undo()
              setToast(null)
            }}
            className="inline-flex items-center gap-1 font-medium px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 shrink-0"
          >
            <Undo2 size={13} /> Undo
          </button>
        </div>
      )}
    </div>
  )
}

function SavedBadge({ at }: { at: number | null }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!at) return
    const id = setInterval(() => tick((n) => n + 1), 15000)
    return () => clearInterval(id)
  }, [at])
  if (!at) return <span className="text-[12px] text-slate-400">Changes save as you go</span>
  const s = Math.round((Date.now() - at) / 1000)
  return (
    <span className="inline-flex items-center gap-1 text-[12px] text-emerald-700 dark:text-emerald-400" data-testid="plan-saved">
      <Check size={12} aria-hidden /> Saved {s < 10 ? "just now" : s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`}
    </span>
  )
}

/** lg and up: palette beside the page. Below: an "Add section" sheet. */
function useWide() {
  const q = "(min-width: 1024px)"
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setWide(m.matches)
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return wide
}
