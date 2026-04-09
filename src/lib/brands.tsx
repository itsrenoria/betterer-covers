export type BrandDefinition = {
  id: string
  label: string
  accent: string
  logoWidth: string
  aspectRatio: number
  logoOffsetX?: string
} & (
  | {
      kind: 'mask'
      asset: string
    }
  | {
      kind: 'image'
      asset: string
    }
)

export type CoverPalette = {
  accent: string
  wash: string
  glow: string
  line: string
}

export const BRAND_LIBRARY: BrandDefinition[] = [
  {
    id: 'netflix',
    label: 'Netflix',
    kind: 'mask',
    asset: '/logos/netflix.svg',
    accent: '#e50914',
    logoWidth: '50%',
    aspectRatio: 1024 / 276.742,
  },
  {
    id: 'prime-video',
    label: 'Prime Video',
    kind: 'mask',
    asset: '/logos/prime-video.svg',
    accent: '#35c1f1',
    logoWidth: '55%',
    aspectRatio: 84.6 / 26.6,
  },
  {
    id: 'apple-tv-plus',
    label: 'Apple TV+',
    kind: 'mask',
    asset: '/logos/apple-tv-plus.svg',
    accent: '#d6dde8',
    logoWidth: '44%',
    aspectRatio: 45.046 / 17.091,
  },
  {
    id: 'disney-plus',
    label: 'Disney+',
    kind: 'mask',
    asset: '/logos/disney-plus.svg',
    accent: '#0d74ff',
    logoWidth: '43%',
    aspectRatio: 1033 / 565,
  },
  {
    id: 'paramount-plus',
    label: 'Paramount+',
    kind: 'mask',
    asset: '/logos/paramount-plus.svg',
    accent: '#2d69ff',
    logoWidth: '52%',
    aspectRatio: 1000 / 230.363,
  },
  {
    id: 'hbo-max',
    label: 'HBO Max',
    kind: 'mask',
    asset: '/logos/hbo-max.svg',
    accent: '#8b48ff',
    logoWidth: '54%',
    aspectRatio: 1000 / 173.26677,
  },
  {
    id: 'hulu',
    label: 'Hulu',
    kind: 'mask',
    asset: '/logos/hulu.svg',
    accent: '#1ce783',
    logoWidth: '46%',
    aspectRatio: 216 / 71.15,
  },
  {
    id: 'crunchyroll',
    label: 'Crunchyroll',
    kind: 'mask',
    asset: '/logos/crunchyroll.svg',
    accent: '#ff5e00',
    logoWidth: '56%',
    aspectRatio: 303 / 52,
  },
  {
    id: 'crunchyroll-stacked',
    label: 'Crunchyroll Stacked',
    kind: 'mask',
    asset: '/logos/crunchyroll-stacked.svg',
    accent: '#ff5e00',
    logoWidth: '40%',
    aspectRatio: 600 / 336,
    logoOffsetX: '3%',
  },
  {
    id: 'discovery-plus',
    label: 'Discovery+',
    kind: 'mask',
    asset: '/logos/discovery-plus.svg',
    accent: '#2793ff',
    logoWidth: '54%',
    aspectRatio: 994.904 / 200,
  },
  {
    id: 'max',
    label: 'Max',
    kind: 'mask',
    asset: '/logos/hbo-max.svg',
    accent: '#8b48ff',
    logoWidth: '54%',
    aspectRatio: 1000 / 173.26677,
  },
  {
    id: 'imdb',
    label: 'IMDb',
    kind: 'mask',
    asset: '/logos/imdb-mark.svg',
    accent: '#f5c518',
    logoWidth: '44%',
    aspectRatio: 575 / 289.83,
    logoOffsetX: '-3%',
  },
  {
    id: 'letterboxd',
    label: 'Letterboxd',
    kind: 'mask',
    asset: '/logos/letterboxd.svg',
    accent: '#ff8000',
    logoWidth: '48%',
    aspectRatio: 500 / 270,
    logoOffsetX: '-6%',
  },
  {
    id: 'new-york-times',
    label: 'New York Times',
    kind: 'mask',
    asset: '/logos/new-york-times.svg',
    accent: '#dadada',
    logoWidth: '62%',
    aspectRatio: 379 / 64,
  },
  {
    id: 'mcu',
    label: 'Marvel Studios',
    kind: 'mask',
    asset: '/logos/mcu.svg',
    accent: '#ed1d24',
    logoWidth: '50%',
    aspectRatio: 1008.3008 / 224.0996,
  },
  {
    id: 'hollywood-reporter',
    label: 'The Hollywood Reporter',
    kind: 'mask',
    asset: '/logos/hollywood-reporter.svg',
    accent: '#dadada',
    logoWidth: '58%',
    aspectRatio: 421.291 / 98.115,
  },
  {
    id: 'rotten-tomatoes',
    label: 'Rotten Tomatoes',
    kind: 'mask',
    asset: '/logos/rotten-tomatoes.svg',
    accent: '#fa320a',
    logoWidth: '48%',
    aspectRatio: 158.75 / 45.245838,
    logoOffsetX: '-4%',
  },
  {
    id: 'now-tv',
    label: 'NOW',
    kind: 'mask',
    asset: '/logos/now-tv.svg',
    accent: '#00a4e0',
    logoWidth: '42%',
    aspectRatio: 114 / 36,
  },
  {
    id: 'tmdb',
    label: 'TMDB',
    kind: 'mask',
    asset: '/logos/tmdb.svg',
    accent: '#01b4e4',
    logoWidth: '58%',
    aspectRatio: 423.04 / 35.4,
  },
  {
    id: 'trakt',
    label: 'Trakt',
    kind: 'mask',
    asset: '/logos/trakt-mark.svg',
    accent: '#ed1c24',
    logoWidth: '44%',
    aspectRatio: 170 / 48,
    logoOffsetX: '-7%',
  },
  {
    id: 'tvdb',
    label: 'TheTVDB',
    kind: 'mask',
    asset: '/logos/tvdb.svg',
    accent: '#6cd591',
    logoWidth: '36%',
    aspectRatio: 100 / 54,
  },
  {
    id: 'tvmaze',
    label: 'TVmaze',
    kind: 'mask',
    asset: '/logos/tvmaze.png',
    accent: '#3eb8dd',
    logoWidth: '46%',
    aspectRatio: 253 / 80,
  },
  {
    id: 'shudder',
    label: 'Shudder',
    kind: 'mask',
    asset: '/logos/shudder.svg',
    accent: '#d92128',
    logoWidth: '58%',
    aspectRatio: 1042.788 / 169.157,
  },
  {
    id: 'canal-plus',
    label: 'Canal+',
    kind: 'image',
    asset: '/logos/canal-plus.svg',
    accent: '#e5e5e5',
    logoWidth: '48%',
    aspectRatio: 312.80124 / 78.459503,
    logoOffsetX: '-1%',
  },
]

