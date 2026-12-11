/** Resolves the block example image keys in coeTemplate.ts to bundled URLs. */
import type { TBlock } from "../coeTemplate"
import { figmaUrl } from "../coeTemplate"

const word = import.meta.glob("../assets/coe-template/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>
const figma = import.meta.glob("../assets/coe-template/figma/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>

const byKey = (files: Record<string, string>): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split("/").pop()!.replace(/\.webp$/, ""), url]))

const WORD = byKey(word)
const FIGMA = byKey(figma)

export interface Example {
  src: string
  alt: string
  caption: string
  source: "figma" | "word"
  href?: string
  note?: string
}

export const wordImage = (key: string) => WORD[key]

/** Figma frame first (the main example), then the Word doc's own images. */
export function examplesFor(b: TBlock): Example[] {
  const out: Example[] = []
  const fsrc = b.figma ? FIGMA[b.figma.image] : undefined
  if (b.figma && fsrc) {
    out.push({
      src: fsrc,
      alt: `${b.name} in Figma`,
      caption: `Figma: ${b.figma.node}`,
      source: "figma",
      href: figmaUrl(b.figma.node),
      note: b.figma.note,
    })
  }
  b.images.forEach((k, i) => {
    const src = WORD[k]
    if (src) out.push({ src, alt: `${b.name}, Word template example ${i + 1}`, caption: b.images.length > 1 ? `Word template, ${i + 1} of ${b.images.length}` : "Word template", source: "word" })
  })
  return out
}

/** The existing Coe design for a section (its Figma frame), if one was found. */
export function figmaFor(b: TBlock): Example | undefined {
  return examplesFor(b).find((e) => e.source === "figma")
}
