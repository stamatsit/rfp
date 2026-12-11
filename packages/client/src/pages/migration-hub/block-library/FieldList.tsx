/**
 * A block's fields as a tidy list: kind icon, label, the template's direction in muted text, a "max N"
 * chip. Click a row to edit it in place (label, direction, limit, kind); edits save as you type.
 * Repeating rows (List Item 1 to 4) show once, as a repeat group with its row range.
 */
import { useState, type ReactNode } from "react"
import { AlignLeft, ArrowDown, ArrowUp, Check, CircleDot, Heading, Image, Link2, List, Pencil, Plus, Repeat, ToggleLeft, Trash2, Type, X, type LucideIcon } from "lucide-react"
import { FIELD_KINDS, type FieldKind, type TBlock, type TField, type TItem, type TRepeat } from "../coeTemplate"
import { uid } from "../template-studio/shared"

export const KIND_ICON: Record<FieldKind, LucideIcon> = {
  heading: Heading,
  text: Type,
  paragraph: AlignLeft,
  list: List,
  url: Link2,
  image: Image,
  choice: CircleDot,
  yesno: ToggleLeft,
}
const kindLabel = (k: FieldKind) => FIELD_KINDS.find((x) => x.id === k)?.label ?? k

type Change = (fn: (b: TBlock) => TBlock) => void
type Undoable = (message: string, undo: () => void) => void

const INPUT =
  "w-full text-[13px] px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
const ICON_BTN =
  "size-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none"

function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const next = arr.slice()
  next.splice(j, 0, ...next.splice(i, 1))
  return next
}

