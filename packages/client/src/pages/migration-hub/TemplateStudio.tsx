/**
 * Plan: one calm screen, two views.
 *  - Templates: the page templates (Degree Detail, Directory Detail...). Open one to compose it from
 *    Coe's sections in the section composer (plan/Composer.tsx).
 *  - Sections: Coe's section library, from their Standard Content Template, with fields and directions.
 *    Existing Coe design (Figma frames, Word images) is folded behind "Design reference": planning
 *    happens before design, so structure leads.
 *
 * Patterns (AOS UI library): Relume sitemap section cards (name plus a one-line purpose), Shopify theme
 * editor (Header, Template, Footer, Add section). Adapted to the hub's own slate and indigo system.
 * URL: ?tab=templates[&plan=sections][&model=<id>]
 */
import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { LayoutTemplate, Plus, Shapes } from "lucide-react"
import { useModels, setModels, MODEL_STATUS, type ContentModel } from "./contentModel"
import { Btn, Status, type TabId } from "./ui"
import { BlockLibrary } from "./block-library/BlockLibrary"
import { useCoeTemplate } from "./coeTemplate"
import { Composer } from "./plan/Composer"
import { stackFor, useStacks } from "./plan/compositions"
import { blockShape, fieldShape } from "./plan/shapes"
import { Wire } from "./plan/Wire"

type Props = { onNavigate: (tab: TabId) => void; notify: (m: string) => void }

export function TemplateStudio({ onNavigate, notify }: Props) {
  const models = useModels()
  const [params, setParams] = useSearchParams()
  const openId = params.get("model")
  const view = params.get("plan") === "sections" || openId === "coe-template" ? "sections" : "templates"
  const model = view === "templates" ? models.find((m) => m.id === openId) : undefined

  const go = (next: Record<string, string>) => {
    setParams({ tab: "templates", ...next }, { replace: false })
    window.scrollTo({ top: 0 })
  }

  if (model) return <Composer key={model.id} model={model} onBack={() => go({})} onNavigate={onNavigate} notify={notify} />

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Plan</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Build each page template from Coe's sections before it goes to design.</p>
        </div>
        <div role="tablist" aria-label="Plan view" className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ["templates", "Templates", LayoutTemplate],
              ["sections", "Sections", Shapes],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={view === id}
              onClick={() => go(id === "sections" ? { plan: "sections" } : {})}
              className={`inline-flex items-center gap-1.5 text-[13px] font-medium px-3 py-1 rounded-md transition ${
                view === id ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Icon size={14} aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>

      {view === "sections" ? <BlockLibrary embedded notify={notify} /> : <Templates models={models} onOpen={(id) => go({ model: id })} notify={notify} />}
    </div>
  )
}

// ── Templates ───────────────────────────────────────────────────────────────

function Templates({ models, onOpen, notify }: { models: ContentModel[]; onOpen: (id: string) => void; notify: (m: string) => void }) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")
  const stacks = useStacks()
  const t = useCoeTemplate()

  const create = () => {
    const n = name.trim()
    if (!n) return
    const id = `${n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page-type"}-${Date.now().toString(36).slice(-4)}`
    const m: ContentModel = { id, name: n, description: "A new page template. Add Coe's sections in the order the page needs them.", status: "draft", pages: 0, owner: "You", updated: "Today", sections: [] }
    setModels((ms) => [...ms, m])
    setCreating(false)
    setName("")
    notify(`Created ${n}`)
    onOpen(id)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{models.length} page templates for Coe College. Changes stay in this browser tab.</p>
        {creating ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              create()
            }}
            className="flex items-center gap-2"
          >
            <input
              autoFocus
              aria-label="New template name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
              placeholder="e.g. Program Landing"
              className="text-[13px] w-48 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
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
            <Plus size={14} /> New template
          </Btn>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {models.map((m) => {
          const stack = stackFor(stacks, m)
          const st = MODEL_STATUS[m.status]
          const thumbs = stack.slice(0, 4).map((it) => {
            const b = it.block ? t.blocks.find((x) => x.id === it.block) : undefined
            const ms = it.model ? m.sections.find((s) => s.id === it.model) : undefined
            return { key: it.key, shape: b ? blockShape(b) : fieldShape(ms?.slots.map((s) => s.type) ?? []), draft: b?.draft }
          })
          const drafts = stack.filter((it) => t.blocks.find((b) => b.id === it.block)?.draft).length
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onOpen(m.id)}
              className="text-left bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl p-4 flex gap-4 hover:border-black/[0.15] dark:hover:border-white/[0.2] hover:shadow-sm transition min-w-0"
            >
              <span className="w-24 shrink-0 flex flex-col gap-1 rounded-lg bg-slate-100 dark:bg-slate-950/60 p-1.5" aria-hidden>
                {thumbs.length ? thumbs.map((x) => <Wire key={x.key} shape={x.shape} draft={x.draft} />) : <span className="h-16 rounded-md border border-dashed border-slate-300 dark:border-slate-700" />}
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                <span className="flex items-start justify-between gap-2">
                  <span className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{m.name}</span>
                  <Status tone={st.tone}>{st.label}</Status>
                </span>
                <span className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">{m.description}</span>
                <span className="mt-auto flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-500 dark:text-slate-400">
                  <span>{stack.length} sections</span>
                  <span>{m.pages} pages</span>
                  {drafts > 0 && <span className="text-amber-700 dark:text-amber-300">{drafts} need design</span>}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
