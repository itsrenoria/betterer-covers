import { startTransition, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { toBlob } from 'html-to-image'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

import './App.css'

import { CoverPreview } from './components/CoverPreview'
import {
  fetchAuthedTraktItems,
  fetchAuthedTraktLists,
  fetchPublicMetaDbItems,
  fetchPublicTraktItems,
  fetchPublicTraktLists,
  fetchStremioItems,
  fetchTraktAccount,
  fetchTraktConnectUrl,
  fetchTraktContext,
  publishFusionExport,
  uploadFusionImage,
  verifyPublicMetaDb,
  verifyStremioAddon,
} from './lib/api'
import {
  BRAND_LIBRARY,
  buildPalette,
  detectBrand,
  resolveBrand,
} from './lib/brands'
import {
  ASPECT_RATIO_OPTIONS,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_DESIGN_FAMILY,
  getDesignOptions,
  getDesignPreset,
} from './lib/designs'
import type { AspectRatioId, DesignFamilyId } from './lib/designs'
import {
  DEFAULT_POSTER_LAYOUT,
  POSTER_LAYOUT_OPTIONS,
  getPosterLayoutPreset,
} from './lib/posterLayouts'
import type { PosterLayoutId } from './lib/posterLayouts'
import { buildPosterDeck } from './lib/posters'
import type {
  ConnectionStatus,
  CoverMediaItem,
  FusionExportPayloadItem,
  FusionImageAspect,
  SourceListSummary,
  StremioManifestSummary,
  TraktAccount,
} from './types'

const DEFAULT_TITLE = 'Choose a list'
const DEFAULT_BACKGROUND_PICKER = '#191216'
const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='

const COVER_FONT_OPTIONS = [
  {
    id: 'syne',
    label: 'Syne',
    family: "'Syne', sans-serif",
    fontLoad: '800 64px "Syne"',
  },
  {
    id: 'bebas',
    label: 'Bebas Neue',
    family: "'Bebas Neue', sans-serif",
    fontLoad: '400 64px "Bebas Neue"',
  },
  {
    id: 'sora',
    label: 'Sora',
    family: "'Sora', sans-serif",
    fontLoad: '800 64px "Sora"',
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond',
    family: "'Cormorant Garamond', serif",
    fontLoad: '700 64px "Cormorant Garamond"',
  },
  {
    id: 'archivo',
    label: 'Archivo Black',
    family: "'Archivo Black', sans-serif",
    fontLoad: '400 64px "Archivo Black"',
  },
  {
    id: 'anton',
    label: 'Anton',
    family: "'Anton', sans-serif",
    fontLoad: '400 64px "Anton"',
  },
  {
    id: 'teko',
    label: 'Teko',
    family: "'Teko', sans-serif",
    fontLoad: '700 64px "Teko"',
  },
  {
    id: 'unbounded',
    label: 'Unbounded',
    family: "'Unbounded', sans-serif",
    fontLoad: '800 64px "Unbounded"',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    family: "'Cinzel', serif",
    fontLoad: '800 64px "Cinzel"',
  },
  {
    id: 'dm-serif',
    label: 'DM Serif Display',
    family: "'DM Serif Display', serif",
    fontLoad: '400 64px "DM Serif Display"',
  },
  {
    id: 'oswald',
    label: 'Oswald',
    family: "'Oswald', sans-serif",
    fontLoad: '700 64px "Oswald"',
  },
  {
    id: 'orbitron',
    label: 'Orbitron',
    family: "'Orbitron', sans-serif",
    fontLoad: '800 64px "Orbitron"',
  },
  {
    id: 'righteous',
    label: 'Righteous',
    family: "'Righteous', sans-serif",
    fontLoad: '400 64px "Righteous"',
  },
  {
    id: 'alfa-slab',
    label: 'Alfa Slab One',
    family: "'Alfa Slab One', serif",
    fontLoad: '400 64px "Alfa Slab One"',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    family: "'Playfair Display', serif",
    fontLoad: '900 64px "Playfair Display"',
  },
  {
    id: 'bricolage',
    label: 'Bricolage Grotesque',
    family: "'Bricolage Grotesque', sans-serif",
    fontLoad: '800 64px "Bricolage Grotesque"',
  },
  {
    id: 'fjalla',
    label: 'Fjalla One',
    family: "'Fjalla One', sans-serif",
    fontLoad: '400 64px "Fjalla One"',
  },
  {
    id: 'prata',
    label: 'Prata',
    family: "'Prata', serif",
    fontLoad: '400 64px "Prata"',
  },
] as const

const TITLE_SIZE_OPTIONS = [
  { id: '70', label: '70%', scale: 0.7 },
  { id: '80', label: '80%', scale: 0.8 },
  { id: '90', label: '90%', scale: 0.9 },
  { id: '100', label: '100%', scale: 1 },
  { id: '110', label: '110%', scale: 1.1 },
  { id: '120', label: '120%', scale: 1.2 },
  { id: '130', label: '130%', scale: 1.3 },
  { id: '140', label: '140%', scale: 1.4 },
] as const

const BRAND_PICKER_OPTIONS = [...BRAND_LIBRARY].sort((a, b) =>
  a.label.localeCompare(b.label),
)

type CoverFontId = (typeof COVER_FONT_OPTIONS)[number]['id']
type TitleSizeId = (typeof TITLE_SIZE_OPTIONS)[number]['id']
type BackgroundMode = 'default' | 'custom' | 'transparent' | 'tint'
type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'
type WizardStep = 1 | 2 | 3 | 4
type PreviewVariant = 'compact' | 'editor' | 'export'
type Step4ExportMode = 'download' | 'fusion'

type CoverEditorState = {
  aspectRatio: AspectRatioId
  backgroundColor: string | null
  backgroundMode: BackgroundMode
  brandOverrideId: string | null
  designFamilyId: DesignFamilyId
  displayMode: 'auto' | 'text'
  posterLayoutId: PosterLayoutId
  shuffleSeed: number
  title: string
  titleFontId: CoverFontId
  titleSizeId: TitleSizeId
}

type SelectedCoverState = {
  editor: CoverEditorState
  errorMessage: string | null
  fileName: string
  items: CoverMediaItem[]
  itemsStatus: LoadStatus
  key: string
  list: SourceListSummary
}

type CoverPreviewModel = {
  activeTitle: string
  backgroundOverride: string | null
  brand: ReturnType<typeof detectBrand>
  posterLayout: ReturnType<typeof getPosterLayoutPreset>
  posters: ReturnType<typeof buildPosterDeck>
  preset: ReturnType<typeof getDesignPreset>
  selectedTitleFont: (typeof COVER_FONT_OPTIONS)[number]
  selectedTitleSize: (typeof TITLE_SIZE_OPTIONS)[number]
  tintBackground: string | null
  tintLine: string | null
  tintWash: string | null
  titleFontFamily: string
  titleScale: number
  useBrandMark: boolean
  usesAlphaBackground: boolean
}

type FusionExportResult = {
  generatedAt: number
  imageUrlsByKey: Record<string, string>
  jsonUrl: string
}

const STEP_DETAILS: Record<
  WizardStep,
  {
    eyebrow: string
    title: string
  }
> = {
  1: {
    eyebrow: 'Connect Accounts (Optional)',
    title: '',
  },
  2: {
    eyebrow: 'Select Lists',
    title: '',
  },
  3: {
    eyebrow: 'Preview Images',
    title: '',
  },
  4: {
    eyebrow: 'Final Images',
    title: '',
  },
}

function normalizeHexColor(value: string) {
  const normalized = value.trim()

  if (!/^#[\da-f]{6}$/i.test(normalized)) {
    return null
  }

  return normalized.toLowerCase()
}

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '')
  const parsed = Number.parseInt(normalized, 16)

  return {
    b: parsed & 255,
    g: (parsed >> 8) & 255,
    r: (parsed >> 16) & 255,
  }
}

function mixHexColors(baseHex: string, targetHex: string, amount: number) {
  const base = hexToRgb(baseHex)
  const target = hexToRgb(targetHex)
  const mixChannel = (baseChannel: number, targetChannel: number) =>
    Math.round(baseChannel * (1 - amount) + targetChannel * amount)

  const r = mixChannel(base.r, target.r).toString(16).padStart(2, '0')
  const g = mixChannel(base.g, target.g).toString(16).padStart(2, '0')
  const b = mixChannel(base.b, target.b).toString(16).padStart(2, '0')

  return `#${r}${g}${b}`
}

function withAlpha(hex: string, alpha: number) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function buildCustomStageBackground(hex: string) {
  const start = mixHexColors(hex, '#181217', 0.18)
  const middle = mixHexColors(hex, '#101116', 0.54)
  const end = mixHexColors(hex, '#08090c', 0.82)

  return `linear-gradient(135deg, ${start} 0%, ${middle} 46%, ${end} 100%)`
}

function buildTintStageBackground(hex: string, familyId: string) {
  const start = withAlpha(hex, 0)
  const early = withAlpha(mixHexColors(hex, '#0b0d11', 0.62), 0.05)
  const middle = withAlpha(mixHexColors(hex, '#141318', 0.34), 0.16)
  const end = withAlpha(mixHexColors(hex, '#201419', 0.12), 0.3)

  if (familyId === 'studio') {
    return `linear-gradient(135deg, ${start} 0%, ${early} 42%, ${middle} 74%, ${end} 100%)`
  }

  if (familyId === 'dusk') {
    return `linear-gradient(145deg, ${start} 0%, ${early} 40%, ${middle} 72%, ${end} 100%)`
  }

  return `linear-gradient(140deg, ${start} 0%, ${early} 42%, ${middle} 73%, ${end} 100%)`
}

function waitForTimeout(durationMs: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, durationMs)
  })
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }

      reject(new Error('Could not convert image data into a data URL.'))
    })

    reader.addEventListener('error', () => {
      reject(reader.error ?? new Error('Could not read image data.'))
    })

    reader.readAsDataURL(blob)
  })
}

