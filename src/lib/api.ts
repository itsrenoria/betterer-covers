import type {
  CoverMediaItem,
  FusionAssetUpload,
  FusionExportPayloadItem,
  SourceListSummary,
  StremioManifestSummary,
  TraktAccount,
  TraktContext,
} from '../types'

type JsonRequestOptions = {
  body?: unknown
  method?: 'GET' | 'POST'
  signal?: AbortSignal
}

async function extractErrorMessage(response: Response) {
  let message = `Request failed: ${response.status} ${response.statusText}`

  try {
    const payload = (await response.json()) as { message?: string }
    if (payload?.message) {
      message = payload.message
    }
  } catch {
    // Ignore JSON parsing failures and fall back to the status text.
  }

  return message
}

async function fetchJson<T>(
  input: string,
  options: JsonRequestOptions = {},
): Promise<T> {
  const { body, method = 'GET', signal } = options
  const response = await fetch(input, {
    body: body ? JSON.stringify(body) : undefined,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    method,
    signal,
  })

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response))
  }

  return (await response.json()) as T
}

export function fetchTraktContext(signal?: AbortSignal) {
  return fetchJson<TraktContext>('/api/trakt/context', { signal })
}

export function fetchPublicTraktLists(user: string, signal?: AbortSignal) {
  return fetchJson<SourceListSummary[]>(
    `/api/trakt/users/${encodeURIComponent(user)}/lists`,
    { signal },
  )
}

export function fetchPublicTraktItems(
  user: string,
  listId: string,
  signal?: AbortSignal,
) {
  const slug = encodeURIComponent(listId.replace(/^discover:[^:]+:/, ''))

  return fetchJson<CoverMediaItem[]>(
    `/api/trakt/users/${encodeURIComponent(user)}/lists/${slug}/items`,
    { signal },
  )
}

export function fetchTraktAccount(signal?: AbortSignal) {
  return fetchJson<TraktAccount>('/api/trakt/account', { signal })
}

export function fetchTraktConnectUrl(returnTo?: string) {
  const searchParams = new URLSearchParams()

  if (returnTo) {
    searchParams.set('returnTo', returnTo)
  }

  const query = searchParams.toString()
  return fetchJson<{ url: string }>(
    query ? `/api/trakt/oauth/url?${query}` : '/api/trakt/oauth/url',
  )
}

export function fetchAuthedTraktLists(signal?: AbortSignal) {
  return fetchJson<SourceListSummary[]>('/api/trakt/me/lists', { signal })
}

export function fetchAuthedTraktItems(listId: string, signal?: AbortSignal) {
  const encodedListId = encodeURIComponent(listId)
  return fetchJson<CoverMediaItem[]>(
    `/api/trakt/me/items?listId=${encodedListId}`,
    { signal },
  )
}

export function verifyPublicMetaDb(apiKey: string) {
  return fetchJson<SourceListSummary[]>('/api/publicmetadb/lists', {
    body: { apiKey },
    method: 'POST',
  })
}

export function fetchPublicMetaDbItems(apiKey: string, listId: string) {
  return fetchJson<CoverMediaItem[]>('/api/publicmetadb/items', {
    body: { apiKey, listId },
    method: 'POST',
  })
}

export function verifyStremioAddon(manifestUrl: string) {
  return fetchJson<StremioManifestSummary>('/api/stremio/manifest', {
    body: { manifestUrl },
    method: 'POST',
  })
}

export function fetchStremioItems(manifestUrl: string, listId: string) {
  return fetchJson<CoverMediaItem[]>('/api/stremio/items', {
    body: { listId, manifestUrl },
    method: 'POST',
  })
}

export async function uploadFusionImage({
  blob,
  exportId,
  filename,
}: {
  blob: Blob
  exportId: string
  filename: string
}) {
  const searchParams = new URLSearchParams({
    exportId,
    filename,
  })
  const response = await fetch(`/api/fusion/upload-image?${searchParams.toString()}`, {
    body: blob,
    headers: {
      'Content-Type': blob.type || 'image/png',
    },
    method: 'POST',
  })

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response))
  }

  return (await response.json()) as FusionAssetUpload
}

export function publishFusionExport(
  exportId: string,
  title: string,
  items: FusionExportPayloadItem[],
) {
  return fetchJson<FusionAssetUpload>('/api/fusion/export', {
    body: {
      exportId,
      items,
      title,
    },
    method: 'POST',
  })
}

export function toAbsoluteMediaUrl(path?: string | null) {
  if (!path) {
    return null
  }

  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }

  return `https://${path.replace(/^\/+/, '')}`
}

export function toPosterProxyUrl(path?: string | null) {
  const mediaUrl = toAbsoluteMediaUrl(path)

  if (!mediaUrl) {
    return null
  }

  return `/api/poster?src=${encodeURIComponent(mediaUrl)}`
}