const BRAND_BY_ID = new Map(BRAND_LIBRARY.map((brand) => [brand.id, brand]))

const BRAND_MATCHERS: Array<{ id: BrandDefinition['id']; pattern: RegExp }> = [
  { id: 'hbo-max', pattern: /\bhbo\s*max\b/ },
  { id: 'netflix', pattern: /\bnetflix\b/ },
  { id: 'prime-video', pattern: /\bamazon\s+prime\b|\bprime\s+video\b/ },
  { id: 'apple-tv-plus', pattern: /\bapple\s*tv\+?\b/ },
  { id: 'disney-plus', pattern: /\bdisney\+?\b/ },
  { id: 'paramount-plus', pattern: /\bparamount\+?\b/ },
  { id: 'hulu', pattern: /\bhulu\b/ },
  { id: 'crunchyroll', pattern: /\bcrunchyroll\b/ },
  {
    id: 'discovery-plus',
    pattern: /\bdiscovery\s*(?:\+(?=\s|$)|plus\b)/,
  },
  { id: 'now-tv', pattern: /\bnow\s*tv\b|\bnowtv\b/ },
  { id: 'shudder', pattern: /\bshudder\b/ },
  { id: 'canal-plus', pattern: /\bcanal\s*(?:\+(?=\s|$)|plus\b)/ },
  { id: 'imdb', pattern: /\bimdb\b|\binternet\s+movie\s+database\b/ },
  { id: 'letterboxd', pattern: /\bletterboxd\b/ },
  { id: 'new-york-times', pattern: /\bnew\s+york\s+times\b|\bny\s*times\b|\bnyt\b/ },
  {
    id: 'mcu',
    pattern: /\bmcu\b|\bmarvel\s+cinematic\s+universe\b|\bmarvel\s+studios\b|\bmarvel\b/,
  },
  { id: 'hollywood-reporter', pattern: /\bthe\s+hollywood\s+reporter\b|\bhollywood\s+reporter\b/ },
  { id: 'rotten-tomatoes', pattern: /\brotten\s+tomatoes\b|\brottentomatoes\b/ },
  { id: 'tmdb', pattern: /\btmdb\b|\bthe\s+movie\s+database\b/ },
  { id: 'trakt', pattern: /\btrakt\b/ },
  { id: 'tvdb', pattern: /\bthe\s*tvdb\b|\btvdb\b/ },
  { id: 'tvmaze', pattern: /\btv\s*maze\b|\btvmaze\b/ },
  { id: 'max', pattern: /\bmax\b/ },
]

const FALLBACK_ACCENTS = [
  '#f08a4b',
  '#3a9fff',
  '#17b890',
  '#ff5d73',
  '#c17cff',
  '#f3ba2f',
]

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '')
  const value =
    normalized.length === 3
      ? normalized
          .split('')
          .map((digit) => digit + digit)
          .join('')
      : normalized

  const numericValue = Number.parseInt(value, 16)

  return {
    r: (numericValue >> 16) & 255,
    g: (numericValue >> 8) & 255,
    b: numericValue & 255,
  }
}

function withAlpha(hex: string, alpha: number) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function accentFromSeed(seed: string) {
  let hash = 0

  for (const character of seed) {
    hash = (hash << 5) - hash + character.charCodeAt(0)
    hash |= 0
  }

  return FALLBACK_ACCENTS[Math.abs(hash) % FALLBACK_ACCENTS.length]
}

export function detectBrand(name: string) {
  const lowerName = name.toLowerCase()
  for (const matcher of BRAND_MATCHERS) {
    if (matcher.pattern.test(lowerName)) {
      return BRAND_BY_ID.get(matcher.id) ?? null
    }
  }

  return null
}

export function getBrandById(id: string | null | undefined) {
  if (!id) {
    return null
  }

  return BRAND_BY_ID.get(id) ?? null
}

export function resolveBrand(name: string, overrideId: string | null | undefined) {
  return getBrandById(overrideId) ?? detectBrand(name)
}

export function buildPalette(seed: string, brand: BrandDefinition | null): CoverPalette {
  const accent = brand?.accent ?? accentFromSeed(seed)

  return {
    accent,
    wash: withAlpha(accent, brand ? 0.09 : 0.08),
    glow: withAlpha(accent, brand ? 0.22 : 0.18),
    line: withAlpha(accent, 0.34),
  }
}
