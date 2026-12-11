import { useState } from "react"
import { ChevronDown, Check, Download } from "lucide-react"
import { LAUNCH_CHECKLIST, REDIRECT_PREVIEW, LAUNCH_SIGNOFFS, COE_PROJECT } from "./mockData"
import { Panel, PanelHeader, ViewHeader, Status, Btn } from "./ui"

// Pattern: Squarespace grouped setup checklist (collapsible groups with their own progress) beside one go-live card.

type ChecklistItem = { text: string; done: boolean; warning?: boolean }

function Group({ title, items, defaultOpen }: { title: string; items: ChecklistItem[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const [done, setDone] = useState<Set<number>>(() => new Set(items.flatMap((it, i) => (it.done ? [i] : []))))
  const toggle = (i: number) =>
    setDone((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })

  return (
    <div className="border-t first:border-t-0 border-black/[0.05] dark:border-white/[0.06]">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full flex items-center gap-3 px-5 py-3.5 text-left">
        <ChevronDown size={15} className={`text-slate-400 transition ${open ? "" : "-rotate-90"}`} />
        <span className="flex-1 text-[13px] font-medium text-slate-900 dark:text-white">{title}</span>
        <span className="text-xs tabular-nums text-slate-400">
          {done.size} / {items.length}
        </span>
        <span className="w-16 h-1 rounded-full bg-slate-100 dark:bg-slate-800">
          <span className="block h-1 rounded-full bg-slate-900 dark:bg-white" style={{ width: `${(done.size / items.length) * 100}%` }} />
        </span>
      </button>
      {open && (
        <ul className="pb-2">
          {items.map((it, i) => {
            const isDone = done.has(i)
            return (
              <li key={it.text}>
                <button onClick={() => toggle(i)} className="w-full flex items-center gap-3 pl-12 pr-5 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <span
                    className={`size-4 rounded-full border flex items-center justify-center shrink-0 ${
                      isDone ? "bg-slate-900 border-slate-900 dark:bg-white dark:border-white" : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {isDone && <Check size={10} strokeWidth={3} className="text-white dark:text-slate-900" />}
                  </span>
                  <span className={isDone ? "text-slate-400 line-through" : "text-slate-700 dark:text-slate-300"}>{it.text}</span>
                  {it.warning && !isDone && <Status tone="amber" className="ml-auto !text-xs">Needs attention</Status>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

type Fmt = "CSV" | ".htaccess" | "nginx"

/** Build the redirect file from the registry rows. Rows still missing a target are left out and listed. */
function redirectFile(fmt: Fmt): { name: string; body: string } {
  const ok = REDIRECT_PREVIEW.filter((r) => !r.warning)
  const todo = REDIRECT_PREVIEW.filter((r) => r.warning).map((r) => r.from)
  const note = todo.length ? `needs a target: ${todo.join(", ")}` : ""
  if (fmt === "CSV") return { name: "coe-redirects.csv", body: ["from,to,status", ...ok.map((r) => `${r.from},${r.to},301`)].join("\n") + "\n" }
  if (fmt === ".htaccess")
    return { name: "coe-redirects.htaccess", body: [note && `# ${note}`, ...ok.map((r) => `Redirect 301 ${r.from} ${r.to}`)].filter(Boolean).join("\n") + "\n" }
  return { name: "coe-redirects.nginx.conf", body: [note && `# ${note}`, ...ok.map((r) => `rewrite ^${r.from}/?$ ${r.to} permanent;`)].filter(Boolean).join("\n") + "\n" }
}

function download(fmt: Fmt) {
  const { name, body } = redirectFile(fmt)
  const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }))
  const a = Object.assign(document.createElement("a"), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

export function LaunchCenter() {
  const all = Object.values(LAUNCH_CHECKLIST).flat()
  const pct = Math.round((all.filter((i) => i.done).length / all.length) * 100)
  const blocked = LAUNCH_SIGNOFFS.filter((s) => !s.done).length

  return (
    <div>
      <ViewHeader title="Launch" meta={`Go-live ${COE_PROJECT.goLiveLabel} · ${COE_PROJECT.daysToLaunch} days`} />

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="flex flex-col gap-6 min-w-0">
          <Panel>
            <PanelHeader title="Checklist" />
            <Group title="6 weeks out" items={LAUNCH_CHECKLIST.sixWeeks} />
            <Group title="2 to 3 weeks out" items={LAUNCH_CHECKLIST.twoThreeWeeks} defaultOpen />
            <Group title={`Day of go-live, ${COE_PROJECT.goLiveLabel}`} items={LAUNCH_CHECKLIST.dayOf} defaultOpen />
            <Group title="After launch" items={LAUNCH_CHECKLIST.after} />
          </Panel>

          <Panel>
            <PanelHeader
              title="Redirects"
              right={<span className="text-xs text-slate-500 dark:text-slate-400">312 generated &middot; 64 to parent &middot; <span className="text-amber-600 dark:text-amber-400">2 need a target</span></span>}
            />
            <div className="px-5 py-4">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-4 py-3 text-xs font-mono leading-loose text-slate-600 dark:text-slate-300 overflow-x-auto">
                {REDIRECT_PREVIEW.map((r) => (
                  <div key={r.from} className={r.warning ? "text-amber-600 dark:text-amber-400" : ""}>
                    {r.from} &rarr; {r.to}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap mt-3">
                {(["CSV", ".htaccess", "nginx"] as const).map((f) => (
                  <Btn key={f} onClick={() => download(f)}>
                    <Download size={13} /> {f}
                  </Btn>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* Go-live card */}
        <Panel className="px-5 py-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Launch ready</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">{pct}%</p>
          <ul className="flex flex-col gap-2.5 mt-5">
            {LAUNCH_SIGNOFFS.map((s) => (
              <li key={s.label} className="flex justify-between gap-3 text-[13px]">
                <Status tone={s.done ? "green" : "amber"}>{s.label}</Status>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">{s.value}</span>
              </li>
            ))}
          </ul>
          <Btn kind="primary" disabled className="w-full mt-5 py-2">
            Approve go-live
          </Btn>
          <p className="text-xs text-slate-400 mt-2 text-center">Blocked by {blocked} sign-offs</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-5 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] leading-relaxed">
            Handoff: 4 training recordings, Modern Campus guides and the rulebook export go to the client at launch.
          </p>
        </Panel>
      </div>
    </div>
  )
}
