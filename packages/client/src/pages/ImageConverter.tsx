import { useState, useCallback, useRef, useEffect, useMemo } from "react"
import { Link } from "react-router-dom"
import { confirmDialog } from "@/lib/confirmDialog"
import { ToolkitTour, ToolkitWelcome, markTourSeen, tourSeen, type TourStep } from "@/components/image-toolkit/ToolkitTour"
import Cropper from "react-easy-crop"
import type { Area } from "react-easy-crop"
import { saveAs } from "file-saver"
import JSZip from "jszip"
import { removeBackground } from "@imgly/background-removal"
import { heicTo, isHeic } from "heic-to"
import { useInpainting } from "@/hooks/useInpainting"
import { useUpscaler, ENHANCE_OPS } from "@/hooks/useUpscaler"
import localforage from "localforage"
import { HelpCircle, AlertTriangle,
  Eraser,
  Upload,
  Download,
  ZoomIn,
  Crop,
  ArrowRightLeft,
  X,
  Info,
  Link2,
  Check,
  Undo2,
  Scissors,
  Plus,
  Trash2,
  GripVertical,
  Archive,
  Pencil,
  Minus,
  Layers,
  Globe,
  TextCursorInput,
  Hash,
  RotateCcw,
  Eye,
  Sparkles,
  Loader2,
  AlertCircle,
  Wand2,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Copy,
  Save,
  Square,
} from "lucide-react"
import { AppHeader } from "@/components/AppHeader"
import { uniqueFileName } from "@/lib/captureFileName"
import { SitemapCaptureModal } from "@/components/SitemapCaptureModal"
import { useToolkitApi, takeToolkitFiles, setToolkitWork, TOOLKIT_QUEUE_EVENT, type ToolkitHandoff } from "@/lib/toolkitApi"
import { LIBRARY_MAX_BYTES, LIBRARY_MIME, tidyName, type LibraryClient, type SavedEdits } from "@/lib/portalLibrary"
import { toast } from "@/hooks/useToast"
import { ToolkitSection } from "@/components/image-toolkit/ToolkitSection"
import { ToolkitAssistant } from "@/components/image-toolkit/ToolkitAssistant"
import { AGENT_MAX_PHOTOS, agentThumb, cropRectFor, fitSize, mapBox, sanitizePlan, type AgentPlan } from "@/lib/toolkitAgent"
import { BorderShadowCard } from "@/components/image-toolkit/BorderShadowCard"
import {
  BACKDROP_COLORS,
  FramedPreview,
  PreviewControls,
  type PreviewBackdrop,
} from "@/components/image-toolkit/FramedPreview"
import {
  DEFAULT_FRAME,
  WEBP_MAX_SIDE,
  computeFrameLayout,
  exportFormatFor,
  extensionForBlobType,
  isFrameActive,
  loadLastFrame,
  measureEdgeBright,
  normalizeFrame,
  renderFrameToBlob,
  saveLastFrame,
  type FrameSettings,
} from "@/lib/imageFrame"
import { drawDownscaled } from "@/lib/downscale"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// ---------------------------------------------------------------------------
// Preset definitions
// ---------------------------------------------------------------------------

interface Preset {
  label: string
  width: number
  height: number
}

interface PresetGroup {
  label: string
  presets: Preset[]
}

const PRESET_GROUPS: PresetGroup[] = [
  {
    label: "Common Ratios",
    presets: [
      { label: "Square 1:1", width: 1080, height: 1080 },
      { label: "5:4", width: 1500, height: 1200 },
      { label: "4:3", width: 1600, height: 1200 },
      { label: "3:2", width: 1500, height: 1000 },
      { label: "16:9", width: 1920, height: 1080 },
      { label: "9:16", width: 1080, height: 1920 },
      { label: "2:3", width: 1000, height: 1500 },
      { label: "3:4", width: 1200, height: 1600 },
    ],
  },
  {
    label: "Instagram",
    presets: [
      { label: "Square", width: 1080, height: 1080 },
      { label: "Portrait", width: 1080, height: 1350 },
      { label: "Story / Reel", width: 1080, height: 1920 },
      { label: "Landscape", width: 1080, height: 608 },
    ],
  },
  {
    label: "Facebook",
    presets: [
      { label: "Post", width: 1200, height: 630 },
      { label: "Cover", width: 1640, height: 856 },
      { label: "Story", width: 1080, height: 1920 },
      { label: "Profile", width: 170, height: 170 },
    ],
  },
  {
    label: "X / Twitter",
    presets: [
      { label: "Post", width: 1600, height: 900 },
      { label: "Header", width: 1500, height: 500 },
      { label: "Profile", width: 400, height: 400 },
    ],
  },
  {
    label: "LinkedIn",
    presets: [
      { label: "Post", width: 1200, height: 627 },
      { label: "Cover", width: 1584, height: 396 },
      { label: "Story", width: 1080, height: 1920 },
    ],
  },
  {
    label: "YouTube",
    presets: [
      { label: "Thumbnail", width: 1280, height: 720 },
      { label: "Banner", width: 2560, height: 1440 },
    ],
  },
  {
    label: "Web",
    presets: [
      { label: "OG Image", width: 1200, height: 630 },
      { label: "Favicon", width: 512, height: 512 },
      { label: "HD 1080p", width: 1920, height: 1080 },
      { label: "4K", width: 3840, height: 2160 },
    ],
  },
]

function buildPresetKey(group: string, label: string) {
  return `${group}::${label}`
}

// ---------------------------------------------------------------------------
// Canvas helpers
// ---------------------------------------------------------------------------

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

/** Decode a data URL without fetch (CSP blocks fetch of data: in some browsers). */
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ""] = dataUrl.split(",")
  const mime = header?.match(/:(.*?);/)?.[1] ?? "image/png"
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/** A blob the library accepts: kept as is when it can be, otherwise redrawn as PNG. */
async function libraryBlob(dataUrl: string): Promise<{ blob: Blob; width: number; height: number }> {
  const image = await createImage(dataUrl)
  const raw = dataUrlToBlob(dataUrl)
  if (LIBRARY_MIME.has(raw.type)) return { blob: raw, width: image.naturalWidth, height: image.naturalHeight }
  const canvas = document.createElement("canvas")
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext("2d")!.drawImage(image, 0, 0)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"))
  return { blob, width: image.naturalWidth, height: image.naturalHeight }
}

function readAsDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function cropToDataURL(
  imageSrc: string,
  pixelCrop: Area,
  outputWidth: number,
  outputHeight: number
): Promise<string> {
  const image = await createImage(imageSrc)
  const canvas = document.createElement("canvas")
  canvas.width = outputWidth
  canvas.height = outputHeight
  const ctx = canvas.getContext("2d")!
  drawDownscaled(ctx, image, pixelCrop, { x: 0, y: 0, width: outputWidth, height: outputHeight })
  return canvas.toDataURL("image/png")
}

/** Draws the whole picture at the output size, stepping down so a large photo stays clean. */
function drawWholeImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  outputWidth: number,
  outputHeight: number
) {
  // A picture with no size of its own, such as some SVGs, has nothing to step down from.
  if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
    ctx.drawImage(image, 0, 0, outputWidth, outputHeight)
    return
  }
  drawDownscaled(
    ctx,
    image,
    { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight },
    { x: 0, y: 0, width: outputWidth, height: outputHeight }
  )
}

async function resizeImage(
  imageSrc: string,
  outputWidth: number,
  outputHeight: number,
  format: string
): Promise<Blob> {
  const image = await createImage(imageSrc)
  const canvas = document.createElement("canvas")
  canvas.width = outputWidth
  canvas.height = outputHeight
  const ctx = canvas.getContext("2d")!
  drawWholeImage(ctx, image, outputWidth, outputHeight)
  const mimeType = format === "JPEG" || format === "JPG" ? "image/jpeg"
    : format === "PNG" ? "image/png"
    : format === "GIF" ? "image/gif"
    : format === "BMP" ? "image/bmp"
    : "image/png"
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      mimeType,
      0.92
    )
  })
}

async function convertToWebP(
  imageSrc: string,
  outputWidth: number,
  outputHeight: number,
  quality: number
): Promise<Blob> {
  const image = await createImage(imageSrc)
  const canvas = document.createElement("canvas")
  canvas.width = outputWidth
  canvas.height = outputHeight
  const ctx = canvas.getContext("2d")!
  drawWholeImage(ctx, image, outputWidth, outputHeight)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/webp",
      quality / 100
    )
  })
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getFileExtension(name: string) {
  const dot = name.lastIndexOf(".")
  return dot >= 0 ? name.substring(dot + 1).toUpperCase() : "UNKNOWN"
}

function stripExtension(name: string) {
  const dot = name.lastIndexOf(".")
  return dot >= 0 ? name.substring(0, dot) : name
}

let nextId = 0

const STORAGE_KEY = "image-converter-session"

const sessionStore = localforage.createInstance({ name: "image-toolkit", storeName: "session" })

type SessionIndex = { v: 2; ids: number[]; selectedId: number | null; quality: number }
type SessionMeta = Omit<ImageItem, "originalSrc" | "src" | "preBgSrc" | "preEnhanceSrc">

/**
 * The working session lives in IndexedDB, one record per photo:
 *   <key>        index (photo ids in order, selection, quality)
 *   <key>:m:<id> the photo's settings
 *   <key>:o:<id> the original pixels, written once
 *   <key>:s:<id> the edited pixels, or null while unedited
 * Only what changed is written. Rewriting every photo's pixels after each
 * click froze the editor for about a second per action with camera-sized
 * photos, and could fail outright with many of them.
 */
const sessionWritten = new Map<string, Map<number, { item: ImageItem; src: string }>>()

async function loadSessionAsync(key: string = STORAGE_KEY): Promise<{ images: ImageItem[]; selectedId: number | null; quality: number } | null> {
  try {
    const data = await sessionStore.getItem<SessionIndex | { images: ImageItem[]; selectedId: number | null; quality: number }>(key)
    if (!data) return null
    let images: ImageItem[]
    let fromIndex = false
    if ("v" in data && data.v === 2) {
      fromIndex = true
      const list = await Promise.all(data.ids.map(async (id) => {
        const [meta, original, edited] = await Promise.all([
          sessionStore.getItem<SessionMeta>(`${key}:m:${id}`),
          sessionStore.getItem<string>(`${key}:o:${id}`),
          sessionStore.getItem<string | null>(`${key}:s:${id}`),
        ])
        if (!meta || !original) return null
        return { ...meta, originalSrc: original, src: edited ?? original, preBgSrc: null, preEnhanceSrc: null } as ImageItem
      }))
      images = list.filter((x): x is ImageItem => x !== null)
    } else if ("images" in data && Array.isArray(data.images)) {
      images = data.images
    } else return null
    if (images.length === 0) return null
    // Restore nextId to avoid collisions
    const maxId = Math.max(...images.map((img: ImageItem) => img.id))
    nextId = maxId + 1
    // Backfill new fields for sessions saved before these existed
    images = images.map((img: ImageItem) => ({
      bgRemoved: false,
      preBgSrc: null,
      enhanced: false,
      preEnhanceSrc: null,
      altText: "",
      ...img,
      fixedSize: img.fixedSize ?? false,
      frame: normalizeFrame(img.frame),
    }))
    // Already on disk in this shape: nothing to write until something changes.
    if (fromIndex) sessionWritten.set(key, new Map(images.map((img) => [img.id, { item: img, src: img.src }])))
    return { images, selectedId: data.selectedId, quality: data.quality }
  } catch {
    return null
  }
}

let _saveTimer: ReturnType<typeof setTimeout> | null = null
let _saveChain: Promise<void> = Promise.resolve()

async function writeSession(images: ImageItem[], selectedId: number | null, quality: number, key: string) {
  const before = sessionWritten.get(key) ?? new Map<number, { item: ImageItem; src: string }>()
  const after = new Map<number, { item: ImageItem; src: string }>()
  for (const img of images) {
    const was = before.get(img.id)
    const { originalSrc, src, preBgSrc: _b, preEnhanceSrc: _e, ...meta } = img
    if (!was) await sessionStore.setItem(`${key}:o:${img.id}`, originalSrc)
    if (!was || was.src !== src) await sessionStore.setItem(`${key}:s:${img.id}`, src === originalSrc ? null : src)
    if (!was || was.item !== img) await sessionStore.setItem(`${key}:m:${img.id}`, meta)
    after.set(img.id, { item: img, src })
  }
  const index: SessionIndex = { v: 2, ids: images.map((i) => i.id), selectedId, quality }
  await sessionStore.setItem(key, index)
  for (const id of before.keys()) {
    if (after.has(id)) continue
    await Promise.all(["m", "o", "s"].map((k) => sessionStore.removeItem(`${key}:${k}:${id}`)))
  }
  sessionWritten.set(key, after)
}

function saveSession(images: ImageItem[], selectedId: number | null, quality: number, key: string = STORAGE_KEY) {
  if (_saveTimer) clearTimeout(_saveTimer)
  _saveTimer = setTimeout(() => {
    // One write at a time, in order, so a slow write never lands after a newer one.
    _saveChain = _saveChain.then(() => writeSession(images, selectedId, quality, key)).catch((err) => {
      console.error("Could not keep the working session:", err)
      // Rewrite everything next time rather than trust a half-written state.
      sessionWritten.delete(key)
    })
  }, 400)
}

// Migrate any old localStorage session into IndexedDB (one-time)
try {
  const legacy = localStorage.getItem(STORAGE_KEY)
  if (legacy) {
    const data = JSON.parse(legacy)
    sessionStore.setItem(STORAGE_KEY, data).catch(() => {})
    localStorage.removeItem(STORAGE_KEY)
  }
} catch { /* ignore */ }

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ImageItem {
  id: number
  fileName: string
  originalFormat: string
  originalSize: number
  /** The source data URL (original upload) */
  originalSrc: string
  /** Current working src (may be cropped) */
  src: string
  naturalWidth: number
  naturalHeight: number
  outputWidth: number
  outputHeight: number
  cropApplied: boolean
  converted: boolean
  convertedSize?: number
  bgRemoved: boolean
  /** Snapshot of src before BG removal, for undo */
  preBgSrc: string | null
  enhanced: boolean
  /** Snapshot of src before enhancement, for undo */
  preEnhanceSrc: string | null
  /** Label describing what enhancement was applied */
  enhanceLabel?: string
  altText: string
  altTextGenerating?: boolean
  /** White border and drop shadow. A setting, never part of `src`. */
  frame: FrameSettings
  /** Sized by a preset, so the border and shadow default to keeping that size. */
  fixedSize: boolean
  /** Snapshot of `fixedSize` before enhancement, for undo */
  preEnhanceFixedSize?: boolean
  /** The original photo's id once saved to a client library; re-saves update it. */
  libraryId?: string | null
  /** Client preset (website block) the current crop was made for. */
  blockLabel?: string | null
  /** Where the current crop sits on the original photo (original pixels), when that is known. */
  cropRect?: { x: number; y: number; width: number; height: number } | null
  /** Library mode: the original's trip to the library. Photos are saved as soon as they are added. */
  libraryState?: "saving" | "saved" | "failed" | null
  /** Library mode: editSig() when this photo last matched what is in the library. */
  savedSig?: string | null
}

/** What a library save captures for one photo. A difference from savedSig means unsaved changes. */
function editSig(img: ImageItem): string {
  return [
    img.src.length, img.src.slice(-48), img.outputWidth, img.outputHeight, img.fixedSize, img.cropApplied,
    img.fileName, img.blockLabel ?? "", img.altText ?? "", JSON.stringify(normalizeFrame(img.frame)),
  ].join("|")
}

// Originals on their way to the library. Module level, so an upload started
// before the user switched to My Photos still finishes and is not repeated.
const originalUploads = new Map<string, Promise<string>>()
const originalDone = new Map<string, string>()
const uploadQueue: Array<() => Promise<void>> = []
let uploadsActive = 0
function pumpUploads() {
  while (uploadsActive < 3 && uploadQueue.length) {
    const job = uploadQueue.shift()!
    uploadsActive++
    void job().finally(() => { uploadsActive--; pumpUploads() })
  }
}
function queueOriginal(key: string, lib: LibraryClient, fileName: string, source: Blob | string, width: number | null, height: number | null): Promise<string> {
  const running = originalUploads.get(key)
  if (running) return running
  const p = new Promise<string>((resolve, reject) => {
    uploadQueue.push(async () => {
      try {
        let blob: Blob
        let w = width, h = height
        if (typeof source !== "string" && LIBRARY_MIME.has((source.type || "").toLowerCase()) && source.size <= LIBRARY_MAX_BYTES) blob = source
        else {
          const r = await libraryBlob(typeof source === "string" ? source : await readAsDataURL(source))
          blob = r.blob; w = r.width; h = r.height
        }
        const id = await lib.saveFile(blob, fileName, { role: "original", width: w, height: h })
        originalDone.set(key, id)
        resolve(id)
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Save failed"))
      } finally {
        originalUploads.delete(key)
      }
    })
    pumpUploads()
  })
  originalUploads.set(key, p)
  return p
}

type Mode = "convert" | "crop" | "erase"

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------


/** Enhance options clients don't get: low-light hung on production (2026-11-17). */
const PORTAL_HIDDEN_ENHANCE = new Set(["low-light"])

