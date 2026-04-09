export type SourceKind = 'trakt-public' | 'trakt' | 'publicmetadb' | 'stremio'

export type ConnectionStatus = 'idle' | 'verifying' | 'connected' | 'error'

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
