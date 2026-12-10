/**
 * An in-app replacement for window.confirm. Mounts itself, so it works in the
 * main app and the client portal without a host component.
 */
import { useEffect, useRef } from "react"
import { createRoot } from "react-dom/client"

export interface ConfirmOptions {
  title: string
  body?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Red confirm button, for deletes. */
  danger?: boolean
}

function Dialog({ title, body, confirmLabel = "Continue", cancelLabel = "Cancel", danger, onDone }: ConfirmOptions & { onDone: (ok: boolean) => void }) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onDone(false) } }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [onDone])
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0c0e13]/45 backdrop-blur-[3px] animate-[cd-fade_.16s_ease-out]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onDone(false) }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[400px] rounded-2xl bg-white dark:bg-slate-900 p-5 ring-1 ring-black/[0.08] dark:ring-white/[0.1] shadow-[0_30px_70px_-20px_rgba(12,14,19,.5)] animate-[cd-pop_.2s_cubic-bezier(.2,.8,.2,1)]"
      >
        <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#0c0e13] dark:text-white">{title}</h2>
        {body && <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">{body}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => onDone(false)} className="h-9 px-3.5 rounded-[10px] text-[13px] font-medium text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-black/[0.12] dark:ring-white/[0.15] hover:bg-slate-50 dark:hover:bg-white/[0.06]">
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onDone(true)}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${danger ? "bg-[#C41230] hover:bg-[#a50e27] focus-visible:ring-[#C41230]" : "bg-[#0c0e13] hover:bg-black focus-visible:ring-[#0c0e13] dark:bg-white dark:text-[#0c0e13]"}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
      <style>{`@keyframes cd-fade{from{opacity:0}to{opacity:1}}@keyframes cd-pop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}`}</style>
    </div>
  )
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)
    const restore = document.activeElement as HTMLElement | null
    const done = (ok: boolean) => {
      root.unmount()
      host.remove()
      restore?.focus?.()
      resolve(ok)
    }
    root.render(<Dialog {...options} onDone={done} />)
  })
}