export function ImageConverter() {
  const [images, setImages] = useState<ImageItem[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>("convert")
  const [quality, setQuality] = useState(80)
  const [outputFormat, setOutputFormat] = useState<"webp" | "png" | "jpeg">("webp")
  const [presetKey, setPresetKey] = useState("")
  const [sessionLoaded, setSessionLoaded] = useState(false)

  // Crop state (for the currently selected image)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [aspect, setAspect] = useState<number | undefined>(undefined)
  const [applyingCrop, setApplyingCrop] = useState(false)

  // UI state
  const [converting, setConverting] = useState(false)
  const [convertProgress, setConvertProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const [dragItemId, setDragItemId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState("")

  // Webpage screenshot capture (sitemap-driven modal)
  const [captureModalOpen, setCaptureModalOpen] = useState(false)
  // Portal mode: server calls go to /api/portal, internal-only UI is hidden,
  // and "Save to My Photos" persists to the client library.
  const toolkit = useToolkitApi()
  const isPortal = toolkit.mode === "portal"
  // Limits Stamats set for this client (AI Enhance, output formats). Staff never get them.
  const clientTools = isPortal ? toolkit.clientPresets?.tools ?? null : null
  const enhanceAllowed = clientTools?.enhance !== false
  const altTextAllowed = clientTools?.altText !== false
  const allowedFormatsKey = clientTools?.formats?.join(",") ?? ""
  const formatChoices = useMemo(
    () => (["png", "webp", "jpeg"] as const).filter((f) => !allowedFormatsKey || allowedFormatsKey.split(",").includes(f)),
    [allowedFormatsKey],
  )
  useEffect(() => {
    if (!formatChoices.includes(outputFormat)) setOutputFormat(formatChoices[0] ?? "webp")
  }, [formatChoices, outputFormat])
  // Unsaved work lives in this browser. A Stamats client workspace keeps its
  // own, so one client's images never show up (or get saved) in another's.
  const sessionKey = toolkit.sessionKey ? `${STORAGE_KEY}:${toolkit.sessionKey}` : STORAGE_KEY
  // A client library to save into (client portal, or Stamats in a client workspace).
  const library = toolkit.library
  const libraryName = toolkit.libraryName ?? "My Photos"
  const naming = toolkit.clientPresets?.naming ?? null
  // A client with its own sizes sees only those; everyone else keeps the generic list.
  const presetGroups = useMemo<PresetGroup[]>(() => {
    const own = toolkit.clientPresets?.presets ?? []
    if (!own.length) return PRESET_GROUPS
    return [{ label: "Your sizes", presets: own.map((p) => ({ label: p.label, width: p.width, height: p.height })) }]
  }, [toolkit.clientPresets])
  const [savingToLibrary, setSavingToLibrary] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const addInputRef = useRef<HTMLInputElement>(null)

  const selected = images.find((img) => img.id === selectedId) ?? null

  // Restore session from IndexedDB on mount
  useEffect(() => {
    loadSessionAsync(sessionKey).then((data) => {
      if (data) {
        // Originals still on their way when the page was left: pick up where they were.
        const lib = libraryRef.current
        const images = data.images.map((img) => {
          if (!lib || img.libraryId || img.libraryState !== "saving") return img
          const k = `${sessionKey}#${img.id}`
          const done = originalDone.get(k)
          if (done) return { ...img, libraryId: done, libraryState: "saved" as const }
          watchOriginal(img.id, img.fileName, queueOriginal(k, lib, img.fileName, img.originalSrc, null, null))
          return img
        })
        setImages(images)
        setSelectedId(data.selectedId)
        setQuality(data.quality)
      }
      setSessionLoaded(true)
    })
  }, [])

  // Auto-save session to IndexedDB (only after initial load to avoid clobbering)
  useEffect(() => {
    if (!sessionLoaded) return
    saveSession(images, selectedId, quality, sessionKey)
  }, [images, selectedId, quality, sessionLoaded])

  // ---- Helpers to update a single image ----
  const updateImage = useCallback(
    (id: number, patch: Partial<ImageItem>) => {
      setImages((prev) => prev.map((img) => (img.id === id ? { ...img, ...patch } : img)))
    },
    []
  )

  // ---- Border and shadow ----

  const [previewBackdrop, setPreviewBackdrop] = useState<PreviewBackdrop>("gray")
  const [previewActualSize, setPreviewActualSize] = useState(false)
  const [comparingFrame, setComparingFrame] = useState(false)
  const [edgeBright, setEdgeBright] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const leaveActualSize = useCallback(() => setPreviewActualSize(false), [])

  const clearExportMessages = () => {
    setExportError(null)
    setExportNotice(null)
  }

  const reportExportError = (err: unknown) => {
    const message = err instanceof Error ? err.message : ""
    setExportError(
      message === "toBlob failed"
        ? "This file is too large for this browser to create. Try smaller output dimensions."
        : message || "The export failed. Please try again."
    )
  }

  const updateFrame = (patch: Partial<FrameSettings>) => {
    if (!selected) return
    const frame = { ...selected.frame, ...patch }
    updateImage(selected.id, { frame, converted: false })
    saveLastFrame(frame)
  }

  const resetFrame = () => {
    if (!selected) return
    const { borderOn, shadowOn } = selected.frame
    const frame = { ...DEFAULT_FRAME, borderOn, shadowOn }
    updateImage(selected.id, { frame, converted: false })
    saveLastFrame(frame)
  }

  const applyFrameToAll = () => {
    if (!selected) return
    const { frame } = selected
    setImages((prev) => prev.map((img) => ({ ...img, frame: { ...frame }, converted: false })))
  }

  const frameLayoutOf = (img: ImageItem) => computeFrameLayout({
    sourceWidth: img.naturalWidth,
    sourceHeight: img.naturalHeight,
    outputWidth: img.outputWidth,
    outputHeight: img.outputHeight,
    settings: img.frame,
    fixedSize: img.fixedSize,
    format: outputFormat,
  })

  const selectedFrameLayout = selected && isFrameActive(selected.frame) ? frameLayoutOf(selected) : null
  // Crop and erase work on the clean picture, so the effect steps aside for them.
  const frameToolsAvailable = selected !== null && mode !== "erase" && !(mode === "crop" && !selected.cropApplied)
  const showFramedPreview = frameToolsAvailable && selectedFrameLayout !== null

  // An export error describes the settings that caused it, so it goes when they change.
  const selectedFrame = selected?.frame
  const selectedOutputWidth = selected?.outputWidth
  const selectedOutputHeight = selected?.outputHeight
  useEffect(() => {
    setExportError(null)
    setExportNotice(null)
  }, [selectedId, selectedFrame, selectedOutputWidth, selectedOutputHeight, outputFormat])

  const selectedSrc = selected?.src
  const selectedBorderOn = selected?.frame.borderOn ?? false
  const selectedIsCutout = selected?.bgRemoved ?? false

  useEffect(() => {
    if (!selectedSrc || !selectedBorderOn || selectedIsCutout) {
      setEdgeBright(false)
      return
    }
    let alive = true
    measureEdgeBright(selectedSrc)
      .then((bright) => { if (alive) setEdgeBright(bright) })
      .catch(() => { if (alive) setEdgeBright(false) })
    return () => { alive = false }
  }, [selectedSrc, selectedBorderOn, selectedIsCutout])

  // ---- File loading ----

  // ---- Library: every photo added is saved straight away ----
  const libraryRef = useRef(library)
  libraryRef.current = library
  const sessionKeyRef = useRef(sessionKey)
  sessionKeyRef.current = sessionKey
  const watchOriginal = useCallback((id: number, fileName: string, p: Promise<string>) => {
    p.then(
      (libraryId) => updateImage(id, { libraryId, libraryState: "saved" }),
      (err) => {
        console.error(`Saving ${fileName} failed:`, err)
        updateImage(id, { libraryState: "failed" })
        toast.error(`${fileName} was not saved to ${libraryNameRef.current}. Select it and press Retry.`)
      },
    )
  }, [updateImage])
  const libraryNameRef = useRef(libraryName)
  libraryNameRef.current = libraryName
  const saveOriginalNow = useCallback((id: number, fileName: string, source: Blob | string, width: number | null, height: number | null) => {
    const lib = libraryRef.current
    if (!lib) return
    watchOriginal(id, fileName, queueOriginal(`${sessionKeyRef.current}#${id}`, lib, fileName, source, width, height))
  }, [watchOriginal])
  const retryOriginal = (img: ImageItem) => {
    updateImage(img.id, { libraryState: "saving" })
    saveOriginalNow(img.id, img.fileName, img.originalSrc, null, null)
  }

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      // HEIC/HEIF often arrive with an empty file.type, so keep them by extension too.
      const looksHeic = (f: File) =>
        /\.(heic|heif)$/i.test(f.name) || f.type === "image/heic" || f.type === "image/heif"
      const fileArr = Array.from(files).filter(
        (f) => f.type.startsWith("image/") || looksHeic(f)
      )
      if (!fileArr.length) return

      let firstNewId: number | null = null

      // Browsers other than Safari can't decode HEIC via <img>, so transcode to
      // JPEG up front. Everything downstream only ever sees the decoded JPEG.
      const prepareFile = async (
        file: File
      ): Promise<{ blob: Blob; fileName: string; originalFormat: string }> => {
        let heic = false
        try {
          heic = looksHeic(file) || (await isHeic(file))
        } catch {
          heic = looksHeic(file)
        }
        if (!heic) {
          return { blob: file, fileName: file.name, originalFormat: getFileExtension(file.name) }
        }
        const converted = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 })
        const fileName = file.name.replace(/\.(heic|heif)$/i, "") + ".jpg"
        return { blob: converted, fileName, originalFormat: "heic" }
      }

      fileArr.forEach((file) => {
        const id = nextId++
        if (firstNewId === null) firstNewId = id

        prepareFile(file)
          .then(({ blob, fileName, originalFormat }) => {
            const reader = new FileReader()
            reader.onload = () => {
              const src = reader.result as string
              const img = new Image()
              img.onload = () => {
                const item: ImageItem = {
                  id,
                  fileName,
                  originalFormat,
                  originalSize: file.size,
                  originalSrc: src,
                  src,
                  naturalWidth: img.naturalWidth,
                  naturalHeight: img.naturalHeight,
                  outputWidth: img.naturalWidth,
                  outputHeight: img.naturalHeight,
                  cropApplied: false,
                  converted: false,
                  bgRemoved: false,
                  preBgSrc: null,
                  enhanced: false,
                  preEnhanceSrc: null,
                  altText: "",
                  frame: loadLastFrame(),
                  fixedSize: false,
                }
                if (libraryRef.current) {
                  item.libraryState = "saving"
                  item.savedSig = editSig(item)
                }
                setImages((prev) => [...prev, item])
                if (libraryRef.current) saveOriginalNow(id, fileName, blob, img.naturalWidth, img.naturalHeight)
                // Auto-select the first new image
                if (id === firstNewId) {
                  setSelectedId(id)
                  setMode("convert")
                  resetCropState()
                }
              }
              img.src = src
            }
            reader.readAsDataURL(blob)
          })
          .catch((err) => {
            console.error(`Failed to import ${file.name}:`, err)
            toast.error(`Could not import "${file.name}". HEIC conversion failed, try exporting it as JPEG first.`)
          })
      })
    },
    [saveOriginalNow]
  )

  const resetCropState = () => {
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setAspect(undefined)
    setPresetKey("")
  }

  /** A photo reopened from the library: original kept underneath, last edits restored on top. */
  const libraryItemFrom = useCallback(async (h: ToolkitHandoff): Promise<ImageItem> => {
    const lib = h.library!
    const originalSrc = await readAsDataURL(h.file)
    const workingSrc = lib.working ? await readAsDataURL(lib.working) : null
    const src = workingSrc ?? originalSrc
    const shown = await createImage(src)
    const e = lib.edits ?? null
    const item: ImageItem = {
      id: nextId++,
      fileName: e?.fileName ?? h.file.name,
      originalFormat: getFileExtension(h.file.name),
      originalSize: h.file.size,
      originalSrc,
      src,
      naturalWidth: shown.naturalWidth,
      naturalHeight: shown.naturalHeight,
      outputWidth: e?.outputWidth ?? shown.naturalWidth,
      outputHeight: e?.outputHeight ?? shown.naturalHeight,
      cropApplied: !!(e?.cropApplied && workingSrc),
      converted: false,
      bgRemoved: false,
      preBgSrc: null,
      enhanced: false,
      preEnhanceSrc: null,
      altText: e?.altText ?? "",
      frame: e ? normalizeFrame(e.frame as FrameSettings) : loadLastFrame(),
      fixedSize: e?.fixedSize ?? false,
      libraryId: lib.photoId,
      blockLabel: e?.blockLabel ?? null,
      libraryState: "saved",
    }
    item.savedSig = editSig(item)
    return item
  }, [])

  // Files handed in by the portal shell ("Open in toolkit"). Drain the queue
  // only after the saved session has restored, or its async setImages would
  // replace them; keep listening in case more arrive while mounted.
  useEffect(() => {
    if (!sessionLoaded) return
    const drain = () => {
      const handed = takeToolkitFiles()
      const plain = handed.filter((h) => !h.library).map((h) => h.file)
      if (plain.length) addFiles(plain)
      const saved = handed.filter((h) => h.library)
      if (!saved.length) return
      void Promise.all(saved.map((h) => libraryItemFrom(h).catch((err) => {
        console.error(`Could not reopen ${h.file.name}:`, err)
        return null
      }))).then((list) => {
        const ok = list.filter((i): i is ImageItem => i !== null)
        if (ok.length < saved.length) toast.error("Some photos could not be opened. Try again from the library.")
        if (!ok.length) return
        // Reopening a photo that is already open replaces it rather than duplicating it.
        const reopened = new Set(ok.map((i) => i.libraryId))
        setImages((prev) => [...prev.filter((p) => !p.libraryId || !reopened.has(p.libraryId)), ...ok])
        setSelectedId(ok[0]!.id)
        setMode("convert")
        resetCropState()
        const first = saved[0]!.library?.edits
        if (first) {
          setOutputFormat(first.format)
          setQuality(first.quality)
        }
      })
    }
    drain()
    window.addEventListener(TOOLKIT_QUEUE_EVENT, drain)
    return () => window.removeEventListener(TOOLKIT_QUEUE_EVENT, drain)
  }, [sessionLoaded, addFiles, libraryItemFrom])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      addFiles(e.dataTransfer.files)
    },
    [addFiles]
  )

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) addFiles(e.target.files)
      e.target.value = ""
    },
    [addFiles]
  )

  // ---- Select image ----

  const selectImage = (id: number) => {
    setSelectedId(id)
    setMode("convert")
    setPreviewActualSize(false)
    resetCropState()
  }

  // ---- Remove image ----

  const removeImage = (id: number) => {
    setImages((prev) => prev.filter((img) => img.id !== id))
    if (selectedId === id) {
      setSelectedId((prev) => {
        const remaining = images.filter((img) => img.id !== id)
        return remaining.length > 0 ? remaining[0].id : null
      })
      resetCropState()
      setMode("convert")
    }
  }

  /** The preset (and so the website block) a preset key points at, if any. */
  const presetFor = (key: string) => {
    for (const group of presetGroups) {
      for (const p of group.presets) if (buildPresetKey(group.label, p.label) === key) return p
    }
    return null
  }

  // ---- Crop callbacks ----

  const onCropComplete = useCallback((_: Area, pixels: Area) => {
    setCroppedAreaPixels(pixels)
  }, [])

  const handleApplyCrop = async () => {
    if (!selected || !croppedAreaPixels) return
    setApplyingCrop(true)
    try {
      const preview = await cropToDataURL(
        selected.src,
        croppedAreaPixels,
        selected.outputWidth,
        selected.outputHeight
      )
      updateImage(selected.id, {
        src: preview,
        cropApplied: true,
        naturalWidth: selected.outputWidth,
        naturalHeight: selected.outputHeight,
        blockLabel: presetKey ? presetFor(presetKey)?.label ?? null : null,
        cropRect: selected.src === selected.originalSrc ? croppedAreaPixels : null,
      })
      setMode("convert")
      resetCropState()
    } catch (err) {
      console.error("Apply crop failed:", err)
    } finally {
      setApplyingCrop(false)
    }
  }

  const handleUndoCrop = () => {
    if (!selected) return
    const img = new Image()
    img.onload = () => {
      updateImage(selected.id, {
        src: selected.originalSrc,
        cropApplied: false,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        outputWidth: img.naturalWidth,
        outputHeight: img.naturalHeight,
        converted: false,
        fixedSize: false,
        blockLabel: null,
      })
      setMode("crop")
      resetCropState()
      // Re-apply preset aspect if one was set
      if (presetKey) {
        for (const group of presetGroups) {
          for (const p of group.presets) {
            if (buildPresetKey(group.label, p.label) === presetKey) {
              updateImage(selected.id, {
                src: selected.originalSrc,
                cropApplied: false,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                outputWidth: p.width,
                outputHeight: p.height,
                converted: false,
                fixedSize: true,
              })
              setAspect(p.width / p.height)
              return
            }
          }
        }
      }
    }
    img.src = selected.originalSrc
  }

  // ---- Preset selection ----

  const handlePresetChange = (key: string) => {
    if (!selected) return
    setPresetKey(key)
    if (!key) {
      setAspect(undefined)
      updateImage(selected.id, {
        outputWidth: selected.naturalWidth,
        outputHeight: selected.naturalHeight,
        fixedSize: false,
      })
      return
    }
    for (const group of presetGroups) {
      for (const p of group.presets) {
        if (buildPresetKey(group.label, p.label) === key) {
          updateImage(selected.id, {
            outputWidth: p.width,
            outputHeight: p.height,
            fixedSize: true,
          })
          setAspect(p.width / p.height)
          setMode("crop")
          // Undo crop if applied so we can re-crop from original
          if (selected.cropApplied) {
            updateImage(selected.id, {
              src: selected.originalSrc,
              cropApplied: false,
              outputWidth: p.width,
              outputHeight: p.height,
            })
            const img = new Image()
            img.onload = () => {
              updateImage(selected.id, {
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
              })
            }
            img.src = selected.originalSrc
          }
          setCrop({ x: 0, y: 0 })
          setZoom(1)
          return
        }
      }
    }
  }

  // ---- Manual dimension change ----

  const handleWidthChange = (val: string) => {
    if (!selected) return
    const w = parseInt(val) || 0
    setPresetKey("")
    if (selected.blockLabel) updateImage(selected.id, { blockLabel: null })
    if (mode === "convert") {
      const h = w > 0 && selected.naturalWidth > 0
        ? Math.round(w * (selected.naturalHeight / selected.naturalWidth))
        : selected.outputHeight
      updateImage(selected.id, { outputWidth: w, outputHeight: h })
    } else {
      updateImage(selected.id, { outputWidth: w })
      if (w > 0 && selected.outputHeight > 0) setAspect(w / selected.outputHeight)
    }
  }

  const handleHeightChange = (val: string) => {
    if (!selected) return
    const h = parseInt(val) || 0
    setPresetKey("")
    if (selected.blockLabel) updateImage(selected.id, { blockLabel: null })
    if (mode === "convert") {
      const w = h > 0 && selected.naturalHeight > 0
        ? Math.round(h * (selected.naturalWidth / selected.naturalHeight))
        : selected.outputWidth
      updateImage(selected.id, { outputHeight: h, outputWidth: w })
    } else {
      updateImage(selected.id, { outputHeight: h })
      if (selected.outputWidth > 0 && h > 0) setAspect(selected.outputWidth / h)
    }
  }

  // ---- Export helper (supports all formats) ----

  const exportImage = async (
    src: string,
    width: number,
    height: number,
    format: "webp" | "png" | "jpeg",
    q: number
  ): Promise<Blob> => {
    format = exportFormatFor(format, width, height)
    if (format === "webp") return convertToWebP(src, width, height, q)
    const mimeMap = { png: "PNG", jpeg: "JPEG" } as const
    return resizeImage(src, width, height, mimeMap[format])
  }

  /**
   * Every download and save goes through here. With no border or shadow it is
   * the original export, unchanged. A `size` is a promised file size, used by
   * multi-size export, so the effect fits inside it.
   */
  const exportItem = (
    img: ImageItem,
    format: "webp" | "png" | "jpeg",
    q: number,
    size?: { w: number; h: number }
  ): Promise<Blob> => {
    if (!isFrameActive(img.frame)) {
      return exportImage(img.src, size?.w ?? img.outputWidth, size?.h ?? img.outputHeight, format, q)
    }
    return renderFrameToBlob({
      src: img.src,
      outputWidth: size?.w ?? img.outputWidth,
      outputHeight: size?.h ?? img.outputHeight,
      settings: img.frame,
      fixedSize: img.fixedSize,
      forceExact: size !== undefined,
      format,
      quality: q,
    })
  }

  /** Named for what was really saved, so a WebP that had to be PNG ends in .png. */
  const exportName = (img: ImageItem, blob: Blob) =>
    `${stripExtension(img.fileName)}.${extensionForBlobType(blob.type, outputFormat)}`

  /** True when the browser made something other than the WebP that was asked for. */
  const fellBackFromWebP = (blob: Blob) => outputFormat === "webp" && blob.type !== "" && blob.type !== "image/webp"

  /** No names for a single download; a batch names the files that changed. */
  const webpLimitNote = (names: string[] = []) => {
    const limit = `${WEBP_MAX_SIDE.toLocaleString()} pixels, the most WebP can hold`
    if (names.length === 0) return `Saved as PNG instead of WebP: it is taller or wider than ${limit}.`
    return `Saved as PNG instead of WebP, because they are taller or wider than ${limit}: ${names.join(", ")}`
  }

  // ---- Download single ----

  const handleDownloadSingle = async () => {
    if (!selected) return
    setConverting(true)
    clearExportMessages()
    try {
      const blob = await exportItem(selected, outputFormat, quality)
      saveAs(blob, exportName(selected, blob))
      if (fellBackFromWebP(blob)) setExportNotice(webpLimitNote())
      updateImage(selected.id, { converted: true, convertedSize: blob.size })
    } catch (err) {
      console.error("Conversion failed:", err)
      reportExportError(err)
    } finally {
      setConverting(false)
    }
  }

  // ---- Save to the client library (portal, or Stamats in a client workspace) ----

  /**
   * Non-destructive save. The untouched original is stored once and never
   * rewritten. Each save then stores the finished file plus the settings that
   * made it, and the edited pixels when they differ from the original, so the
   * photo reopens exactly as it was and can always go back to the original.
   */
  const saveItemToLibrary = async (img: ImageItem): Promise<{ libraryId: string; size: number }> => {
    if (!library) throw new Error("Saving isn't available here")
    let libraryId = img.libraryId ?? null
    if (!libraryId) {
      const k = `${sessionKey}#${img.id}`
      libraryId = originalDone.get(k) ?? (await originalUploads.get(k)?.catch(() => null)) ?? null
    }
    if (!libraryId) {
      const orig = await libraryBlob(img.originalSrc)
      libraryId = await library.saveFile(orig.blob, img.fileName, { role: "original", width: orig.width, height: orig.height })
      // Remember it straight away, so a failure below never stores the original twice.
      updateImage(img.id, { libraryId, libraryState: "saved" })
    }
    const hasWorking = img.src !== img.originalSrc
    if (hasWorking) {
      const work = await libraryBlob(img.src)
      await library.saveFile(work.blob, `${stripExtension(img.fileName)}-working.${work.blob.type === "image/jpeg" ? "jpg" : work.blob.type.split("/")[1]}`, {
        role: "working", sourceId: libraryId, width: work.width, height: work.height,
      })
    }
    const blob = await exportItem(img, outputFormat, quality)
    const name = exportName(img, blob)
    const edits: SavedEdits = {
      v: 1,
      fileName: img.fileName,
      outputWidth: img.outputWidth,
      outputHeight: img.outputHeight,
      format: outputFormat,
      quality,
      fixedSize: img.fixedSize,
      cropApplied: img.cropApplied,
      hasWorking,
      altText: img.altText,
      blockLabel: img.blockLabel ?? null,
      frame: img.frame,
    }
    const layout = isFrameActive(img.frame) ? frameLayoutOf(img) : null
    await library.saveFile(new File([blob], name, { type: blob.type || `image/${outputFormat}` }), name, {
      role: "export", sourceId: libraryId, edits, blockLabel: img.blockLabel ?? null,
      width: layout?.fileWidth ?? img.outputWidth, height: layout?.fileHeight ?? img.outputHeight,
      clearWorking: !hasWorking,
    })
    updateImage(img.id, { converted: true, convertedSize: blob.size, libraryState: "saved", savedSig: editSig(img) })
    return { libraryId, size: blob.size }
  }

  const handleSaveToLibrary = async () => {
    if (!selected || !library) return
    setSavingToLibrary(true)
    try {
      await saveItemToLibrary(selected)
      toast.success(`Saved ${stripExtension(selected.fileName)} to ${libraryName}`)
    } catch (err) {
      console.error("Save to library failed:", err)
      toast.error(err instanceof Error && err.message !== "Save failed" ? err.message : `Could not save to ${libraryName}. Try again.`)
    } finally {
      setSavingToLibrary(false)
    }
  }

  type WorkState = "saving" | "failed" | "unsaved" | "saved"
  const workStateOf = (img: ImageItem): WorkState | null => {
    if (!library) return null
    if (img.libraryState === "saving") return "saving"
    if (img.libraryState === "failed" && !img.libraryId) return "failed"
    if (!img.libraryId || img.savedSig !== editSig(img)) return "unsaved"
    return "saved"
  }
  const needsSave = (img: ImageItem) => { const w = workStateOf(img); return w === "unsaved" || w === "failed" }
  const work = useMemo(() => {
    const c = { saving: 0, failed: 0, unsaved: 0, saved: 0, inLibrary: 0 }
    if (library) for (const img of images) { const w = workStateOf(img); if (w) c[w]++; if (img.libraryId) c.inLibrary++ }
    return c
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, library])
  // Tell the portal shell, so Sign out can warn, and the browser, so closing the tab can.
  useEffect(() => {
    setToolkitWork({ uploads: work.saving, edits: work.unsaved + work.failed })
    return () => setToolkitWork({ uploads: 0, edits: 0 })
  }, [work])
  useEffect(() => {
    if (!library || work.saving + work.unsaved + work.failed === 0) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [library, work])

  const handleSaveAllToLibrary = async () => {
    const todo = images.filter(needsSave)
    if (!library || todo.length === 0) return
    setSavingToLibrary(true)
    setConvertProgress(0)
    const failed: string[] = []
    try {
      for (let i = 0; i < todo.length; i++) {
        const img = todo[i]!
        try {
          await saveItemToLibrary(img)
        } catch (err) {
          console.error(`Save of ${img.fileName} failed:`, err)
          failed.push(img.fileName)
        }
        setConvertProgress(i + 1)
      }
      if (failed.length) toast.error(`These could not be saved: ${failed.join(", ")}`)
      else toast.success(`Saved ${todo.length} to ${libraryName}`)
    } finally {
      setSavingToLibrary(false)
      setConvertProgress(0)
    }
  }

  /** Throw away every edit on the selected photo and start again from the original. */
  const handleRevertToOriginal = async () => {
    if (!selected) return
    if (!(await confirmDialog({ title: "Start over from the original?", body: "Your crop, eraser, background and enhance changes on this photo will be cleared.", confirmLabel: "Start over" }))) return
    const orig = new Image()
    orig.onload = () => {
      updateImage(selected.id, {
        src: selected.originalSrc,
        cropApplied: false,
        bgRemoved: false,
        preBgSrc: null,
        enhanced: false,
        preEnhanceSrc: null,
        enhanceLabel: undefined,
        naturalWidth: orig.naturalWidth,
        naturalHeight: orig.naturalHeight,
        outputWidth: orig.naturalWidth,
        outputHeight: orig.naturalHeight,
        fixedSize: false,
        blockLabel: null,
        converted: false,
      })
      setMode("convert")
      resetCropState()
    }
    orig.src = selected.originalSrc
  }

  // ---- Assistant: the AI plans, the editor does the work ----
  // Stamats staff editor only. Never the client portal: photos go to an AI service for planning.
  const assistantAllowed = !isPortal
  const [assistantOpen, setAssistantOpen] = useState(false)
  const agentPhotosRef = useRef<ImageItem[]>([])
  const agentUndoRef = useRef<{ before: ImageItem[]; added: number[]; outputFormat: typeof outputFormat; quality: number } | null>(null)
  const [agentCanUndo, setAgentCanUndo] = useState(false)
  const agentDownloadRef = useRef<() => void>(() => {})

  const agentPlan = async (goal: string): Promise<AgentPlan> => {
    const batch = images.slice(0, AGENT_MAX_PHOTOS)
    agentPhotosRef.current = batch
    // One entry per name: the same label in two groups would only make the AI ask which.
    const sizes = presetGroups.flatMap((g) => g.presets.map((s) => ({ label: s.label, width: s.width, height: s.height })))
      .filter((s, i, all) => all.findIndex((o) => o.label === s.label) === i)
    const photos = await Promise.all(batch.map(async (img) => ({ name: img.fileName, ...(await agentThumb(img.src)) })))
    const headers = await toolkit.headers({ "Content-Type": "application/json" })
    const res = await fetch(`${toolkit.aiBase}/toolkit-plan`, {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({ goal, photos, sizes, formats: formatChoices, open: Math.max(0, batch.findIndex((img) => img.id === selectedId)) }),
    })
    if (!res.ok) throw new Error(res.status === 403 ? "The assistant is not turned on for this account." : "The assistant could not make a plan. Try again.")
    const data = await res.json()
    const plan = sanitizePlan(data.plan, batch.length, sizes, formatChoices)
    // Work out each cut from the real photo, so the plan can show it and say when a photo is too small.
    for (const step of plan.photos) {
      const img = batch[step.index]!
      const seen = photos[step.index]!
      if (!step.size) continue
      let base = { src: img.src, width: seen.width, height: seen.height, fromOriginal: !img.cropApplied && img.src === img.originalSrc }
      // A photo cropped earlier is cut again from its original, so a second request never crops a crop.
      const through = img.cropApplied && !img.bgRemoved && !img.enhanced ? img.cropRect : null
      if (through) {
        const el = await createImage(img.originalSrc)
        if (through.x + through.width <= el.naturalWidth + 1 && through.y + through.height <= el.naturalHeight + 1) {
          base = { src: img.originalSrc, width: el.naturalWidth, height: el.naturalHeight, fromOriginal: true }
          step.subject = mapBox(step.subject, through, base.width, base.height)
          step.erase = step.erase.map((e) => ({ ...mapBox(e, through, base.width, base.height), label: e.label }))
        }
      }
      step.base = base
      step.rect = cropRectFor(base.width, base.height, step.size.width, step.size.height, step.subject)
      step.fit = fitSize(step.rect, step.size.width, step.size.height)
      // The plan row already says this in plain words.
      if (step.fit) step.note = ""
    }
    return plan
  }

  const agentRun = async (plan: AgentPlan, stretch: boolean, onStep: (done: number, total: number, label: string) => void) => {
    const touched = new Map<number, ImageItem>()
    const added: number[] = []
    const copiesOf = new Map<number, number>()
    const usedNames = new Set<string>()
    const failed: string[] = []
    let madeCutout = false
    const total = plan.photos.length
    for (let n = 0; n < total; n++) {
      const step = plan.photos[n]!
      const img = agentPhotosRef.current[step.index]
      if (!img) continue
      try {
        const patch: Partial<ImageItem> = {}
        let src = step.base?.src ?? img.src
        if (step.erase.length) {
          onStep(n, total, `Erasing ${step.erase.map((e) => e.label).join(" and ")} from ${img.fileName}...`)
          const el = await createImage(src)
          const canvas = document.createElement("canvas")
          canvas.width = el.naturalWidth; canvas.height = el.naturalHeight
          canvas.getContext("2d")!.drawImage(el, 0, 0)
          const mask = document.createElement("canvas")
          mask.width = canvas.width; mask.height = canvas.height
          const m = mask.getContext("2d")!
          m.fillStyle = "#000"; m.fillRect(0, 0, mask.width, mask.height)
          m.fillStyle = "#fff"
          for (const e of step.erase) {
            // The AI's box is rough: cover a little more than it drew.
            const w = e.w * mask.width, h = e.h * mask.height
            const pad = Math.max(w, h) * 0.08
            m.beginPath()
            m.roundRect(e.x * mask.width - pad, e.y * mask.height - pad, w + pad * 2, h + pad * 2, Math.min(w, h) * 0.25)
            m.fill()
          }
          const filled = await inpaintCanvas(canvas, mask)
          if (!filled) throw new Error("Nothing was erased")
          src = filled.toDataURL("image/png")
          // The erase lives in this version only, so it can no longer be re-cut from the original.
          Object.assign(patch, { src, converted: false, cropRect: null })
        }
        let outW = img.outputWidth, outH = img.outputHeight
        if (step.size && step.rect) {
          onStep(n, total, `Cropping ${img.fileName}...`)
          const out = !stretch && step.fit ? step.fit : step.size
          outW = out.width; outH = out.height
          src = await cropToDataURL(src, step.rect, outW, outH)
          Object.assign(patch, {
            src, cropApplied: true, fixedSize: true, converted: false,
            naturalWidth: outW, naturalHeight: outH, outputWidth: outW, outputHeight: outH,
            blockLabel: out === step.size ? step.size.preset : null,
            cropRect: step.base?.fromOriginal && !step.erase.length ? step.rect : null,
          })
        }
        if (step.removeBackground) {
          onStep(n, total, `Removing the background of ${img.fileName}...`)
          // Data URL to blob without fetch: the production CSP blocks fetching data URLs.
          const [head, b64] = src.split(",")
          const bin = atob(b64 ?? "")
          const bytes = new Uint8Array(bin.length)
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
          const cutout = await removeBackground(new Blob([bytes], { type: head?.match(/:(.*?);/)?.[1] ?? "image/png" }))
          const cutSrc = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = reject
            reader.readAsDataURL(cutout)
          })
          Object.assign(patch, { preBgSrc: src, src: cutSrc, bgRemoved: true, converted: false })
          madeCutout = true
        }
        if (step.border !== "keep" || step.shadow !== "keep") {
          const frame = { ...img.frame }
          if (step.border === "none") frame.borderOn = false
          else if (step.border !== "keep") Object.assign(frame, { borderOn: true, borderUnit: "percent", borderSize: { thin: 2, medium: 4, thick: 8 }[step.border] })
          if (step.shadow !== "keep") frame.shadowOn = step.shadow === "on"
          Object.assign(patch, { frame, converted: false })
        }
        const ext = img.fileName.match(/\.[^.]+$/)?.[0] ?? ""
        let stem = step.fileName || img.fileName.slice(0, img.fileName.length - ext.length)
        // Two versions of one photo need two names.
        if (step.copy && (usedNames.has(stem) || !step.fileName)) stem = `${stem}-${outW}x${outH}`
        usedNames.add(stem)
        if (step.fileName || step.copy) patch.fileName = `${stem}${ext}`
        if (step.altText) patch.altText = step.altText

        if (step.copy) {
          const copy: ImageItem = { ...img, ...patch, id: nextId++, libraryId: null, converted: false }
          const after = copiesOf.get(img.id) ?? img.id
          copiesOf.set(img.id, copy.id)
          added.push(copy.id)
          setImages((prev) => {
            const at = prev.findIndex((p) => p.id === after)
            return at < 0 ? [...prev, copy] : [...prev.slice(0, at + 1), copy, ...prev.slice(at + 1)]
          })
        } else {
          if (!touched.has(img.id)) touched.set(img.id, img)
          updateImage(img.id, patch)
        }
      } catch (err) {
        console.error("Assistant step failed:", err)
        failed.push(img.fileName)
      }
      onStep(n + 1, total, "")
    }
    agentUndoRef.current = { before: [...touched.values()], added, outputFormat, quality }
    setAgentCanUndo(true)
    let format = plan.format ?? outputFormat
    // A cutout needs transparency, which JPG cannot hold.
    if (madeCutout && format === "jpeg") format = formatChoices.find((f) => f !== "jpeg") ?? format
    if (format !== outputFormat) setOutputFormat(format)
    if (plan.quality) setQuality(plan.quality)
    if (plan.finish === "download") {
      // Wait for the edits above to reach the screen, then export what is there.
      await new Promise((r) => setTimeout(r, 150))
      agentDownloadRef.current()
    }
    return { failed }
  }

  // Puts back only what the last run touched, so photos added or edited since are left alone.
  const agentUndo = () => {
    const snap = agentUndoRef.current
    if (!snap) return
    const before = new Map(snap.before.map((img) => [img.id, img]))
    setImages((prev) => prev.filter((img) => !snap.added.includes(img.id)).map((img) => before.get(img.id) ?? img))
    if (selectedId !== null && snap.added.includes(selectedId)) setSelectedId(snap.before[0]?.id ?? images[0]?.id ?? null)
    setOutputFormat(snap.outputFormat)
    setQuality(snap.quality)
    agentUndoRef.current = null
    setAgentCanUndo(false)
  }

  // ---- Download all (ZIP) ----

  agentDownloadRef.current = () => { void handleDownloadAll() }
  const handleDownloadAll = async () => {
    setConverting(true)
    setConvertProgress(0)
    clearExportMessages()
    try {
      const zip = new JSZip()
      // One file that cannot be made must not cost the user the rest of the set.
      const saved = new Map<ImageItem["id"], string>()
      // Two images with one name would overwrite each other in the ZIP, so repeats are numbered.
      const takenNames = new Set<string>()
      const failed: string[] = []
      const fellBack: string[] = []
      for (let i = 0; i < images.length; i++) {
        const img = images[i]!
        try {
          const blob = await exportItem(img, outputFormat, quality)
          const name = uniqueFileName(exportName(img, blob), takenNames)
          zip.file(name, blob)
          saved.set(img.id, name)
          if (fellBackFromWebP(blob)) fellBack.push(name)
          updateImage(img.id, { converted: true, convertedSize: blob.size })
        } catch (err) {
          console.error(`Could not export ${img.fileName}:`, err)
          failed.push(img.fileName)
        }
        setConvertProgress(i + 1)
      }
      if (saved.size === 0) {
        throw new Error("None of the files could be exported. Try smaller output dimensions or a different format.")
      }
      // Add metadata CSV if any images have alt text
      const hasAnyAlt = images.some((img) => img.altText.trim())
      if (hasAnyAlt) {
        const csvRows = ["Filename,Alt Text,Width,Height,Format"]
        for (const img of images) {
          const fn = saved.get(img.id)
          if (!fn) continue
          const escaped = img.altText.replace(/"/g, '""')
          // The real file size, which a border and shadow can make larger.
          const framed = isFrameActive(img.frame) ? frameLayoutOf(img) : null
          const ext = fn.slice(fn.lastIndexOf(".") + 1)
          csvRows.push(`"${fn}","${escaped}",${framed?.fileWidth ?? img.outputWidth},${framed?.fileHeight ?? img.outputHeight},${(ext === "jpg" ? "jpeg" : ext).toUpperCase()}`)
        }
        zip.file("metadata.csv", csvRows.join("\n"))
      }
      const zipBlob = await zip.generateAsync({ type: "blob" })
      saveAs(zipBlob, `converted-images-${outputFormat}.zip`)
      if (fellBack.length > 0) setExportNotice(webpLimitNote(fellBack))
      if (failed.length > 0) {
        setExportError(
          `${failed.length} of ${images.length} files could not be exported and are not in the ZIP: ${failed.join(", ")}`
        )
      }
    } catch (err) {
      console.error("Batch conversion failed:", err)
      reportExportError(err)
    } finally {
      setConverting(false)
      setConvertProgress(0)
    }
  }

  // ---- Clear all ----

  const handleClearAll = () => {
    setImages([])
    setSelectedId(null)
    setMode("convert")
    resetCropState()
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  // ---- Filmstrip drag reorder ----

  const handleFilmDragStart = (id: number) => {
    setDragItemId(id)
  }

  const handleFilmDragOver = (e: React.DragEvent, targetId: number) => {
    e.preventDefault()
    if (dragItemId === null || dragItemId === targetId) return
    setImages((prev) => {
      const fromIdx = prev.findIndex((img) => img.id === dragItemId)
      const toIdx = prev.findIndex((img) => img.id === targetId)
      if (fromIdx === -1 || toIdx === -1) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return next
    })
  }

  const handleFilmDragEnd = () => {
    setDragItemId(null)
  }

  // ---- Rename ----

  const startRename = () => {
    if (!selected) return
    setNameInput(stripExtension(selected.fileName))
    setEditingName(true)
  }

  const commitRename = () => {
    if (!selected || !nameInput.trim()) {
      setEditingName(false)
      return
    }
    const ext = selected.fileName.substring(selected.fileName.lastIndexOf("."))
    // A client with a naming guide gets names tidied to lowercase-with-hyphens.
    const base = naming ? tidyName(nameInput.trim()) : nameInput.trim()
    updateImage(selected.id, { fileName: base + ext })
    setEditingName(false)
  }

  // ---- Batch rename ----

  const [batchRenameOpen, setBatchRenameOpen] = useState(false)
  const [renamePrefix, setRenamePrefix] = useState("")
  const [renameSeparator, setRenameSeparator] = useState<"-" | "_" | " ">("-")
  const [renameStartNum, setRenameStartNum] = useState(1)
  const [renameZeroPad, setRenameZeroPad] = useState(true)

  const batchRenamePreview = images.map((img, i) => {
    const num = renameStartNum + i
    const digits = renameZeroPad ? String(num).padStart(String(renameStartNum + images.length - 1).length, "0") : String(num)
    const ext = img.fileName.substring(img.fileName.lastIndexOf("."))
    const prefix = renamePrefix.trim()
    if (!prefix) return img.fileName
    return `${prefix}${renameSeparator}${digits}${ext}`
  })

  const handleBatchRenameApply = () => {
    if (!renamePrefix.trim()) return
    const previews = [...batchRenamePreview]
    setImages((prev) =>
      prev.map((img, i) => ({
        ...img,
        fileName: previews[i] ?? img.fileName,
      }))
    )
    setBatchRenameOpen(false)
  }

  const handleBatchRenameReset = () => {
    setRenamePrefix("")
    setRenameStartNum(1)
    setRenameSeparator("-")
    setRenameZeroPad(true)
  }

  // ---- Background removal ----

  const [bgRemoving, setBgRemoving] = useState(false)
  const [bgProgress, setBgProgress] = useState("")
  const [bgError, setBgError] = useState<string | null>(null)

  const handleRemoveBg = async () => {
    if (!selected || bgRemoving) return
    setBgRemoving(true)
    setBgError(null)
    setBgProgress("Loading model...")
    try {
      // Convert data URL to blob without fetch (avoids CSP connect-src restrictions)
      const dataUrl = selected.src
      const [header, base64] = dataUrl.split(",")
      const mimeMatch = header.match(/:(.*?);/)
      const mime = mimeMatch ? mimeMatch[1] : "image/png"
      const binary = atob(base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      const inputBlob = new Blob([bytes], { type: mime })

      const resultBlob = await removeBackground(inputBlob, {
        progress: (key: string, current: number, total: number) => {
          if (key === "compute:inference") {
            const pct = total > 0 ? Math.round((current / total) * 100) : 0
            setBgProgress(pct > 0 ? `Removing background... ${pct}%` : "Removing background...")
          } else if (key === "fetch:model") {
            const pct = total > 0 ? Math.round((current / total) * 100) : 0
            setBgProgress(pct > 0 ? `Downloading model... ${pct}%` : "Downloading model...")
          }
        },
      })

      // Convert result blob to data URL
      const reader = new FileReader()
      const resultDataUrl: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(resultBlob)
      })

      updateImage(selected.id, {
        preBgSrc: selected.src,
        src: resultDataUrl,
        bgRemoved: true,
        converted: false, // reset converted state since image changed
      })
      // Auto-switch to PNG for transparency
      if (outputFormat === "jpeg") setOutputFormat("png")
    } catch (err: any) {
      console.error("Background removal failed:", err)
      setBgError(err?.message || "Background removal failed")
    } finally {
      setBgRemoving(false)
      setBgProgress("")
    }
  }

  const handleUndoBgRemoval = () => {
    if (!selected || !selected.preBgSrc) return
    const restoredSrc = selected.preBgSrc
    updateImage(selected.id, {
      src: restoredSrc,
      bgRemoved: false,
      preBgSrc: null,
      converted: false,
    })
  }

  // If BG is removed, output must support alpha (PNG or WebP, not JPEG)
  const bgNeedsAlphaWarning = selected?.bgRemoved && selected.originalFormat === "JPG" || selected?.bgRemoved && selected?.originalFormat === "JPEG"

  // ---- AI Enhance / Upscale ----

  const {
    enhance: runEnhance,
    isProcessing: enhancing,
    progress: enhanceProgress,
    status: enhanceStatus,
    error: enhanceError,
  } = useUpscaler()

  const [enhanceOp, setEnhanceOp] = useState("")

  const handleEnhance = async () => {
    if (!selected || enhancing || !enhanceOp) return
    const op = ENHANCE_OPS.find((o) => o.id === enhanceOp)
    if (!op) return

    const result = await runEnhance(selected.src, enhanceOp)
    if (!result) return

    // Measure output dimensions
    const resultImg = new Image()
    await new Promise<void>((resolve) => {
      resultImg.onload = () => resolve()
      resultImg.src = result
    })

    updateImage(selected.id, {
      preEnhanceSrc: selected.src,
      // Enhancing changes the dimensions, so the preset's size no longer applies.
      preEnhanceFixedSize: selected.fixedSize,
      fixedSize: false,
      src: result,
      enhanced: true,
      enhanceLabel: op.label,
      naturalWidth: resultImg.naturalWidth,
      naturalHeight: resultImg.naturalHeight,
      outputWidth: resultImg.naturalWidth,
      outputHeight: resultImg.naturalHeight,
      converted: false,
    })
    // Clear the selection so stacking another op is a deliberate choice.
    setEnhanceOp("")
  }

  const handleUndoEnhance = () => {
    if (!selected || !selected.preEnhanceSrc) return
    const prev = selected.preEnhanceSrc
    const img = new Image()
    img.onload = () => {
      updateImage(selected.id, {
        src: prev,
        enhanced: false,
        preEnhanceSrc: null,
        fixedSize: selected.preEnhanceFixedSize ?? false,
        enhanceLabel: undefined,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        outputWidth: img.naturalWidth,
        outputHeight: img.naturalHeight,
        converted: false,
      })
    }
    img.src = prev
  }

  // ---- Inline Magic Eraser ----

  const {
    inpaintCanvas,
    inpaintWithTelea,
    modelFailed: eraserModelFailed,
    modelEngine: eraserEngine,
    modelStatus: eraserModelStatus,
    isModelReady: eraserModelReady,
    isModelLoading: eraserModelLoading,
    modelProgress: eraserModelProgress,
    preloadModel: eraserPreloadModel,
  } = useInpainting()

  const eraserEngineRef = useRef(eraserEngine)
  eraserEngineRef.current = eraserEngine
  const [eraserBrush, setEraserBrush] = useState(40)
  const [eraserProcessing, setEraserProcessing] = useState(false)
  const [eraserStatus, setEraserStatus] = useState("")
  const [eraserHasStrokes, setEraserHasStrokes] = useState(false)

  const eraserDisplayRef = useRef<HTMLCanvasElement>(null)
  const eraserCursorRef = useRef<HTMLCanvasElement>(null)
  const eraserMaskRef = useRef<HTMLCanvasElement | null>(null)
  const eraserSourceRef = useRef<HTMLCanvasElement | null>(null)
  const eraserNatRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const eraserLastPosRef = useRef<{ x: number; y: number } | null>(null)
  const eraserUndoRef = useRef<string[]>([])
  const eraserDrawingRef = useRef(false)
  const eraserBrushRef = useRef(eraserBrush)
  eraserBrushRef.current = eraserBrush

  // Init eraser canvases when entering erase mode
  useEffect(() => {
    if (mode !== "erase" || !selected) return
    eraserPreloadModel()

    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const natW = img.naturalWidth || img.width
      const natH = img.naturalHeight || img.height
      eraserNatRef.current = { w: natW, h: natH }

      const srcCanvas = document.createElement("canvas")
      srcCanvas.width = natW
      srcCanvas.height = natH
      const srcCtx = srcCanvas.getContext("2d")
      if (srcCtx) srcCtx.drawImage(img, 0, 0, natW, natH)
      eraserSourceRef.current = srcCanvas

      const mask = document.createElement("canvas")
      mask.width = natW
      mask.height = natH
      const mCtx = mask.getContext("2d")
      if (mCtx) { mCtx.fillStyle = "#000000"; mCtx.fillRect(0, 0, natW, natH) }
      eraserMaskRef.current = mask

      eraserUndoRef.current = []
      setEraserHasStrokes(false)
      requestAnimationFrame(() => eraserRedraw())
    }
    img.src = selected.src
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selected?.id])

  const eraserRedraw = useCallback(() => {
    const canvas = eraserDisplayRef.current
    const src = eraserSourceRef.current
    if (!canvas || !src) return
    const w = canvas.width
    const h = canvas.height
    if (w === 0 || h === 0) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(src, 0, 0, w, h)

    const mask = eraserMaskRef.current
    if (mask) {
      const tmp = document.createElement("canvas")
      tmp.width = w; tmp.height = h
      const tCtx = tmp.getContext("2d")
      if (!tCtx) return
      tCtx.drawImage(mask, 0, 0, w, h)
      const px = tCtx.getImageData(0, 0, w, h)
      for (let i = 0; i < px.data.length; i += 4) {
        if (px.data[i] > 128) {
          px.data[i] = 226; px.data[i + 1] = 30; px.data[i + 2] = 60; px.data[i + 3] = 120
        } else {
          px.data[i + 3] = 0
        }
      }
      tCtx.putImageData(px, 0, 0)
      ctx.drawImage(tmp, 0, 0)
    }

    const cur = eraserCursorRef.current
    if (cur && (cur.width !== w || cur.height !== h)) { cur.width = w; cur.height = h }
  }, [])

  const eraserToMask = useCallback((clientX: number, clientY: number) => {
    const canvas = eraserDisplayRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const nat = eraserNatRef.current
    return { x: ((clientX - rect.left) / rect.width) * nat.w, y: ((clientY - rect.top) / rect.height) * nat.h }
  }, [])

  const eraserDrawOnMask = useCallback((x: number, y: number) => {
    const mask = eraserMaskRef.current
    const canvas = eraserDisplayRef.current
    if (!mask || !canvas) return
    const ctx = mask.getContext("2d")
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const scaleFactor = eraserNatRef.current.w / rect.width
    const r = (eraserBrushRef.current * scaleFactor) / 2
    ctx.fillStyle = "#ffffff"
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }, [])

  const eraserInterpolate = useCallback((fx: number, fy: number, tx: number, ty: number) => {
    const dx = tx - fx, dy = ty - fy
    const dist = Math.sqrt(dx * dx + dy * dy)
    const canvas = eraserDisplayRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleFactor = eraserNatRef.current.w / rect.width
    const step = Math.max((eraserBrushRef.current * scaleFactor) / 4, 1)
    const steps = Math.ceil(dist / step)
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps
      eraserDrawOnMask(fx + dx * t, fy + dy * t)
    }
  }, [eraserDrawOnMask])

  const eraserDrawCursor = useCallback((clientX: number, clientY: number) => {
    const canvas = eraserCursorRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // Scale from CSS pixels to canvas (natural) pixels
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const x = (clientX - rect.left) * scaleX
    const y = (clientY - rect.top) * scaleY
    const bs = eraserBrushRef.current * scaleX
    const lw = 1.5 * scaleX
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = lw
    ctx.beginPath(); ctx.arc(x, y, bs / 2, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = lw * 1.5
    ctx.beginPath(); ctx.arc(x, y, bs / 2 + lw, 0, Math.PI * 2); ctx.stroke()
    const cs = 4 * scaleX
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = lw
    ctx.beginPath(); ctx.moveTo(x - cs, y); ctx.lineTo(x + cs, y); ctx.moveTo(x, y - cs); ctx.lineTo(x, y + cs); ctx.stroke()
  }, [])

  // Dilate + feather mask for smoother inpainting edges
  const prepareMask = useCallback((mask: HTMLCanvasElement): HTMLCanvasElement => {
    const w = mask.width, h = mask.height
    const srcCtx = mask.getContext("2d", { willReadFrequently: true })
    if (!srcCtx) return mask
    const srcData = srcCtx.getImageData(0, 0, w, h).data

    // Step 1: Dilate by 3px — expand mask edges so fill covers boundary artifacts
    const dilateR = 3
    const dilated = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (srcData[(y * w + x) * 4] > 128) {
          for (let dy = -dilateR; dy <= dilateR; dy++) {
            for (let dx = -dilateR; dx <= dilateR; dx++) {
              if (dx * dx + dy * dy <= dilateR * dilateR) {
                const nx = x + dx, ny = y + dy
                if (nx >= 0 && nx < w && ny >= 0 && ny < h) dilated[ny * w + nx] = 255
              }
            }
          }
        }
      }
    }

    // Step 2: Box blur the dilated mask for soft feathered edges (2 passes)
    const blurR = 4
    const temp = new Uint8Array(w * h)
    const blurred = new Uint8Array(w * h)
    // Horizontal pass
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0, count = 0
        for (let dx = -blurR; dx <= blurR; dx++) {
          const nx = x + dx
          if (nx >= 0 && nx < w) { sum += dilated[y * w + nx]; count++ }
        }
        temp[y * w + x] = sum / count
      }
    }
    // Vertical pass
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0, count = 0
        for (let dy = -blurR; dy <= blurR; dy++) {
          const ny = y + dy
          if (ny >= 0 && ny < h) { sum += temp[ny * w + x]; count++ }
        }
        blurred[y * w + x] = sum / count
      }
    }

    // Write back to a new canvas
    const out = document.createElement("canvas")
    out.width = w; out.height = h
    const outCtx = out.getContext("2d")!
    const outData = outCtx.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const v = blurred[i]
      outData.data[i * 4] = v
      outData.data[i * 4 + 1] = v
      outData.data[i * 4 + 2] = v
      outData.data[i * 4 + 3] = 255
    }
    outCtx.putImageData(outData, 0, 0)
    return out
  }, [])

  const eraserApply = useCallback(async () => {
    const src = eraserSourceRef.current
    const mask = eraserMaskRef.current
    if (!src || !mask) return
    const maskCtx = mask.getContext("2d", { willReadFrequently: true })
    if (!maskCtx) return
    const mp = maskCtx.getImageData(0, 0, mask.width, mask.height)
    let hasWhite = false
    for (let i = 0; i < mp.data.length; i += 4) { if (mp.data[i] > 128) { hasWhite = true; break } }
    if (!hasWhite) return

    setEraserProcessing(true)
    eraserUndoRef.current.push(src.toDataURL("image/png"))
    if (eraserUndoRef.current.length > 20) eraserUndoRef.current.shift()

    // The basic fill, for browsers where the model cannot start.
    const basicFill = async (): Promise<HTMLCanvasElement | null> => {
      const url = inpaintWithTelea(src, prepareMask(mask))
      if (!url) return null
      const img = await createImage(url)
      const c = document.createElement("canvas")
      c.width = src.width; c.height = src.height
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height)
      return c
    }

    try {
      let done: HTMLCanvasElement | null = null
      let basic = eraserModelFailed
      if (!basic) {
        // Read through a ref: the engine is only known once the model has loaded, which can be mid-call.
        const slow = () => (eraserEngineRef.current === "wasm" ? " This browser takes about 15 seconds." : "")
        setEraserStatus(eraserModelReady ? `Erasing...${slow()}` : "Getting the eraser ready...")
        try {
          done = await inpaintCanvas(src, mask, (n, total) => {
            if (total > 1 && n < total) setEraserStatus(`Erasing ${n + 1} of ${total}...`)
            else if (n === 0) setEraserStatus(`Erasing...${slow()}`)
          })
        } catch {
          basic = true
        }
      }
      if (basic) {
        setEraserStatus("Erasing...")
        done = await basicFill()
      }

      if (done) {
        eraserSourceRef.current = done
        const mCtx = mask.getContext("2d")
        if (mCtx) { mCtx.fillStyle = "#000000"; mCtx.fillRect(0, 0, mask.width, mask.height) }
        setEraserHasStrokes(false)
        eraserRedraw()
        setEraserStatus(basic ? "Erased with the basic fill" : "Erased")
        setTimeout(() => setEraserStatus(""), basic ? 2500 : 1200)
      } else {
        setEraserStatus("That did not work, try again")
        eraserUndoRef.current.pop()
        setTimeout(() => setEraserStatus(""), 2500)
      }
    } catch {
      setEraserStatus("That did not work, try again")
      eraserUndoRef.current.pop()
      setTimeout(() => setEraserStatus(""), 3000)
    } finally {
      setEraserProcessing(false)
    }
  }, [eraserModelReady, eraserModelFailed, inpaintCanvas, inpaintWithTelea, prepareMask, eraserRedraw])

  const eraserTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const eraserApplyRef = useRef(eraserApply)
  eraserApplyRef.current = eraserApply
  useEffect(() => () => { if (eraserTimerRef.current) clearTimeout(eraserTimerRef.current) }, [mode, selected?.id])

  const eraserPointerDown = useCallback((e: React.PointerEvent) => {
    if (eraserProcessing) return
    e.preventDefault(); e.stopPropagation()
    if (eraserTimerRef.current) { clearTimeout(eraserTimerRef.current); eraserTimerRef.current = null }
    eraserDrawingRef.current = true
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    const pos = eraserToMask(e.clientX, e.clientY)
    eraserDrawOnMask(pos.x, pos.y)
    eraserLastPosRef.current = pos
    setEraserHasStrokes(true)
    eraserRedraw()
  }, [eraserProcessing, eraserToMask, eraserDrawOnMask, eraserRedraw])

  const eraserPointerMove = useCallback((e: React.PointerEvent) => {
    eraserDrawCursor(e.clientX, e.clientY)
    if (!eraserDrawingRef.current) return
    e.preventDefault()
    const pos = eraserToMask(e.clientX, e.clientY)
    if (eraserLastPosRef.current) {
      eraserInterpolate(eraserLastPosRef.current.x, eraserLastPosRef.current.y, pos.x, pos.y)
    } else {
      eraserDrawOnMask(pos.x, pos.y)
    }
    eraserLastPosRef.current = pos
    eraserRedraw()
  }, [eraserToMask, eraserDrawOnMask, eraserInterpolate, eraserRedraw, eraserDrawCursor])

  const eraserPointerUp = useCallback(() => {
    if (!eraserDrawingRef.current) return
    eraserDrawingRef.current = false
    eraserLastPosRef.current = null
    // Wait a moment before filling: people cover one object with several strokes,
    // and the fill is far better when it sees the whole thing at once.
    if (eraserTimerRef.current) clearTimeout(eraserTimerRef.current)
    eraserTimerRef.current = setTimeout(() => { eraserTimerRef.current = null; void eraserApplyRef.current() }, 650)
  }, [])

  const eraserUndo = useCallback(async () => {
    if (eraserTimerRef.current) {
      clearTimeout(eraserTimerRef.current); eraserTimerRef.current = null
      const m = eraserMaskRef.current
      const mCtx = m?.getContext("2d")
      if (m && mCtx) { mCtx.fillStyle = "#000000"; mCtx.fillRect(0, 0, m.width, m.height) }
      setEraserHasStrokes(false)
      eraserRedraw()
      return
    }
    if (eraserUndoRef.current.length === 0) return
    const prev = eraserUndoRef.current.pop()!
    const img = new Image()
    img.crossOrigin = "anonymous"
    await new Promise<void>((resolve) => {
      img.onload = () => {
        const nat = eraserNatRef.current
        const c = document.createElement("canvas"); c.width = nat.w; c.height = nat.h
        const ctx = c.getContext("2d")
        if (ctx) ctx.drawImage(img, 0, 0, nat.w, nat.h)
        eraserSourceRef.current = c
        if (eraserMaskRef.current) {
          const mCtx = eraserMaskRef.current.getContext("2d")
          if (mCtx) { mCtx.fillStyle = "#000000"; mCtx.fillRect(0, 0, eraserMaskRef.current.width, eraserMaskRef.current.height) }
        }
        setEraserHasStrokes(false)
        eraserRedraw()
        resolve()
      }
      img.src = prev
    })
  }, [eraserRedraw])

  const eraserDone = useCallback(async () => {
    if (eraserProcessing || !selected) return
    if (eraserTimerRef.current) {
      // Strokes still waiting: fill them before leaving.
      clearTimeout(eraserTimerRef.current); eraserTimerRef.current = null
      await eraserApplyRef.current()
    }
    const src = eraserSourceRef.current
    if (src && eraserUndoRef.current.length > 0) {
      updateImage(selected.id, { src: src.toDataURL("image/png"), converted: false, cropRect: null })
    }
    setMode("convert")
  }, [eraserProcessing, selected, updateImage])

  // Eraser keyboard shortcuts
  useEffect(() => {
    if (mode !== "erase") return
    const handler = (e: KeyboardEvent) => {
      if (eraserProcessing) return
      if (e.key === "[") setEraserBrush(s => Math.max(5, s - 8))
      if (e.key === "]") setEraserBrush(s => Math.min(200, s + 8))
      if (e.key === "z" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); eraserUndo() }
      if (e.key === "Escape") { e.preventDefault(); eraserDone() }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [mode, eraserProcessing, eraserUndo, eraserDone])

  // ---- Alt text ----

  const generateAltText = useCallback(async (imageId: number) => {
    const img = images.find((i) => i.id === imageId)
    if (!img) return
    updateImage(imageId, { altTextGenerating: true })
    try {
      // Resize to max 512px for faster API call
      const imgEl = new Image()
      imgEl.crossOrigin = "anonymous"
      await new Promise<void>((resolve) => { imgEl.onload = () => resolve(); imgEl.src = img.src })
      const maxDim = 512
      const scale = Math.min(maxDim / imgEl.naturalWidth, maxDim / imgEl.naturalHeight, 1)
      const w = Math.round(imgEl.naturalWidth * scale)
      const h = Math.round(imgEl.naturalHeight * scale)
      const canvas = document.createElement("canvas")
      canvas.width = w; canvas.height = h
      const ctx = canvas.getContext("2d")!
      ctx.drawImage(imgEl, 0, 0, w, h)
      const base64 = canvas.toDataURL("image/jpeg", 0.8).split(",")[1]

      const headers = await toolkit.headers({ "Content-Type": "application/json" })
      const res = await fetch(`${toolkit.aiBase}/alt-text`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ image: base64 }),
      })
      if (!res.ok) throw new Error(`Alt text request failed (${res.status})`)
      const data = await res.json()
      updateImage(imageId, { altText: data.altText || "", altTextGenerating: false })
    } catch (err) {
      console.error("Alt text generation failed:", err)
      updateImage(imageId, { altTextGenerating: false })
      toast.error("Alt text generation failed. Please try again. If it keeps failing, refresh the page.")
    }
  }, [images, updateImage, toolkit])

  const convertedCount = images.filter((img) => img.converted).length

  // ---- Multi-size export ----

  interface ExportSize {
    id: number
    w: number
    h: number
    label: string
  }

  const [multiSizeOpen, setMultiSizeOpen] = useState(false)
  const [exportSizes, setExportSizes] = useState<ExportSize[]>([])
  const exportSizeNextId = useRef(0)

  const addExportSize = (w: number, h: number, label: string) => {
    setExportSizes((prev) => [...prev, { id: exportSizeNextId.current++, w, h, label }])
  }

  const removeExportSize = (id: number) => {
    setExportSizes((prev) => prev.filter((s) => s.id !== id))
  }

  const addExportSizeFromPreset = (key: string) => {
    if (!key) return
    for (const group of presetGroups) {
      for (const p of group.presets) {
        if (buildPresetKey(group.label, p.label) === key) {
          addExportSize(p.width, p.height, `${group.label} ${p.label}`)
          return
        }
      }
    }
  }

  const handleDownloadMultiSize = async () => {
    if (!selected || exportSizes.length === 0) return
    setConverting(true)
    setConvertProgress(0)
    clearExportMessages()
    try {
      const zip = new JSZip()
      const baseName = stripExtension(selected.fileName)
      const extOf = (blob: Blob) => extensionForBlobType(blob.type, outputFormat)
      const fellBack: string[] = []

      // First: include the current output size
      const mainBlob = await exportItem(selected, outputFormat, quality)
      const mainWidth = selectedFrameLayout?.fileWidth ?? selected.outputWidth
      const mainHeight = selectedFrameLayout?.fileHeight ?? selected.outputHeight
      const mainName = `${baseName}-${mainWidth}x${mainHeight}.${extOf(mainBlob)}`
      zip.file(mainName, mainBlob)
      if (fellBackFromWebP(mainBlob)) fellBack.push(mainName)
      setConvertProgress(1)

      // Then: each additional size
      for (let i = 0; i < exportSizes.length; i++) {
        const s = exportSizes[i]!
        const blob = await exportItem(selected, outputFormat, quality, { w: s.w, h: s.h })
        const name = `${baseName}-${s.w}x${s.h}.${extOf(blob)}`
        zip.file(name, blob)
        if (fellBackFromWebP(blob)) fellBack.push(name)
        setConvertProgress(i + 2)
      }

      const zipBlob = await zip.generateAsync({ type: "blob" })
      saveAs(zipBlob, `${baseName}-multi-size.zip`)
      if (fellBack.length > 0) setExportNotice(webpLimitNote(fellBack))
      updateImage(selected.id, { converted: true })
    } catch (err) {
      console.error("Multi-size export failed:", err)
      reportExportError(err)
    } finally {
      setConverting(false)
      setConvertProgress(0)
    }
  }

  // ---- First-run welcome and guided tour ----
  const [tourStage, setTourStage] = useState<"off" | "welcome" | "loading" | "tour">(() => (tourSeen() ? "off" : "welcome"))
  const tourSampleRef = useRef(false)
  const tourSteps = useMemo<TourStep[]>(() => [
    { target: "sizes", title: "Resize: pick where the photo goes", body: toolkit.clientPresets?.presets.length
      ? "Your website's sizes are listed here. Click one, drag the photo to frame it, then press Apply Crop. The file comes out at exactly that size."
      : "Common ratios and social sizes are listed here. Click one, drag the photo to frame it, then press Apply Crop. You can also type any width and height at the bottom." },
    { target: "modes", title: "Convert, Crop, Erase", body: "Convert keeps the photo's shape and just changes the file. Crop reframes it. Erase paints out anything you don't want in the shot." },
    { target: "inspector", title: "Fine-tune the result", body: "Format and quality, a white border or drop shadow, and one-click background removal all live in this panel." },
    { target: "export", title: "Export when it looks right", body: library
      ? `Download the finished file, or save it to ${libraryName}. The original is always kept, so you can reopen a photo and change it later.`
      : "Download the finished file in the format you picked. Nothing is uploaded: conversion happens in your browser." },
    { target: "batch", title: "Work on several at once", body: "Add more photos here and switch between them. With more than one, you can rename them together and download everything as a ZIP." },
    { target: "assistant", title: "Assistant (in testing)", body: "Say what you want in plain words, such as \"make these square and name them\". It shows a plan first and changes nothing until you press Do it. It is new and can get things wrong, so check the results." },
    { target: "capture", title: "Capture from a web page", body: "Pull the images straight off any web page by its address, then resize and convert them here like any other photo." },
    { target: "tour-help", title: "That's the tour", body: "Click this icon whenever you want to see it again." },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [toolkit.clientPresets, library, libraryName])
  const startTour = () => {
    markTourSeen()
    setSizesCollapsed(false) // the tour points at the sizes list
    if (images.length > 0) { setTourStage("tour"); return }
    // Nothing loaded yet: bring in a sample photo so there is an editor to show.
    setTourStage("loading")
    const c = document.createElement("canvas"); c.width = 2400; c.height = 1600
    const g = c.getContext("2d")!
    g.scale(1.5, 1.5)
    const sky = g.createLinearGradient(0, 0, 0, 1067); sky.addColorStop(0, "#1f3b73"); sky.addColorStop(0.55, "#e9a15b"); sky.addColorStop(1, "#f6d9a8")
    g.fillStyle = sky; g.fillRect(0, 0, 1600, 1067)
    g.fillStyle = "rgba(255,244,214,.95)"; g.beginPath(); g.arc(1120, 610, 90, 0, Math.PI * 2); g.fill()
    const hill = (y: number, amp: number, color: string) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, 1067); for (let x = 0; x <= 1600; x += 40) g.lineTo(x, y + Math.sin(x / 190 + amp) * amp * 22 + Math.sin(x / 67) * 9); g.lineTo(1600, 1067); g.fill() }
    hill(720, 2, "#5b4a7a"); hill(820, 3.2, "#3a3358"); hill(930, 1.4, "#1c1b2e")
    c.toBlob((blob) => {
      if (!blob) { setTourStage("off"); return }
      tourSampleRef.current = true
      addFiles([new File([blob], "sample-photo.jpg", { type: "image/jpeg" })])
    }, "image/jpeg", 0.9)
  }
  useEffect(() => {
    if (tourStage !== "loading" || images.length === 0) return
    // Let the editor lay out before measuring it.
    const t = window.setTimeout(() => setTourStage("tour"), 450)
    return () => window.clearTimeout(t)
  }, [tourStage, images.length])
  const endTour = useCallback(() => {
    setTourStage("off")
    if (tourSampleRef.current) {
      tourSampleRef.current = false
      setImages((cur) => cur.filter((im) => im.fileName !== "sample-photo.jpg"))
      setSelectedId(null)
      setMode("convert")
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const tourButton = (
    <button
      type="button"
      data-tour="tour-help"
      onClick={startTour}
      aria-label="Take the tour"
      title="Take the tour"
      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
    >
      <HelpCircle size={16} />
    </button>
  )

  /** True when the photo can't fill a size without being enlarged. */
  const tooSmallFor = (w: number, h: number) => {
    if (!selected || selected.cropApplied) return false
    const fitW = Math.min(selected.naturalWidth, selected.naturalHeight * (w / h))
    return fitW < w * 0.98
  }

  // ---- Layout: fill the window below whatever chrome sits above the toolkit ----
  const rootRef = useRef<HTMLDivElement>(null)
  // Sliders show how far along they are: keep each one's fill in step with its value.
  const paintRange = (el: HTMLInputElement) => {
    const min = Number(el.min || 0), max = Number(el.max || 100)
    el.style.setProperty("--tk-p", `${max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0}%`)
  }
  useEffect(() => {
    rootRef.current?.querySelectorAll<HTMLInputElement>("input[type=range]").forEach(paintRange)
  })

  // Shortcuts: arrows move between photos, Enter applies a crop, Cmd/Ctrl+S saves.
  const shortcutRef = useRef<(e: KeyboardEvent) => void>(() => {})
  shortcutRef.current = (e) => {
    if (!selected || e.defaultPrevented) return
    const t = e.target as HTMLElement | null
    const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault()
      if (savingToLibrary || converting) return
      if (library) void handleSaveToLibrary()
      else void handleDownloadSingle()
      return
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=alertdialog],[role=dialog]")) return
    if (mode === "crop" && !selected.cropApplied && e.key === "Enter") { e.preventDefault(); void handleApplyCrop(); return }
    if (mode === "convert" && images.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const i = images.findIndex((im) => im.id === selected.id)
      const next = images[i + (e.key === "ArrowRight" ? 1 : -1)]
      if (next) { e.preventDefault(); selectImage(next.id) }
    }
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => shortcutRef.current(e)
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [])
  const [rootHeight, setRootHeight] = useState<number | null>(null)
  useEffect(() => {
    const fit = () => {
      const el = rootRef.current
      if (!el || window.innerWidth < 1024) { setRootHeight(null); return }
      setRootHeight(Math.max(480, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY)))
    }
    fit()
    window.addEventListener("resize", fit)
    // Chrome above the toolkit can arrive or change height after mount: measure again when it does.
    const ro = new ResizeObserver(fit)
    ro.observe(document.body)
    return () => { window.removeEventListener("resize", fit); ro.disconnect() }
  }, [])

  const hasClientSizes = !!toolkit.clientPresets?.presets.length
  // The picked size, or the one a reopened photo was saved with.
  const activeSizeKey = (() => {
    if (!selected) return ""
    if (presetKey && (selected.fixedSize || selected.cropApplied)) return presetKey
    if (selected.blockLabel) {
      for (const g of presetGroups) for (const p of g.presets) if (p.label === selected.blockLabel) return buildPresetKey(g.label, p.label)
    }
    return ""
  })()
  // The sizes panel can fold to a slim rail on wide screens, remembered per browser.
  const [sizesCollapsed, setSizesCollapsed] = useState(() => {
    try { return localStorage.getItem("toolkit-sizes-collapsed") === "1" } catch { return false }
  })
  const toggleSizes = (collapsed: boolean) => {
    setSizesCollapsed(collapsed)
    try { localStorage.setItem("toolkit-sizes-collapsed", collapsed ? "1" : "0") } catch { /* keep it for this visit only */ }
  }
  // Which size groups are open, remembered per browser. Unset groups follow the default.
  const [sizeGroupsOpen, setSizeGroupsOpen] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("toolkit-size-groups") || "{}") } catch { return {} }
  })
  const toggleSizeGroup = (label: string, open: boolean) => {
    setSizeGroupsOpen((prev) => {
      const next = { ...prev, [label]: open }
      try { localStorage.setItem("toolkit-size-groups", JSON.stringify(next)) } catch { /* keep it for this visit only */ }
      return next
    })
  }
  const sizeRowClass = (active: boolean) =>
    `tk-row group/row relative flex items-center gap-3 pl-3 pr-2.5 py-2 rounded-[11px] text-left transition-[background-color,color,transform] duration-150 active:scale-[0.985] ${
      active
        ? "tk-row-on bg-[#C41230]/[0.07] text-[#a50e27] dark:text-rose-300"
        : "text-slate-900 dark:text-slate-100 hover:bg-black/[0.035] dark:hover:bg-white/[0.06]"
    }`
  const handlePickOriginal = () => {
    if (!selected) return
    setPresetKey("")
    setAspect(undefined)
    setMode("convert")
    resetCropState()
    if (!selected.cropApplied) {
      updateImage(selected.id, { outputWidth: selected.naturalWidth, outputHeight: selected.naturalHeight, fixedSize: false, blockLabel: null })
      return
    }
    const id = selected.id
    const src = selected.originalSrc
    const img = new Image()
    img.onload = () => {
      updateImage(id, {
        src, cropApplied: false, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
        outputWidth: img.naturalWidth, outputHeight: img.naturalHeight, converted: false, fixedSize: false, blockLabel: null,
      })
    }
    img.src = src
  }

  // ---- Render ----

  return (
    <div
      ref={rootRef}
      onInputCapture={(e) => { const el = e.target as HTMLInputElement; if (el.type === "range") paintRange(el) }}
      className="tk-root flex flex-col bg-[#f3f2ef] dark:bg-slate-950 transition-colors animate-in fade-in-0 duration-300 min-h-screen lg:min-h-0 lg:overflow-hidden"
      style={rootHeight ? { height: rootHeight } : undefined}
    >
      {!isPortal && <AppHeader />}
      {toolkit.workspaceBar}
      <input ref={fileInputRef} type="file" accept="image/*,.heic,.heif" multiple onChange={handleFileChange} className="hidden" />

      {selected ? (
        <>
          {/* Action bar: name, state, and the two things people came to do */}
          <div className="flex-shrink-0 min-h-[54px] flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 bg-white dark:bg-slate-900 border-b border-black/[0.07] dark:border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0 text-[13px]">
                        {editingName ? (
                          <input
                            autoFocus
                            value={nameInput}
                            onChange={(e) => setNameInput(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename()
                              if (e.key === "Escape") setEditingName(false)
                            }}
                            placeholder={naming?.example ?? undefined}
                            className="flex-1 text-[12px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md px-2 py-1 outline-none focus:ring-1 focus:ring-[#C41230]/30"
                          />
                        ) : (
                          <button
                            onClick={startRename}
                            className="flex items-center gap-1.5 text-[12px] font-medium text-slate-700 dark:text-slate-300 hover:text-[#C41230] dark:hover:text-white transition-colors group"
                            title="Rename file"
                          >
                            <span className="truncate max-w-[200px]">{stripExtension(selected.fileName)}</span>
                            <Pencil size={10} className="text-slate-400 group-hover:text-[#C41230] flex-shrink-0" />
                          </button>
                        )}
              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {selected.originalFormat}
              </span>
                        {selected.bgRemoved && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-white/[0.04] text-[11px] font-medium text-slate-900 dark:text-slate-200">
                            BG Removed
                          </span>
                        )}
                        {selected.enhanced && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-white/[0.04] text-[11px] font-medium text-slate-900 dark:text-slate-200">
                            {selected.enhanceLabel || "Enhanced"}
                          </span>
                        )}
                        {selected.cropApplied && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-white/[0.04] text-[11px] font-medium text-slate-900 dark:text-slate-200">
                            Cropped
                          </span>
                        )}
                        {selected.converted && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-white/[0.04] text-[11px] font-medium text-slate-900 dark:text-slate-200">
                            Converted {selected.convertedSize ? formatBytes(selected.convertedSize) : ""}
                          </span>
                        )}
              {library && (() => {
                const w = workStateOf(selected)
                if (w === "saving") return (
                  <span data-work="saving" className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <Loader2 size={13} className="animate-spin" /> Saving to {libraryName}...
                  </span>
                )
                if (w === "failed") return (
                  <span data-work="failed" className="flex items-center gap-1.5 text-[12px] text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    <AlertCircle size={13} /> Not saved
                    <button type="button" onClick={() => retryOriginal(selected)} className="font-semibold underline underline-offset-2">Retry</button>
                  </span>
                )
                if (w === "unsaved") return (
                  <span data-work="unsaved" className="flex items-center gap-1.5 text-[12px] font-medium text-[#a50e27] dark:text-rose-300 whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-[#C41230]" /> Unsaved changes
                  </span>
                )
                return (
                  <span data-work="saved" className="flex items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <Check size={13} className="text-emerald-600" /> Saved in {libraryName}
                  </span>
                )
              })()}
            </div>
            <div className="flex-1" />
            <div className="flex items-center gap-1">
                        {selected.enhanced && (
                          <button
                            onClick={handleUndoEnhance}
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                          >
                            <Undo2 size={13} />
                            Undo Enhance
                          </button>
                        )}
                        {selected.bgRemoved && (
                          <button
                            onClick={handleUndoBgRemoval}
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                          >
                            <Undo2 size={13} />
                            Restore BG
                          </button>
                        )}
                        {selected.cropApplied && (
                          <button
                            onClick={handleUndoCrop}
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                          >
                            <Undo2 size={13} />
                            Undo crop
                          </button>
                        )}
            </div>
            {tourButton}
            {assistantAllowed && (
              <button
                type="button"
                data-assistant-open
                data-tour="assistant"
                onClick={() => setAssistantOpen(true)}
                className="flex items-center gap-1.5 h-9 px-3 rounded-[10px] text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Sparkles size={14} />
                Assistant
                <span className="rounded-full bg-[#C41230]/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[#a50e27] dark:text-rose-300">Beta</span>
              </button>
            )}
            {!isPortal && (
              <button
                type="button"
                data-tour="capture"
                onClick={() => setCaptureModalOpen(true)}
                className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-[10px] text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Globe size={14} />
                Capture from URL
              </button>
            )}
            <button
              type="button"
              data-tour="export"
              onClick={handleDownloadSingle}
              disabled={converting || selected.outputWidth < 1 || selected.outputHeight < 1}
              className="flex items-center gap-2 h-9 px-3.5 rounded-[10px] text-[13px] font-semibold text-slate-900 dark:text-white bg-white dark:bg-slate-800 ring-1 ring-inset ring-black/15 dark:ring-white/15 hover:ring-black/30 dark:hover:ring-white/30 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {converting && convertProgress === 0 ? (
                <div className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" />
              ) : (
                <Download size={15} />
              )}
              {converting && convertProgress === 0 ? "Converting..." : `Download as ${outputFormat.toUpperCase()}`}
            </button>
            {library && (
              <button
                type="button"
                data-tour="export"
                onClick={handleSaveToLibrary}
                disabled={savingToLibrary || converting || selected.outputWidth < 1 || selected.outputHeight < 1}
                className="flex items-center gap-2 h-9 px-3.5 rounded-[10px] text-[13px] font-semibold text-white bg-gradient-to-b from-[#d21a3a] to-[#b40f2a] hover:from-[#c41230] hover:to-[#a50e27] active:scale-[0.98] shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_1px_2px_rgba(12,14,19,.2),0_8px_18px_-8px_rgba(196,18,48,.7)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {workStateOf(selected) === "saved" && !savingToLibrary ? <Check size={15} /> : <Save size={15} />}
                {savingToLibrary ? "Saving..." : workStateOf(selected) === "saved" ? `Saved to ${libraryName}` : selected.libraryId ? `Save changes to ${libraryName}` : `Save to ${libraryName}`}
              </button>
            )}
          </div>

          <div className={`flex-1 min-h-0 grid grid-cols-1 lg:grid-rows-[minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out ${sizesCollapsed ? "lg:grid-cols-[52px_minmax(0,1fr)_296px] xl:grid-cols-[52px_minmax(0,1fr)_320px]" : "lg:grid-cols-[236px_minmax(0,1fr)_296px] xl:grid-cols-[264px_minmax(0,1fr)_320px]"}`}>
            {/* LEFT: where the photo is going */}
            <aside data-tour="sizes" className={`tk-panel order-2 lg:order-none bg-white dark:bg-slate-900 border-r border-black/[0.07] dark:border-white/[0.08] lg:overflow-y-auto ${sizesCollapsed ? "lg:overflow-x-hidden" : ""}`}>
              {/* Collapsed (wide screens only): a slim rail that shows the current size and opens the list. */}
              {sizesCollapsed && (
                <div className="hidden lg:flex flex-col items-center gap-2 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSizes(false)}
                    aria-expanded={false}
                    aria-label="Show sizes"
                    title="Show sizes"
                    className="w-8 h-8 grid place-items-center rounded-[9px] text-slate-500 hover:text-slate-900 hover:bg-black/[0.05] dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <PanelLeftOpen size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSizes(false)}
                    title={`${selected.blockLabel || (selected.fixedSize || selected.cropApplied ? "Custom size" : "Original")}, ${selected.outputWidth} × ${selected.outputHeight}. Show sizes.`}
                    aria-label="Current size. Show sizes."
                    className="w-9 h-9 grid place-items-center rounded-[10px] bg-[#C41230]/[0.07] ring-1 ring-inset ring-[#C41230]/20 hover:bg-[#C41230]/[0.12] transition-colors"
                  >
                    <SizeGlyph w={selected.outputWidth || 1} h={selected.outputHeight || 1} box={20} active />
                  </button>
                  <span className="[writing-mode:vertical-rl] rotate-180 mt-1 text-[10.5px] font-semibold tracking-[0.08em] uppercase text-slate-400 dark:text-slate-500 select-none">Sizes</span>
                </div>
              )}
              <div className={sizesCollapsed ? "lg:hidden" : undefined}>
              <div className="lg:sticky lg:top-0 z-10 flex items-start gap-2 pl-[18px] pr-2.5 pt-4 pb-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-black/[0.07] dark:border-white/[0.08]">
                <div className="min-w-0 flex-1">
                  <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">{hasClientSizes ? "Your sizes" : "Sizes"}</h3>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">Pick where this photo will go.</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSizes(true)}
                  aria-expanded
                  aria-label="Hide sizes"
                  title="Hide sizes"
                  className="hidden lg:grid flex-shrink-0 -mt-1 w-7 h-7 place-items-center rounded-[8px] text-slate-400 hover:text-slate-800 hover:bg-black/[0.05] dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors"
                >
                  <PanelLeftClose size={15} />
                </button>
              </div>
              <div className="px-2.5 pt-2.5 pb-2 flex flex-col gap-0.5">
                <button type="button" onClick={handlePickOriginal} className={sizeRowClass(!activeSizeKey && !selected.cropApplied && !selected.fixedSize)}>
                  <SizeGlyph w={selected.naturalWidth} h={selected.naturalHeight} active={!activeSizeKey && !selected.cropApplied && !selected.fixedSize} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-tight">Original</span>
                    <span className="block text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">Keep its own shape</span>
                  </span>
                </button>
              </div>
              {/* Custom size: any width and height */}
              <div className="mx-2.5 mb-2.5 px-2.5 py-2.5 rounded-[11px] bg-[#f6f5f2] dark:bg-slate-800/50 ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12px] font-medium text-slate-700 dark:text-slate-200">Custom size <span className="font-normal text-slate-400 dark:text-slate-500">px</span></span>
                  {(mode === "convert" || selected.cropApplied) && (
                    <span className="flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">
                      <Link2 size={10} />
                      Shape locked
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center">
                  <Input
                    type="number" min={1} aria-label="Width (px)"
                    value={selected.outputWidth || ""}
                    onChange={(e) => handleWidthChange(e.target.value)}
                    className="h-8 px-2 text-[13px] tabular-nums bg-white dark:bg-slate-900"
                    disabled={selected.cropApplied}
                  />
                  <X size={11} className="text-slate-400 dark:text-slate-500" />
                  <Input
                    type="number" min={1} aria-label="Height (px)"
                    value={selected.outputHeight || ""}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    className="h-8 px-2 text-[13px] tabular-nums bg-white dark:bg-slate-900"
                    disabled={selected.cropApplied}
                  />
                </div>
                {showFramedPreview && selectedFrameLayout && (
                  <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 mt-2">
                    {selectedFrameLayout.fit === "grow"
                      ? `Image size. With the border and shadow, the final file is ${selectedFrameLayout.fileWidth}×${selectedFrameLayout.fileHeight}.`
                      : "The final file stays this size, and the image shrinks inside it."}
                  </p>
                )}
              </div>
              <div className="border-t border-black/[0.07] dark:border-white/[0.08] px-2.5 pt-1.5 pb-3">
                {presetGroups.map((group, gi) => {
                  const single = presetGroups.length < 2
                  const holdsActive = group.presets.some((p) => buildPresetKey(group.label, p.label) === activeSizeKey)
                  const open = single || (sizeGroupsOpen[group.label] ?? (gi === 0 || holdsActive))
                  return (
                  <div key={group.label} className="flex flex-col">
                    {!single && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleSizeGroup(group.label, !open)}
                        className="group/grp flex items-center gap-2 h-9 px-2.5 rounded-[9px] text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      >
                        <span className="text-[10.5px] font-semibold tracking-[0.08em] uppercase text-slate-500 dark:text-slate-400 group-hover/grp:text-slate-800 dark:group-hover/grp:text-slate-200 transition-colors">{group.label}</span>
                        {holdsActive && !open && <span className="w-1.5 h-1.5 rounded-full bg-[#C41230]" aria-label="Holds the picked size" />}
                        <span className="ml-auto text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{group.presets.length}</span>
                        <ChevronDown size={13} className={`text-slate-400 transition-transform duration-200 ease-out ${open ? "rotate-180" : ""}`} />
                      </button>
                    )}
                    <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                    <div {...(open ? {} : { inert: "" as unknown as undefined })} className={`min-h-0 overflow-hidden flex flex-col gap-0.5 transition-opacity duration-200 ${open ? "opacity-100 pb-1.5" : "opacity-0 invisible"}`}>
                    {group.presets.map((p) => {
                      const key = buildPresetKey(group.label, p.label)
                      const active = activeSizeKey === key
                      return (
                        <button key={key} type="button" onClick={() => handlePresetChange(key)} className={sizeRowClass(active)}>
                          <SizeGlyph w={p.width} h={p.height} active={active} />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-medium leading-tight truncate">{p.label}</span>
                            <span className="block text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">{p.width} × {p.height}</span>
                          </span>
                          {active && <Check size={15} className="ml-auto flex-shrink-0 text-[#C41230]" />}
                        </button>
                      )
                    })}
                    </div>
                    </div>
                  </div>
                  )
                })}
              </div>
              </div>
            </aside>

            {/* CENTER: the photo */}
            <section className="dark tk-stage relative order-1 lg:order-none min-w-0 lg:min-h-0 flex flex-col text-slate-200">
              <div className="relative z-[1] flex-shrink-0 flex justify-center pt-4 px-4">
                      <div data-tour="modes" className="flex gap-0.5 p-1 rounded-xl bg-[#1c1d24]/90 ring-1 ring-white/10 shadow-lg shadow-black/40 backdrop-blur">
                        <button
                          onClick={() => {
                            if (selected.cropApplied) { setMode("convert"); return }
                            setMode("convert")
                            setAspect(undefined)
                            setPresetKey("")
                            updateImage(selected.id, {
                              outputWidth: selected.naturalWidth,
                              outputHeight: selected.naturalHeight,
                              fixedSize: false,
                            })
                          }}
                          className={`flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-lg text-[12.5px] font-medium transition-all
                            ${mode !== "erase" && (mode === "convert" || selected.cropApplied)
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                            }`}
                        >
                          <ArrowRightLeft size={14} />
                          Convert
                        </button>
                        <button
                          onClick={() => {
                            if (selected.cropApplied) {
                              handleUndoCrop()
                              return
                            }
                            setMode("crop")
                            if (selected.outputWidth > 0 && selected.outputHeight > 0) {
                              setAspect(selected.outputWidth / selected.outputHeight)
                            }
                          }}
                          className={`flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-lg text-[12.5px] font-medium transition-all
                            ${mode === "crop" && !selected.cropApplied
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                            }`}
                        >
                          <Crop size={14} />
                          {selected.cropApplied ? "Re-crop" : "Crop"}
                        </button>
                        <button
                          onClick={() => setMode("erase")}
                          className={`flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-lg text-[12.5px] font-medium transition-all
                            ${mode === "erase"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                            }`}
                        >
                          <Eraser size={14} />
                          Erase
                        </button>
                      </div>
              </div>
              <div className="relative z-[1] flex-1 min-h-0 flex [align-items:safe_center] justify-center px-6 py-5 lg:overflow-auto lg:[container-type:size]">
                <div className="w-full max-w-[980px] flex flex-col items-center">
                  <div key={`${selected.id}:${mode}:${selected.cropApplied ? 1 : 0}`} className="tk-fade w-full flex justify-center [&>div]:max-w-full drop-shadow-[0_28px_40px_rgba(0,0,0,.55)]">
                    {mode === "crop" && !selected.cropApplied ? (
                      <div
                        className="relative w-full rounded-md overflow-hidden"
                        style={{
                          aspectRatio: `${selected.naturalWidth} / ${selected.naturalHeight}`,
                          minHeight: 200,
                          maxHeight: "min(64vh, 680px, calc(100cqh - 76px))",
                        }}
                      >
                        <Cropper
                          image={selected.src}
                          crop={crop}
                          zoom={zoom}
                          aspect={aspect}
                          cropShape="rect"
                          showGrid
                          onCropChange={setCrop}
                          onZoomChange={setZoom}
                          onCropComplete={onCropComplete}
                        />
                      </div>
                    ) : mode === "erase" ? (
                      <div
                        className="relative flex items-center justify-center"
                        style={{ maxHeight: "min(64vh, 680px, calc(100cqh - 76px))" }}
                      >
                        <div
                          className="relative"
                          style={{
                            aspectRatio: `${selected.naturalWidth} / ${selected.naturalHeight}`,
                            maxHeight: "min(62vh, 660px, calc(100cqh - 96px))",
                            maxWidth: "100%",
                            boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.14)",
                            borderRadius: 4,
                            overflow: "hidden",
                          }}
                        >
                          <canvas
                            ref={eraserDisplayRef}
                            width={selected.naturalWidth}
                            height={selected.naturalHeight}
                            className="w-full h-full block pointer-events-none"
                          />
                          <canvas
                            ref={eraserCursorRef}
                            width={selected.naturalWidth}
                            height={selected.naturalHeight}
                            onPointerDown={eraserPointerDown}
                            onPointerMove={eraserPointerMove}
                            onPointerUp={eraserPointerUp}
                            onPointerLeave={() => {
                              const c = eraserCursorRef.current
                              if (c) { const ctx = c.getContext("2d"); if (ctx) ctx.clearRect(0, 0, c.width, c.height) }
                            }}
                            className="absolute inset-0 w-full h-full touch-none"
                            style={{ cursor: eraserProcessing ? "wait" : "none", pointerEvents: eraserProcessing ? "none" : "auto" }}
                          />
                          {/* Eraser processing overlay */}
                          {eraserProcessing && (
                            <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-2 pointer-events-none">
                              <Loader2 size={20} className="text-slate-600 animate-spin" />
                              <span className="text-[11px] font-medium text-white">{eraserStatus}</span>
                            </div>
                          )}
                          {/* No overlays — hints moved to right panel */}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="relative flex items-center justify-center rounded-md overflow-hidden"
                        style={showFramedPreview ? {
                          backgroundColor: BACKDROP_COLORS[previewBackdrop],
                        } : selected.bgRemoved ? {
                          backgroundImage: "repeating-conic-gradient(#e2e8f0 0% 25%, #fff 0% 50%)",
                          backgroundSize: "16px 16px",
                        } : {
                          
                        }}
                      >
                        {showFramedPreview ? (
                          <FramedPreview
                            src={selected.src}
                            alt={selected.altText || selected.fileName}
                            outputWidth={selected.outputWidth}
                            outputHeight={selected.outputHeight}
                            settings={selected.frame}
                            fixedSize={selected.fixedSize}
                            format={outputFormat}
                            actualSize={previewActualSize}
                            comparing={comparingFrame}
                            onActualSizeUnavailable={leaveActualSize}
                          />
                        ) : (
                        <img
                          src={selected.src}
                          alt="Preview"
                          className="max-w-full block relative z-[1]"
                          style={{
                            maxHeight: "min(62vh, 660px, calc(100cqh - 96px))",
                            ...(selected.cropApplied ? {
                              boxShadow: "inset 0 0 0 2px rgba(16, 185, 129, 0.3)",
                            } : {}),
                          }}
                        />
                        )}
                        {/* Enhance processing overlay */}
                        {enhancing && (
                          <div className="absolute inset-0 z-[2] overflow-hidden rounded-lg" style={{ isolation: "isolate" }}>
                            <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" style={{ willChange: "auto" }} />
                            <div
                              className="absolute pointer-events-none"
                              style={{
                                willChange: "transform",
                                top: 0, bottom: 0, left: "-50%", width: "50%",
                                background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.06) 30%, rgba(255,255,255,0.15) 50%, rgba(255,255,255,0.06) 70%, transparent 100%)",
                                animation: "shimmer-sweep 1.8s ease-in-out infinite",
                              }}
                            />
                            <div
                              className="absolute top-0 bottom-0 w-[2px] pointer-events-none"
                              style={{
                                willChange: "transform", transform: "translateZ(0)",
                                background: "linear-gradient(180deg, transparent 0%, rgba(59,130,246,0.6) 30%, rgba(59,130,246,0.9) 50%, rgba(59,130,246,0.6) 70%, transparent 100%)",
                                boxShadow: "0 0 12px 4px rgba(59,130,246,0.3)",
                                animation: "scan-line 2.2s ease-in-out infinite",
                              }}
                            />
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none" style={{ willChange: "transform", transform: "translateZ(0)" }}>
                              <div className="w-8 h-8 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20" style={{ animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite" }}>
                                <Wand2 size={16} className="text-white" />
                              </div>
                              <span className="text-[13px] font-medium text-white drop-shadow-lg">
                                {enhanceStatus || "Enhancing..."}
                              </span>
                              {enhanceProgress > 0 && enhanceProgress < 100 && (
                                <div className="w-32 h-1.5 bg-white/20 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-white/80 rounded-full transition-all duration-300"
                                    style={{ width: `${enhanceProgress}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                        {/* BG removal processing overlay — GPU-composited shimmer */}
                        {bgRemoving && (
                          <div className="absolute inset-0 z-[2] overflow-hidden rounded-lg" style={{ isolation: "isolate" }}>
                            {/* Frosted base — separate layer */}
                            <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" style={{ willChange: "auto" }} />
                            {/* Shimmer sweep — GPU layer, uses transform not background-position */}
                            <div
                              className="absolute pointer-events-none"
                              style={{
                                willChange: "transform",
                                top: 0,
                                bottom: 0,
                                left: "-50%",
                                width: "50%",
                                background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.06) 30%, rgba(255,255,255,0.15) 50%, rgba(255,255,255,0.06) 70%, transparent 100%)",
                                animation: "shimmer-sweep 1.8s ease-in-out infinite",
                              }}
                            />
                            {/* Scanning line — GPU layer */}
                            <div
                              className="absolute top-0 bottom-0 w-[2px] pointer-events-none"
                              style={{
                                willChange: "transform",
                                transform: "translateZ(0)",
                                background: "linear-gradient(180deg, transparent 0%, rgba(168,85,247,0.6) 30%, rgba(168,85,247,0.9) 50%, rgba(168,85,247,0.6) 70%, transparent 100%)",
                                boxShadow: "0 0 12px 4px rgba(168,85,247,0.3)",
                                animation: "scan-line 2.2s ease-in-out infinite",
                              }}
                            />
                            {/* Status — separate compositing layer */}
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none" style={{ willChange: "transform", transform: "translateZ(0)" }}>
                              <div className="w-8 h-8 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20" style={{ animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite" }}>
                                <Sparkles size={16} className="text-white" />
                              </div>
                              <span className="text-[13px] font-medium text-white drop-shadow-lg">
                                {bgProgress || "Removing background..."}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {mode !== "crop" && mode !== "erase" && (
                    <p className="mt-3 text-[11.5px] text-slate-400 tabular-nums">
                      <span className="font-semibold text-slate-100">{selected.blockLabel || (selected.cropApplied ? "Cropped" : "Original")}</span>
                      {" · "}{selectedFrameLayout?.fileWidth ?? selected.outputWidth} × {selectedFrameLayout?.fileHeight ?? selected.outputHeight} px
                    </p>
                  )}
                </div>
              </div>
              <div className="relative z-[1] flex-shrink-0">
                    {showFramedPreview && (
                      <PreviewControls
                        backdrop={previewBackdrop}
                        onBackdropChange={setPreviewBackdrop}
                        actualSize={previewActualSize}
                        onActualSizeChange={setPreviewActualSize}
                        comparing={comparingFrame}
                        onComparingChange={setComparingFrame}
                      />
                    )}
                    {mode === "crop" && !selected.cropApplied && (
                      <p className="px-5 pb-1 text-center text-[12px] text-slate-400">Drag the photo to frame it, then apply.</p>
                    )}
                    {mode === "crop" && !selected.cropApplied && (
                      <div className="flex items-center gap-3 px-5 py-3 border-t border-white/10">
                        <ZoomIn size={14} className="text-slate-400 flex-shrink-0" />
                        <input
                          type="range"
                          min={1} max={3} step={0.05}
                          value={zoom}
                          onChange={(e) => setZoom(Number(e.target.value))}
                          className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-600 rounded-full appearance-none cursor-pointer
                                     [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
                                     [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-emerald-500 [&::-webkit-slider-thumb]:cursor-pointer"
                        />
                        <span className="text-[11px] text-slate-400 font-mono w-8 text-right">
                          {zoom.toFixed(1)}x
                        </span>
                        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />
                        <button
                          onClick={handleApplyCrop}
                          disabled={applyingCrop || !croppedAreaPixels}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium
                                     bg-[#C41230] text-white hover:bg-[#a50e27]
                                     disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {applyingCrop ? (
                            <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <Scissors size={13} />
                          )}
                          Apply Crop
                        </button>
                      </div>
                    )}
              </div>
              <div data-tour="batch" className="relative z-[1] flex-shrink-0 border-t border-white/10 bg-black/30 px-4 py-3 overflow-x-auto">
                    <div className="flex items-center gap-2">
                      {images.map((img) => (
                        <div
                          key={img.id}
                          draggable
                          onDragStart={() => handleFilmDragStart(img.id)}
                          onDragOver={(e) => handleFilmDragOver(e, img.id)}
                          onDragEnd={handleFilmDragEnd}
                          onClick={() => selectImage(img.id)}
                          className={`relative group flex-shrink-0 rounded-lg overflow-hidden border-2 transition-all duration-150 cursor-pointer
                            ${dragItemId === img.id ? "opacity-40" : ""}
                            ${img.id === selectedId
                              ? "border-white shadow-lg shadow-black/40"
                              : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                            }`}
                          style={{ width: 60, height: 60 }}
                        >
                          <img
                            src={img.src}
                            alt={img.fileName}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-0.5 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-70 transition-opacity">
                            <GripVertical size={10} className="text-white drop-shadow-md" />
                          </div>
                          {img.converted && (
                            <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0c0e13] flex items-center justify-center">
                              <Check size={10} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          {img.cropApplied && !img.converted && (
                            <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0c0e13] flex items-center justify-center">
                              <Crop size={9} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          {img.enhanced && !img.converted && !img.cropApplied && !img.bgRemoved && (
                            <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0c0e13] flex items-center justify-center">
                              <Wand2 size={9} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          {img.bgRemoved && !img.converted && !img.cropApplied && (
                            <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0c0e13] flex items-center justify-center">
                              <Sparkles size={9} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); removeImage(img.id) }}
                            className="absolute top-1 left-1 w-4 h-4 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X size={10} className="text-white" />
                          </button>
                          {(() => {
                            const w = workStateOf(img)
                            if (!w) return null
                            const look = {
                              saving: { t: `Saving to ${libraryName}`, c: "bg-black/60", i: <Loader2 size={9} className="text-white animate-spin" strokeWidth={3} /> },
                              failed: { t: `Not saved to ${libraryName}. Select it and press Retry.`, c: "bg-amber-500", i: <AlertCircle size={9} className="text-white" strokeWidth={3} /> },
                              unsaved: { t: "Unsaved changes", c: "bg-[#C41230] ring-2 ring-white", i: null },
                              saved: { t: `Saved in ${libraryName}`, c: "bg-emerald-600", i: <Check size={9} className="text-white" strokeWidth={3} /> },
                            }[w]
                            return (
                              <div data-thumb-work={w} title={look.t} aria-label={look.t} className={`absolute bottom-[18px] left-1 ${w === "unsaved" ? "w-2.5 h-2.5" : "w-4 h-4"} rounded-full ${look.c} flex items-center justify-center`}>
                                {look.i}
                              </div>
                            )
                          })()}
                          {isFrameActive(img.frame) && (
                            <div
                              title="Border or shadow on"
                              className="absolute bottom-[18px] right-1 w-4 h-4 rounded-full bg-[#0c0e13] flex items-center justify-center"
                            >
                              <Square size={9} className="text-white" strokeWidth={3} />
                            </div>
                          )}
                          {img.fileName.includes("-mobile") && (
                            <div className={`absolute bottom-[18px] ${library ? "left-[22px]" : "left-1"} px-1 py-px rounded bg-[#0c0e13]/80 text-[7px] font-bold text-white leading-tight`}>
                              M
                            </div>
                          )}
                          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent px-1 py-0.5">
                            <p className="text-[8px] text-white truncate font-medium">
                              {img.fileName}
                            </p>
                          </div>
                        </div>
                      ))}

                      {/* Add more */}
                      <button
                        onClick={() => addInputRef.current?.click()}
                        className="flex-shrink-0 w-[60px] h-[60px] rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 flex flex-col items-center justify-center gap-0.5 transition-colors"
                      >
                        <Plus size={18} className="text-slate-400 dark:text-slate-500" />
                        <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">Add</span>
                      </button>
                      <input
                        ref={addInputRef}
                        type="file"
                        accept="image/*,.heic,.heif"
                        multiple
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      {library && images.length > 0 && (
                        <div data-work-summary className="flex-shrink-0 ml-2 pl-4 border-l border-white/10 flex items-center gap-3 text-[12px] text-white/70 whitespace-nowrap">
                          <span>
                            {work.saving > 0
                              ? <span className="inline-flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Saving {work.saving} to {libraryName}...</span>
                              : <span className="inline-flex items-center gap-1.5"><Check size={12} className="text-emerald-400" /> {work.inLibrary} in {libraryName}</span>}
                            {work.unsaved > 0 && <span className="text-white"> · {work.unsaved} with unsaved changes</span>}
                            {work.failed > 0 && <span className="text-amber-300"> · {work.failed} not saved</span>}
                          </span>
                          {work.unsaved + work.failed > 0 && (
                            <button
                              type="button"
                              onClick={work.unsaved + work.failed === 1 && selected && needsSave(selected) ? handleSaveToLibrary : handleSaveAllToLibrary}
                              disabled={savingToLibrary || converting}
                              className="h-7 px-3 rounded-lg text-[12px] font-semibold text-white bg-[#C41230] hover:bg-[#a50e27] disabled:opacity-60"
                            >
                              {savingToLibrary ? "Saving..." : work.unsaved + work.failed === 1 ? "Save" : `Save all ${work.unsaved + work.failed}`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
              </div>
            </section>

            {/* RIGHT: how it looks and how it exports */}
            <aside data-tour="inspector" className="tk-panel order-3 lg:order-none lg:pb-14 bg-white dark:bg-slate-900 border-l border-black/[0.07] dark:border-white/[0.08] lg:overflow-y-auto">
              <div className="lg:sticky lg:top-0 z-10 px-4 pt-4 pb-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-black/[0.07] dark:border-white/[0.08]">
              <div className="p-3 rounded-[13px] bg-[#f6f5f2] dark:bg-slate-800/60 ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08] flex items-center gap-3">
                <span className="w-[42px] h-[42px] rounded-[10px] bg-white dark:bg-slate-900 ring-1 ring-black/[0.07] dark:ring-white/[0.08] grid place-items-center flex-shrink-0">
                  <SizeGlyph w={selected.outputWidth || 1} h={selected.outputHeight || 1} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                    {selected.blockLabel || (selected.cropApplied ? "Custom crop" : selected.fixedSize ? "Framing" : "Original")}
                  </span>
                  <span className="block text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedFrameLayout?.fileWidth ?? selected.outputWidth} × {selectedFrameLayout?.fileHeight ?? selected.outputHeight} px
                    {selected.cropApplied && (
                      <button type="button" onClick={handleUndoCrop} className="ml-2 font-medium text-slate-700 dark:text-slate-200 underline underline-offset-2">Reframe</button>
                    )}
                  </span>
                </span>
              </div>
              {selected.fixedSize && tooSmallFor(selected.outputWidth, selected.outputHeight) && (
                <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-snug text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={12} className="flex-shrink-0 mt-[2px]" aria-label="Photo is smaller than this size" />
                  <span>Your photo is {selected.naturalWidth} × {selected.naturalHeight}, smaller than this size, so it may look soft.</span>
                </p>
              )}
              </div>
                    {/* Eraser controls (shown in erase mode) */}
                    {mode === "erase" && (
                      <div className="tk-sec space-y-3">
                        <Label className="text-[12px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Eraser size={12} />
                          Brush Size
                        </Label>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setEraserBrush(s => Math.max(5, s - 8))} className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
                            <Minus size={13} />
                          </button>
                          <input
                            type="range" min={5} max={200} value={eraserBrush}
                            onChange={(e) => setEraserBrush(parseInt(e.target.value, 10))}
                            className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-600 rounded-full appearance-none cursor-pointer
                              [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
                              [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#C41230] [&::-webkit-slider-thumb]:cursor-pointer"
                          />
                          <span className="text-[12px] font-mono text-slate-500 w-8 text-right">{eraserBrush}</span>
                          <button onClick={() => setEraserBrush(s => Math.min(200, s + 8))} className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
                            <Plus size={13} />
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={eraserUndo}
                            disabled={eraserUndoRef.current.length === 0}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 bg-slate-100 dark:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <Undo2 size={13} />
                            Undo
                          </button>
                          <button
                            onClick={eraserDone}
                            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                          >
                            <Check size={13} />
                            Done Erasing
                          </button>
                        </div>

                        {/* Eraser engine status */}
                        {eraserModelLoading && (
                          <div className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <Loader2 size={12} className="text-[#C41230] animate-spin flex-shrink-0" />
                              <span className="text-[11.5px] text-slate-600 dark:text-slate-300">{eraserModelStatus || "Getting the eraser ready"}</span>
                            </div>
                            <div className="h-1 rounded-full bg-black/[0.08] dark:bg-white/10 overflow-hidden">
                              <div className="h-full rounded-full bg-[#C41230] transition-[width] duration-300" style={{ width: `${Math.max(3, eraserModelProgress)}%` }} />
                            </div>
                            <p className="text-[10.5px] leading-snug text-slate-400 dark:text-slate-500">One-time download. You can start painting now, it fills as soon as it is ready.</p>
                          </div>
                        )}
                        {eraserModelFailed && !eraserModelLoading && (
                          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10">
                            <AlertTriangle size={12} className="text-amber-600 flex-shrink-0 mt-0.5" />
                            <span className="text-[11px] leading-snug text-amber-800 dark:text-amber-300">The full eraser could not start in this browser, so a basic fill is used. It works best on small marks.</span>
                          </div>
                        )}

                        {/* Status toast */}
                        {eraserStatus && (
                          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                            <span className="text-[11px] text-slate-900 dark:text-slate-200">{eraserStatus}</span>
                          </div>
                        )}

                        <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
                          Paint over what you want gone &middot; <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px]">[</kbd> <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px]">]</kbd> brush size &middot; <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px]">Esc</kbd> done
                        </p>
                      </div>
                    )}
                    <ToolkitSection id="format" title="Format and quality" defaultOpen summary={<>{outputFormat === "webp" ? "WebP" : outputFormat.toUpperCase()}{outputFormat !== "png" ? ` · ${quality}%` : ""}</>}>
                    {formatChoices.length > 1 ? (
                    <div>
                      <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                        {formatChoices.map((fmt) => (
                          <button
                            key={fmt}
                            onClick={() => setOutputFormat(fmt)}
                            className={`flex-1 py-2 rounded-lg text-[13px] font-medium transition-all ${
                              outputFormat === fmt
                                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                            }`}
                          >
                            {fmt.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      {selected.bgRemoved && outputFormat === "jpeg" && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mt-2">
                          <AlertCircle size={11} />
                          JPEG doesn't support transparency
                        </p>
                      )}
                    </div>
                    ) : (
                      <p className="flex items-center gap-2 text-[12.5px] text-slate-500 dark:text-slate-400">
                        <span className="px-2 h-6 inline-flex items-center rounded-[7px] bg-slate-50 dark:bg-slate-800 ring-1 ring-inset ring-black/[0.08] dark:ring-white/10 text-[12px] font-semibold text-slate-700 dark:text-slate-200">{outputFormat === "webp" ? "WebP" : outputFormat.toUpperCase()}</span>
                        Set for your site
                      </p>
                    )}
                    {outputFormat !== "png" && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-2">
                          <Label className="text-[12px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            Quality
                          </Label>
                          <span className="text-[13px] font-mono font-medium text-slate-700 dark:text-slate-300">
                            {quality}%
                          </span>
                        </div>
                        <input
                          type="range" min={1} max={100}
                          value={quality}
                          onChange={(e) => setQuality(Number(e.target.value))}
                          className="w-full h-1.5 bg-slate-200 dark:bg-slate-600 rounded-full appearance-none cursor-pointer
                                     [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
                                     [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-emerald-500 [&::-webkit-slider-thumb]:cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                          <span>Smaller file</span>
                          <span>Higher quality</span>
                        </div>
                      </div>
                    )}
                    </ToolkitSection>
                    <ToolkitSection id="details" title="Name and file size" defaultOpen summary={selected.convertedSize ? formatBytes(selected.convertedSize) : formatBytes(selected.originalSize)}>
                    <div className="space-y-2">

                      {/* Editable file name */}
                      {naming && (
                        <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 -mt-1 mb-2">
                          Name it {naming.hint ? <span className="font-medium">{naming.hint.toLowerCase()}</span> : "by page and content"}
                          {naming.example ? <>, for example <span className="font-mono">{naming.example}</span></> : null}. Click the name to rename.
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-y-1.5 text-[12px]">
                        <span className="text-slate-400 dark:text-slate-500">Source</span>
                        <span className="text-slate-700 dark:text-slate-300 text-right font-mono">
                          {selected.originalFormat}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500">Original size</span>
                        <span className="text-slate-700 dark:text-slate-300 text-right font-mono">
                          {formatBytes(selected.originalSize)}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500">Original dims</span>
                        <span className="text-slate-700 dark:text-slate-300 text-right font-mono">
                          {selected.naturalWidth}×{selected.naturalHeight}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500">Output dims</span>
                        <span className="text-slate-900 dark:text-slate-200 text-right font-mono font-medium">
                          {selectedFrameLayout?.fileWidth ?? selected.outputWidth}×{selectedFrameLayout?.fileHeight ?? selected.outputHeight}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500">Output format</span>
                        <span className="text-slate-900 dark:text-slate-200 text-right font-mono font-medium">
                          {outputFormat.toUpperCase()}
                        </span>
                        {selected.converted && selected.convertedSize != null && (
                          <>
                            <span className="text-slate-400 dark:text-slate-500">Output size</span>
                            <span className="text-slate-900 dark:text-slate-200 text-right font-mono font-medium">
                              {formatBytes(selected.convertedSize)}
                            </span>
                            {/* A border and shadow can make the file bigger than the original. */}
                            <span className="text-slate-400 dark:text-slate-500">
                              {selected.convertedSize > selected.originalSize ? "File size" : "Savings"}
                            </span>
                            <span className="text-slate-900 dark:text-slate-200 text-right font-mono font-medium">
                              {selected.convertedSize > selected.originalSize
                                ? `${Math.round((selected.convertedSize / selected.originalSize - 1) * 100)}% larger`
                                : `${Math.round((1 - selected.convertedSize / selected.originalSize) * 100)}% smaller`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    </ToolkitSection>
                    <ToolkitSection id="frame" flush title="Border and shadow" summary={[selected.frame.borderOn && "Border", selected.frame.shadowOn && "Shadow"].filter(Boolean).join(" and ") || "Off"}>
              <div className="[&>div]:!rounded-none [&>div]:!border-0 [&>div]:!shadow-none [&>div]:!bg-transparent [&>div]:!pt-0 [&>div>label:first-child]:hidden px-0.5">
                    {/* Border and shadow */}
                    {frameToolsAvailable ? (
                      <BorderShadowCard
                        frame={selected.frame}
                        layout={selectedFrameLayout}
                        outputWidth={selected.outputWidth}
                        outputHeight={selected.outputHeight}
                        format={outputFormat}
                        imageCount={images.length}
                        isCutout={selected.bgRemoved}
                        edgeBright={edgeBright}
                        onChange={updateFrame}
                        onReset={resetFrame}
                        onApplyToAll={applyFrameToAll}
                      />
                    ) : selectedFrameLayout && (
                      <p className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-[12px] text-slate-500 dark:text-slate-400">
                        Border and shadow are hidden while you work on the image. They come back when you finish.
                      </p>
                    )}
              </div>
                    </ToolkitSection>
                    <ToolkitSection id="background" title="Background" summary={selected.bgRemoved ? "Removed" : "Original"}>
                    <div>
                      {selected.bgRemoved ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08]">
                            <Check size={13} className="text-slate-600 flex-shrink-0" />
                            <span className="text-[12px] font-medium text-slate-900 dark:text-slate-200">
                              Background removed
                            </span>
                            <button
                              onClick={handleUndoBgRemoval}
                              className="ml-auto text-[11px] font-medium text-slate-600 dark:text-slate-200 hover:underline"
                            >
                              Restore
                            </button>
                          </div>
                          {bgNeedsAlphaWarning && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                              <AlertCircle size={11} />
                              Use WebP or PNG to preserve transparency
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            onClick={handleRemoveBg}
                            disabled={bgRemoving}
                            className="w-full flex items-center justify-center gap-2 h-9 rounded-xl text-[13px] font-medium bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                          >
                            {bgRemoving ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                {bgProgress || "Processing..."}
                              </>
                            ) : (
                              <>
                                <Sparkles size={14} />
                                Remove Background
                              </>
                            )}
                          </button>
                          {bgError && (
                            <p className="text-[11px] text-red-500 dark:text-red-400 flex items-center gap-1.5">
                              <AlertCircle size={11} />
                              {bgError}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                            Runs locally, no upload, no API cost
                          </p>
                        </div>
                      )}
                    </div>
                    </ToolkitSection>
                    {enhanceAllowed && (
                    <ToolkitSection id="enhance" title="Enhance" summary={selected.enhanced ? (selected.enhanceLabel || "Enhanced") : "Off"}>
                    <div>

                      <div className="space-y-2">
                        {/* Applied-enhancement chip with undo for the most recent op.
                            Selector stays available so ops can be stacked (e.g. denoise → upscale). */}
                        {selected.enhanced && (
                          <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08]">
                            <Check size={13} className="text-slate-600 flex-shrink-0" />
                            <span className="text-[12px] font-medium text-slate-900 dark:text-slate-200">
                              {selected.enhanceLabel || "Enhanced"}
                            </span>
                            <button
                              onClick={handleUndoEnhance}
                              disabled={enhancing}
                              className="ml-auto text-[11px] font-medium text-slate-600 dark:text-slate-200 hover:underline disabled:opacity-50"
                            >
                              Undo last
                            </button>
                          </div>
                        )}

                        <Select value={enhanceOp} onValueChange={setEnhanceOp}>
                          <SelectTrigger className="w-full text-[13px]">
                            <SelectValue placeholder={selected.enhanced ? "Apply another..." : "Choose enhancement..."} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectLabel>Upscale</SelectLabel>
                              {ENHANCE_OPS.filter((o) => o.category === "upscale").map((o) => (
                                <SelectItem key={o.id} value={o.id}>
                                  {o.label}: {o.desc}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                            <SelectGroup>
                              <SelectLabel>Quality Fix</SelectLabel>
                              {ENHANCE_OPS.filter((o) => o.category === "enhance" && !(isPortal && PORTAL_HIDDEN_ENHANCE.has(o.id))).map((o) => (
                                <SelectItem key={o.id} value={o.id}>
                                  {o.label}: {o.desc}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>

                        <button
                          onClick={handleEnhance}
                          disabled={!enhanceOp || enhancing}
                          className="w-full flex items-center justify-center gap-2 h-9 rounded-xl text-[13px] font-medium
                                     bg-[#0c0e13] hover:bg-black dark:bg-white dark:text-[#0c0e13] dark:hover:bg-slate-200
                                     text-white shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                        >
                          {enhancing ? (
                            <>
                              <Loader2 size={14} className="animate-spin" />
                              {enhanceStatus || `Enhancing... ${enhanceProgress}%`}
                            </>
                          ) : (
                            <>
                              <Wand2 size={14} />
                              {enhanceOp
                                ? ENHANCE_OPS.find((o) => o.id === enhanceOp)?.label || "Enhance"
                                : selected.enhanced ? "Apply another" : "Select & Enhance"}
                            </>
                          )}
                        </button>

                        {enhancing && enhanceProgress > 0 && (
                          <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#C41230] rounded-full transition-all duration-300"
                              style={{ width: `${enhanceProgress}%` }}
                            />
                          </div>
                        )}

                        {enhanceError && (
                          <p className="text-[11px] text-red-500 dark:text-red-400 flex items-center gap-1.5">
                            <AlertCircle size={11} />
                            {enhanceError}
                          </p>
                        )}

                        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                          Processed on our servers, may take 10 to 30 seconds. Apply one at a time.
                        </p>
                      </div>
                    </div>
                    </ToolkitSection>
                    )}
                    {altTextAllowed && (
                    <ToolkitSection id="alt" title="Alt text" summary={selected.altText.trim() ? "Written" : "None yet"}>
                    <div>
                      <div className="flex justify-end mb-2">
                        <button
                          onClick={() => generateAltText(selected.id)}
                          disabled={selected.altTextGenerating}
                          className="text-[11px] font-medium text-slate-600 hover:text-[#C41230] dark:text-slate-200 dark:hover:text-white disabled:opacity-50 flex items-center gap-1 transition-colors"
                        >
                          {selected.altTextGenerating ? (
                            <><Loader2 size={10} className="animate-spin" /> Generating...</>
                          ) : (
                            <><Sparkles size={10} /> AI Generate</>
                          )}
                        </button>
                      </div>
                      <textarea
                        value={selected.altText}
                        onChange={(e) => updateImage(selected.id, { altText: e.target.value })}
                        placeholder="Describe this image for accessibility..."
                        rows={2}
                        className="w-full text-[12px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-[#C41230]/30 focus:border-[#C41230]/60 resize-none placeholder:text-slate-300 dark:placeholder:text-slate-600 transition-all"
                      />
                      {selected.altText && (
                        <p className="text-[10px] text-slate-400 mt-1">{selected.altText.length} characters</p>
                      )}
                    </div>
                    </ToolkitSection>
                    )}
                    <div className="tk-sec space-y-2">
                      {outputFormat === "webp" &&
                        !exportNotice &&
                        exportFormatFor(
                          "webp",
                          selectedFrameLayout?.fileWidth ?? selected.outputWidth,
                          selectedFrameLayout?.fileHeight ?? selected.outputHeight
                        ) !== "webp" && (
                          <p className="text-[12px] leading-snug text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                            <Info size={13} className="flex-shrink-0 mt-0.5" />
                            <span>
                              This one will save as PNG: WebP cannot go past {WEBP_MAX_SIDE.toLocaleString()} pixels on a side.
                            </span>
                          </p>
                        )}
                      {exportNotice && (
                        <p role="status" className="text-[12px] leading-snug text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
                          <Info size={13} className="flex-shrink-0 mt-0.5" />
                          <span>{exportNotice}</span>
                        </p>
                      )}
                      {exportError && (
                        <p role="alert" className="text-[12px] leading-snug text-red-600 dark:text-red-400 flex items-start gap-1.5">
                          <AlertCircle size={13} className="flex-shrink-0 mt-0.5" />
                          <span>{exportError}</span>
                        </p>
                      )}
                      {library && (
                        <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 text-center">
                          {selected.blockLabel ? `${selected.blockLabel} · ` : ""}The original is always kept. You can reopen and change this later.
                        </p>
                      )}
                      {library && selected.src !== selected.originalSrc && (
                        <button
                          type="button"
                          onClick={handleRevertToOriginal}
                          className="w-full text-[11px] font-medium text-slate-500 hover:text-[#C41230] dark:text-slate-400 py-1"
                        >
                          Start over from the original
                        </button>
                      )}

                      {/* Multi-size export */}
                      <button
                        onClick={() => setMultiSizeOpen(!multiSizeOpen)}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-[#C41230] dark:hover:text-white transition-colors"
                      >
                        <Copy size={11} />
                        Export multiple sizes{exportSizes.length > 0 && ` (${exportSizes.length})`}
                        <ChevronDown
                          size={11}
                          className={`transition-transform duration-200 ${multiSizeOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {multiSizeOpen && (
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-3 animate-in slide-in-from-top-2 duration-200">
                          {/* Size list */}
                          {exportSizes.length > 0 && (
                            <div className="space-y-1.5">
                              {exportSizes.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/50"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="text-[12px] font-mono font-medium text-slate-700 dark:text-slate-300">
                                      {s.w}×{s.h}
                                    </span>
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                      {s.label}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => removeExportSize(s.id)}
                                    className="text-slate-300 hover:text-red-400 dark:text-slate-600 dark:hover:text-red-400 transition-colors"
                                  >
                                    <X size={12} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Add from preset */}
                          <Select value="" onValueChange={addExportSizeFromPreset}>
                            <SelectTrigger className="w-full text-[12px] h-8">
                              <SelectValue placeholder="Add size from preset..." />
                            </SelectTrigger>
                            <SelectContent>
                              {presetGroups.map((group) => (
                                <SelectGroup key={group.label}>
                                  <SelectLabel>{group.label}</SelectLabel>
                                  {group.presets.map((p) => {
                                    const key = buildPresetKey(group.label, p.label)
                                    return (
                                      <SelectItem key={key} value={key}>
                                        {p.label} · {p.width}×{p.height}
                                      </SelectItem>
                                    )
                                  })}
                                </SelectGroup>
                              ))}
                            </SelectContent>
                          </Select>

                          {/* Manual size input */}
                          <div className="flex gap-1.5 items-end">
                            <div className="flex-1">
                              <Input
                                id="ms-w"
                                type="number"
                                min={1}
                                placeholder="W"
                                className="text-[12px] h-8"
                              />
                            </div>
                            <span className="pb-1.5 text-slate-300 dark:text-slate-600 text-[11px]">×</span>
                            <div className="flex-1">
                              <Input
                                id="ms-h"
                                type="number"
                                min={1}
                                placeholder="H"
                                className="text-[12px] h-8"
                              />
                            </div>
                            <button
                              onClick={() => {
                                const wEl = document.getElementById("ms-w") as HTMLInputElement
                                const hEl = document.getElementById("ms-h") as HTMLInputElement
                                const w = parseInt(wEl?.value) || 0
                                const h = parseInt(hEl?.value) || 0
                                if (w > 0 && h > 0) {
                                  addExportSize(w, h, "Custom")
                                  wEl.value = ""
                                  hEl.value = ""
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-[#C41230] dark:hover:text-white transition-colors"
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          {/* Download multi-size ZIP */}
                          {exportSizes.length > 0 && (
                            <Button
                              onClick={handleDownloadMultiSize}
                              disabled={converting}
                              className="w-full h-9 bg-[#0c0e13] hover:bg-black dark:bg-white dark:text-[#0c0e13] dark:hover:bg-slate-200 text-white font-medium rounded-xl shadow-sm transition-all text-[13px]"
                            >
                              {converting && convertProgress > 0 ? (
                                <span className="flex items-center gap-2">
                                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                  Exporting {convertProgress}/{exportSizes.length + 1}...
                                </span>
                              ) : (
                                <span className="flex items-center gap-2">
                                  <Archive size={14} />
                                  Download {exportSizes.length + 1} sizes as ZIP
                                </span>
                              )}
                            </Button>
                          )}
                        </div>
                      )}

                      {images.length > 1 && (
                        <Button
                          onClick={handleDownloadAll}
                          disabled={converting}
                          variant="outline"
                          className="w-full h-10 rounded-xl font-medium"
                        >
                          {converting && convertProgress > 0 && !multiSizeOpen ? (
                            <span className="flex items-center gap-2">
                              <div className="w-4 h-4 border-2 border-slate-300 border-t-[#0c0e13] dark:border-white/20 dark:border-t-white rounded-full animate-spin" />
                              Converting {convertProgress}/{images.length}...
                            </span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <Archive size={15} />
                              Download All as ZIP ({images.length})
                            </span>
                          )}
                        </Button>
                      )}

                      {library && work.unsaved + work.failed > 1 && (
                        <Button
                          onClick={handleSaveAllToLibrary}
                          disabled={savingToLibrary || converting}
                          variant="outline"
                          className="w-full h-10 rounded-xl font-medium"
                        >
                          <span className="flex items-center gap-2">
                            <Save size={15} />
                            {savingToLibrary ? `Saving ${convertProgress}/${work.unsaved + work.failed}...` : `Save all ${work.unsaved + work.failed} changes to ${libraryName}`}
                          </span>
                        </Button>
                      )}
                    </div>
              {images.length > 0 && (
                <div className="tk-sec">
                    {/* Summary bar */}
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[12px] text-slate-400 dark:text-slate-500">
                        {images.length} image{images.length !== 1 ? "s" : ""}
                        {convertedCount > 0 && (
                          <span className="text-slate-600 ml-1.5">
                            · {convertedCount} converted
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-3">
                        {images.length > 1 && (
                          <button
                            onClick={() => { setBatchRenameOpen(!batchRenameOpen); handleBatchRenameReset() }}
                            className={`text-[11px] font-medium transition-colors flex items-center gap-1 ${
                              batchRenameOpen
                                ? "text-slate-900 dark:text-slate-200"
                                : "text-slate-400 hover:text-[#C41230] dark:hover:text-white"
                            }`}
                          >
                            <TextCursorInput size={11} />
                            Batch Rename
                          </button>
                        )}
                        <button
                          onClick={handleClearAll}
                          className="text-[11px] text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors flex items-center gap-1"
                        >
                          <Trash2 size={11} />
                          Clear all
                        </button>
                      </div>
                    </div>

                    {/* Batch Rename Panel */}
                    {batchRenameOpen && images.length > 1 && (
                      <div className="mt-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden animate-in slide-in-from-top-2 duration-200">
                        {/* Header */}
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <TextCursorInput size={14} className="text-slate-600" />
                            <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                              Batch Rename
                            </span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              {images.length} files
                            </span>
                          </div>
                          <button
                            onClick={() => setBatchRenameOpen(false)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        <div className="p-4 space-y-4">
                          {/* Pattern builder */}
                          <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
                            <div>
                              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">
                                Name
                              </label>
                              <input
                                type="text"
                                value={renamePrefix}
                                onChange={(e) => setRenamePrefix(e.target.value)}
                                placeholder="e.g. campus-tour"
                                autoFocus
                                className="w-full h-9 px-3 text-[13px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600 outline-none focus:ring-2 focus:ring-[#C41230]/30 focus:border-[#C41230]/60 transition-all"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">
                                Sep
                              </label>
                              <div className="flex h-9 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                {(["-", "_", " "] as const).map((sep) => (
                                  <button
                                    key={sep}
                                    onClick={() => setRenameSeparator(sep)}
                                    className={`w-9 h-full text-[13px] font-mono transition-colors ${
                                      renameSeparator === sep
                                        ? "bg-[#0c0e13] text-white"
                                        : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                                    }`}
                                  >
                                    {sep === " " ? "␣" : sep}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">
                                Start
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={renameStartNum}
                                onChange={(e) => setRenameStartNum(Math.max(0, parseInt(e.target.value) || 0))}
                                className="w-16 h-9 px-2 text-[13px] text-center font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#C41230]/30 focus:border-[#C41230]/60 transition-all"
                              />
                            </div>
                          </div>

                          {/* Options row */}
                          <div className="flex items-center gap-4">
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={renameZeroPad}
                                onChange={(e) => setRenameZeroPad(e.target.checked)}
                                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-slate-600 focus:ring-[#C41230]/30"
                              />
                              <span className="text-[12px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <Hash size={11} />
                                Zero-pad numbers
                              </span>
                            </label>
                          </div>

                          {/* Live preview */}
                          <div>
                            <div className="flex items-center gap-1.5 mb-2">
                              <Eye size={11} className="text-slate-400" />
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                Preview
                              </span>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 max-h-[140px] overflow-y-auto">
                              {images.map((img, i) => (
                                <div
                                  key={img.id}
                                  className={`flex items-center gap-3 px-3 py-1.5 text-[12px] ${
                                    i !== images.length - 1 ? "border-b border-slate-100 dark:border-slate-700/30" : ""
                                  }`}
                                >
                                  <img src={img.src} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0" />
                                  <span className="text-slate-400 dark:text-slate-500 truncate flex-1 font-mono">
                                    {img.fileName}
                                  </span>
                                  <ArrowRightLeft size={10} className="text-slate-300 dark:text-slate-600 flex-shrink-0" />
                                  <span className={`truncate flex-1 font-mono font-medium text-right ${
                                    renamePrefix.trim()
                                      ? "text-slate-900 dark:text-slate-200"
                                      : "text-slate-300 dark:text-slate-600"
                                  }`}>
                                    {batchRenamePreview[i]}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2">
                            <button
                              onClick={handleBatchRenameApply}
                              disabled={!renamePrefix.trim()}
                              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium bg-[#0c0e13] text-white hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                            >
                              <Check size={14} />
                              Rename {images.length} Files
                            </button>
                            <button
                              onClick={handleBatchRenameReset}
                              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                            >
                              <RotateCcw size={12} />
                              Reset
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                </div>
              )}
            </aside>
          </div>
        </>
      ) : (
        /* Start: one obvious way in */
        <div className="flex-1 overflow-y-auto px-6 py-10 lg:py-14">
          <div className="w-full max-w-[880px] mx-auto">
            <div className="tk-rise flex items-center justify-between mb-1"><p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.1em] uppercase text-[#C41230]"><span className="w-5 h-px bg-[#C41230]" />Image Toolkit</p>{tourButton}</div>
            <h1 className="tk-rise text-[34px] sm:text-[40px] leading-[1.06] tracking-[-0.035em] font-semibold text-[#0c0e13] dark:text-white" style={{ animationDelay: "40ms" }}>Get a photo ready for your site</h1>
            <p className="tk-rise text-[15.5px] text-slate-500 dark:text-slate-400 mt-3 mb-7" style={{ animationDelay: "80ms" }}>
              {hasClientSizes ? "Add a photo, pick where it goes, and we size it exactly." : "Convert, crop, erase and remove backgrounds. Add a photo to start."}
            </p>
            <div className="tk-rise rounded-[24px] bg-white dark:bg-slate-900 p-2 ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-[0_1px_1px_rgba(12,14,19,.03),0_2px_4px_rgba(12,14,19,.03),0_24px_48px_-24px_rgba(12,14,19,.22)]" style={{ animationDelay: "120ms" }}>
              <div
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click() } }}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-[1.5px] border-dashed px-6 pt-14 pb-12 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C41230]/15 ${
                  isDragging
                    ? "border-[#C41230] bg-[#C41230]/[0.06] scale-[0.995]"
                    : "group/drop border-black/15 dark:border-white/20 hover:border-[#C41230]/70 bg-[radial-gradient(70%_90%_at_50%_0%,rgba(196,18,48,.07),transparent_70%)]"
                }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-[#23252e] to-[#0c0e13] dark:from-white dark:to-slate-200 text-white dark:text-slate-900 grid place-items-center mx-auto mb-5 shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_14px_28px_-10px_rgba(12,14,19,.55)] transition-transform duration-300 group-hover/drop:-translate-y-1">
                  <Upload size={22} strokeWidth={1.8} />
                </div>
                <h2 className="text-[20px] tracking-[-0.025em] font-semibold text-[#0c0e13] dark:text-white">Drop photos here</h2>
                {library ? (
                  <p className="text-[13.5px] text-slate-500 dark:text-slate-400 mt-1 mb-5 max-w-[380px] mx-auto">
                    <span className="font-medium text-slate-700 dark:text-slate-200">Each photo is saved to {libraryName} as soon as you add it.</span> JPEG, PNG, WebP, HEIC or GIF, several at once.
                  </p>
                ) : (
                  <p className="text-[13.5px] text-slate-500 dark:text-slate-400 mt-1 mb-5">JPEG, PNG, WebP, HEIC or GIF. Add several at once.</p>
                )}
                <span className="inline-flex items-center h-10 px-5 rounded-[11px] bg-gradient-to-b from-[#23252e] to-[#0c0e13] dark:from-white dark:to-slate-200 text-white dark:text-slate-900 text-[13.5px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_8px_18px_-8px_rgba(12,14,19,.6)]">Choose from your computer</span>
              </div>
            </div>
            {(toolkit.libraryHref || !isPortal) && (
              <div className="tk-rise grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" style={{ animationDelay: "170ms" }}>
                {toolkit.libraryHref && (
                  <Link to={toolkit.libraryHref} className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 ring-1 ring-black/[0.07] dark:ring-white/[0.08] hover:ring-black/15 hover:shadow-md hover:-translate-y-px transition-all">
                    <span className="w-10 h-10 rounded-[10px] bg-slate-100 dark:bg-slate-800 grid place-items-center text-slate-700 dark:text-slate-200 flex-shrink-0"><Layers size={18} /></span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-slate-900 dark:text-white">Pick from {libraryName}</span>
                      <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">Open a saved photo and change it</span>
                    </span>
                    <ChevronDown size={16} className="ml-auto -rotate-90 text-slate-400 flex-shrink-0" />
                  </Link>
                )}
                {!isPortal && (
                  <button type="button" onClick={() => setCaptureModalOpen(true)} className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 ring-1 ring-black/[0.07] dark:ring-white/[0.08] hover:ring-black/15 hover:shadow-md hover:-translate-y-px transition-all text-left">
                    <span className="w-10 h-10 rounded-[10px] bg-slate-100 dark:bg-slate-800 grid place-items-center text-slate-700 dark:text-slate-200 flex-shrink-0"><Globe size={18} /></span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-slate-900 dark:text-white">Capture from URL</span>
                      <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">Pull images from a web page</span>
                    </span>
                    <ChevronDown size={16} className="ml-auto -rotate-90 text-slate-400 flex-shrink-0" />
                  </button>
                )}
              </div>
            )}
            {hasClientSizes && (
              <div className="tk-rise mt-9" style={{ animationDelay: "220ms" }}>
                <p className="text-[10.5px] font-semibold tracking-[0.08em] uppercase text-slate-400 dark:text-slate-500 mb-3">Your sizes, ready to go</p>
                <div className="flex flex-wrap gap-2">
                  {presetGroups[0]!.presets.map((p) => (
                    <span key={p.label} className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-[11px] bg-white/70 dark:bg-slate-900 ring-1 ring-black/[0.07] dark:ring-white/[0.08] text-[12.5px] font-medium text-slate-800 dark:text-slate-200">
                      <SizeGlyph w={p.width} h={p.height} box={20} />
                      {p.label}
                      <span className="text-slate-500 dark:text-slate-400 font-normal tabular-nums">{p.width}×{p.height}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}


      {/* Capture-from-URL modal (sitemap-driven) */}
      {!isPortal && (
      <SitemapCaptureModal
        open={captureModalOpen}
        onClose={() => setCaptureModalOpen(false)}
        addFiles={addFiles}
      />
      )}

      {assistantOpen && assistantAllowed && (
        <ToolkitAssistant
          photos={images.map((img) => ({ name: img.fileName, src: img.src }))}
          photoLimit={AGENT_MAX_PHOTOS}
          onClose={() => setAssistantOpen(false)}
          onPlan={agentPlan}
          onRun={agentRun}
          onUndo={agentUndo}
          canUndo={agentCanUndo}
        />
      )}
      {tourStage === "welcome" && <ToolkitWelcome onStart={startTour} onSkip={() => { markTourSeen(); setTourStage("off") }} />}
      {tourStage === "tour" && selected && <ToolkitTour steps={tourSteps} onClose={endTour} />}

      {/* Shimmer animation keyframes */}
      <style>{`
        .tk-sec { padding: 16px 18px; border-bottom: 1px solid rgba(12,14,19,.08); }
        .dark .tk-sec { border-color: rgba(255,255,255,.08); }
        .tk-panel .uppercase.tracking-wider { text-transform: none; letter-spacing: -0.01em; font-size: 13px; font-weight: 600; color: #0c0e13; }
        .dark .tk-panel .uppercase.tracking-wider { color: #fff; }
        .tk-root { -webkit-font-smoothing: antialiased; font-feature-settings: "cv11", "ss01", "calt"; }
        .tk-root .font-mono { font-family: inherit; font-variant-numeric: tabular-nums; letter-spacing: 0; }
        .tk-root button:focus-visible, .tk-root a:focus-visible { outline: 2px solid rgba(196,18,48,.6); outline-offset: 2px; }
        .tk-stage { background: radial-gradient(110% 80% at 50% -10%, #23252e 0%, #121318 55%, #0c0d10 100%); }
        .tk-stage::before { content: ""; position: absolute; inset: 0; pointer-events: none; background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px); background-size: 22px 22px; -webkit-mask-image: radial-gradient(ellipse 75% 70% at 50% 45%, #000 30%, transparent 100%); mask-image: radial-gradient(ellipse 75% 70% at 50% 45%, #000 30%, transparent 100%); }
        .tk-stage::after { content: ""; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 1px 0 rgba(255,255,255,.04), inset 0 0 120px rgba(0,0,0,.35); }
        .tk-stage .rounded-full.bg-\\[\\#0c0e13\\] { box-shadow: 0 0 0 1.5px rgba(255,255,255,.9); }
        .dark .tk-panel button.bg-\\[\\#0c0e13\\] { background: #fff; color: #0c0e13; }
        .tk-panel { scrollbar-width: thin; scrollbar-color: rgba(12,14,19,.16) transparent; }
        .dark .tk-panel { scrollbar-color: rgba(255,255,255,.16) transparent; }
        .tk-row-on::before { content: ""; position: absolute; left: 0; top: 9px; bottom: 9px; width: 3px; border-radius: 3px; background: #C41230; }
        @keyframes tk-in { from { opacity: 0; transform: translateY(6px) scale(.985); } to { opacity: 1; transform: none; } }
        .tk-fade { animation: tk-in .32s cubic-bezier(.2,.8,.2,1) both; }
        @keyframes tk-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .tk-rise { animation: tk-rise .45s cubic-bezier(.2,.8,.2,1) both; }
        .tk-root input[type=range] { -webkit-appearance: none; appearance: none; height: 4px !important; border-radius: 999px; background: linear-gradient(to right, #0c0e13 var(--tk-p, 0%), rgba(12,14,19,.12) var(--tk-p, 0%)) !important; cursor: pointer; }
        .dark .tk-root input[type=range], .tk-root .dark input[type=range] { background: linear-gradient(to right, #fff var(--tk-p, 0%), rgba(255,255,255,.18) var(--tk-p, 0%)) !important; }
        .tk-root input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px !important; height: 16px !important; border-radius: 50%; background: #fff !important; border: 0; box-shadow: 0 0 0 1px rgba(12,14,19,.14), 0 1px 2px rgba(12,14,19,.25), 0 3px 8px -2px rgba(12,14,19,.3); transition: box-shadow .15s, transform .15s; }
        .tk-root input[type=range]::-webkit-slider-thumb:hover { box-shadow: 0 0 0 1px rgba(12,14,19,.2), 0 0 0 6px rgba(12,14,19,.07), 0 3px 8px -2px rgba(12,14,19,.35); }
        .tk-root input[type=range]:active::-webkit-slider-thumb { transform: scale(1.08); }
        .tk-root input[type=range]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #fff !important; border: 0; box-shadow: 0 0 0 1px rgba(12,14,19,.14), 0 1px 2px rgba(12,14,19,.25), 0 3px 8px -2px rgba(12,14,19,.3); }
        @media (prefers-reduced-motion: reduce) { .tk-fade, .tk-rise { animation: none; } .tk-row { transition: none; } }
        @keyframes shimmer-sweep {
          0% { transform: translateX(-100%) translateZ(0); }
          100% { transform: translateX(400%) translateZ(0); }
        }
        @keyframes scan-line {
          0% { transform: translateX(-50vw) translateZ(0); opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { transform: translateX(100vw) translateZ(0); opacity: 0; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  )
}

/** A small outline in the size's own proportions, so a shape reads before the numbers do. */
function SizeGlyph({ w, h, box = 30, active = false }: { w: number; h: number; box?: number; active?: boolean }) {
  const s = Math.min(box / Math.max(1, w), box / Math.max(1, h))
  return (
    <span className="grid place-items-center flex-shrink-0" style={{ width: box + 4, height: box + 4 }}>
      <span
        className={`block rounded-[3px] ${active ? "bg-[#C41230]/10 ring-[1.5px] ring-inset ring-[#C41230]" : "bg-black/[0.06] dark:bg-white/10 ring-[1.5px] ring-inset ring-black/35 dark:ring-white/40"}`}
        style={{ width: Math.max(6, w * s), height: Math.max(6, h * s) }}
      />
    </span>
  )
}