export function Chip({ children, tone = "gray", title }: { children: ReactNode; tone?: "gray" | "indigo" | "amber"; title?: string }) {
  const t = {
    gray: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
    amber: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  }[tone]
  return (
    <span title={title} className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md whitespace-nowrap tabular-nums ${t}`}>
      {children}
    </span>
  )
}

// ── One field ───────────────────────────────────────────────────────────────

function FieldRow({
  field,
  editing,
  onEdit,
  onDone,
  onPatch,
  onMove,
  onDelete,
  canUp,
  canDown,
  nested,
}: {
  field: TField
  editing: boolean
  onEdit: () => void
  onDone: () => void
  onPatch: (p: Partial<TField>) => void
  onMove: (d: -1 | 1) => void
  onDelete: () => void
  canUp: boolean
  canDown: boolean
  nested?: boolean
}) {
  const Icon = KIND_ICON[field.kind]
  const actions = (
    <div className={`items-center shrink-0 transition-opacity ${editing ? "flex" : "hidden sm:flex sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"}`}>
      <button type="button" className={ICON_BTN} onClick={() => onMove(-1)} disabled={!canUp} aria-label={`Move ${field.label} up`}>
        <ArrowUp size={14} />
      </button>
      <button type="button" className={ICON_BTN} onClick={() => onMove(1)} disabled={!canDown} aria-label={`Move ${field.label} down`}>
        <ArrowDown size={14} />
      </button>
      <button type="button" className={`${ICON_BTN} hover:!text-red-600`} onClick={onDelete} aria-label={`Delete ${field.label}`}>
        <Trash2 size={14} />
      </button>
    </div>
  )

  if (!editing)
    return (
      <li className={`group flex items-start gap-3 ${nested ? "px-3 py-2" : "px-4 py-2.5"} hover:bg-slate-50/80 dark:hover:bg-white/[0.03]`}>
        <span className="mt-0.5 size-6 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0" title={kindLabel(field.kind)}>
          <Icon size={13} aria-hidden />
          <span className="sr-only">{kindLabel(field.kind)}</span>
        </span>
        <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40" aria-label={`Edit ${field.label}`}>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13px] font-medium text-slate-900 dark:text-white">{field.label}</span>
            {field.max != null && <Chip>max {field.max}</Chip>}
            {field.options && field.options.length > 0 && <Chip>{field.options.join(" / ")}</Chip>}
            {field.value && <Chip>Default: {field.value}</Chip>}
          </span>
          {field.direction && <span className="block text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{field.direction}</span>}
        </button>
        <Pencil size={13} className="mt-1.5 text-slate-300 dark:text-slate-600 shrink-0 hidden sm:block sm:opacity-0 sm:group-hover:opacity-100" aria-hidden />
        {actions}
      </li>
    )

  return (
    <li className={`${nested ? "px-3" : "px-4"} py-3 bg-indigo-50/40 dark:bg-indigo-500/[0.06] border-y border-indigo-500/20`}>
      <div className="grid gap-2.5 sm:grid-cols-[1fr_140px]">
        <label className="block">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Label</span>
          <input autoFocus className={INPUT} value={field.label} onChange={(e) => onPatch({ label: e.target.value })} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()} />
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Max characters</span>
          <input
            className={INPUT}
            inputMode="numeric"
            placeholder="No limit"
            value={field.max ?? ""}
            onChange={(e) => {
              const n = parseInt(e.target.value.replace(/\D/g, ""), 10)
              onPatch({ max: Number.isFinite(n) && n > 0 ? n : undefined })
            }}
            onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Direction for writers</span>
          <input
            className={INPUT}
            placeholder="e.g. Short sentence or two"
            value={field.direction ?? ""}
            onChange={(e) => onPatch({ direction: e.target.value || undefined, dirStyle: field.dirStyle ?? "paren" })}
            onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()}
          />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Kind</legend>
          <div className="flex flex-wrap gap-1.5">
            {FIELD_KINDS.map((k) => {
              const KI = KIND_ICON[k.id]
              const on = field.kind === k.id
              return (
                <button
                  key={k.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPatch({ kind: k.id, options: k.id === "choice" ? field.options ?? ["Option 1", "Option 2"] : field.options })}
                  className={`inline-flex items-center gap-1.5 text-[12px] px-2 py-1 rounded-md border transition ${
                    on
                      ? "border-indigo-400 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300"
                      : "border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
                  }`}
                >
                  <KI size={12} aria-hidden /> {k.label}
                </button>
              )
            })}
          </div>
        </fieldset>
        {field.kind === "choice" && (
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Options, separated by commas</span>
            <input
              className={INPUT}
              value={(field.options ?? []).join(", ")}
              onChange={(e) => onPatch({ options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
              onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()}
            />
          </label>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 mt-3">
        {actions}
        <button type="button" onClick={onDone} className="inline-flex items-center gap-1 text-[12px] font-medium px-2.5 py-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">
          <Check size={13} /> Done
        </button>
      </div>
    </li>
  )
}

// ── A repeat group ──────────────────────────────────────────────────────────

function RepeatGroup({
  rep,
  editingId,
  setEditing,
  onChange,
  onMove,
  onDelete,
  onDeleteSub,
  canUp,
  canDown,
}: {
  rep: TRepeat
  editingId: string | null
  setEditing: (id: string | null) => void
  onChange: (fn: (r: TRepeat) => TRepeat) => void
  onMove: (d: -1 | 1) => void
  onDelete: () => void
  onDeleteSub: (f: TField) => void
  canUp: boolean
  canDown: boolean
}) {
  const range = rep.min && rep.max ? `${rep.min} to ${rep.max} rows` : rep.max ? `up to ${rep.max} rows` : rep.min ? `${rep.min} or more rows` : "add rows as needed"
  const editingHead = editingId === rep.id
  const numInput = (key: "min" | "max", label: string) => (
    <label className="flex items-center gap-1.5 text-[12px] text-slate-600 dark:text-slate-300">
      {label}
      <input
        className={`${INPUT} !w-14 !py-1 text-center`}
        inputMode="numeric"
        placeholder="any"
        value={rep[key] ?? ""}
        onChange={(e) => {
          const n = parseInt(e.target.value.replace(/\D/g, ""), 10)
          onChange((r) => ({ ...r, [key]: Number.isFinite(n) && n > 0 ? n : undefined }))
        }}
      />
    </label>
  )
  return (
    <li className="px-4 py-2.5">
      <div className="rounded-lg border border-dashed border-black/[0.12] dark:border-white/[0.14]">
        <div className="group flex flex-wrap items-center gap-2 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
          <Repeat size={13} className="text-indigo-500 shrink-0" aria-hidden />
          {editingHead ? (
            <>
              <input aria-label="Row name" autoFocus className={`${INPUT} !w-40 !py-1`} value={rep.label} onChange={(e) => onChange((r) => ({ ...r, label: e.target.value }))} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && setEditing(null)} />
              {numInput("min", "Min")}
              {numInput("max", "Max")}
              <button type="button" onClick={() => setEditing(null)} className="inline-flex items-center gap-1 text-[12px] font-medium px-2 py-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">
                <Check size={12} /> Done
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEditing(rep.id)} className="flex flex-wrap items-center gap-2 text-left min-w-0 flex-1" aria-label={`Edit repeat ${rep.label}`}>
              <span className="text-[13px] font-medium text-slate-900 dark:text-white">{rep.label.replace(/ No\.$/, "")}</span>
              <Chip tone="indigo">Repeat, {range}</Chip>
              <span className="text-[12px] text-slate-500 dark:text-slate-400">Word shows {rep.shown}</span>
            </button>
          )}
          {(
            <div className={`items-center ml-auto ${editingHead ? "flex" : "hidden sm:flex sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"}`}>
              <button type="button" className={ICON_BTN} onClick={() => onMove(-1)} disabled={!canUp} aria-label={`Move ${rep.label} group up`}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className={ICON_BTN} onClick={() => onMove(1)} disabled={!canDown} aria-label={`Move ${rep.label} group down`}>
                <ArrowDown size={14} />
              </button>
              <button type="button" className={`${ICON_BTN} hover:!text-red-600`} onClick={onDelete} aria-label={`Delete ${rep.label} group`}>
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </div>
        <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {rep.fields.map((fl, i) => (
            <FieldRow
              key={fl.id}
              nested
              field={fl}
              editing={editingId === `${rep.id}/${fl.id}`}
              onEdit={() => setEditing(`${rep.id}/${fl.id}`)}
              onDone={() => setEditing(null)}
              onPatch={(p) => onChange((r) => ({ ...r, fields: r.fields.map((x) => (x.id === fl.id ? { ...x, ...p } : x)) }))}
              onMove={(d) => onChange((r) => ({ ...r, fields: move(r.fields, i, d) }))}
              onDelete={() => onDeleteSub(fl)}
              canUp={i > 0}
              canDown={i < rep.fields.length - 1}
            />
          ))}
        </ul>
      </div>
    </li>
  )
}

// ── The list ────────────────────────────────────────────────────────────────

export function FieldList({ block, onChange, onUndoable }: { block: TBlock; onChange: Change; onUndoable: Undoable }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const setItems = (fn: (items: TItem[]) => TItem[]) => onChange((b) => ({ ...b, items: fn(b.items) }))

  const remove = (label: string, fn: (items: TItem[]) => TItem[]) => {
    const before = block
    setItems(fn)
    setEditing(null)
    onUndoable(`Deleted ${label}`, () => onChange(() => before))
  }

  const add = (kind: FieldKind) => {
    const id = uid("field")
    setItems((items) => [...items, { type: "field", id, label: `New ${kindLabel(kind).toLowerCase()}`, kind, ...(kind === "choice" ? { options: ["Option 1", "Option 2"] } : {}) }])
    setAdding(false)
    setEditing(id)
  }

  return (
    <div>
      {block.items.length === 0 ? (
        <p className="px-4 py-4 text-[13px] text-slate-500 dark:text-slate-400">
          {block.id === "basic-content" ? "This block has no fixed fields. Writers enter headings, paragraphs and lists, formatted as described below." : "No fields yet."}
        </p>
      ) : (
        <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {block.items.map((it, i) =>
            it.type === "field" ? (
              <FieldRow
                key={it.id}
                field={it}
                editing={editing === it.id}
                onEdit={() => setEditing(it.id)}
                onDone={() => setEditing(null)}
                onPatch={(p) => setItems((items) => items.map((x) => (x.id === it.id ? ({ ...x, ...p } as TItem) : x)))}
                onMove={(d) => setItems((items) => move(items, i, d))}
                onDelete={() => remove(it.label, (items) => items.filter((x) => x.id !== it.id))}
                canUp={i > 0}
                canDown={i < block.items.length - 1}
              />
            ) : (
              <RepeatGroup
                key={it.id}
                rep={it}
                editingId={editing}
                setEditing={setEditing}
                onChange={(fn) => setItems((items) => items.map((x) => (x.id === it.id && x.type === "repeat" ? { ...fn(x), type: "repeat" as const } : x)))}
                onMove={(d) => setItems((items) => move(items, i, d))}
                onDelete={() => remove(`${it.label} rows`, (items) => items.filter((x) => x.id !== it.id))}
                onDeleteSub={(fl) =>
                  remove(`${it.label} ${fl.label}`, (items) => items.map((x) => (x.id === it.id && x.type === "repeat" ? { ...x, fields: x.fields.filter((y) => y.id !== fl.id) } : x)))
                }
                canUp={i > 0}
                canDown={i < block.items.length - 1}
              />
            ),
          )}
        </ul>
      )}

      <div className="px-4 py-3 border-t border-black/[0.05] dark:border-white/[0.06]">
        {adding ? (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[12px] font-medium text-slate-600 dark:text-slate-300">What kind of field?</p>
              <button type="button" className={ICON_BTN} onClick={() => setAdding(false)} aria-label="Cancel adding a field">
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FIELD_KINDS.map((k) => {
                const KI = KIND_ICON[k.id]
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => add(k.id)}
                    className="text-left rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-3 py-2 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 transition"
                  >
                    <KI size={14} className="text-slate-500 dark:text-slate-400" aria-hidden />
                    <span className="block text-[12.5px] font-medium text-slate-900 dark:text-white mt-1">{k.label}</span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{k.hint}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700">
            <Plus size={14} /> Add field
          </button>
        )}
      </div>
    </div>
  )
}
