/**
 * The template rendered one for one in Word order: title, Page Details, then each block with its
 * purpose, example images and a two column field table (label and direction, then a blank cell for
 * the writer). Repeat groups are expanded back to the doc's numbered rows. Prints from a new window.
 */
import { forwardRef } from "react"
import { repeatRowLabel, type CoeTemplate, type TField, type TItem } from "../coeTemplate"
import { examplesFor } from "./images"

function Row({ field, label }: { field: TField; label: string }) {
  const showMax = field.max != null && !(field.direction ?? "").includes(String(field.max))
  return (
    <tr>
      <td className="align-top w-[52%] border border-slate-300 px-2.5 py-1.5">
        <span className="font-semibold">{label}</span>
        {field.direction && <span className="block italic text-slate-600 text-[12px]">{field.dirStyle === "inline" ? field.direction : `(${field.direction})`}</span>}
        {showMax && <span className="block text-slate-600 text-[12px]">(Max {field.max})</span>}
      </td>
      <td className="align-top border border-slate-300 px-2.5 py-1.5 text-slate-500">{field.value ?? (field.options ? field.options.join(" / ") : "")}</td>
    </tr>
  )
}

function rows(it: TItem) {
  if (it.type === "field") return [<Row key={it.id} field={it} label={it.label} />]
  const out = []
  for (let n = 1; n <= Math.max(1, it.shown); n++) for (const fl of it.fields) out.push(<Row key={`${it.id}-${n}-${fl.id}`} field={fl} label={repeatRowLabel(it, n, fl)} />)
  return out
}

export const DocumentRender = forwardRef<HTMLDivElement, { template: CoeTemplate }>(function DocumentRender({ template }, ref) {
  return (
    <div ref={ref} className="coe-doc bg-white text-slate-900 rounded-xl border border-black/[0.07] shadow-sm px-5 sm:px-12 py-10 text-[13.5px] leading-relaxed max-w-[860px] mx-auto">
      <h1 className="text-[26px] font-bold tracking-tight mb-6">{template.title}</h1>
      {template.blocks.map((b) => {
        const ex = examplesFor(b).filter((e) => e.source === "word")
        return (
          <section key={b.id} className="mb-9 break-inside-avoid-page">
            <h2 className="text-[18px] font-bold border-b-2 border-slate-800 pb-1 mb-2">
              {b.name}
              {b.subtitle && <span className="font-normal"> ({b.subtitle})</span>}
            </h2>
            {b.settings ? (
              <p className="italic text-slate-600 mb-3">{b.purpose}</p>
            ) : (
              <div className="mb-3">
                {b.purpose.split("\n\n").map((p, i) => (
                  <p key={i} className={i ? "mt-2" : ""}>
                    {i === 0 && <strong>Block Purpose: </strong>}
                    {p}
                  </p>
                ))}
              </div>
            )}
            {b.guide?.map((g) => (
              <div key={g.title} className="mb-3">
                <p className="font-semibold">{g.title}{g.points ? ":" : ""}</p>
                {g.points && (
                  <ul className="list-disc pl-6">
                    {g.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
                {g.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              </div>
            ))}
            {ex.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {ex.map((e) => (
                  <img key={e.src} src={e.src} alt={e.alt} className="max-h-48 w-auto max-w-full border border-slate-200" />
                ))}
              </div>
            )}
            {b.items.length > 0 && (
              <table className="w-full border-collapse text-[13px]">
                <tbody>{b.items.flatMap(rows)}</tbody>
              </table>
            )}
            {b.sample && (
              <div className="mt-3 border border-slate-300 p-3 text-[12.5px]">
                {b.sample.map((l, i) => (
                  <p key={i} className={l.startsWith("[H") ? "font-semibold mt-2 first:mt-0" : l.startsWith("•") ? "pl-4" : "mt-1"}>
                    {l}
                  </p>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
})

/** Opens the rendered document in a new window and prints it. */
export function printDocument(el: HTMLElement, title: string) {
  const clone = el.cloneNode(true) as HTMLElement
  clone.querySelectorAll("img").forEach((img, i) => img.setAttribute("src", (el.querySelectorAll("img")[i] as HTMLImageElement).src))
  const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((n) => (n instanceof HTMLLinkElement ? `<link rel="stylesheet" href="${n.href}">` : n.outerHTML))
    .join("")
  const w = window.open("", "_blank")
  if (!w) return false
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><base href="${location.origin}/">${styles}<style>body{background:#fff;margin:0}.coe-doc{border:0!important;box-shadow:none!important;max-width:none!important}@page{margin:16mm}</style></head><body>${clone.outerHTML}</body></html>`,
  )
  w.document.close()
  const go = () => {
    w.focus()
    w.print()
  }
  const imgs = Array.from(w.document.images)
  Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => ((im.onload = r), (im.onerror = r)))))).then(() => setTimeout(go, 150))
  return true
}
