/**
 * Template Studio: step 0 of the workflow. A content strategist plans each page type's structure
 * before design (sections, slots, character limits, guidance and examples), the CM approves it, and
 * the designer gets a brief of exactly what content has to fit. The copy editor reads the same model,
 * so a limit set here is the limit writers see.
 *
 * Patterns: Buffer link-in-bio builder (draggable block list beside a preview), HoneyBook proposal
 * builder (field-type picker grid), Calendly meeting type editor (collapsible sections beside a live
 * preview), Mercury steps (progress strip).
 */
import { useState, type DragEvent } from "react"
import { useSearchParams } from "react-router-dom"
import { ChevronLeft, ChevronDown, ArrowUp, ArrowDown, GripVertical, Plus, Trash2, Download, RotateCcw, Check, X, Figma, LayoutTemplate } from "lucide-react"
import {
  useModels,
  updateModel,
  setModels,
  resetModels,
  SLOT_TYPES,
  MODEL_STATUS,
  type ContentModel,
  type ModelSection,
  type ModelSlot,
  type ModelStatus,
  type SlotType,
} from "./contentModel"
import { ViewHeader, Panel, Status, Btn, Stat, Label, type TabId } from "./ui"
import { SLOT_ICON, counts, designBrief, downloadText, newSlot, uid } from "./template-studio/shared"
import { Wireframe, WriterView, type Sel } from "./template-studio/Wireframe"
import { SlotInspector } from "./template-studio/SlotInspector"
import { BlockLibrary } from "./block-library/BlockLibrary"
import { COE_TEMPLATE, fieldCount } from "./coeTemplate"
import { examplesFor } from "./block-library/images"

type Props = { onNavigate: (tab: TabId) => void; notify: (m: string) => void }

export function TemplateStudio({ onNavigate, notify }: Props) {
  const models = useModels()
  const [params, setParams] = useSearchParams()
  const openId = params.get("model")
  const model = models.find((m) => m.id === openId)

  const open = (id: string | null) => {
    const next = new URLSearchParams(params)
    next.set("tab", "templates")
    if (id) next.set("model", id)
    else next.delete("model")
    setParams(next, { replace: false })
    window.scrollTo({ top: 0 })
  }

  if (openId === "coe-template") return <BlockLibrary onBack={() => open(null)} onNavigate={onNavigate} notify={notify} />

  return model ? (
    <Studio key={model.id} model={model} onBack={() => open(null)} onNavigate={onNavigate} notify={notify} />
  ) : (
    <Library models={models} onOpen={open} notify={notify} />
  )
}

// ── Coe Standard Content Template (block library entry) ────────────────────

function CoeTemplateCard({ onOpen }: { onOpen: () => void }) {
  const blocks = COE_TEMPLATE.blocks.filter((b) => !b.settings)
  const fields = COE_TEMPLATE.blocks.reduce((n, b) => n + fieldCount(b), 0)
  const thumbs = ["degree-banner", "program-card-set", "testimonial", "fact-feature"]
    .map((id) => COE_TEMPLATE.blocks.find((b) => b.id === id))
    .map((b) => (b ? examplesFor(b)[0] : undefined))
    .filter((e): e is NonNullable<typeof e> => !!e)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left mb-4 bg-white dark:bg-slate-900 border border-indigo-500/25 dark:border-indigo-400/25 rounded-xl p-5 flex flex-col md:flex-row gap-5 hover:border-indigo-500/50 hover:shadow-sm transition"
    >
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-indigo-700 dark:text-indigo-300">
          <LayoutTemplate size={13} aria-hidden /> Coe College · Word template
        </span>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Coe Standard Content Template</h2>
        <p className="text-[13px] text-slate-600 dark:text-slate-300">The Word template, block by block. 1 page details set, {blocks.length} blocks.</p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">{fields} fields · Figma frames and the Word doc's examples · Edit, print or download</p>
        <span className="mt-1 text-[13px] font-medium text-indigo-600 dark:text-indigo-400">Open the block library →</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 md:w-[300px] shrink-0" aria-hidden>
        {thumbs.map((e) => (
          <img key={e.src} src={e.src} alt="" className="w-full h-16 object-cover object-top rounded-md border border-black/[0.06]" loading="lazy" />
        ))}
      </div>
    </button>
  )
}

// ── Library ─────────────────────────────────────────────────────────────────

