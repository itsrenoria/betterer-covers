import { startTransition, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { toPng } from 'html-to-image'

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
  verifyPublicMetaDb,
  verifyStremioAddon,
} from './lib/api'
import { buildPalette, detectBrand } from './lib/brands'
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

type CoverFontId = (typeof COVER_FONT_OPTIONS)[number]['id']
type TitleSizeId = (typeof TITLE_SIZE_OPTIONS)[number]['id']
type BackgroundMode = 'default' | 'custom' | 'transparent' | 'tint'
type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'
type WizardStep = 1 | 2 | 3 | 4

type CoverEditorState = {
  aspectRatio: AspectRatioId
  backgroundColor: string | null
  backgroundMode: BackgroundMode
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
  backgroundHelpText: string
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
    title: 'Pick the lists you want',
  },
  3: {
    eyebrow: 'Preview Images',
    title: 'Review and edit each cover',
  },
  4: {
    eyebrow: 'Final Images',
    title: 'Download your final set',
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

function waitForImageElement(image: HTMLImageElement) {
  if (image.complete) {
    if (image.naturalWidth > 0 && typeof image.decode === 'function') {
      return Promise.race([
        image.decode().catch(() => undefined),
        waitForTimeout(1200),
      ])
    }

    return Promise.resolve()
  }

  return Promise.race([
    new Promise<void>((resolve) => {
      const handleDone = () => resolve()

      image.addEventListener('load', handleDone, { once: true })
      image.addEventListener('error', handleDone, { once: true })
    }),
    waitForTimeout(4000),
  ])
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

function createDefaultEditorState(listName: string): CoverEditorState {
  return {
    aspectRatio: DEFAULT_ASPECT_RATIO,
    backgroundColor: null,
    backgroundMode: 'default',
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

function getBackgroundHelpText(mode: BackgroundMode) {
  if (mode === 'transparent') {
    return 'Removes the backdrop in both preview and export.'
  }

  if (mode === 'tint') {
    return 'Keeps the accent hue but removes the dark base.'
  }

  if (mode === 'custom') {
    return 'Uses your own accent color for the cover backdrop.'
  }

  return 'Uses the style backdrop exactly as designed.'
}

function getListCountText(count: number) {
  return `${count} ${count === 1 ? 'list' : 'lists'}`
}

function buildPreviewModel(cover: SelectedCoverState): CoverPreviewModel {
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
  const detectedBrand = detectBrand(activeTitle)
  const activePalette = buildPalette(activeTitle, detectedBrand)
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
        ? withAlpha(cover.editor.backgroundColor, detectedBrand ? 0.09 : 0.08)
        : activePalette.wash
      : null
  const tintLine =
    cover.editor.backgroundMode === 'tint'
      ? cover.editor.backgroundColor
        ? withAlpha(cover.editor.backgroundColor, 0.34)
        : activePalette.line
      : null
  const useBrandMark =
    cover.editor.displayMode === 'auto' && detectedBrand !== null
  const posters = buildPosterDeck(
    cover.items,
    `${cover.key}:${cover.fileName}`,
    cover.editor.shuffleSeed,
  )

  return {
    activeTitle,
    backgroundHelpText: getBackgroundHelpText(cover.editor.backgroundMode),
    backgroundOverride,
    brand: detectedBrand,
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

function App() {
  const previewNodesRef = useRef<Record<string, HTMLDivElement | null>>({})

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
  const [expandedSources, setExpandedSources] = useState({
    publicmetadb: true,
    stremio: true,
    trakt: true,
  })
  const [selectedListKeys, setSelectedListKeys] = useState<string[]>([])
  const [coversByKey, setCoversByKey] = useState<
    Record<string, SelectedCoverState>
  >({})
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)

  const selectedCovers = selectedListKeys
    .map((key) => coversByKey[key])
    .filter((cover): cover is SelectedCoverState => Boolean(cover))
  const editingCover =
    editingCoverKey && coversByKey[editingCoverKey]
      ? coversByKey[editingCoverKey]
      : null
  const hasConnectedMyLists =
    traktAccount.connected ||
    publicMetaDbStatus === 'connected' ||
    stremioStatus === 'connected'
  const activeStepMeta = STEP_DETAILS[currentStep]
  const discoverFeatured = discoverLists.slice(0, 5)
  const readyCoverCount = selectedCovers.filter(
    (cover) => cover.itemsStatus === 'ready',
  ).length
  const isPublicTraktConnected = publicTraktStatus === 'connected'
  const isTraktConnected = traktStatus === 'connected' && traktAccount.connected
  const isPublicMetaDbConnected = publicMetaDbStatus === 'connected'
  const isStremioConnected = stremioStatus === 'connected'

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
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) {
        return
      }

      if (event.data?.type !== 'betterer-trakt-auth') {
        return
      }

      if (!event.data.success) {
        setTraktStatus('error')
        setErrorMessage(event.data.message ?? 'Trakt sign-in did not complete.')
        return
      }

      setFlashMessage(event.data.message ?? 'Trakt connected.')
      setErrorMessage(null)

      void fetchTraktAccount()
        .then((account) => {
          startTransition(() => {
            setTraktAccount(account)
            setTraktStatus(account.connected ? 'connected' : 'idle')
          })
        })
        .catch((error) => {
          setTraktStatus('error')
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Could not refresh the Trakt account.',
          )
        })
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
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
    if (currentStep < 3) {
      return
    }

    const controller = new AbortController()

    async function loadMissingCoverItems() {
      const pendingCovers = selectedListKeys
        .map((key) => coversByKey[key])
        .filter(
          (cover): cover is SelectedCoverState =>
            Boolean(cover) && cover.itemsStatus === 'idle',
        )

      await Promise.all(
        pendingCovers.map(async (cover) => {
          setCoversByKey((current) => ({
            ...current,
            [cover.key]: {
              ...current[cover.key],
              errorMessage: null,
              itemsStatus: 'loading',
            },
          }))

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

            setCoversByKey((current) => ({
              ...current,
              [cover.key]: {
                ...current[cover.key],
                errorMessage: null,
                items,
                itemsStatus: 'ready',
              },
            }))
          } catch (error) {
            if (controller.signal.aborted) {
              return
            }

            setCoversByKey((current) => ({
              ...current,
              [cover.key]: {
                ...current[cover.key],
                errorMessage:
                  error instanceof Error
                    ? error.message
                    : 'Could not load poster items for this list.',
                itemsStatus: 'error',
              },
            }))
          }
        }),
      )
    }

    void loadMissingCoverItems()

    return () => controller.abort()
  }, [
    coversByKey,
    currentStep,
    publicMetaDbKey,
    publicTraktUsername,
    selectedListKeys,
    stremioManifestUrl,
  ])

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

  function handleToggleList(list: SourceListSummary) {
    setSelectedListKeys((current) => {
      const isSelected = current.includes(list.id)

      if (isSelected) {
        if (editingCoverKey === list.id) {
          setEditingCoverKey(null)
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
  }

  async function handleStartTraktConnect() {
    try {
      setTraktStatus('verifying')
      setErrorMessage(null)

      const { url } = await fetchTraktConnectUrl()
      const popup = window.open(
        url,
        'betterer-trakt-auth',
        'popup=yes,width=640,height=760',
      )

      if (!popup) {
        window.location.href = url
      }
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

  async function handleDownloadCover(cover: SelectedCoverState) {
    const previewNode = previewNodesRef.current[cover.key]

    if (!previewNode) {
      return
    }

    const preview = buildPreviewModel(cover)

    setDownloadingKey(cover.key)
    setErrorMessage(null)

    try {
      await waitForPreviewAssets(
        previewNode,
        preview.selectedTitleFont.fontLoad,
      )

      const dataUrl = await toPng(previewNode, {
        canvasHeight: preview.preset.exportHeight,
        canvasWidth: preview.preset.exportWidth,
        imagePlaceholder: TRANSPARENT_PIXEL,
        includeQueryParams: true,
        onImageErrorHandler: () => undefined,
        pixelRatio: 1,
      })

      const link = document.createElement('a')
      link.download = `${sanitizeDownloadName(cover.fileName)}-${cover.editor.aspectRatio}.png`
      link.href = dataUrl
      link.click()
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

  async function handleCopyFusionPlaceholder(cover: SelectedCoverState) {
    try {
      await navigator.clipboard.writeText(
        `Fusion URL placeholder for ${cover.fileName}`,
      )
      setFlashMessage('Fusion URL placeholder copied.')
    } catch {
      setErrorMessage('Clipboard access is not available in this browser.')
    }
  }

  async function handleCopyFusionCollectionPlaceholder() {
    const placeholder = `Fusion collection placeholder for ${selectedCovers
      .map((cover) => cover.fileName)
      .join(', ')}`

    try {
      await navigator.clipboard.writeText(placeholder)
      setFlashMessage('Fusion collection placeholder copied.')
    } catch {
      setErrorMessage('Clipboard access is not available in this browser.')
    }
  }

  function renderCoverFrame(
    cover: SelectedCoverState,
    variant: 'compact' | 'editor' | 'export',
  ) {
    const preview = buildPreviewModel(cover)
    const activePalette = buildPalette(preview.activeTitle, preview.brand)
    const frameStyle = {
      '--frame-aspect': preview.preset.frameAspect,
      '--frame-max-width': variant === 'compact' ? '100%' : preview.preset.frameMaxWidth,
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
              previewNodesRef.current[cover.key] = node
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

  function renderListCard(list: SourceListSummary) {
    const isSelected = selectedListKeys.includes(list.id)

    return (
      <button
        className={`list-card ${isSelected ? 'is-selected' : ''}`}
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
            <span className="panel-badge panel-badge--quiet">
              {list.itemCount ? `${list.itemCount} items` : 'Open list'}
            </span>
          </div>
          <p className="list-card__meta">{getSourceSectionLabel(list)}</p>
          {list.description ? (
            <p className="list-card__description">{list.description}</p>
          ) : null}
        </div>
        <div className="list-card__aside">
          <span className="panel-badge">{list.sourceLabel}</span>
          <span className="list-card__selection-copy">
            {list.note ?? (isSelected ? 'Selected' : 'Tap to select')}
          </span>
        </div>
      </button>
    )
  }

  function renderDiscoverTile(list: SourceListSummary) {
    const isSelected = selectedListKeys.includes(list.id)
    const tilePalette = buildPalette(list.name, detectBrand(list.name))

    return (
      <button
        className={`discover-tile ${isSelected ? 'is-selected' : ''}`}
        key={list.id}
        onClick={() => handleToggleList(list)}
        style={{ '--tile-accent': tilePalette.accent } as CSSProperties}
        type="button"
      >
        <span className="discover-tile__eyebrow">{list.sourceLabel}</span>
        <strong>{list.name}</strong>
        <span className="discover-tile__meta">
          {list.itemCount ? `${list.itemCount} items` : 'Open list'}
        </span>
      </button>
    )
  }

  function renderCoverCard(cover: SelectedCoverState) {
    const preview = buildPreviewModel(cover)

    return (
      <article className="cover-card" key={cover.key}>
        <div className="cover-card__head">
          <div>
            <p className="panel-heading__eyebrow">{cover.list.sourceLabel}</p>
            <h3>{cover.list.name}</h3>
          </div>
          <span
            className={`preview-status ${
              cover.itemsStatus === 'ready' ? 'preview-status--ready' : ''
            }`}
          >
            {cover.itemsStatus === 'loading'
              ? 'Loading'
              : cover.itemsStatus === 'error'
                ? 'Issue'
                : cover.itemsStatus === 'ready'
                  ? 'Ready'
                  : 'Queued'}
          </span>
        </div>

        <div className="cover-card__preview">{renderCoverFrame(cover, 'compact')}</div>

        <label className="field-label" htmlFor={`cover-name-${cover.key}`}>
          List name
        </label>
        <input
          className="field-input field-input--compact"
          id={`cover-name-${cover.key}`}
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

        <p className="field-note field-note--compact">
          Image title stays in edit mode. This name is for your cover set and export.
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
            onClick={() => setEditingCoverKey(cover.key)}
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
        <p className="intro__lede">Dynamic cover images for Fusion collections.</p>
      </section>

      {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}
      {flashMessage ? <div className="success-banner">{flashMessage}</div> : null}

      <section className="wizard-shell">
        <div className="wizard-shell__head">
          <div>
            <p className="panel-heading__eyebrow">{activeStepMeta.eyebrow}</p>
            {currentStep === 1 ? null : <h2>{activeStepMeta.title}</h2>}
          </div>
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
                      className="field-input field-input--compact"
                      id="public-trakt-user"
                      onChange={(event) => setPublicTraktDraft(event.target.value)}
                      placeholder="Enter username"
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
                      className="field-input field-input--compact"
                      id="publicmetadb-key"
                      onChange={(event) => setPublicMetaDbKeyDraft(event.target.value)}
                      placeholder="Paste API Key"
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
                    Import catalogues from AIOMetada or others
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
                      className="field-input field-input--compact"
                      id="stremio-manifest"
                      onChange={(event) => setStremioManifestDraft(event.target.value)}
                      placeholder="Paste manifest URL"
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
            <div className="panel-heading panel-heading--solo">
              <div>
                <p className="panel-heading__eyebrow">Step 2</p>
                <h2>Select Lists</h2>
              </div>
            </div>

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
            <>
              {discoverFeatured.length > 0 ? (
                <section className="panel-block panel-block--surface discover-strip">
                  <div className="panel-heading panel-heading--solo">
                    <div>
                      <p className="panel-heading__eyebrow">Featured From @{publicTraktUsername}</p>
                    </div>
                  </div>
                  <div className="discover-strip__rail">
                    {discoverFeatured.map((list) => renderDiscoverTile(list))}
                  </div>
                </section>
              ) : null}

              <section className="wizard-grid wizard-grid--lists">
                {discoverStatus === 'loading' ? (
                  <div className="empty-state">
                    Loading public lists from @{publicTraktUsername}…
                  </div>
                ) : discoverLists.length > 0 ? (
                  discoverLists.map((list) => renderListCard(list))
                ) : (
                  <div className="empty-state">
                    No public lists were found for @{publicTraktUsername}.
                  </div>
                )}
              </section>
            </>
          ) : null}

          {activeListTab === 'mine' ? (
            <section className="panel-stack">
              {!hasConnectedMyLists ? (
                <div className="empty-state">Connect an account to see your list</div>
              ) : (
                <>
                  <section className="panel-block panel-block--surface">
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
                      <span>Trakt</span>
                      <span>{traktLists.length ? getListCountText(traktLists.length) : 'Not connected'}</span>
                    </button>
                    {expandedSources.trakt ? (
                      traktAccount.connected && traktLists.length > 0 ? (
                        <div className="wizard-grid wizard-grid--lists">
                          {traktLists.map((list) => renderListCard(list))}
                        </div>
                      ) : (
                        <div className="empty-inline">Connect Trakt to load your lists and liked lists.</div>
                      )
                    ) : null}
                  </section>

                  <section className="panel-block panel-block--surface">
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
                      <span>PublicMetaDB</span>
                      <span>
                        {publicMetaDbLists.length
                          ? getListCountText(publicMetaDbLists.length)
                          : 'Not connected'}
                      </span>
                    </button>
                    {expandedSources.publicmetadb ? (
                      publicMetaDbStatus === 'connected' && publicMetaDbLists.length > 0 ? (
                        <div className="wizard-grid wizard-grid--lists">
                          {publicMetaDbLists.map((list) => renderListCard(list))}
                        </div>
                      ) : (
                        <div className="empty-inline">
                          Add a PublicMetaDB API key to load your lists and watchlists.
                        </div>
                      )
                    ) : null}
                  </section>

                  <section className="panel-block panel-block--surface">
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
                      <span>Stremio Addons</span>
                      <span>
                        {stremioManifest?.lists.length
                          ? getListCountText(stremioManifest.lists.length)
                          : 'Not connected'}
                      </span>
                    </button>
                    {expandedSources.stremio ? (
                      stremioStatus === 'connected' && stremioManifest?.lists.length ? (
                        <div className="wizard-grid wizard-grid--lists">
                          {stremioManifest.lists.map((list) => renderListCard(list))}
                        </div>
                      ) : (
                        <div className="empty-inline">
                          Add a Stremio manifest URL to pull its catalogues as selectable lists.
                        </div>
                      )
                    ) : null}
                  </section>
                </>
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
            <section className="editor-banner">
              <div>
                <p className="panel-heading__eyebrow">Edit Image</p>
                <h2>{editingCover.fileName}</h2>
              </div>
              <button
                className="action-button action-button--ghost action-button--inline"
                onClick={() => setEditingCoverKey(null)}
                type="button"
              >
                Back to previews
              </button>
            </section>

            <div className="workspace">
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
                              editingCover.editor.aspectRatio === option.id
                                ? 'is-active'
                                : ''
                            }
                            key={option.id}
                            onClick={() =>
                              updateCover(editingCover.key, (current) => ({
                                ...current,
                                editor: {
                                  ...current.editor,
                                  aspectRatio: option.id,
                                },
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
                          disabled={!detectBrand(editingCover.editor.title)}
                          onClick={() =>
                            updateCover(editingCover.key, (current) => ({
                              ...current,
                              editor: {
                                ...current.editor,
                                displayMode: 'auto',
                              },
                            }))
                          }
                          type="button"
                        >
                          Auto
                        </button>
                        <button
                          aria-selected={editingCover.editor.displayMode === 'text'}
                          className={
                            editingCover.editor.displayMode === 'text'
                              ? 'is-active'
                              : ''
                          }
                          onClick={() =>
                            updateCover(editingCover.key, (current) => ({
                              ...current,
                              editor: {
                                ...current.editor,
                                displayMode: 'text',
                              },
                            }))
                          }
                          type="button"
                        >
                          Custom
                        </button>
                      </div>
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
                          updateCover(editingCover.key, (current) => ({
                            ...current,
                            editor: {
                              ...current.editor,
                              designFamilyId: event.target.value as DesignFamilyId,
                            },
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
                          updateCover(editingCover.key, (current) => ({
                            ...current,
                            editor: {
                              ...current.editor,
                              posterLayoutId: event.target.value as PosterLayoutId,
                            },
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

                  <div className="panel-grid">
                    <div className="panel-block panel-block--surface panel-block--compact">
                      <div className="panel-heading panel-heading--solo panel-heading--tight">
                        <p className="panel-heading__eyebrow">Font</p>
                      </div>
                      <select
                        className="field-input field-select"
                        onChange={(event) =>
                          updateCover(editingCover.key, (current) => ({
                            ...current,
                            editor: {
                              ...current.editor,
                              titleFontId: event.target.value as CoverFontId,
                            },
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
                          updateCover(editingCover.key, (current) => ({
                            ...current,
                            editor: {
                              ...current.editor,
                              titleSizeId: event.target.value as TitleSizeId,
                            },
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
                      <div className="field-color-row">
                        <input
                          aria-label="Background color"
                          className={`field-color-input ${
                            editingCover.editor.backgroundMode === 'custom'
                              ? 'field-color-input--active'
                              : ''
                          }`}
                          onChange={(event) => {
                            const nextColor = normalizeHexColor(event.target.value)
                            updateCover(editingCover.key, (current) => ({
                              ...current,
                              editor: {
                                ...current.editor,
                                backgroundColor: nextColor,
                                backgroundMode: 'custom',
                              },
                            }))
                          }}
                          type="color"
                          value={
                            editingCover.editor.backgroundColor ??
                            DEFAULT_BACKGROUND_PICKER
                          }
                        />
                        {(['default', 'tint', 'transparent'] as BackgroundMode[]).map(
                          (mode) => (
                            <button
                              className={`field-color-reset ${
                                editingCover.editor.backgroundMode === mode
                                  ? 'is-active'
                                  : ''
                              }`}
                              key={mode}
                              onClick={() =>
                                updateCover(editingCover.key, (current) => ({
                                  ...current,
                                  editor: {
                                    ...current.editor,
                                    backgroundMode: mode,
                                  },
                                }))
                              }
                              type="button"
                            >
                              {mode === 'default'
                                ? 'Default'
                                : mode === 'tint'
                                  ? 'Tint'
                                  : 'Transparent'}
                            </button>
                          ),
                        )}
                      </div>
                      <p className="field-note field-note--compact">
                        {buildPreviewModel(editingCover).backgroundHelpText}
                      </p>
                    </div>
                  </div>

                  <div className="panel-block panel-block--surface panel-block--compact">
                    <div className="panel-heading panel-heading--solo panel-heading--tight">
                      <p className="panel-heading__eyebrow">Image title</p>
                    </div>
                    <input
                      className="field-input field-input--compact"
                      onChange={(event) =>
                        updateCover(editingCover.key, (current) => ({
                          ...current,
                          editor: {
                            ...current.editor,
                            title: event.target.value,
                          },
                        }))
                      }
                      type="text"
                      value={editingCover.editor.title}
                    />
                    <p className="field-note field-note--compact">
                      This title appears on the image itself.
                    </p>
                  </div>

                  <div className="panel-actions">
                    <button
                      className="action-button action-button--ghost"
                      onClick={() =>
                        updateCover(editingCover.key, (current) => ({
                          ...current,
                          editor: {
                            ...current.editor,
                            shuffleSeed: current.editor.shuffleSeed + 1,
                          },
                        }))
                      }
                      type="button"
                    >
                      Shuffle mosaic
                    </button>
                    <button
                      className="action-button action-button--primary"
                      onClick={() => setEditingCoverKey(null)}
                      type="button"
                    >
                      Save and return
                    </button>
                  </div>
                </div>
              </section>

              <section className="preview-panel">
                <div className="preview-panel__meta">
                  <div>
                    <p className="panel-heading__eyebrow">Preview</p>
                    <p className="preview-panel__subhead">
                      {editingCover.list.sourceLabel} · {editingCover.itemsStatus}
                    </p>
                  </div>
                </div>
                <div className="preview-canvas">{renderCoverFrame(editingCover, 'editor')}</div>
              </section>
            </div>
          </section>
        ) : (
          <section className="wizard-body">
            <section className="list-toolbar">
              <div className="panel-heading panel-heading--solo">
                <div>
                  <p className="panel-heading__eyebrow">Step 3</p>
                  <h2>Image Previews</h2>
                </div>
                <span className="panel-badge">{selectedCovers.length} covers</span>
              </div>
            </section>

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
                  disabled={selectedCovers.length === 0}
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
          <section className="list-toolbar">
            <div className="panel-heading panel-heading--solo">
              <div>
                <p className="panel-heading__eyebrow">Step 4</p>
                <h2>Final Images</h2>
              </div>
            </div>
          </section>

          <section className="panel-block panel-block--surface fusion-callout">
            <div>
              <p className="panel-heading__eyebrow">Fusion Collections URL</p>
              <h3>Placeholder</h3>
              <p className="fusion-callout__copy">
                Paste this once the final Fusion generator is connected. For now it copies a temporary placeholder string for the selected cover set.
              </p>
              <code className="fusion-callout__code">
                fusion-placeholder://{selectedCovers.length}-covers
              </code>
            </div>
            <button
              className="action-button action-button--ghost action-button--inline"
              onClick={() => void handleCopyFusionCollectionPlaceholder()}
              type="button"
            >
              Copy
            </button>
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

                <p className="field-note field-note--compact">
                  {cover.editor.title || cover.list.name}
                </p>

                <div className="panel-actions">
                  <button
                    className="action-button action-button--primary"
                    disabled={cover.itemsStatus !== 'ready' || downloadingKey === cover.key}
                    onClick={() => void handleDownloadCover(cover)}
                    type="button"
                  >
                    {downloadingKey === cover.key ? 'Rendering PNG…' : 'Download PNG'}
                  </button>
                  <button
                    className="action-button action-button--ghost"
                    onClick={() => void handleCopyFusionPlaceholder(cover)}
                    type="button"
                  >
                    Copy Fusion URL
                  </button>
                </div>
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