function waitForImageElement(image: HTMLImageElement) {
  return (async () => {
    if (!image.complete) {
      await Promise.race([
        new Promise<void>((resolve) => {
          const handleDone = () => resolve()

          image.addEventListener('load', handleDone, { once: true })
          image.addEventListener('error', handleDone, { once: true })
        }),
        waitForTimeout(10000),
      ])
    }

    if (image.naturalWidth > 0 && typeof image.decode === 'function') {
      await Promise.race([image.decode().catch(() => undefined), waitForTimeout(8000)])
    }
  })()
}

async function waitForPreviewAssets(node: HTMLElement, fontToLoad?: string) {
  if (fontToLoad && 'fonts' in document) {
    await Promise.race([
      document.fonts.load(fontToLoad).catch(() => undefined),
      waitForTimeout(1500),
    ])
  }

  if ('fonts' in document) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      waitForTimeout(1500),
    ])
  }

  const images = Array.from(node.querySelectorAll('img'))
  await Promise.all(images.map((image) => waitForImageElement(image)))
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
}

async function renderDetachedExportPreview(
  preview: CoverPreviewModel,
  backgroundMode: BackgroundMode,
) {
  const host = document.createElement('div')
  const root = createRoot(host)
  let previewNode: HTMLDivElement | null = null
  const activePalette = buildPalette(preview.activeTitle, preview.brand)

  host.style.position = 'fixed'
  host.style.left = '-10000px'
  host.style.top = '0'
  host.style.width = `${preview.preset.exportWidth}px`
  host.style.height = `${preview.preset.exportHeight}px`
  host.style.pointerEvents = 'none'
  host.style.zIndex = '-1'

  document.body.append(host)

  flushSync(() => {
    root.render(
      <CoverPreview
        backgroundMode={backgroundMode}
        backgroundOverride={preview.backgroundOverride}
        brand={preview.brand}
        palette={activePalette}
        posterLayout={preview.posterLayout}
        posters={preview.posters}
        preset={preview.preset}
        ref={(node) => {
          previewNode = node
        }}
        tintBackground={preview.tintBackground}
        tintLine={preview.tintLine}
        tintWash={preview.tintWash}
        title={preview.activeTitle}
        titleFontFamily={preview.titleFontFamily}
        titleScale={preview.titleScale}
        useBrandMark={preview.useBrandMark}
      />,
    )
  })

  if (!previewNode) {
    root.unmount()
    host.remove()
    throw new Error('Could not prepare the export preview.')
  }

  await waitForPreviewAssets(previewNode, preview.selectedTitleFont.fontLoad)

  return {
    node: previewNode,
    dispose() {
      flushSync(() => {
        root.unmount()
      })
      host.remove()
    },
  }
}

function createDefaultEditorState(listName: string): CoverEditorState {
  return {
    aspectRatio: DEFAULT_ASPECT_RATIO,
    backgroundColor: null,
    backgroundMode: 'tint',
    brandOverrideId: null,
    designFamilyId: DEFAULT_DESIGN_FAMILY,
    displayMode: detectBrand(listName) ? 'auto' : 'text',
    posterLayoutId: DEFAULT_POSTER_LAYOUT,
    shuffleSeed: 0,
    title: listName || DEFAULT_TITLE,
    titleFontId: 'syne',
    titleSizeId: '100',
  }
}

function createCoverState(list: SourceListSummary): SelectedCoverState {
  return {
    editor: createDefaultEditorState(list.name),
    errorMessage: null,
    fileName: list.name,
    items: [],
    itemsStatus: 'idle',
    key: list.id,
    list,
  }
}

function sanitizeDownloadName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'cover'
}

function getFusionImageAspect(aspectRatio: AspectRatioId): FusionImageAspect {
  if (aspectRatio === 'landscape') {
    return 'wide'
  }

  if (aspectRatio === 'square') {
    return 'square'
  }

  return 'poster'
}

function getCoverDisplayTitle(cover: SelectedCoverState) {
  return cover.editor.title.trim() || cover.list.name || DEFAULT_TITLE
}

function buildPreviewModel(
  cover: SelectedCoverState,
  posterAssetCache?: Map<string, string>,
): CoverPreviewModel {
  const selectedPreset = getDesignPreset(
    cover.editor.aspectRatio,
    cover.editor.designFamilyId,
  )
  const selectedPosterLayout = getPosterLayoutPreset(
    selectedPreset,
    cover.editor.posterLayoutId,
  )
  const selectedTitleFont =
    COVER_FONT_OPTIONS.find((option) => option.id === cover.editor.titleFontId) ??
    COVER_FONT_OPTIONS[0]
  const selectedTitleSize =
    TITLE_SIZE_OPTIONS.find((option) => option.id === cover.editor.titleSizeId) ??
    TITLE_SIZE_OPTIONS[3]
  const activeTitle = cover.editor.title.trim() || cover.list.name || DEFAULT_TITLE
  const activeBrand = resolveBrand(activeTitle, cover.editor.brandOverrideId)
  const activePalette = buildPalette(activeTitle, activeBrand)
  const usesAlphaBackground =
    cover.editor.backgroundMode === 'transparent' ||
    cover.editor.backgroundMode === 'tint'
  const backgroundOverride =
    cover.editor.backgroundMode === 'custom'
      ? buildCustomStageBackground(
          cover.editor.backgroundColor ?? DEFAULT_BACKGROUND_PICKER,
        )
      : null
  const tintBackground =
    cover.editor.backgroundMode === 'tint'
      ? buildTintStageBackground(
          cover.editor.backgroundColor ?? activePalette.accent,
          selectedPreset.familyId,
        )
      : null
  const tintWash =
    cover.editor.backgroundMode === 'tint'
      ? cover.editor.backgroundColor
        ? withAlpha(cover.editor.backgroundColor, activeBrand ? 0.09 : 0.08)
        : activePalette.wash
      : null
  const tintLine =
    cover.editor.backgroundMode === 'tint'
      ? cover.editor.backgroundColor
        ? withAlpha(cover.editor.backgroundColor, 0.34)
        : activePalette.line
      : null
  const useBrandMark =
    cover.editor.displayMode === 'auto' && activeBrand !== null
  const posters = buildPosterDeck(
    cover.items,
    `${cover.key}:${cover.fileName}`,
    cover.editor.shuffleSeed,
  ).map((poster) => ({
    ...poster,
    src:
      poster.src && posterAssetCache?.has(poster.src)
        ? posterAssetCache.get(poster.src) ?? poster.src
        : poster.src,
  }))

  return {
    activeTitle,
    backgroundOverride,
    brand: activeBrand,
    posterLayout: selectedPosterLayout,
    posters,
    preset: selectedPreset,
    selectedTitleFont,
    selectedTitleSize,
    tintBackground,
    tintLine,
    tintWash,
    titleFontFamily: selectedTitleFont.family,
    titleScale: selectedTitleSize.scale,
    useBrandMark,
    usesAlphaBackground,
  }
}

function getSourceSectionLabel(list: SourceListSummary) {
  if (list.collectionKind === 'liked') {
    return 'Liked list'
  }

  if (list.collectionKind === 'watchlist') {
    return 'Watchlist'
  }

  if (list.sourceKind === 'stremio') {
    return list.ownerName ? `Addon · ${list.ownerName}` : 'Addon catalogue'
  }

  return list.ownerName ? `By ${list.ownerName}` : list.sourceLabel
}

function formatHandle(value: string | null) {
  if (!value) {
    return null
  }

  return value.startsWith('@') ? value : `@${value}`
}

function getDiscoverOwnerLabel(list: SourceListSummary) {
  return formatHandle(list.ownerName) ?? '@trakt'
}

function getMyListMeta(list: SourceListSummary) {
  if (list.sourceKind === 'stremio') {
    return list.ownerName ?? 'Addon catalogue'
  }

  if (list.collectionKind === 'liked') {
    return 'Liked list'
  }

  if (list.collectionKind === 'watchlist') {
    return 'Watchlist'
  }

  if (list.sourceKind === 'publicmetadb') {
    return 'Personal list'
  }

  return formatHandle(list.ownerName) ?? getSourceSectionLabel(list)
}

function getCountLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`
}

function sortDiscoverListsByPopularity(a: SourceListSummary, b: SourceListSummary) {
  if (b.likeCount !== a.likeCount) {
    return b.likeCount - a.likeCount
  }

  if (b.itemCount !== a.itemCount) {
    return b.itemCount - a.itemCount
  }

  return a.name.localeCompare(b.name)
}

function sortListsByName(a: SourceListSummary, b: SourceListSummary) {
  return a.name.localeCompare(b.name)
}

function cloneEditorState(editor: CoverEditorState): CoverEditorState {
  return { ...editor }
}

function OverlayScrollArea({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const hideTimeoutRef = useRef<number | null>(null)
  const [thumbHeight, setThumbHeight] = useState(0)
  const [thumbOffset, setThumbOffset] = useState(0)
  const [isScrollable, setIsScrollable] = useState(false)
  const [isScrolling, setIsScrolling] = useState(false)

  function updateThumb() {
    const node = viewportRef.current

    if (!node) {
      return
    }

    const { clientHeight, scrollHeight, scrollTop } = node
    const nextScrollable = scrollHeight - clientHeight > 2

    setIsScrollable(nextScrollable)

    if (!nextScrollable) {
      setThumbHeight(0)
      setThumbOffset(0)
      return
    }

    const visibilityRatio = clientHeight / scrollHeight
    const nextThumbHeight = Math.max(clientHeight * visibilityRatio, 26)
    const maxTrackOffset = Math.max(clientHeight - nextThumbHeight, 0)
    const maxScrollTop = Math.max(scrollHeight - clientHeight, 1)
    const nextThumbOffset = maxTrackOffset * (scrollTop / maxScrollTop)

    setThumbHeight(nextThumbHeight)
    setThumbOffset(nextThumbOffset)
  }

  useEffect(() => {
    updateThumb()
  })

  useEffect(() => {
    const node = viewportRef.current

    if (!node) {
      return
    }

    const handleScroll = () => {
      updateThumb()
      setIsScrolling(true)

      if (hideTimeoutRef.current) {
        window.clearTimeout(hideTimeoutRef.current)
      }

      hideTimeoutRef.current = window.setTimeout(() => {
        setIsScrolling(false)
      }, 520)
    }

    const resizeObserver = new ResizeObserver(() => {
      updateThumb()
    })
    const mutationObserver = new MutationObserver(() => {
      updateThumb()
    })

    resizeObserver.observe(node)
    mutationObserver.observe(node, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    window.addEventListener('resize', updateThumb)
    node.addEventListener('scroll', handleScroll, { passive: true })
    updateThumb()

    return () => {
      if (hideTimeoutRef.current) {
        window.clearTimeout(hideTimeoutRef.current)
      }

      resizeObserver.disconnect()
      mutationObserver.disconnect()
      window.removeEventListener('resize', updateThumb)
      node.removeEventListener('scroll', handleScroll)
    }
  }, [])

  return (
    <div
      className={`scroll-overlay ${isScrollable ? 'is-scrollable' : ''} ${
        isScrolling ? 'is-scrolling' : ''
      }`}
    >
      <div className={className} ref={viewportRef}>
        {children}
      </div>
      <div className="scroll-overlay__indicator" aria-hidden="true">
        <span
          className="scroll-overlay__thumb"
          style={
            {
              '--scroll-thumb-height': `${thumbHeight}px`,
              '--scroll-thumb-offset': `${thumbOffset}px`,
            } as CSSProperties
          }
        />
      </div>
    </div>
  )
}

function App() {
  const previewNodesRef = useRef<
    Record<string, Partial<Record<PreviewVariant, HTMLDivElement | null>>>
  >({})
  const coverLoadControllersRef = useRef<Map<string, AbortController>>(new Map())
  const posterAssetCacheRef = useRef<Map<string, string>>(new Map())
  const posterAssetRequestsRef = useRef<Map<string, Promise<boolean>>>(new Map())
  const previewAssetSignaturesRef = useRef<Record<string, string>>({})

  const [currentStep, setCurrentStep] = useState<WizardStep>(1)
  const [editingCoverKey, setEditingCoverKey] = useState<string | null>(null)
  const [flashMessage, setFlashMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [traktAccount, setTraktAccount] = useState<TraktAccount>({
    connected: false,
    user: null,
  })

  const [publicTraktUsername, setPublicTraktUsername] = useState('snoak')
  const [publicTraktDraft, setPublicTraktDraft] = useState('snoak')
  const [isPublicUserEditorOpen, setIsPublicUserEditorOpen] = useState(false)
  const [publicTraktStatus, setPublicTraktStatus] =
    useState<ConnectionStatus>('verifying')
  const [discoverLists, setDiscoverLists] = useState<SourceListSummary[]>([])
  const [discoverStatus, setDiscoverStatus] = useState<LoadStatus>('loading')

  const [traktStatus, setTraktStatus] = useState<ConnectionStatus>('idle')
  const [traktLists, setTraktLists] = useState<SourceListSummary[]>([])
  const [, setTraktListsStatus] = useState<LoadStatus>('idle')

  const [publicMetaDbKeyDraft, setPublicMetaDbKeyDraft] = useState('')
  const [publicMetaDbKey, setPublicMetaDbKey] = useState('')
  const [isPublicMetaDbEditorOpen, setIsPublicMetaDbEditorOpen] = useState(false)
  const [publicMetaDbStatus, setPublicMetaDbStatus] =
    useState<ConnectionStatus>('idle')
  const [publicMetaDbLists, setPublicMetaDbLists] = useState<SourceListSummary[]>(
    [],
  )

  const [stremioManifestDraft, setStremioManifestDraft] = useState('')
  const [stremioManifestUrl, setStremioManifestUrl] = useState('')
  const [isStremioEditorOpen, setIsStremioEditorOpen] = useState(false)
  const [stremioStatus, setStremioStatus] = useState<ConnectionStatus>('idle')
  const [stremioManifest, setStremioManifest] =
    useState<StremioManifestSummary | null>(null)

  const [activeListTab, setActiveListTab] = useState<'discover' | 'mine'>(
    'discover',
  )
  const [discoverSearchQuery, setDiscoverSearchQuery] = useState('')
  const [myListsSearchQuery, setMyListsSearchQuery] = useState('')
  const [expandedSources, setExpandedSources] = useState({
    publicmetadb: true,
    stremio: true,
    trakt: true,
  })
  const [selectedListKeys, setSelectedListKeys] = useState<string[]>([])
  const [coversByKey, setCoversByKey] = useState<
    Record<string, SelectedCoverState>
  >({})
  const [coverPreviewReadyByKey, setCoverPreviewReadyByKey] = useState<
    Record<string, boolean>
  >({})
  const [posterAssetVersion, setPosterAssetVersion] = useState(0)
  const [editingEditorDraft, setEditingEditorDraft] =
    useState<CoverEditorState | null>(null)
  const [step4ExportMode, setStep4ExportMode] =
    useState<Step4ExportMode>('fusion')
  const [fusionCollectionTitle, setFusionCollectionTitle] =
    useState('Fusion Collection')
  const [fusionExportProgress, setFusionExportProgress] =
    useState<string | null>(null)
  const [fusionExportResult, setFusionExportResult] =
    useState<FusionExportResult | null>(null)
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)

  const selectedCovers = selectedListKeys
    .map((key) => coversByKey[key])
    .filter((cover): cover is SelectedCoverState => Boolean(cover))
  const editingCover =
    editingCoverKey && coversByKey[editingCoverKey]
      ? {
          ...coversByKey[editingCoverKey],
          editor:
            editingEditorDraft ?? coversByKey[editingCoverKey].editor,
        }
      : null
  const hasConnectedMyLists =
    traktAccount.connected ||
    publicMetaDbStatus === 'connected' ||
    stremioStatus === 'connected'
  const activeStepMeta =
    currentStep === 3 && editingCover
      ? {
          eyebrow: 'Edit Image',
          title: '',
        }
      : STEP_DETAILS[currentStep]
  const hasStepHeaderCopy = Boolean(activeStepMeta.eyebrow || activeStepMeta.title)
  const rankedDiscoverLists = [...discoverLists].sort(sortDiscoverListsByPopularity)
  const discoverSearchNeedle = discoverSearchQuery.trim().toLowerCase()
  const myListsSearchNeedle = myListsSearchQuery.trim().toLowerCase()
  const isSearchingMyLists = myListsSearchNeedle.length > 0
  const filterByName = (list: SourceListSummary, needle: string) =>
    list.name.toLowerCase().includes(needle)
  const filteredDiscoverLists = rankedDiscoverLists.filter((list) =>
    discoverSearchNeedle ? filterByName(list, discoverSearchNeedle) : true,
  )
  const filteredTraktLists = [...traktLists]
    .sort(sortListsByName)
    .filter((list) => (myListsSearchNeedle ? filterByName(list, myListsSearchNeedle) : true))
  const filteredPublicMetaDbLists = [...publicMetaDbLists]
    .sort(sortListsByName)
    .filter((list) => (myListsSearchNeedle ? filterByName(list, myListsSearchNeedle) : true))
  const filteredStremioLists = [...(stremioManifest?.lists ?? [])]
    .sort(sortListsByName)
    .filter((list) => (myListsSearchNeedle ? filterByName(list, myListsSearchNeedle) : true))
  const hasAnyFilteredMyLists =
    filteredTraktLists.length > 0 ||
    filteredPublicMetaDbLists.length > 0 ||
    filteredStremioLists.length > 0
  const isTraktSourceOpen = expandedSources.trakt || isSearchingMyLists
  const isPublicMetaDbSourceOpen = expandedSources.publicmetadb || isSearchingMyLists
  const isStremioSourceOpen = expandedSources.stremio || isSearchingMyLists
  const readyCoverCount = selectedCovers.filter(
    (cover) => cover.itemsStatus === 'ready' && coverPreviewReadyByKey[cover.key],
  ).length
  const isPublicTraktConnected = publicTraktStatus === 'connected'
  const isTraktConnected = traktStatus === 'connected' && traktAccount.connected
  const isPublicMetaDbConnected = publicMetaDbStatus === 'connected'
  const isStremioConnected = stremioStatus === 'connected'
  const fusionUnsupportedCover = selectedCovers.find(
    (cover) => cover.list.sourceKind === 'publicmetadb',
  )
  const fusionMissingMetadataCover = selectedCovers.find(
    (cover) =>
      cover.list.sourceKind !== 'publicmetadb' &&
      (!cover.list.fusionDataSources || cover.list.fusionDataSources.length === 0),
  )
  const fusionBlockingMessage = fusionUnsupportedCover
    ? 'PublicMetaDB lists are not supported for Fusion URL exports yet.'
    : fusionMissingMetadataCover
      ? `Fusion metadata is missing for ${fusionMissingMetadataCover.fileName}.`
      : null
  const isGeneratingFusion = fusionExportProgress !== null
  const fusionReadyCoverCount = selectedCovers.filter(
    (cover) => cover.itemsStatus === 'ready' && coverPreviewReadyByKey[cover.key],
  ).length

  useEffect(() => {
    const controller = new AbortController()

    async function loadInitialState() {
      try {
        const [context, account] = await Promise.all([
          fetchTraktContext(controller.signal),
          fetchTraktAccount(controller.signal),
        ])

        startTransition(() => {
          setPublicTraktDraft(context.defaultUser)
          setPublicTraktUsername(context.defaultUser)
          setTraktAccount(account)
          setTraktStatus(account.connected ? 'connected' : 'idle')
        })
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Could not load the app context.',
        )
      }
    }

    void loadInitialState()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const url = new URL(window.location.href)
    const traktStatusParam = url.searchParams.get('trakt')
    const traktMessageParam = url.searchParams.get('trakt_message')

    if (!traktStatusParam) {
      return
    }

    if (traktStatusParam === 'connected') {
      setFlashMessage(traktMessageParam ?? 'Trakt connected.')
      setErrorMessage(null)
    } else {
      setTraktStatus('error')
      setErrorMessage(traktMessageParam ?? 'Trakt sign-in did not complete.')
    }

    url.searchParams.delete('trakt')
    url.searchParams.delete('trakt_message')
    window.history.replaceState({}, '', url.toString())
  }, [])

  useEffect(() => {
    if (!flashMessage) {
      return
    }

    const timeoutId = window.setTimeout(() => setFlashMessage(null), 2800)
    return () => window.clearTimeout(timeoutId)
  }, [flashMessage])

  useEffect(() => {
    if (!publicTraktUsername) {
      return
    }

    const controller = new AbortController()

    async function loadDiscoverLists() {
      setDiscoverStatus('loading')
      setPublicTraktStatus('verifying')

      try {
        const lists = await fetchPublicTraktLists(
          publicTraktUsername,
          controller.signal,
        )

        startTransition(() => {
          setDiscoverLists(lists)
          setDiscoverStatus('ready')
          setPublicTraktStatus('connected')
        })
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setDiscoverLists([])
        setDiscoverStatus('error')
        setPublicTraktStatus('error')
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Could not load public Trakt lists.',
        )
      }
    }

    void loadDiscoverLists()

    return () => controller.abort()
  }, [publicTraktUsername])

  useEffect(() => {
    if (!traktAccount.connected) {
      setTraktLists([])
      setTraktListsStatus('idle')
      return
    }

    const controller = new AbortController()

    async function loadTraktLists() {
      setTraktListsStatus('loading')
      setTraktStatus('verifying')

      try {
        const lists = await fetchAuthedTraktLists(controller.signal)

        startTransition(() => {
          setTraktLists(lists)
          setTraktListsStatus('ready')
          setTraktStatus('connected')
        })
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setTraktLists([])
        setTraktListsStatus('error')
        setTraktStatus('error')
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Could not load your Trakt lists.',
        )
      }
    }

    void loadTraktLists()

    return () => controller.abort()
  }, [traktAccount.connected])

  useEffect(() => {
    if (editingCoverKey && !coversByKey[editingCoverKey]) {
      setEditingCoverKey(null)
      setEditingEditorDraft(null)
    }
  }, [coversByKey, editingCoverKey])

  useEffect(() => {
    if (currentStep < 3) {
      return
    }

    const pendingCovers = selectedListKeys
      .map((key) => coversByKey[key])
      .filter(
        (cover): cover is SelectedCoverState =>
          Boolean(cover) &&
          cover.itemsStatus === 'idle' &&
          !coverLoadControllersRef.current.has(cover.key),
      )

    for (const cover of pendingCovers) {
      const controller = new AbortController()
      coverLoadControllersRef.current.set(cover.key, controller)

      setCoversByKey((current) => {
        const currentCover = current[cover.key]

        if (!currentCover || currentCover.itemsStatus !== 'idle') {
          return current
        }

        return {
          ...current,
          [cover.key]: {
            ...currentCover,
            errorMessage: null,
            itemsStatus: 'loading',
          },
        }
      })

      void (async () => {
        try {
          let items: CoverMediaItem[] = []

          if (cover.list.sourceKind === 'trakt-public') {
            items = await fetchPublicTraktItems(
              cover.list.ownerName ?? publicTraktUsername,
              cover.list.id,
              controller.signal,
            )
          } else if (cover.list.sourceKind === 'trakt') {
            items = await fetchAuthedTraktItems(cover.list.id, controller.signal)
          } else if (cover.list.sourceKind === 'publicmetadb') {
            items = await fetchPublicMetaDbItems(publicMetaDbKey, cover.list.id)
          } else {
            items = await fetchStremioItems(stremioManifestUrl, cover.list.id)
          }

          setCoversByKey((current) => {
            const currentCover = current[cover.key]

            if (!currentCover) {
              return current
            }

            return {
              ...current,
              [cover.key]: {
                ...currentCover,
                errorMessage: null,
                items,
                itemsStatus: 'ready',
              },
            }
          })
        } catch (error) {
          if (controller.signal.aborted) {
            return
          }

          setCoversByKey((current) => {
            const currentCover = current[cover.key]

            if (!currentCover) {
              return current
            }

            return {
              ...current,
              [cover.key]: {
                ...currentCover,
                errorMessage:
                  error instanceof Error
                    ? error.message
                    : 'Could not load poster items for this list.',
                itemsStatus: 'error',
              },
            }
          })
        } finally {
          coverLoadControllersRef.current.delete(cover.key)
        }
      })()
    }
  }, [
    coversByKey,
    currentStep,
    publicMetaDbKey,
    publicTraktUsername,
    selectedListKeys,
    stremioManifestUrl,
  ])

  useEffect(() => {
    const controllers = coverLoadControllersRef.current

    return () => {
      for (const controller of controllers.values()) {
        controller.abort()
      }

      controllers.clear()
    }
  }, [])

  function getPreviewNode(key: string, variant: PreviewVariant) {
    return previewNodesRef.current[key]?.[variant] ?? null
  }

  async function ensurePosterAssets(sources: string[]) {
    const uniqueSources = [...new Set(sources.filter(Boolean))]

    if (uniqueSources.length === 0) {
      return false
    }

    const results = await Promise.all(
      uniqueSources.map((src) => {
        if (posterAssetCacheRef.current.has(src)) {
          return Promise.resolve(false)
        }

        const existingRequest = posterAssetRequestsRef.current.get(src)

        if (existingRequest) {
          return existingRequest.then(() => false)
        }

        const request = fetch(src, { cache: 'force-cache' })
          .then(async (response) => {
            if (!response.ok) {
              throw new Error(`Asset request failed: ${response.status}`)
            }

            const dataUrl = await blobToDataUrl(await response.blob())
            posterAssetCacheRef.current.set(src, dataUrl)
            return true
          })
          .catch(() => false)
          .finally(() => {
            posterAssetRequestsRef.current.delete(src)
          })

        posterAssetRequestsRef.current.set(src, request)
        return request
      }),
    )

    const loadedAnyNewAssets = results.some(Boolean)

    if (loadedAnyNewAssets) {
      setPosterAssetVersion((current) => current + 1)
    }

    return loadedAnyNewAssets
  }

  useEffect(() => {
    if (currentStep < 3) {
      return
    }

    const targetVariant: PreviewVariant =
      currentStep === 4 ? 'export' : 'compact'

    const activeKeys = new Set(selectedListKeys)

    setCoverPreviewReadyByKey((current) => {
      const next = { ...current }
      let changed = false

      for (const key of Object.keys(next)) {
        if (!activeKeys.has(key)) {
          delete next[key]
          delete previewAssetSignaturesRef.current[key]
          changed = true
        }
      }

      return changed ? next : current
    })

    for (const cover of selectedCovers) {
      if (cover.itemsStatus !== 'ready') {
        previewAssetSignaturesRef.current[cover.key] = `${cover.itemsStatus}`

        setCoverPreviewReadyByKey((current) =>
          current[cover.key] === false
            ? current
            : {
                ...current,
                [cover.key]: false,
              },
        )
        continue
      }

      const posterDeck = buildPosterDeck(
        cover.items,
        `${cover.key}:${cover.fileName}`,
        cover.editor.shuffleSeed,
      )
      const posterSources = posterDeck
        .map((poster) => poster.src)
        .filter((src): src is string => Boolean(src))
      const hasAllPosterAssets = posterSources.every((src) =>
        posterAssetCacheRef.current.has(src),
      )
      const signature = `${targetVariant}:${cover.editor.aspectRatio}:${cover.editor.posterLayoutId}:${cover.editor.shuffleSeed}:${cover.editor.titleFontId}:${cover.items
        .map((item) => item.id)
        .join('|')}:${posterSources.join('|')}:${hasAllPosterAssets ? 'cached' : 'pending'}`

      if (previewAssetSignaturesRef.current[cover.key] === signature) {
        continue
      }

      previewAssetSignaturesRef.current[cover.key] = signature

      setCoverPreviewReadyByKey((current) => ({
        ...current,
        [cover.key]: false,
      }))

      if (!hasAllPosterAssets) {
        void ensurePosterAssets(posterSources)
        continue
      }

      const previewNode = getPreviewNode(cover.key, targetVariant)

      if (!previewNode) {
        continue
      }

      const preview = buildPreviewModel(cover, posterAssetCacheRef.current)

      void waitForPreviewAssets(
        previewNode,
        preview.selectedTitleFont.fontLoad,
      ).then(() => {
        if (previewAssetSignaturesRef.current[cover.key] !== signature) {
          return
        }

        setCoverPreviewReadyByKey((current) => ({
          ...current,
          [cover.key]: true,
        }))
      })
    }
  }, [currentStep, posterAssetVersion, selectedCovers, selectedListKeys])

  function updateCover(
    key: string,
    updater: (cover: SelectedCoverState) => SelectedCoverState,
  ) {
    setCoversByKey((current) => {
      const cover = current[key]

      if (!cover) {
        return current
      }

      return {
        ...current,
        [key]: updater(cover),
      }
    })
  }

  function updateEditingEditor(
    updater: (editor: CoverEditorState) => CoverEditorState,
  ) {
    setEditingEditorDraft((current) => (current ? updater(current) : current))
  }

  function handleStartEditingCover(key: string) {
    const cover = coversByKey[key]

    if (!cover) {
      return
    }

    setEditingEditorDraft(cloneEditorState(cover.editor))
    setEditingCoverKey(key)
  }

  function handleCancelEditingCover() {
    setEditingEditorDraft(null)
    setEditingCoverKey(null)
  }

  function handleSaveEditingCover() {
    if (!editingCoverKey || !editingEditorDraft) {
      setEditingCoverKey(null)
      setEditingEditorDraft(null)
      return
    }

    setCoversByKey((current) => {
      const cover = current[editingCoverKey]

      if (!cover) {
        return current
      }

      return {
        ...current,
        [editingCoverKey]: {
          ...cover,
          editor: cloneEditorState(editingEditorDraft),
        },
      }
    })

    setEditingEditorDraft(null)
    setEditingCoverKey(null)
    setFusionExportResult(null)
  }

  function handleToggleList(list: SourceListSummary) {
    setSelectedListKeys((current) => {
      const isSelected = current.includes(list.id)

      if (isSelected) {
        if (editingCoverKey === list.id) {
          setEditingCoverKey(null)
          setEditingEditorDraft(null)
        }

        return current.filter((entry) => entry !== list.id)
      }

      return [...current, list.id]
    })

    setCoversByKey((current) => ({
      ...current,
      [list.id]: current[list.id]
        ? {
            ...current[list.id],
            list,
          }
        : createCoverState(list),
    }))
    setFusionExportResult(null)
  }

  async function handleStartTraktConnect() {
    try {
      setTraktStatus('verifying')
      setErrorMessage(null)

      const returnTo = `${window.location.origin}${window.location.pathname}`
      const { url } = await fetchTraktConnectUrl(returnTo)
      window.location.assign(url)
    } catch (error) {
      setTraktStatus('error')
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not start the Trakt sign-in flow.',
      )
    }
  }

  async function handleVerifyPublicMetaDb() {
    const normalizedKey = publicMetaDbKeyDraft.trim()

    if (!normalizedKey) {
      return
    }

    setPublicMetaDbStatus('verifying')
    setErrorMessage(null)

    try {
      const lists = await verifyPublicMetaDb(normalizedKey)

      startTransition(() => {
        setPublicMetaDbKey(normalizedKey)
        setPublicMetaDbLists(lists)
        setIsPublicMetaDbEditorOpen(false)
        setPublicMetaDbStatus('connected')
      })
    } catch (error) {
      setPublicMetaDbStatus('error')
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not verify the PublicMetaDB API key.',
      )
    }
  }

  async function handleVerifyStremio() {
    const normalizedUrl = stremioManifestDraft.trim()

    if (!normalizedUrl) {
      return
    }

    setStremioStatus('verifying')
    setErrorMessage(null)

    try {
      const manifest = await verifyStremioAddon(normalizedUrl)

      startTransition(() => {
        setStremioManifest(manifest)
        setStremioManifestUrl(normalizedUrl)
        setIsStremioEditorOpen(false)
        setStremioStatus('connected')
      })
    } catch (error) {
      setStremioStatus('error')
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not verify that Stremio manifest.',
      )
    }
  }

  async function handleCopyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text)
      setFlashMessage(successMessage)
    } catch {
      setErrorMessage('Clipboard access is not available in this browser.')
    }
  }

  async function renderCoverBlob(cover: SelectedCoverState) {
    let disposeDetachedPreview: null | (() => void) = null
    const posterSources = buildPosterDeck(
      cover.items,
      `${cover.key}:${cover.fileName}`,
      cover.editor.shuffleSeed,
    )
      .map((poster) => poster.src)
      .filter((src): src is string => Boolean(src))

    try {
      await ensurePosterAssets(posterSources)
      const preview = buildPreviewModel(cover, posterAssetCacheRef.current)
      const detachedPreview = await renderDetachedExportPreview(
        preview,
        cover.editor.backgroundMode,
      )
      disposeDetachedPreview = detachedPreview.dispose

      const blob = await toBlob(detachedPreview.node, {
        canvasHeight: preview.preset.exportHeight,
        canvasWidth: preview.preset.exportWidth,
        imagePlaceholder: TRANSPARENT_PIXEL,
        includeQueryParams: true,
        onImageErrorHandler: () => undefined,
        pixelRatio: 1,
      })

      if (!blob) {
        throw new Error('Export failed while rendering the cover.')
      }

      return blob
    } finally {
      disposeDetachedPreview?.()
    }
  }

  async function handleDownloadCover(cover: SelectedCoverState) {
    setDownloadingKey(cover.key)
    setErrorMessage(null)

    try {
      const blob = await renderCoverBlob(cover)
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = `${sanitizeDownloadName(cover.fileName)}-${cover.editor.aspectRatio}.png`
      link.href = objectUrl
      link.click()
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl)
      }, 0)
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Export failed while rendering the cover.',
      )
    } finally {
      setDownloadingKey(null)
    }
  }

  async function handleGenerateFusionCollection() {
    if (
      selectedCovers.length === 0 ||
      fusionReadyCoverCount !== selectedCovers.length ||
      fusionBlockingMessage
    ) {
      return
    }

    const exportId = window.crypto.randomUUID().toLowerCase()
    const imageUrlsByKey: Record<string, string> = {}
    const items: FusionExportPayloadItem[] = []

    setErrorMessage(null)
    setFlashMessage(null)
    setFusionExportResult(null)

    try {
      for (const [index, cover] of selectedCovers.entries()) {
        const displayTitle = getCoverDisplayTitle(cover)
        const fileStem = `${String(index + 1).padStart(2, '0')}-${sanitizeDownloadName(
          `${cover.fileName}-${cover.editor.aspectRatio}`,
        )}`

        setFusionExportProgress(
          `Rendering ${index + 1} of ${selectedCovers.length} for upload…`,
        )
        const blob = await renderCoverBlob(cover)

        setFusionExportProgress(
          `Uploading ${index + 1} of ${selectedCovers.length} to Cloudflare R2…`,
        )
        const imageAsset = await uploadFusionImage({
          blob,
          exportId,
          filename: `${fileStem}.png`,
        })

        if (!cover.list.fusionDataSources?.length) {
          throw new Error(`${cover.fileName} is missing Fusion source metadata.`)
        }

        imageUrlsByKey[cover.key] = imageAsset.url
        items.push({
          dataSources: cover.list.fusionDataSources,
          imageAspect: getFusionImageAspect(cover.editor.aspectRatio),
          imageUrl: imageAsset.url,
          title: displayTitle,
        })
      }

      setFusionExportProgress('Publishing Fusion JSON…')
      const collectionAsset = await publishFusionExport(
        exportId,
        fusionCollectionTitle.trim() || 'Fusion Collection',
        items,
      )

      setFusionExportResult({
        generatedAt: Date.now(),
        imageUrlsByKey,
        jsonUrl: collectionAsset.url,
      })
      setFlashMessage('Fusion URL generated.')
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not generate the Fusion export.',
      )
    } finally {
      setFusionExportProgress(null)
    }
  }

  function renderCoverFrame(
    cover: SelectedCoverState,
    variant: PreviewVariant,
  ) {
    const preview = buildPreviewModel(cover, posterAssetCacheRef.current)
    const activePalette = buildPalette(preview.activeTitle, preview.brand)
    const frameStyle = {
      '--frame-aspect': preview.preset.frameAspect,
      '--frame-max-width': preview.preset.frameMaxWidth,
      '--frame-preview-scale': preview.preset.previewScale,
    } as CSSProperties

    return (
      <div className={`cover-stage cover-stage--${variant}`}>
        <div
          className={`preview-frame preview-frame--${cover.editor.aspectRatio} ${
            preview.usesAlphaBackground ? 'preview-frame--transparent' : ''
          }`}
          style={frameStyle}
        >
          <CoverPreview
            backgroundMode={cover.editor.backgroundMode}
            backgroundOverride={preview.backgroundOverride}
            brand={preview.brand}
            palette={activePalette}
            posterLayout={preview.posterLayout}
            posters={preview.posters}
            preset={preview.preset}
            ref={(node) => {
              previewNodesRef.current[cover.key] = {
                ...(previewNodesRef.current[cover.key] ?? {}),
                [variant]: node,
              }
            }}
            tintBackground={preview.tintBackground}
            tintLine={preview.tintLine}
            tintWash={preview.tintWash}
            title={preview.activeTitle}
            titleFontFamily={preview.titleFontFamily}
            titleScale={preview.titleScale}
            useBrandMark={preview.useBrandMark}
          />
        </div>
      </div>
    )
  }

  function renderDiscoverListCard(list: SourceListSummary) {
    const isSelected = selectedListKeys.includes(list.id)

    return (
      <button
        className={`list-card list-card--discover ${isSelected ? 'is-selected' : ''}`}
        key={list.id}
        onClick={() => handleToggleList(list)}
        type="button"
      >
        <div className="list-card__checkbox" aria-hidden="true">
          <span className={isSelected ? 'is-selected' : ''} />
        </div>
        <div className="list-card__body">
          <div className="list-card__line">
            <h3>{list.name}</h3>
            {list.itemCount > 0 ? (
              <span className="list-count-pill">
                {getCountLabel(list.itemCount, 'item')}
              </span>
            ) : null}
          </div>
          <p className="list-card__meta">{getDiscoverOwnerLabel(list)}</p>
        </div>
      </button>
    )
  }

  function renderMyListCard(list: SourceListSummary) {
    const isSelected = selectedListKeys.includes(list.id)

    return (
      <button
        className={`list-card list-card--mine ${isSelected ? 'is-selected' : ''}`}
        key={list.id}
        onClick={() => handleToggleList(list)}
        type="button"
      >
        <div className="list-card__checkbox" aria-hidden="true">
          <span className={isSelected ? 'is-selected' : ''} />
        </div>
        <div className="list-card__body">
          <div className="list-card__line">
            <h3>{list.name}</h3>
            {list.itemCount > 0 ? (
              <span className="list-count-pill">
                {getCountLabel(list.itemCount, 'item')}
              </span>
            ) : null}
          </div>
          <p className="list-card__meta">{getMyListMeta(list)}</p>
        </div>
      </button>
    )
  }

  function renderCoverCard(cover: SelectedCoverState) {
    const preview = buildPreviewModel(cover, posterAssetCacheRef.current)

    return (
      <article className="cover-card" key={cover.key}>
        <div className="cover-card__head">
          <div>
            <p className="panel-heading__eyebrow">{cover.list.sourceLabel}</p>
            <h3>{cover.list.name}</h3>
          </div>
        </div>

        <div className="cover-card__preview">{renderCoverFrame(cover, 'compact')}</div>

        <label className="field-label" htmlFor={`cover-name-${cover.key}`}>
          List name
        </label>
        <input
          autoComplete="off"
          className="field-input field-input--compact"
          id={`cover-name-${cover.key}`}
          name={`cover_name_${cover.key}`}
          onChange={(event) => {
            const nextValue = event.target.value

            updateCover(cover.key, (current) => ({
              ...current,
              fileName: nextValue,
            }))
          }}
          type="text"
          value={cover.fileName}
        />

        <p className="field-note field-note--compact field-note--single-line">
          Export name only. Edit image to change the cover title.
        </p>

        {cover.errorMessage ? (
          <p className="field-note field-note--compact field-note--error">
            {cover.errorMessage}
          </p>
        ) : (
          <p className="field-note field-note--compact">
            {preview.preset.aspectLabel} · {preview.preset.label}
          </p>
        )}

        <div className="panel-actions">
          <button
            className="action-button action-button--ghost"
            onClick={() => handleStartEditingCover(cover.key)}
            type="button"
          >
            Edit image
          </button>
          <button
            className="action-button action-button--ghost"
            onClick={() => handleToggleList(cover.list)}
            type="button"
          >
            Remove
          </button>
        </div>
      </article>
    )
  }

  return (
    <main className="app-shell">
      <section className="intro intro--app">
        <h1>betterer-covers</h1>
        <p className="intro__lede">Build poster-dynamic Fusion collections covers</p>
      </section>

      {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}
      {flashMessage ? <div className="success-banner">{flashMessage}</div> : null}

      <section className="wizard-shell">
        <div
          className={`wizard-shell__head ${
            hasStepHeaderCopy ? '' : 'wizard-shell__head--status-only'
          }`}
        >
          {hasStepHeaderCopy ? (
            <div>
              {activeStepMeta.eyebrow ? (
                <p className="panel-heading__eyebrow">{activeStepMeta.eyebrow}</p>
              ) : null}
              {currentStep !== 1 && activeStepMeta.title ? (
                <h2>{activeStepMeta.title}</h2>
              ) : null}
            </div>
          ) : null}
          <div className="wizard-shell__status">
            <span className="wizard-shell__step">Step {currentStep} of 4</span>
          </div>
        </div>
      </section>

      {currentStep === 1 ? (
        <section className="wizard-body wizard-body--accounts">
          <div className="wizard-grid wizard-grid--accounts">
            <article
              className={`panel-block panel-block--surface account-card ${
                isPublicTraktConnected ? 'is-connected' : ''
              } ${isPublicUserEditorOpen ? 'is-expanded' : ''}`}
            >
              <div className="account-card__summary">
                <div className="account-card__main">
                  <h3>Trakt Public</h3>
                  <p className="account-card__copy">@{publicTraktUsername} lists</p>
                  {isPublicTraktConnected ? (
                    <p className="account-card__status is-connected">Connected</p>
                  ) : null}
                </div>
                <div className="account-card__action">
                  <button
                    className="action-button action-button--ghost"
                    onClick={() =>
                      setIsPublicUserEditorOpen((current) => !current)
                    }
                    type="button"
                  >
                    Change
                  </button>
                </div>
              </div>
              {isPublicUserEditorOpen ? (
                <div className="account-card__reveal">
                  <div className="account-card__input-row">
                    <input
                      autoCapitalize="none"
                      autoComplete="off"
                      autoCorrect="off"
                      className="field-input field-input--compact"
                      data-1p-ignore="true"
                      data-form-type="other"
                      data-lpignore="true"
                      id="trakt-public-handle"
                      inputMode="text"
                      name="trakt_public_handle"
                      onChange={(event) => setPublicTraktDraft(event.target.value)}
                      placeholder="Enter username"
                      spellCheck={false}
                      type="text"
                      value={publicTraktDraft}
                    />
                    <button
                      className="action-button action-button--ghost action-button--inline"
                      disabled={
                        publicTraktDraft.trim().length === 0 ||
                        publicTraktDraft.trim() === publicTraktUsername
                      }
                      onClick={() => {
                        startTransition(() => {
                          setPublicTraktUsername(publicTraktDraft.trim())
                          setIsPublicUserEditorOpen(false)
                        })
                      }}
                      type="button"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              ) : null}
            </article>

            <article
              className={`panel-block panel-block--surface account-card ${
                isTraktConnected ? 'is-connected' : ''
              }`}
            >
              <div className="account-card__summary">
                <div className="account-card__main">
                  <h3>Trakt</h3>
                  <p className="account-card__copy">Watchlist, liked lists</p>
                  {isTraktConnected ? (
                    <p className="account-card__status is-connected">Connected</p>
                  ) : null}
                </div>
                <div className="account-card__action">
                  <button
                    className={`action-button ${
                      isTraktConnected
                        ? 'action-button--connected'
                        : 'action-button--ghost'
                    }`}
                    onClick={() => void handleStartTraktConnect()}
                    type="button"
                  >
                    {isTraktConnected ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </div>
            </article>

            <article
              className={`panel-block panel-block--surface account-card ${
                isPublicMetaDbConnected ? 'is-connected' : ''
              } ${isPublicMetaDbEditorOpen ? 'is-expanded' : ''}`}
            >
              <div className="account-card__summary">
                <div className="account-card__main">
                  <h3>PublicMetaDB</h3>
                  <p className="account-card__copy">Watchlist, personal lists</p>
                  {isPublicMetaDbConnected ? (
                    <p className="account-card__status is-connected">Connected</p>
                  ) : null}
                </div>
                <div className="account-card__action">
                  <button
                    className={`action-button ${
                      isPublicMetaDbConnected
                        ? 'action-button--connected'
                        : 'action-button--ghost'
                    }`}
                    onClick={() =>
                      setIsPublicMetaDbEditorOpen((current) => !current)
                    }
                    type="button"
                  >
                    {isPublicMetaDbConnected ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </div>
              {isPublicMetaDbEditorOpen ? (
                <div className="account-card__reveal">
                  <div className="account-card__input-row">
                    <input
                      autoCapitalize="none"
                      autoComplete="off"
                      autoCorrect="off"
                      className="field-input field-input--compact"
                      data-1p-ignore="true"
                      data-form-type="other"
                      data-lpignore="true"
                      id="publicmetadb-key"
                      inputMode="text"
                      name="publicmetadb_api_key"
                      onChange={(event) => setPublicMetaDbKeyDraft(event.target.value)}
                      placeholder="Paste API Key"
                      spellCheck={false}
                      type="text"
                      value={publicMetaDbKeyDraft}
                    />
                    <button
                      className="action-button action-button--ghost action-button--inline"
                      disabled={publicMetaDbKeyDraft.trim().length === 0}
                      onClick={() => void handleVerifyPublicMetaDb()}
                      type="button"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              ) : null}
            </article>

            <article
              className={`panel-block panel-block--surface account-card ${
                isStremioConnected ? 'is-connected' : ''
              } ${isStremioEditorOpen ? 'is-expanded' : ''}`}
            >
              <div className="account-card__summary">
                <div className="account-card__main">
                  <h3>Stremio Addons</h3>
                  <p className="account-card__copy">
                    Import catalogues from AIOMetadata or others
                  </p>
                  {isStremioConnected ? (
                    <p className="account-card__status is-connected">Connected</p>
                  ) : null}
                </div>
                <div className="account-card__action">
                  <button
                    className={`action-button ${
                      isStremioConnected
                        ? 'action-button--connected'
                        : 'action-button--ghost'
                    }`}
                    onClick={() => setIsStremioEditorOpen((current) => !current)}
                    type="button"
                  >
                    {isStremioConnected ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </div>
              {isStremioEditorOpen ? (
                <div className="account-card__reveal">
                  <div className="account-card__input-row">
                    <input
                      autoCapitalize="none"
                      autoComplete="off"
                      autoCorrect="off"
                      className="field-input field-input--compact"
                      data-1p-ignore="true"
                      data-form-type="other"
                      data-lpignore="true"
                      id="stremio-manifest"
                      inputMode="url"
                      name="stremio_manifest_url"
                      onChange={(event) => setStremioManifestDraft(event.target.value)}
                      placeholder="Paste manifest URL"
                      spellCheck={false}
                      type="url"
                      value={stremioManifestDraft}
                    />
                    <button
                      className="action-button action-button--ghost action-button--inline"
                      disabled={stremioManifestDraft.trim().length === 0}
                      onClick={() => void handleVerifyStremio()}
                      type="button"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          </div>

          <section className="wizard-footer">
            <div className="wizard-actions">
              <button
                className="action-button action-button--primary"
                onClick={() => setCurrentStep(2)}
                type="button"
              >
                Next
              </button>
            </div>
          </section>
        </section>
      ) : null}

      {currentStep === 2 ? (
        <section className="wizard-body">
          <section className="list-toolbar">
            <div className="segmented-control list-tabs" role="tablist" aria-label="List tabs">
              <button
                aria-selected={activeListTab === 'discover'}
                className={activeListTab === 'discover' ? 'is-active' : ''}
                onClick={() => setActiveListTab('discover')}
                type="button"
              >
                Discover
              </button>
              <button
                aria-selected={activeListTab === 'mine'}
                className={activeListTab === 'mine' ? 'is-active' : ''}
                onClick={() => setActiveListTab('mine')}
                type="button"
              >
                My Lists
              </button>
            </div>
          </section>

          {activeListTab === 'discover' ? (
            <section className="list-tab-pane">
              <div className="list-toolbar__search">
                <input
                  autoComplete="off"
                  className="field-input field-input--compact"
                  name="discover_list_search"
                  onChange={(event) => setDiscoverSearchQuery(event.target.value)}
                  placeholder="Search lists"
                  type="search"
                  value={discoverSearchQuery}
                />
              </div>

              <section className="panel-block panel-block--surface list-scroll-surface">
                <div className="panel-heading panel-heading--solo">
                  <div>
                    <p className="panel-heading__eyebrow">
                      Featured from {formatHandle(publicTraktUsername)}
                    </p>
                  </div>
                </div>

                <OverlayScrollArea className="list-scroll-surface__body">
                  <section className="wizard-grid wizard-grid--lists">
                    {discoverStatus === 'loading' ? (
                      <div className="empty-state">
                        Loading public lists from {formatHandle(publicTraktUsername)}…
                      </div>
                    ) : filteredDiscoverLists.length > 0 ? (
                      filteredDiscoverLists.map((list) => renderDiscoverListCard(list))
                    ) : (
                      <div className="empty-state">
                        {discoverSearchNeedle
                          ? `No lists match “${discoverSearchQuery.trim()}”.`
                          : `No public lists were found for ${formatHandle(publicTraktUsername)}.`}
                      </div>
                    )}
                  </section>
                </OverlayScrollArea>
              </section>
            </section>
          ) : null}

          {activeListTab === 'mine' ? (
            <section className="list-tab-pane">
              <div className="list-toolbar__search">
                <input
                  autoComplete="off"
                  className="field-input field-input--compact"
                  disabled={!hasConnectedMyLists}
                  name="my_list_search"
                  onChange={(event) => setMyListsSearchQuery(event.target.value)}
                  placeholder="Search lists"
                  type="search"
                  value={myListsSearchQuery}
                />
              </div>

              {!hasConnectedMyLists ? (
                <div className="empty-state">Connect an account to see your list</div>
              ) : (
                <section className="panel-stack panel-stack--sources">
                    <section className="panel-block panel-block--surface source-group">
                      <button
                        className="source-group__toggle"
                        onClick={() =>
                          setExpandedSources((current) => ({
                            ...current,
                            trakt: !current.trakt,
                          }))
                        }
                        type="button"
                      >
                        <div className="source-group__head">
                          <p className="panel-heading__eyebrow">Trakt</p>
                          {traktAccount.connected && traktLists.length > 0 ? (
                            <span className="source-group__count">
                              {getCountLabel(traktLists.length, 'list')}
                            </span>
                          ) : (
                            <span className="source-group__status">Not connected</span>
                          )}
                        </div>
                      </button>
                      {isTraktSourceOpen ? (
                        traktAccount.connected ? (
                          filteredTraktLists.length > 0 ? (
                            <OverlayScrollArea className="source-group__content">
                              <div className="wizard-grid wizard-grid--lists">
                                {filteredTraktLists.map((list) => renderMyListCard(list))}
                              </div>
                            </OverlayScrollArea>
                          ) : myListsSearchNeedle ? null : (
                            <OverlayScrollArea className="source-group__content">
                              <div className="empty-inline">No Trakt lists available right now.</div>
                            </OverlayScrollArea>
                          )
                        ) : (
                          <OverlayScrollArea className="source-group__content">
                            <div className="empty-inline">
                              Connect Trakt to load your lists and liked lists.
                            </div>
                          </OverlayScrollArea>
                        )
                      ) : null}
                    </section>

                    <section className="panel-block panel-block--surface source-group">
                      <button
                        className="source-group__toggle"
                        onClick={() =>
                          setExpandedSources((current) => ({
                            ...current,
                            publicmetadb: !current.publicmetadb,
                          }))
                        }
                        type="button"
                      >
                        <div className="source-group__head">
                          <p className="panel-heading__eyebrow">PublicMetaDB</p>
                          {publicMetaDbStatus === 'connected' && publicMetaDbLists.length > 0 ? (
                            <span className="source-group__count">
                              {getCountLabel(publicMetaDbLists.length, 'list')}
                            </span>
                          ) : (
                            <span className="source-group__status">Not connected</span>
                          )}
                        </div>
                      </button>
                      {isPublicMetaDbSourceOpen ? (
                        publicMetaDbStatus === 'connected' ? (
                          filteredPublicMetaDbLists.length > 0 ? (
                            <OverlayScrollArea className="source-group__content">
                              <div className="wizard-grid wizard-grid--lists">
                                {filteredPublicMetaDbLists.map((list) => renderMyListCard(list))}
                              </div>
                            </OverlayScrollArea>
                          ) : myListsSearchNeedle ? null : (
                            <OverlayScrollArea className="source-group__content">
                              <div className="empty-inline">
                                No PublicMetaDB lists available right now.
                              </div>
                            </OverlayScrollArea>
                          )
                        ) : (
                          <OverlayScrollArea className="source-group__content">
                            <div className="empty-inline">
                              Add a PublicMetaDB API key to load your lists and watchlists.
                            </div>
                          </OverlayScrollArea>
                        )
                      ) : null}
                    </section>

                    <section className="panel-block panel-block--surface source-group">
                      <button
                        className="source-group__toggle"
                        onClick={() =>
                          setExpandedSources((current) => ({
                            ...current,
                            stremio: !current.stremio,
                          }))
                        }
                        type="button"
                      >
                        <div className="source-group__head">
                          <p className="panel-heading__eyebrow">Stremio Addons</p>
                          {stremioStatus === 'connected' && stremioManifest?.lists.length ? (
                            <span className="source-group__count">
                              {getCountLabel(stremioManifest.lists.length, 'list')}
                            </span>
                          ) : (
                            <span className="source-group__status">Not connected</span>
                          )}
                        </div>
                      </button>
                      {isStremioSourceOpen ? (
                        stremioStatus === 'connected' ? (
                          filteredStremioLists.length > 0 ? (
                            <OverlayScrollArea className="source-group__content">
                              <div className="wizard-grid wizard-grid--lists">
                                {filteredStremioLists.map((list) => renderMyListCard(list))}
                              </div>
                            </OverlayScrollArea>
                          ) : myListsSearchNeedle ? null : (
                            <OverlayScrollArea className="source-group__content">
                              <div className="empty-inline">
                                No Stremio catalogues available right now.
                              </div>
                            </OverlayScrollArea>
                          )
                        ) : (
                          <OverlayScrollArea className="source-group__content">
                            <div className="empty-inline">
                              Add a Stremio manifest URL to pull its catalogues as selectable lists.
                            </div>
                          </OverlayScrollArea>
                        )
                      ) : null}
                    </section>

                    {myListsSearchNeedle && !hasAnyFilteredMyLists ? (
                      <div className="empty-state">
                        {`No lists match “${myListsSearchQuery.trim()}”.`}
                      </div>
                    ) : null}
                  </section>
              )}
            </section>
          ) : null}

          <section className="wizard-footer">
            <p className="wizard-footer__meta">{selectedListKeys.length} selected</p>
            <div className="wizard-actions">
              <button
                className="action-button action-button--ghost"
                onClick={() => setCurrentStep(1)}
                type="button"
              >
                Back
              </button>
              <button
                className="action-button action-button--primary"
                disabled={selectedListKeys.length === 0}
                onClick={() => setCurrentStep(3)}
                type="button"
              >
                Next
              </button>
            </div>
          </section>
        </section>
      ) : null}

      {currentStep === 3 ? (
        editingCover ? (
          <section className="wizard-body">
            <div className="workspace">
              <section className="preview-panel">
                <div className="preview-panel__meta">
                  <div>
                    <p className="panel-heading__eyebrow">Preview</p>
                    <p className="preview-panel__subhead">
                      {editingCover.list.sourceLabel} · {editingCover.list.name}
                    </p>
                  </div>
                </div>
                <div className="preview-canvas">{renderCoverFrame(editingCover, 'editor')}</div>
              </section>

              <section className="control-panel">
                <div className="control-panel__stack">
                  <div className="panel-grid">
                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Aspect ratio</p>
                      </div>
                      <div
                        className="segmented-control segmented-control--triple segmented-control--compact"
                        role="tablist"
                        aria-label="Aspect ratio"
                      >
                        {ASPECT_RATIO_OPTIONS.map((option) => (
                          <button
                            aria-selected={editingCover.editor.aspectRatio === option.id}
                            className={
                              editingCover.editor.aspectRatio === option.id ? 'is-active' : ''
                            }
                            key={option.id}
                            onClick={() =>
                              updateEditingEditor((current) => ({
                                ...current,
                                aspectRatio: option.id,
                              }))
                            }
                            type="button"
                          >
                            {option.id === 'landscape'
                              ? '16:9'
                              : option.id === 'poster'
                                ? '2:3'
                                : '1:1'}
                          </button>
                        ))}
                      </div>
                      <label className="field-label field-label--subfield" htmlFor="cover-title">
                        Cover title
                      </label>
                      <input
                        autoComplete="off"
                        className="field-input field-input--compact"
                        id="cover-title"
                        name="cover_image_title"
                        onChange={(event) =>
                          updateEditingEditor((current) => ({
                            ...current,
                            title: event.target.value,
                          }))
                        }
                        type="text"
                        value={editingCover.editor.title}
                      />
                    </div>

                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Brand</p>
                      </div>
                      <div
                        className="segmented-control segmented-control--compact"
                        role="tablist"
                        aria-label="Brand mode"
                      >
                        <button
                          aria-selected={editingCover.editor.displayMode === 'auto'}
                          className={
                            editingCover.editor.displayMode === 'auto'
                              ? 'is-active'
                              : ''
                          }
                          onClick={() =>
                            updateEditingEditor((current) => ({
                              ...current,
                              displayMode: 'auto',
                            }))
                          }
                          type="button"
                        >
                          Logo
                        </button>
                        <button
                          aria-selected={editingCover.editor.displayMode === 'text'}
                          className={
                            editingCover.editor.displayMode === 'text'
                              ? 'is-active'
                              : ''
                          }
                          onClick={() =>
                            updateEditingEditor((current) => ({
                              ...current,
                              displayMode: 'text',
                            }))
                          }
                          type="button"
                        >
                          Text
                        </button>
                      </div>
                      <label className="field-label field-label--subfield" htmlFor="brand-logo">
                        Logo
                      </label>
                      <select
                        className="field-input field-select"
                        id="brand-logo"
                        onChange={(event) =>
                          updateEditingEditor((current) => {
                            const brandOverrideId = event.target.value || null
                            const nextBrand = resolveBrand(
                              current.title,
                              brandOverrideId,
                            )

                            return {
                              ...current,
                              brandOverrideId,
                              displayMode: nextBrand ? 'auto' : 'text',
                            }
                          })
                        }
                        value={editingCover.editor.brandOverrideId ?? ''}
                      >
                        <option value="">Auto-detect</option>
                        {BRAND_PICKER_OPTIONS.map((brand) => (
                          <option key={brand.id} value={brand.id}>
                            {brand.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="panel-grid">
                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Style</p>
                      </div>
                      <select
                        className="field-input field-select"
                        onChange={(event) =>
                          updateEditingEditor((current) => ({
                            ...current,
                            designFamilyId: event.target.value as DesignFamilyId,
                          }))
                        }
                        value={editingCover.editor.designFamilyId}
                      >
                        {getDesignOptions(editingCover.editor.aspectRatio).map((option) => (
                          <option key={option.id} value={option.familyId}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Posters</p>
                      </div>
                      <select
                        className="field-input field-select"
                        onChange={(event) =>
                          updateEditingEditor((current) => ({
                            ...current,
                            posterLayoutId: event.target.value as PosterLayoutId,
                          }))
                        }
                        value={editingCover.editor.posterLayoutId}
                      >
                        {POSTER_LAYOUT_OPTIONS.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="panel-grid panel-grid--editor-balance">
                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Font</p>
                      </div>
                      <select
                        className="field-input field-select"
                        onChange={(event) =>
                          updateEditingEditor((current) => ({
                            ...current,
                            titleFontId: event.target.value as CoverFontId,
                          }))
                        }
                        value={editingCover.editor.titleFontId}
                      >
                        {COVER_FONT_OPTIONS.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <p className="field-label field-label--subfield">Font size</p>
                      <select
                        className="field-input field-select"
                        onChange={(event) =>
                          updateEditingEditor((current) => ({
                            ...current,
                            titleSizeId: event.target.value as TitleSizeId,
                          }))
                        }
                        value={editingCover.editor.titleSizeId}
                      >
                        {TITLE_SIZE_OPTIONS.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Background</p>
                      </div>
                      <div className="field-color-row field-color-row--editor">
                        <input
                          aria-label="Background color"
                          className={`field-color-input ${
                            editingCover.editor.backgroundMode === 'custom'
                              ? 'field-color-input--active'
                              : ''
                          }`}
                          onChange={(event) => {
                            const nextColor = normalizeHexColor(event.target.value)
                            updateEditingEditor((current) => ({
                              ...current,
                              backgroundColor: nextColor,
                              backgroundMode: 'custom',
                            }))
                          }}
                          type="color"
                          value={
                            editingCover.editor.backgroundColor ??
                            DEFAULT_BACKGROUND_PICKER
                          }
                        />
                        {(['tint', 'default', 'transparent'] as BackgroundMode[]).map(
                          (mode) => (
                            <button
                              className={`field-color-reset ${
                                editingCover.editor.backgroundMode === mode
                                  ? 'is-active'
                                  : ''
                              }`}
                              key={mode}
                              onClick={() =>
                                updateEditingEditor((current) => ({
                                  ...current,
                                  backgroundMode: mode,
                                }))
                              }
                              type="button"
                            >
                              {mode === 'tint'
                                ? 'Tint'
                                : mode === 'default'
                                  ? 'Solid'
                                  : 'Transparent'}
                            </button>
                          ),
                        )}
                      </div>
                      <p className="field-label field-label--subfield">Mosaic</p>
                      <button
                        className="action-button action-button--ghost action-button--full action-button--field"
                        onClick={() =>
                          updateEditingEditor((current) => ({
                            ...current,
                            shuffleSeed: current.shuffleSeed + 1,
                          }))
                        }
                        type="button"
                      >
                        Shuffle
                      </button>
                    </div>
                  </div>

                  <div className="panel-actions">
                    <button
                      className="action-button action-button--ghost"
                      onClick={() => handleCancelEditingCover()}
                      type="button"
                    >
                      Back to previews
                    </button>
                    <button
                      className="action-button action-button--primary"
                      onClick={() => handleSaveEditingCover()}
                      type="button"
                    >
                      Save and return
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </section>
        ) : (
          <section className="wizard-body">
            <div className="wizard-grid wizard-grid--covers">
              {selectedCovers.map((cover) => renderCoverCard(cover))}
            </div>

            <section className="wizard-footer">
              <p className="wizard-footer__meta">
                {readyCoverCount} of {selectedCovers.length} covers ready
              </p>
              <div className="wizard-actions">
                <button
                  className="action-button action-button--ghost"
                  onClick={() => setCurrentStep(2)}
                  type="button"
                >
                  Back
                </button>
                <button
                  className="action-button action-button--primary"
                  disabled={
                    selectedCovers.length === 0 ||
                    readyCoverCount !== selectedCovers.length
                  }
                  onClick={() => setCurrentStep(4)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </section>
          </section>
        )
      ) : null}

      {currentStep === 4 ? (
        <section className="wizard-body">
          <section className="panel-block panel-block--surface fusion-callout">
            <div className="fusion-callout__body">
              <div>
                <p className="panel-heading__eyebrow">Step 4 Export</p>
                <h3>
                  {step4ExportMode === 'fusion'
                    ? 'Fusion URL master'
                    : 'Download PNGs'}
                </h3>
                <p className="fusion-callout__copy">
                  {step4ExportMode === 'fusion'
                    ? 'Render the current covers exactly as shown, upload each image to Cloudflare R2, then publish a Fusion JSON config URL you can paste into the Fusion app.'
                    : 'Save each final PNG locally. Switch back to Fusion URL master whenever you want to publish the same covers to Cloudflare R2 instead.'}
                </p>
              </div>

              <div className="segmented-control fusion-callout__modes">
                <button
                  className={step4ExportMode === 'fusion' ? 'is-active' : ''}
                  disabled={isGeneratingFusion}
                  onClick={() => setStep4ExportMode('fusion')}
                  type="button"
                >
                  Fusion URL master
                </button>
                <button
                  className={step4ExportMode === 'download' ? 'is-active' : ''}
                  disabled={isGeneratingFusion}
                  onClick={() => setStep4ExportMode('download')}
                  type="button"
                >
                  PNG downloads
                </button>
              </div>

              {step4ExportMode === 'fusion' ? (
                <div className="fusion-callout__controls">
                  <label className="field-label" htmlFor="fusion-collection-title">
                    Collection title
                  </label>
                  <input
                    className="field-input field-input--compact"
                    id="fusion-collection-title"
                    onChange={(event) => setFusionCollectionTitle(event.target.value)}
                    placeholder="Fusion Collection"
                    type="text"
                    value={fusionCollectionTitle}
                  />
                  <p
                    className={`field-note ${
                      fusionBlockingMessage ? 'field-note--error' : ''
                    }`}
                  >
                    {fusionBlockingMessage ??
                      (fusionExportResult
                        ? 'Generate again after any title or design changes so the published config stays in sync.'
                        : 'The collection title becomes the top-level widget title in the exported Fusion JSON.')}
                  </p>
                  <code className="fusion-callout__code">
                    {fusionExportResult?.jsonUrl ??
                      'Generate to publish a copyable Fusion config URL.'}
                  </code>
                  {isGeneratingFusion ? (
                    <p className="field-note">{fusionExportProgress}</p>
                  ) : fusionExportResult ? (
                    <p className="field-note">
                      JSON and images are live in R2 and ready to paste into Fusion.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="fusion-callout__actions">
              {step4ExportMode === 'fusion' ? (
                <>
                  <button
                    className="action-button action-button--primary action-button--inline"
                    disabled={
                      isGeneratingFusion ||
                      selectedCovers.length === 0 ||
                      fusionReadyCoverCount !== selectedCovers.length ||
                      Boolean(fusionBlockingMessage)
                    }
                    onClick={() => void handleGenerateFusionCollection()}
                    type="button"
                  >
                    {isGeneratingFusion ? 'Generating…' : 'Generate Fusion URL'}
                  </button>
                  <button
                    className="action-button action-button--ghost action-button--inline"
                    disabled={!fusionExportResult?.jsonUrl}
                    onClick={() =>
                      fusionExportResult
                        ? void handleCopyText(
                            fusionExportResult.jsonUrl,
                            'Fusion URL copied.',
                          )
                        : undefined
                    }
                    type="button"
                  >
                    Copy URL
                  </button>
                </>
              ) : null}
            </div>
          </section>

          <div className="wizard-grid wizard-grid--covers">
            {selectedCovers.map((cover) => (
              <article className="cover-card cover-card--export" key={cover.key}>
                <div className="cover-card__head">
                  <div>
                    <p className="panel-heading__eyebrow">{cover.list.sourceLabel}</p>
                    <h3>{cover.fileName}</h3>
                  </div>
                  <span className="panel-badge">{cover.editor.aspectRatio}</span>
                </div>

                <div className="cover-card__preview">{renderCoverFrame(cover, 'export')}</div>

                <p className="field-note field-note--compact">{getCoverDisplayTitle(cover)}</p>

                {step4ExportMode === 'download' ? (
                  <div className="panel-actions">
                    <button
                      className="action-button action-button--primary"
                      disabled={
                        cover.itemsStatus !== 'ready' ||
                        !coverPreviewReadyByKey[cover.key] ||
                        downloadingKey === cover.key
                      }
                      onClick={() => void handleDownloadCover(cover)}
                      type="button"
                    >
                      {downloadingKey === cover.key
                        ? 'Rendering PNG…'
                        : 'Download PNG'}
                    </button>
                  </div>
                ) : (
                  <div className="fusion-card__meta">
                    <p className="field-note field-note--single-line">
                      {fusionExportResult?.imageUrlsByKey[cover.key] ??
                        'This cover will be uploaded to Cloudflare R2 when you generate the Fusion URL.'}
                    </p>
                    <div className="panel-actions">
                      <button
                        className="action-button action-button--ghost"
                        disabled={!fusionExportResult?.imageUrlsByKey[cover.key]}
                        onClick={() =>
                          fusionExportResult?.imageUrlsByKey[cover.key]
                            ? void handleCopyText(
                                fusionExportResult.imageUrlsByKey[cover.key],
                                'Image URL copied.',
                              )
                            : undefined
                        }
                        type="button"
                      >
                        Copy image URL
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>

          <section className="wizard-footer">
            <p className="wizard-footer__meta">{selectedCovers.length} export cards</p>
            <div className="wizard-actions">
              <button
                className="action-button action-button--ghost"
                onClick={() => setCurrentStep(3)}
                type="button"
              >
                Back
              </button>
            </div>
          </section>
        </section>
      ) : null}
    </main>
  )
}

export default App
