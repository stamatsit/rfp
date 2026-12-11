/**
 * Coe's Standard Content Template as a block library: the Word doc, block by block, editable in place.
 * Left: an "on this page" list of blocks with field counts and search. Right: one block at a time with
 * its purpose, design examples (Figma frame first, then the Word doc's images), its fields, and the
 * template's explainer text folded into one "How to use this block" disclosure so it never clutters
 * the field list. "Document" shows the whole template in Word order for printing.
 *
 * Patterns (AOS UI library): PandaDoc content library (block list beside the selected block), Air
 * inline rename (click the name to edit it in place), Attio record "On this page" rail (TOC with
 * counts). Adapted to the Migration Hub's own slate and indigo system.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  GraduationCap,
  LayoutList,
  Lightbulb,
  Printer,
  RotateCcw,
  Search,
  Settings2,
  Undo2,
  X,
} from "lucide-react"
import { DEGREE_DETAIL_BLOCKS, fieldCount, resetCoeTemplate, setCoeTemplate, updateBlock, useCoeTemplate, type TBlock } from "../coeTemplate"
import { Btn, type TabId } from "../ui"
import { downloadText } from "../template-studio/shared"
import { Chip, FieldList } from "./FieldList"
import { DocumentRender, printDocument } from "./DocumentRender"
import { examplesFor, wordImage, type Example } from "./images"
import { blockShape } from "../plan/shapes"
import { Wire } from "../plan/Wire"
import { templateMarkdown } from "./markdown"

type Props = { embedded?: boolean; onBack?: () => void; notify: (m: string) => void; onNavigate?: (tab: TabId) => void }

const isDegree = (id: string) => DEGREE_DETAIL_BLOCKS.includes(id)

function DegreeTag({ small }: { small?: boolean }) {
  return (
    <Chip tone="amber" title="Used on the Degree Detail page type">
      <GraduationCap size={small ? 10 : 11} aria-hidden /> Degree Detail
    </Chip>
  )
}

// ── Inline editable text (click to edit, saves as you type) ────────────────

function Editable({
  value,
  onChange,
  label,
  multiline,
  className,
  display,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  multiline?: boolean
  className: string
  display?: ReactNode
}) {
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.style.height = "auto"
      ref.current.style.height = `${ref.current.scrollHeight}px`
    }
  }, [editing, value])
  const box = "w-full rounded-lg px-2 -mx-2 py-1 -my-1 outline-none"
  if (!editing)
    return (
      <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${label}`} className={`${box} text-left hover:bg-slate-100/80 dark:hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${className}`}>
        {display ?? value}
      </button>
    )
  return multiline ? (
    <textarea
      ref={ref}
      autoFocus
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => setEditing(false)}
      onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
      className={`${box} resize-none bg-white dark:bg-slate-950 ring-2 ring-indigo-500/30 ${className}`}
    />
  ) : (
    <input
      autoFocus
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => setEditing(false)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && setEditing(false)}
      className={`${box} bg-white dark:bg-slate-950 ring-2 ring-indigo-500/30 ${className}`}
    />
  )
}

// ── Lightbox ────────────────────────────────────────────────────────────────

function Lightbox({ items, index, onClose, onIndex }: { items: Example[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowRight") onIndex((index + 1) % items.length)
      if (e.key === "ArrowLeft") onIndex((index - 1 + items.length) % items.length)
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [index, items.length, onClose, onIndex])
  const it = items[index]
  if (!it) return null
  return (
    <div role="dialog" aria-modal="true" aria-label={it.alt} className="fixed inset-0 z-50 bg-slate-950/85 flex flex-col p-3 sm:p-8" onClick={onClose}>
      <div className="flex items-center justify-between gap-3 text-white mb-3" onClick={(e) => e.stopPropagation()}>
        <p className="text-[13px] min-w-0 truncate">
          {it.caption}
          {items.length > 1 && <span className="text-white/60"> · {index + 1} of {items.length}</span>}
        </p>
        <div className="flex items-center gap-1">
          {it.href && (
            <a href={it.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] px-2.5 py-1.5 rounded-lg hover:bg-white/10">
              Open in Figma <ExternalLink size={13} />
            </a>
          )}
          <button ref={closeRef} type="button" onClick={onClose} className="size-9 inline-flex items-center justify-center rounded-lg hover:bg-white/10" aria-label="Close">
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
        {items.length > 1 && (
          <button type="button" onClick={() => onIndex((index - 1 + items.length) % items.length)} className="size-10 shrink-0 inline-flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Previous image">
            <ChevronLeft size={20} />
          </button>
        )}
        <img src={it.src} alt={it.alt} className="max-h-full max-w-full min-w-0 object-contain rounded-lg bg-white" />
        {items.length > 1 && (
          <button type="button" onClick={() => onIndex((index + 1) % items.length)} className="size-10 shrink-0 inline-flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Next image">
            <ChevronRight size={20} />
          </button>
        )}
      </div>
    </div>
  )
}

// ── Examples ────────────────────────────────────────────────────────────────

function Examples({ block, onOpen }: { block: TBlock; onOpen: (items: Example[], i: number) => void }) {
  const items = examplesFor(block)
  const main = items.find((e) => e.source === "figma")
  const word = items.filter((e) => e.source === "word")
  if (block.settings) return null
  if (block.draft)
    return (
      <p className="mx-5 mb-4 text-[12.5px] rounded-lg px-3 py-2.5 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200">
        Needs design. Planned in the composer; there is no Coe design for it yet. Hand-off to Figma with these fields.
      </p>
    )
  if (!items.length && block.figma !== null) return null
  return (
    <details className="group/ref border-t border-black/[0.06] dark:border-white/[0.08]">
      <summary className="flex items-center gap-2 px-5 py-3 cursor-pointer list-none text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
        <ImageIcon size={14} className="text-slate-400" aria-hidden />
        Design reference
        <span className="text-[12px] font-normal text-slate-400">Existing Coe design: {main ? "Figma frame and " : ""}the Word template's examples</span>
        <ChevronDown size={14} className="ml-auto text-slate-400 transition-transform group-open/ref:rotate-180" aria-hidden />
      </summary>
    <div className="px-5 pb-5">
      {main ? (
        <figure>
          <button type="button" onClick={() => onOpen(items, 0)} className="block w-full rounded-lg overflow-hidden border border-black/[0.07] dark:border-white/[0.08] bg-slate-50 hover:border-black/[0.18] transition" aria-label={`Enlarge ${main.alt}`}>
            <img src={main.src} alt={main.alt} className="w-full h-auto max-h-[420px] object-contain object-top" loading="lazy" />
          </button>
          <figcaption className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-slate-500 dark:text-slate-400">
            <a href={main.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              {main.caption} <ExternalLink size={11} aria-hidden />
            </a>
            {main.note && <span>{main.note}</span>}
          </figcaption>
        </figure>
      ) : block.figma === null ? (
        <p className="text-[12.5px] text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-black/[0.12] dark:border-white/[0.14] px-3 py-2.5">No Figma frame found for this section. The Word template's example is below.</p>
      ) : null}
      {word.length > 0 && (
        <div className={main || block.figma === null ? "mt-4" : ""}>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500 mb-1.5">From the Word template</p>
          <div className="flex flex-wrap gap-2">
            {word.map((e) => (
              <button
                key={e.src}
                type="button"
                onClick={() => onOpen(items, items.indexOf(e))}
                className="rounded-md overflow-hidden border border-black/[0.07] dark:border-white/[0.08] bg-slate-50 hover:border-black/[0.18] transition"
                aria-label={`Enlarge ${e.alt}`}
              >
                <img src={e.src} alt={e.alt} className={`${main ? "h-20" : "h-36"} w-auto max-w-[300px] object-cover object-top`} loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
    </details>
  )
}

// ── How to use this block ───────────────────────────────────────────────────

function HowTo({ block, onOpen }: { block: TBlock; onOpen: (items: Example[], i: number) => void }) {
  if (!block.guide?.length && !block.sample?.length) return null
  return (
    <div className="border-t border-black/[0.06] dark:border-white/[0.08]">
      {block.guide && block.guide.length > 0 && (
        <details className="group/how">
          <summary className="flex items-center gap-2 px-5 py-3 cursor-pointer list-none text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <Lightbulb size={14} className="text-amber-500" aria-hidden />
            How to use this section
            <span className="text-[12px] font-normal text-slate-400">{block.guide.length} notes from the template</span>
            <ChevronDown size={14} className="ml-auto text-slate-400 transition-transform group-open/how:rotate-180" aria-hidden />
          </summary>
          <div className="px-5 pb-4 grid gap-4 sm:grid-cols-2">
            {block.guide.map((g) => (
              <div key={g.title} className={g.images ? "sm:col-span-2" : ""}>
                <p className="text-[12px] font-semibold text-slate-900 dark:text-white mb-1">{g.title}</p>
                {g.points && (
                  <ul className="space-y-1">
                    {g.points.map((p) => (
                      <li key={p} className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-snug pl-3 relative before:absolute before:left-0 before:top-[0.55em] before:size-1 before:rounded-full before:bg-slate-300 dark:before:bg-slate-600">
                        {p}
                      </li>
                    ))}
                  </ul>
                )}
                {g.paragraphs?.map((p) => (
                  <p key={p} className="text-[12.5px] text-slate-600 dark:text-slate-300">
                    {p}
                  </p>
                ))}
                {g.images?.map((k) => {
                  const src = wordImage(k)
                  if (!src) return null
                  const ex: Example = { src, alt: `${g.title} example`, caption: g.title, source: "word" }
                  return (
                    <button key={k} type="button" onClick={() => onOpen([ex], 0)} className="mt-1 block rounded-md overflow-hidden border border-black/[0.07] dark:border-white/[0.08]" aria-label={`Enlarge ${g.title} example`}>
                      <img src={src} alt={`${g.title} example`} className="max-h-40 w-auto max-w-full" loading="lazy" />
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </details>
      )}
      {block.sample && (
        <details className="group/sample border-t border-black/[0.06] dark:border-white/[0.08]">
          <summary className="flex items-center gap-2 px-5 py-3 cursor-pointer list-none text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <FileText size={14} className="text-slate-400" aria-hidden />
            Sample formatting
            <span className="text-[12px] font-normal text-slate-400">How a filled-in section reads</span>
            <ChevronDown size={14} className="ml-auto text-slate-400 transition-transform group-open/sample:rotate-180" aria-hidden />
          </summary>
          <div className="mx-5 mb-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-black/[0.05] dark:border-white/[0.06] px-4 py-3 space-y-1.5">
            {block.sample.map((l, i) => (
              <p
                key={i}
                className={
                  l.startsWith("[H")
                    ? "text-[13px] font-semibold text-slate-900 dark:text-white pt-1.5 first:pt-0"
                    : l.startsWith("•")
                      ? "text-[12.5px] text-slate-600 dark:text-slate-300 pl-3"
                      : "text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed"
                }
              >
                {l}
              </p>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

// ── Block card ──────────────────────────────────────────────────────────────

function BlockCard({
  block,
  number,
  total,
  onUndoable,
  onPrev,
  onNext,
}: {
  block: TBlock
  number: number
  total: number
  onUndoable: (m: string, undo: () => void) => void
  onPrev?: () => void
  onNext?: () => void
}) {
  const [lightbox, setLightbox] = useState<{ items: Example[]; i: number } | null>(null)
  const [more, setMore] = useState(false)
  const long = block.purpose.length > 420
  const change = (fn: (b: TBlock) => TBlock) => updateBlock(block.id, fn)

  return (
    <article className="bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl min-w-0" aria-labelledby="block-title">
      <header className="px-5 pt-4 pb-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {block.settings ? (
            <Chip>
              <Settings2 size={11} aria-hidden /> Page settings
            </Chip>
          ) : (
            <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
              Section {number} of {total}
            </span>
          )}
          {isDegree(block.id) && <DegreeTag />}
          {block.draft && <Chip tone="amber">Needs design</Chip>}
          <span className="ml-auto flex items-center">
            <button type="button" onClick={onPrev} disabled={!onPrev} className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30" aria-label="Previous section">
              <ChevronLeft size={16} />
            </button>
            <button type="button" onClick={onNext} disabled={!onNext} className="size-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30" aria-label="Next section">
              <ChevronRight size={16} />
            </button>
          </span>
        </div>
        <h2 id="block-title" className="min-w-0">
          <Editable label="section name" value={block.name} onChange={(v) => change((b) => ({ ...b, name: v }))} className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white" />
        </h2>
        {block.subtitle && <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">({block.subtitle})</p>}

        {block.settings ? (
          <p className="mt-3 flex items-start gap-2 text-[13px] text-slate-600 dark:text-slate-300 rounded-lg bg-slate-50 dark:bg-white/[0.04] px-3 py-2.5">
            <Settings2 size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
            {block.purpose}
          </p>
        ) : (
          <div className="mt-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500 mb-1">Section purpose</p>
            <Editable
              label="section purpose"
              multiline
              value={block.purpose}
              onChange={(v) => change((b) => ({ ...b, purpose: v }))}
              className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line"
              display={<span className={long && !more ? "line-clamp-3" : ""}>{block.purpose}</span>}
            />
            {long && (
              <button type="button" onClick={() => setMore((m) => !m)} className="mt-1 text-[12px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                {more ? "Show less" : "Show all"}
              </button>
            )}
          </div>
        )}
      </header>

      {!block.settings && (
        <div className="px-5 pb-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500 mb-1.5">Structure</p>
          <div className="rounded-lg bg-slate-100/70 dark:bg-slate-950/50 p-2 max-w-[560px]">
            <Wire shape={blockShape(block)} draft={block.draft} className="border border-black/[0.05] dark:border-white/[0.06]" />
          </div>
        </div>
      )}

      <div className="border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center justify-between px-5 pt-3.5 pb-1">
          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">Fields</h3>
          <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">{fieldCount(block)}</span>
        </div>
        <FieldList key={block.id} block={block} onChange={change} onUndoable={onUndoable} />
      </div>

      <Examples block={block} onOpen={(items, i) => setLightbox({ items, i })} />

      <HowTo block={block} onOpen={(items, i) => setLightbox({ items, i })} />

      {lightbox && <Lightbox items={lightbox.items} index={lightbox.i} onClose={() => setLightbox(null)} onIndex={(i) => setLightbox((l) => (l ? { ...l, i } : l))} />}
    </article>
  )
}

// ── Rail ────────────────────────────────────────────────────────────────────

function Rail({ blocks, selected, onSelect }: { blocks: TBlock[]; selected: string; onSelect: (id: string) => void }) {
  const [q, setQ] = useState("")
  const needle = q.trim().toLowerCase()
  const match = (b: TBlock) =>
    !needle ||
    b.name.toLowerCase().includes(needle) ||
    b.purpose.toLowerCase().includes(needle) ||
    b.items.some((it) => it.label.toLowerCase().includes(needle) || (it.type === "repeat" && it.fields.some((f) => f.label.toLowerCase().includes(needle))))
  const shown = blocks.filter(match)
  const moveBlock = (id: string, d: -1 | 1) =>
    setCoeTemplate((t) => {
      const i = t.blocks.findIndex((b) => b.id === id)
      const j = i + d
      if (i < 0 || j < 0 || j >= t.blocks.length || t.blocks[j]?.settings || t.blocks[i]?.settings) return t
      const next = t.blocks.slice()
      next.splice(j, 0, ...next.splice(i, 1))
      return { ...t, blocks: next }
    })
  let n = 0
  const numbers = new Map(blocks.map((b) => [b.id, b.settings ? 0 : ++n]))

  return (
    <nav aria-label="Sections" className="bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl overflow-hidden lg:sticky lg:top-4">
      <div className="p-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
        <label className="relative block">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search sections and fields"
            aria-label="Search sections and fields"
            className="w-full text-[13px] pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-transparent text-slate-900 dark:text-white outline-none focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
          />
        </label>
        {needle && <p className="text-[11.5px] text-slate-500 mt-1.5 px-0.5">{shown.length} of {blocks.length} match</p>}
      </div>
      <ol className="py-1.5 max-h-[calc(100vh-180px)] overflow-y-auto">
        {shown.map((b) => {
          const on = b.id === selected
          const num = numbers.get(b.id) ?? 0
          const idx = blocks.indexOf(b)
          return (
            <li key={b.id} className={b.settings ? "pb-1.5 mb-1.5 border-b border-black/[0.06] dark:border-white/[0.08]" : ""}>
              <div className={`group relative flex items-center mx-1.5 rounded-lg ${on ? "bg-indigo-50 dark:bg-indigo-500/15" : "hover:bg-slate-50 dark:hover:bg-white/[0.04]"}`}>
                <button type="button" onClick={() => onSelect(b.id)} aria-current={on ? "true" : undefined} className="flex-1 min-w-0 flex items-start gap-2.5 text-left px-2.5 py-2">
                  <span className={`w-5 shrink-0 text-[11.5px] tabular-nums pt-px ${on ? "text-indigo-600 dark:text-indigo-300" : "text-slate-400"}`}>
                    {b.settings ? <Settings2 size={13} className="mt-0.5" aria-hidden /> : num}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[13px] leading-snug truncate ${on ? "font-semibold text-indigo-900 dark:text-white" : "text-slate-700 dark:text-slate-200"}`}>{b.name}</span>
                    <span className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">{fieldCount(b) || b.items.length ? `${fieldCount(b)} fields` : "Free text"}</span>
                      {b.draft && <span className="text-[11px] text-amber-700 dark:text-amber-300">Needs design</span>}
                      {isDegree(b.id) && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-700 dark:text-amber-300" title="Used on the Degree Detail page type">
                          <GraduationCap size={11} aria-hidden /> Degree Detail
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {!b.settings && !needle && (
                  <span className={`flex flex-col pr-1 ${on ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`}>
                    <button type="button" onClick={() => moveBlock(b.id, -1)} disabled={idx <= 1} className="size-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30" aria-label={`Move ${b.name} up`}>
                      <ArrowUp size={12} />
                    </button>
                    <button type="button" onClick={() => moveBlock(b.id, 1)} disabled={idx >= blocks.length - 1} className="size-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30" aria-label={`Move ${b.name} down`}>
                      <ArrowDown size={12} />
                    </button>
                  </span>
                )}
              </div>
            </li>
          )
        })}
        {shown.length === 0 && <li className="px-4 py-6 text-center text-[12.5px] text-slate-500">Nothing matches “{q}”.</li>}
      </ol>
    </nav>
  )
}

// ── Screen ──────────────────────────────────────────────────────────────────

export function BlockLibrary({ embedded, onBack, notify }: Props) {
  const t = useCoeTemplate()
  const [params, setParams] = useSearchParams()
  const view = params.get("view") === "document" ? "document" : "blocks"
  const selectedId = t.blocks.find((b) => b.id === params.get("block"))?.id ?? t.blocks[0]?.id ?? ""
  const [toast, setToast] = useState<{ message: string; undo: () => void } | null>(null)
  const docRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(id)
  }, [toast])

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }

  const idx = Math.max(0, t.blocks.findIndex((b) => b.id === selectedId))
  const block = t.blocks[idx]
  const prevId = t.blocks[idx - 1]?.id
  const nextId = t.blocks[idx + 1]?.id
  const blockCount = t.blocks.filter((b) => !b.settings).length
  const number = t.blocks.slice(0, idx + 1).filter((b) => !b.settings).length
  const select = (id: string) => {
    setParam("block", id)
    document.getElementById("block-top")?.scrollIntoView({ block: "nearest" })
  }
  const totals = useMemo(() => t.blocks.reduce((n, b) => n + fieldCount(b), 0), [t])

  return (
    <div>
      {!embedded && onBack && (
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-900 dark:hover:text-white mb-3">
          <ChevronLeft size={15} /> Plan
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <p className="text-[13px] text-slate-600 dark:text-slate-300">
            <span className="font-medium text-slate-900 dark:text-white">Coe's sections</span>, from their {t.title} (Word): {blockCount} sections, {totals} fields.
          </p>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Click anything to edit it. Existing Coe design sits under Design reference.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="View" className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                ["blocks", "Library", LayoutList],
                ["document", "Document", BookOpen],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={view === id}
                type="button"
                onClick={() => setParam("view", id === "blocks" ? null : id)}
                className={`inline-flex items-center gap-1.5 text-[13px] font-medium px-3 py-1 rounded-md transition ${
                  view === id ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                <Icon size={14} aria-hidden /> {label}
              </button>
            ))}
          </div>
          <Btn onClick={() => downloadText("coe-standard-content-template.md", templateMarkdown(t))}>
            <Download size={14} /> Download template (.md)
          </Btn>
          <Btn
            kind="ghost"
            onClick={() => {
              const before = t
              resetCoeTemplate()
              setToast({ message: "Template reset to the Word doc", undo: () => setCoeTemplate(() => before) })
            }}
          >
            <RotateCcw size={14} /> Reset
          </Btn>
        </div>
      </div>

      {view === "document" ? (
        <div>
          <div className="flex items-center justify-between gap-3 mb-3 max-w-[860px] mx-auto">
            <p className="text-[13px] text-slate-500 dark:text-slate-400">The template in Word order, with your edits.</p>
            <Btn kind="primary" onClick={() => docRef.current && !printDocument(docRef.current, t.title) && notify("Allow pop-ups to print")}>
              <Printer size={14} /> Print
            </Btn>
          </div>
          <DocumentRender ref={docRef} template={t} />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[264px_minmax(0,1fr)] items-start">
          <div className="hidden lg:block">
            <Rail blocks={t.blocks} selected={selectedId} onSelect={select} />
          </div>
          <div className="lg:hidden">
            <label className="block">
              <span className="sr-only">Choose a section</span>
              <select
                value={selectedId}
                onChange={(e) => select(e.target.value)}
                className="w-full text-[14px] px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {t.blocks.map((b) => {
                  const n = t.blocks.slice(0, t.blocks.indexOf(b) + 1).filter((x) => !x.settings).length
                  return (
                    <option key={b.id} value={b.id}>
                      {b.settings ? b.name : `${n}. ${b.name}`} ({fieldCount(b) ? `${fieldCount(b)} fields` : "free text"}){isDegree(b.id) ? " · Degree Detail" : ""}
                    </option>
                  )
                })}
              </select>
            </label>
          </div>
          <div id="block-top" className="min-w-0 scroll-mt-4">
            {block && <BlockCard
              key={block.id}
              block={block}
              number={number}
              total={blockCount}
              onUndoable={(message, undo) => setToast({ message, undo })}
              onPrev={prevId ? () => select(prevId) : undefined}
              onNext={nextId ? () => select(nextId) : undefined}
            />}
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
