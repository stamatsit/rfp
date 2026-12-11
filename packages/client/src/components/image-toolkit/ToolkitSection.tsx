import { useEffect, useId, useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"

const read = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : v === "1"
  } catch {
    return fallback
  }
}

/** One collapsible block of the toolkit's side panels. Closed, it still says what is set. */
export function ToolkitSection({
  id, title, summary, defaultOpen = false, flush = false, children,
}: {
  /** Stable name: whether the section is open is remembered per browser under it. */
  id: string
  title: string
  /** The current setting in a few words, shown beside the title. */
  summary?: ReactNode
  defaultOpen?: boolean
  /** Leave side padding to the content. */
  flush?: boolean
  children: ReactNode
}) {
  const key = `toolkit-sec-${id}`
  const bodyId = useId()
  const [open, setOpen] = useState(() => read(key, defaultOpen))
  // Menus and focus rings inside may reach past the edge, so only clip while the height is moving.
  const [settled, setSettled] = useState(open)
  useEffect(() => {
    if (!open) { setSettled(false); return }
    const t = setTimeout(() => setSettled(true), 240)
    return () => clearTimeout(t)
  }, [open])
  const toggle = () => {
    const next = !open
    setOpen(next)
    try { localStorage.setItem(key, next ? "1" : "0") } catch { /* private mode: keep it for this visit only */ }
  }
  return (
    <div data-section={id} className="border-b border-black/[0.07] dark:border-white/[0.08]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="group/sec w-full h-[46px] flex items-center gap-3 px-[18px] text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
      >
        <span className="text-[13px] font-semibold tracking-[-0.005em] text-slate-900 dark:text-white whitespace-nowrap">{title}</span>
        <span className="ml-auto min-w-0 truncate text-[12px] tabular-nums text-slate-500 dark:text-slate-400">{summary}</span>
        <span className="flex-shrink-0 w-5 h-5 grid place-items-center rounded-md text-slate-400 group-hover/sec:text-slate-700 group-hover/sec:bg-black/[0.05] dark:group-hover/sec:text-slate-200 dark:group-hover/sec:bg-white/[0.08] transition-colors">
          <ChevronDown size={14} className={`transition-transform duration-200 ease-out ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div
          id={bodyId}
          {...(open ? {} : { inert: "" as unknown as undefined })}
          className={`min-h-0 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0 invisible"} ${settled ? "" : "overflow-hidden"}`}
        >
          <div className={flush ? "pb-2" : "px-[18px] pt-0.5 pb-[18px]"}>{children}</div>
        </div>
      </div>
    </div>
  )
}
