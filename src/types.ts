export type SourceKind = 'trakt-public' | 'trakt' | 'publicmetadb' | 'stremio'

export type ConnectionStatus = 'idle' | 'verifying' | 'connected' | 'error'

export type FusionImageAspect = 'wide' | 'poster' | 'square'

export type TraktFusionDataSource = {
  kind: 'traktList'
  payload: {
    listName: string
    listSlug: string
    traktId: number
    username: string
  }
}

export type StremioFusionDataSource = {
  kind: 'addonCatalog'
  payload: {
    addonId: string
    catalogId: string
    catalogType: string
    extraName?: string
    extraValue?: string
  }
}

export type FusionDataSource =
  | TraktFusionDataSource
  | StremioFusionDataSource

export type FusionExportPayloadItem = {
  dataSources: FusionDataSource[]
  imageAspect: FusionImageAspect
  imageUrl: string
  title: string
}

export type FusionAssetUpload = {
  key: string
  url: string
}

export type CoverMediaImages = Partial<{
  poster: string[]
  fanart: string[]
  thumb: string[]
  banner: string[]
  clearart: string[]
  logo: string[]
}>

export type CoverMediaItem = {
  id: string
  type: 'movie' | 'show'
  title: string
  year: number | null
  images?: CoverMediaImages
}

export type PosterCard = {
  src: string | null
  title: string
}

export type SourceListSummary = {
  id: string
  sourceKind: SourceKind
  sourceLabel: string
  collectionKind: 'discover' | 'my' | 'liked' | 'watchlist' | 'catalog'
  name: string
  description: string | null
  itemCount: number
  likeCount: number
  ownerName: string | null
  updatedAt: string | null
  note: string | null
  fusionDataSources?: FusionDataSource[]
}

export type TraktContext = {
  defaultUser: string
  oauthConfigured: boolean
}

export type TraktAccount = {
  connected: boolean
  user: null | {
    username: string
    name: string | null
  }
}

export type StremioManifestSummary = {
  id: string | null
  name: string
  description: string | null
  lists: SourceListSummary[]
}
