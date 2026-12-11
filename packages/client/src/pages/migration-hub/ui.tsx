/**
 * Shared building blocks for every Migration Hub view, so the whole tool speaks one visual language:
 * hairline cards, status as a dot plus a word, one accent (indigo) reserved for the primary action.
 */
import type { ReactNode } from "react"

export type TabId = "process" | "overview" | "pages" | "export" | "templates" | "editor" | "client" | "queue" | "rulebook" | "qa" | "launch"

export type Tone = "green" | "amber" | "red" | "blue" | "gray"

const DOT: Record<Tone, string> = {
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  blue: "bg-indigo-500",
  gray: "bg-slate-300 dark:bg-slate-600",
}

/** Status shown as a coloured dot and plain text (no filled pill). */
export function Status({ tone, children, className = "" }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] text-slate-700 dark:text-slate-300 whitespace-nowrap ${className}`}>
      <span className={`size-1.5 rounded-full shrink-0 ${DOT[tone]}`} />
      {children}
    </span>
  )
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl ${className}`}>
      {children}
    </div>
  )
}

export function PanelHeader({ title, right, className = "" }: { title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] ${className}`}>
      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
      {right}
    </div>
  )
}

/** The title row at the top of each view. */
export function ViewHeader({ title, meta, actions }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {meta && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{meta}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, onClick }: { label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      onClick={onClick}
      className={`text-left bg-white dark:bg-slate-900 border border-black/[0.07] dark:border-white/[0.08] rounded-xl px-4 py-3.5 ${
        onClick ? "hover:border-black/[0.15] dark:hover:border-white/[0.2] transition" : ""
      }`}
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">{value}</p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sub}</p>}
    </Tag>
  )
}

type BtnKind = "primary" | "secondary" | "ghost"
const BTN: Record<BtnKind, string> = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700",
  secondary:
    "border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800",
  ghost: "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
}

export function Btn({
  kind = "secondary",
  children,
  className = "",
  ...rest
}: { kind?: BtnKind; children: ReactNode; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-[13px] font-medium px-3 py-1.5 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed ${BTN[kind]} ${className}`}
    >
      {children}
    </button>
  )
}

/** Small uppercase label above a group of items. */
export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500 ${className}`}>{children}</p>
}
