/** A section's gray wireframe as SVG (palette thumbnail, canvas card, Sections view). */
import type { Shape } from "./shapes"

const FILL: Record<string, string> = {
  i: "fill-slate-300 dark:fill-slate-600",
  h: "fill-slate-400/80 dark:fill-slate-500",
  t: "fill-slate-300 dark:fill-slate-600",
  d: "fill-slate-400/80 dark:fill-slate-500",
  k: "fill-slate-100 dark:fill-slate-800",
}

export function Wire({ shape, className = "", draft }: { shape: Shape; className?: string; draft?: boolean }) {
  return (
    <svg
      viewBox={`0 0 100 ${shape.h}`}
      className={`block w-full h-auto rounded-md bg-white dark:bg-slate-900 ${draft ? "outline-dashed outline-1 outline-amber-400" : ""} ${className}`}
      aria-hidden
      preserveAspectRatio="xMidYMid meet"
    >
      {shape.p.map(([t, x, y, w, h], i) =>
        t === "c" ? (
          <rect key={i} x={x} y={y} width={w} height={h} rx={0.8} className="fill-none stroke-slate-300 dark:stroke-slate-600" strokeWidth={0.3} />
        ) : t === "b" ? (
          <rect key={i} x={x} y={y} width={w} height={h} rx={h / 2} className="fill-none stroke-slate-400 dark:stroke-slate-500" strokeWidth={0.35} />
        ) : t === "d" ? (
          <circle key={i} cx={x + w / 2} cy={y + h / 2} r={w / 2} className={FILL.d} />
        ) : (
          <rect key={i} x={x} y={y} width={w} height={h} rx={t === "k" || t === "i" ? 0 : h / 2} className={FILL[t]} />
        ),
      )}
    </svg>
  )
}