function Library({ models, onOpen, notify }: { models: ContentModel[]; onOpen: (id: string) => void; notify: (m: string) => void }) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")

  const create = () => {
    const n = name.trim()
    if (!n) return
    const id = `${n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page-type"}-${Date.now().toString(36).slice(-4)}`
    const m: ContentModel = {
      id,
      name: n,
      description: "A new page type. Describe who it is for and what it has to answer.",
      status: "draft",
      pages: 0,
      owner: "You",
      updated: "Today",
      sections: [
        {
          id: "banner",
          title: "Banner",
          purpose: "What this page is, at a glance.",
          slots: [{ id: "h1", label: "H1", type: "heading", max: 60, required: true, guidance: "", example: "" }],
        },
      ],
    }
    setModels((ms) => [...ms, m])
    setCreating(false)
    setName("")
    notify(`Created ${n}`)
    onOpen(id)
  }

  return (
    <div>
      <ViewHeader
        title="Page templates"
        meta="Plan the content of each page type before it goes to design. Writers get the limits and guidance you set here."
        actions={
          creating ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                create()
              }}
              className="flex items-center gap-2"
            >
              <input
                autoFocus
                aria-label="New page type name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
                placeholder="e.g. Program Landing"
                className="text-[13px] w-52 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
              />
              <Btn kind="primary" type="submit" disabled={!name.trim()}>
                Create
              </Btn>
              <Btn kind="ghost" type="button" onClick={() => setCreating(false)}>
                Cancel
              </Btn>
            </form>
          ) : (
            <Btn kind="primary" onClick={() => setCreating(true)}>
              <Plus size={14} /> New page type
            </Btn>
          )
        }
      />

      <CoeTemplateCard onOpen={() => onOpen("coe-template")} />

      <div className="grid gap-3 sm:grid-cols-2">
        {models.map((m) => {
          const c = counts(m)
          const st = MODEL_STATUS[m.status]
          return (
            <button
              key={m.id}
              onClick={() => onOpen(m.id)}
              className="text-left bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl p-5 flex flex-col gap-3 hover:border-black/[0.15] dark:hover:border-white/[0.2] hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                    <LayoutTemplate size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{m.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {m.owner} &middot; {m.updated}
                    </p>
                  </div>
                </div>
                <Status tone={st.tone}>{st.label}</Status>
              </div>
              <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">{m.description}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-black/[0.05] dark:border-white/[0.06] mt-auto">
                <span className="pt-2">{m.sections.length} sections</span>
                <span className="pt-2">{c.slots} slots</span>
                <span className="pt-2">{m.pages} pages</span>
                {m.figma && (
                  <span className="pt-2 inline-flex items-center gap-1">
                    <Figma size={11} /> {m.figma}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">Sample page types for Coe College. Changes stay in this browser tab.</p>
    </div>
  )
}

// ── Studio ──────────────────────────────────────────────────────────────────

const STEPS: { label: string; doneWhen: ModelStatus[] }[] = [
  { label: "Plan content", doneWhen: ["cm", "design", "designed"] },
  { label: "CM approves", doneWhen: ["design", "designed"] },
  { label: "Design in Figma", doneWhen: ["designed"] },
]

function Studio({ model, onBack, onNavigate, notify }: { model: ContentModel; onBack: () => void; onNavigate: (t: TabId) => void; notify: (m: string) => void }) {
  const [openSec, setOpenSec] = useState<string | null>(model.sections[0]?.id ?? null)
  const [sel, setSel] = useState<Sel>(null)
  const [view, setView] = useState<"wireframe" | "writer">("wireframe")
  const [examples, setExamples] = useState(false)
  const [picker, setPicker] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [askFrame, setAskFrame] = useState(false)
  const [frame, setFrame] = useState("1:3001")
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)

  const st = MODEL_STATUS[model.status]
  const c = counts(model)
  const selSection = model.sections.find((s) => s.id === sel?.section)
  const selSlot = selSection?.slots.find((s) => s.id === sel?.slot)
  const writerSection = selSection ?? model.sections.find((s) => s.id === openSec) ?? model.sections[0]

  const edit = (fn: (m: ContentModel) => ContentModel) => updateModel(model.id, fn)

  /** Structure changed: after CM approval it goes back to the CM; a designed type keeps its status. */
  const structural = (fn: (m: ContentModel) => ContentModel) =>
    edit((m) => {
      const next = { ...fn(m), updated: "Today" }
      if (m.status === "design") {
        next.status = "cm"
        notify("Structure changed after approval. Back with the CM")
      }
      return next
    })

  const setSections = (fn: (s: ModelSection[]) => ModelSection[]) => structural((m) => ({ ...m, sections: fn(m.sections) }))
  const patchSection = (id: string, patch: Partial<ModelSection>) => edit((m) => ({ ...m, sections: m.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
  const patchSlot = (secId: string, slotId: string, patch: Partial<ModelSlot>) =>
    edit((m) => ({
      ...m,
      updated: "Today",
      sections: m.sections.map((s) => (s.id === secId ? { ...s, slots: s.slots.map((x) => (x.id === slotId ? { ...x, ...patch } : x)) } : s)),
    }))

  const move = (from: number, to: number) => {
    if (to < 0 || to >= model.sections.length || from === to) return
    setSections((secs) => {
      const next = [...secs]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item!)
      return next
    })
  }

  const addSection = () => {
    const id = uid("section")
    setSections((secs) => [...secs, { id, title: "New section", purpose: "", slots: [] }])
    setOpenSec(id)
    setPicker(id)
  }

  const addSlot = (secId: string, type: SlotType) => {
    const slot = newSlot(type)
    setSections((secs) => secs.map((s) => (s.id === secId ? { ...s, slots: [...s.slots, slot] } : s)))
    setPicker(null)
    setSel({ section: secId, slot: slot.id })
  }

  const deleteSection = (id: string) => {
    const title = model.sections.find((s) => s.id === id)?.title
    setSections((secs) => secs.filter((s) => s.id !== id))
    if (sel?.section === id) setSel(null)
    setConfirm(null)
    notify(`Deleted ${title}`)
  }

  const deleteSlot = (secId: string, slotId: string) => {
    const label = model.sections.find((s) => s.id === secId)?.slots.find((x) => x.id === slotId)?.label
    setSections((secs) => secs.map((s) => (s.id === secId ? { ...s, slots: s.slots.filter((x) => x.id !== slotId) } : s)))
    if (sel?.slot === slotId) setSel(null)
    setConfirm(null)
    notify(`Deleted ${label}`)
  }

  const select = (s: Sel) => {
    setSel(s)
    if (s) setOpenSec(s.section)
  }

  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault()
    if (drag !== null) move(drag, to)
    setDrag(null)
    setOver(null)
  }

  const advance = () => {
    if (model.status === "draft") {
      edit((m) => ({ ...m, status: "cm" }))
      notify("Sent to Crystal W. to approve the content model")
    } else if (model.status === "cm") {
      edit((m) => ({ ...m, status: "design" }))
      notify("Content model approved. Sent to design with the brief")
    } else if (model.status === "design") {
      if (!askFrame) return setAskFrame(true)
      edit((m) => ({ ...m, status: "designed", figma: frame.trim() || "1:3001" }))
      setAskFrame(false)
      notify(`Marked designed. Figma frame ${frame.trim() || "1:3001"}`)
    }
  }

  const primary: Record<ModelStatus, string | null> = { draft: "Send to CM", cm: "Approve content model", design: askFrame ? "Save" : "Mark designed", designed: null }
  const stepIdx = STEPS.findIndex((s) => !s.doneWhen.includes(model.status))

  return (
    <div>
      <button onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white mb-3">
        <ChevronLeft size={14} /> Page templates
      </button>
      <ViewHeader
        title={model.name}
        meta={
          <span className="inline-flex items-center gap-3 flex-wrap">
            <span>{model.description}</span>
            <Status tone={st.tone}>{st.label}</Status>
            {model.figma && model.status === "designed" && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Figma size={11} /> Figma {model.figma}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <Btn
              kind="ghost"
              onClick={() => {
                resetModels()
                setSel(null)
                notify("Templates reset to the sample")
              }}
            >
              <RotateCcw size={13} /> Reset
            </Btn>
            <Btn
              onClick={() => {
                downloadText(`${model.id}-design-brief.md`, designBrief(model))
                notify("Design brief downloaded")
              }}
            >
              <Download size={13} /> Design brief
            </Btn>
            {model.status === "designed" && model.id === "degree-detail" && <Btn onClick={() => onNavigate("pages")}>Open a page</Btn>}
            {askFrame && model.status === "design" && (
              <input
                autoFocus
                aria-label="Figma frame id"
                value={frame}
                onChange={(e) => setFrame(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") advance()
                  if (e.key === "Escape") setAskFrame(false)
                }}
                className="text-[13px] w-28 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            )}
            {primary[model.status] && (
              <Btn kind="primary" onClick={advance}>
                {primary[model.status]}
              </Btn>
            )}
          </>
        }
      />

      {/* Steps */}
      <ol className="flex items-center gap-2 mb-5 flex-wrap" aria-label="Template progress">
        {STEPS.map((s, i) => {
          const done = s.doneWhen.includes(model.status)
          const current = i === stepIdx
          return (
            <li key={s.label} className="flex items-center gap-2">
              <span
                className={`size-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  done ? "bg-emerald-500 text-white" : current ? "bg-indigo-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-500"
                }`}
              >
                {done ? <Check size={11} strokeWidth={3} /> : i + 1}
              </span>
              <span className={`text-[13px] ${current ? "font-semibold text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>{s.label}</span>
              {i < STEPS.length - 1 && <span className="w-8 h-px bg-slate-200 dark:bg-slate-700 mx-1" />}
            </li>
          )
        })}
      </ol>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Slots" value={c.slots} sub={`${model.sections.length} sections`} />
        <Stat label="Required" value={c.required} sub="writers must fill" />
        <Stat label="Words on the page" value={c.words ? `~${c.words}` : "Open"} sub={c.words ? "at the limits set" : "no paragraph limits set yet"} />
        <Stat label="Used by" value={model.pages} sub={model.pages === 1 ? "page" : "pages"} />
      </div>

      {model.status === "design" && (
        <p className="mb-4 text-[12px] rounded-lg px-3 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
          Approved and with design. Changes to sections or slots after approval go back to the CM. Limits and guidance can change freely.
        </p>
      )}
      {model.status === "designed" && (
        <p className="mb-4 text-[12px] rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
          Designed in Figma. Adding or removing slots also needs a design update. Limits, guidance and examples can change any time.
        </p>
      )}

      <div className="grid gap-4 items-start lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_300px]">
        {/* Section list */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <Label>Sections</Label>
            <span className="text-[11px] text-slate-400">Drag to reorder</span>
          </div>
          {model.sections.map((sec, i) => {
            const isOpen = openSec === sec.id
            return (
              <div
                key={sec.id}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(i)
                }}
                onDrop={(e) => onDrop(e, i)}
                className={`group bg-white dark:bg-slate-900 border rounded-xl transition ${
                  over === i && drag !== null && drag !== i ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-black/[0.07] dark:border-white/[0.08]"
                } ${drag === i ? "opacity-50" : ""}`}
              >
                <div className="flex items-center gap-1.5 pl-1.5 pr-2 py-2">
                  <span
                    draggable
                    onDragStart={(e) => {
                      setDrag(i)
                      e.dataTransfer.effectAllowed = "move"
                    }}
                    onDragEnd={() => {
                      setDrag(null)
                      setOver(null)
                    }}
                    className="p-1 text-slate-300 dark:text-slate-600 cursor-grab active:cursor-grabbing"
                    aria-hidden
                  >
                    <GripVertical size={14} />
                  </span>
                  <button onClick={() => setOpenSec(isOpen ? null : sec.id)} aria-expanded={isOpen} className="flex-1 min-w-0 flex items-center gap-2 text-left">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-medium text-slate-900 dark:text-white truncate">{sec.title}</span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {sec.slots.length} {sec.slots.length === 1 ? "slot" : "slots"}
                        {sec.repeat ? ` · repeats ${sec.repeat.min} to ${sec.repeat.max}` : ""}
                      </span>
                    </span>
                    <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  <div className="flex shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
                    <button onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${sec.title} up`} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30">
                      <ArrowUp size={12} />
                    </button>
                    <button onClick={() => move(i, i + 1)} disabled={i === model.sections.length - 1} aria-label={`Move ${sec.title} down`} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30">
                      <ArrowDown size={12} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-black/[0.06] dark:border-white/[0.08] px-3 py-3 flex flex-col gap-2.5">
                    <input
                      aria-label="Section title"
                      value={sec.title}
                      onChange={(e) => patchSection(sec.id, { title: e.target.value })}
                      className="text-[13px] font-medium px-2 py-1 -mx-2 rounded-md bg-transparent text-slate-900 dark:text-white outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <textarea
                      aria-label="Section purpose"
                      rows={2}
                      value={sec.purpose}
                      placeholder="What this section has to do for the reader"
                      onChange={(e) => patchSection(sec.id, { purpose: e.target.value })}
                      className="text-[12px] leading-relaxed px-2 py-1 -mx-2 rounded-md bg-transparent text-slate-600 dark:text-slate-400 outline-none resize-none hover:bg-slate-50 dark:hover:bg-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <ul className="flex flex-col gap-1">
                      {sec.slots.map((slot) => {
                        const Icon = SLOT_ICON[slot.type]
                        const active = sel?.slot === slot.id && sel.section === sec.id
                        return (
                          <li key={slot.id}>
                            <button
                              onClick={() => select({ section: sec.id, slot: slot.id })}
                              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition ${
                                active ? "bg-indigo-50 dark:bg-indigo-950/40 ring-1 ring-indigo-300 dark:ring-indigo-700" : "hover:bg-slate-50 dark:hover:bg-slate-800"
                              }`}
                            >
                              <Icon size={13} className="text-slate-400 shrink-0" />
                              <span className="flex-1 min-w-0 truncate text-[12px] text-slate-800 dark:text-slate-200">{slot.label}</span>
                              {slot.required && <span className="size-1.5 rounded-full bg-indigo-500 shrink-0" title="Required" aria-label="Required" />}
                              <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                                {slot.max ? `${slot.max} chars` : "no limit"}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>

                    {picker === sec.id ? (
                      <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-2">
                        <div className="flex items-center justify-between px-1 pb-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Add a slot</span>
                          <button onClick={() => setPicker(null)} aria-label="Close slot picker" className="p-0.5 rounded text-slate-400 hover:text-slate-700">
                            <X size={13} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {SLOT_TYPES.map((t) => {
                            const Icon = SLOT_ICON[t.id]
                            return (
                              <button
                                key={t.id}
                                onClick={() => addSlot(sec.id, t.id)}
                                className="flex items-start gap-2 p-2 rounded-lg border border-black/[0.06] dark:border-white/[0.08] text-left hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition"
                              >
                                <span className="size-6 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                                  <Icon size={12} />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-[12px] font-medium text-slate-800 dark:text-slate-200">{t.label}</span>
                                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">{t.hint}</span>
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <button onClick={() => setPicker(sec.id)} className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                          <Plus size={12} /> Add slot
                        </button>
                        {confirm === sec.id ? (
                          <span className="inline-flex items-center gap-2 text-[12px]">
                            <span className="text-slate-500">Delete section?</span>
                            <button onClick={() => deleteSection(sec.id)} className="font-semibold text-red-600 hover:underline">
                              Delete
                            </button>
                            <button onClick={() => setConfirm(null)} className="text-slate-500 hover:underline">
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button onClick={() => setConfirm(sec.id)} aria-label={`Delete ${sec.title}`} className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <button
            onClick={addSection}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-black/[0.15] dark:border-white/[0.15] text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
          >
            <Plus size={14} /> Add section
          </button>
        </div>

        {/* Preview */}
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex-wrap">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800" role="tablist" aria-label="Preview mode">
              {(["wireframe", "writer"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`text-[12px] font-medium px-3 py-1 rounded-md transition ${
                    view === v ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800"
                  }`}
                >
                  {v === "wireframe" ? "Wireframe" : "Writer view"}
                </button>
              ))}
            </div>
            {view === "wireframe" ? (
              <label className="inline-flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={examples} onChange={(e) => setExamples(e.target.checked)} className="accent-indigo-600" />
                Show example copy
              </label>
            ) : (
              <span className="text-[12px] text-slate-500 dark:text-slate-400">What a writer sees for {writerSection?.title ?? "this section"}</span>
            )}
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/40 p-4 sm:p-6 max-h-[calc(100vh-180px)] min-h-[480px] overflow-y-auto">
            {view === "wireframe" ? <Wireframe model={model} sel={sel} examples={examples} onSelect={select} /> : <WriterView section={writerSection} sel={sel} onSelect={select} />}
          </div>
        </Panel>

        {/* Inspector */}
        <div className="lg:col-start-1 xl:col-start-auto xl:sticky xl:top-[73px]">
          <SlotInspector
            slot={selSlot}
            sectionTitle={selSection?.title}
            live={model.id === "degree-detail" && !!selSlot?.path}
            onChange={(patch) => sel && patchSlot(sel.section, sel.slot, patch)}
            onDelete={() => sel && deleteSlot(sel.section, sel.slot)}
            onOpenEditor={() => onNavigate("editor")}
          />
        </div>
      </div>
    </div>
  )
}
