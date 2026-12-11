import { useEffect, useLayoutEffect, useRef, useState } from "react"

const DESIGN_WIDTH = 1280

/** Renders children at the 1280px design width and scales them to the available width. */
export function ScaledPage({ children, onScale }: { children: import("react").ReactNode; onScale: (s: number) => void }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.6)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const s = o.clientWidth / DESIGN_WIDTH
      setScale(s)
      setHeight(i.offsetHeight * s)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [])

  useEffect(() => onScale(scale), [scale, onScale])

  return (
    <div ref={outer} className="w-full" style={{ height }}>
      <div ref={inner} style={{ width: DESIGN_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  )
}

