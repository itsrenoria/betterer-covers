import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import express from 'express'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function loadEnvFile(filename) {
  const filePath = path.join(__dirname, filename)

  if (!fs.existsSync(filePath)) {
    return
  }

  const contents = fs.readFileSync(filePath, 'utf8')

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim()

    if (!line || line.startsWith('#')) {
      continue
    }

    const separatorIndex = line.indexOf('=')

    if (separatorIndex === -1) {
      continue
    }

    const key = line.slice(0, separatorIndex).trim()
    const value = line
      .slice(separatorIndex + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '')

    if (!key || process.env[key] !== undefined) {
      continue
    }

    process.env[key] = value
  }
}

loadEnvFile('.env')
loadEnvFile('.env.local')

const isProduction = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT ?? (isProduction ? 4173 : 8787))

const TRAKT_BASE_URL = 'https://api.trakt.tv'
const PUBLICMETADB_BASE_URL = 'https://publicmetadb.com'
const TRAKT_DEFAULT_USER =
  process.env.TRAKT_DEFAULT_USER ?? process.env.TRAKT_USER ?? 'snoak'
const TRAKT_CLIENT_ID = process.env.TRAKT_CLIENT_ID?.trim() ?? ''
const TRAKT_CLIENT_SECRET = process.env.TRAKT_CLIENT_SECRET?.trim() ?? ''
const APP_ORIGIN = process.env.APP_ORIGIN?.trim().replace(/\/$/, '') ?? ''
const R2_ACCOUNT_ID = process.env.CF_R2_ACCOUNT_ID?.trim() ?? ''
const R2_ENDPOINT =
  process.env.CF_R2_ENDPOINT?.trim().replace(/\/+$/, '') ?? ''
const R2_ACCESS_KEY_ID = process.env.CF_R2_ACCESS_KEY_ID?.trim() ?? ''
const R2_SECRET_ACCESS_KEY = process.env.CF_R2_SECRET_ACCESS_KEY?.trim() ?? ''
const R2_BUCKET_NAME = process.env.CF_R2_BUCKET_NAME?.trim() ?? ''
const R2_PUBLIC_BASE_URL =
  process.env.CF_R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') ?? ''
const R2_REGION = process.env.CF_R2_REGION?.trim() || 'auto'
const TRAKT_CALLBACK_PATH = '/api/trakt/oauth/callback'
const TRAKT_SESSION_COOKIE = 'betterer_trakt_session'
const execFileAsync = promisify(execFile)

const traktOAuthStates = new Map()
const traktSessions = new Map()
let r2Client = null

function createHttpError(message, status = 500) {
  const error = new Error(message)
  error.status = status
  return error
}

function getErrorStatus(error, fallback = 500) {
  return typeof error?.status === 'number' ? error.status : fallback
}

function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback
}

function normalizeUserId(value) {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function normalizeString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function normalizeQueryValue(value) {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function normalizeUuidLikeValue(value) {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim().toLowerCase()
  return /^[a-z0-9_-]{6,80}$/.test(normalized) ? normalized : null
}

function normalizeAbsoluteUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  try {
    return new URL(value).toString()
  } catch {
    return null
  }
}

function randomToken() {
  return crypto.randomBytes(24).toString('hex')
}

function randomFusionId() {
  return crypto.randomUUID().toUpperCase()
}

function getBaseUrl(request) {
  if (APP_ORIGIN) {
    return APP_ORIGIN
  }

  return `${request.protocol}://${request.get('host')}`
}

function parseCookies(headerValue = '') {
  const cookieMap = new Map()

  for (const entry of headerValue.split(';')) {
    const [rawKey, ...rawValueParts] = entry.trim().split('=')

    if (!rawKey) {
      continue
    }

    cookieMap.set(rawKey, decodeURIComponent(rawValueParts.join('=')))
  }

  return cookieMap
}

function getCookie(request, name) {
  return parseCookies(request.headers.cookie).get(name) ?? null
}

function appendCookie(response, name, value, options = {}) {
  const {
    httpOnly = true,
    maxAge,
  } = options

  const segments = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'SameSite=Lax',
  ]

  if (httpOnly) {
    segments.push('HttpOnly')
  }

  if (typeof maxAge === 'number') {
    segments.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  }

  if (isProduction) {
    segments.push('Secure')
  }

  response.append('Set-Cookie', segments.join('; '))
}

function clearCookie(response, name) {
  appendCookie(response, name, '', { maxAge: 0 })
}

function ensureTraktClientId() {
  if (!TRAKT_CLIENT_ID) {
    throw createHttpError(
      'TRAKT_CLIENT_ID is not configured on the server.',
      500,
    )
  }
}

function ensureTraktOAuthConfig() {
  ensureTraktClientId()

  if (!TRAKT_CLIENT_SECRET) {
    throw createHttpError(
      'TRAKT_CLIENT_SECRET is not configured on the server. Add it to .env.local and restart the app.',
      500,
    )
  }
}

function ensureR2Config() {
  if (
    (!R2_ACCOUNT_ID && !R2_ENDPOINT) ||
    !R2_ACCESS_KEY_ID ||
    !R2_SECRET_ACCESS_KEY ||
    !R2_BUCKET_NAME ||
    !R2_PUBLIC_BASE_URL
  ) {
    throw createHttpError(
      'Cloudflare R2 is not configured on the server. Add the R2 environment variables and restart the app.',
      500,
    )
  }
}

function getR2Client() {
  ensureR2Config()

  if (!r2Client) {
    r2Client = new S3Client({
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
      endpoint:
        R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      region: R2_REGION,
    })
  }

  return r2Client
}

function buildPublicAssetUrl(key) {
  ensureR2Config()
  return new URL(key.replace(/^\/+/, ''), `${R2_PUBLIC_BASE_URL}/`).toString()
}

function sanitizeObjectKeySegment(value, fallback = 'asset') {
  const normalized =
    typeof value === 'string'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      : ''

  return normalized || fallback
}

function getImageExtension(contentType) {
  if (contentType === 'image/jpeg') {
    return 'jpg'
  }

  if (contentType === 'image/webp') {
    return 'webp'
  }

  return 'png'
}

async function uploadR2Object({
  body,
  cacheControl,
  contentType,
  key,
}) {
  const client = getR2Client()

  await client.send(
    new PutObjectCommand({
      Body: body,
      Bucket: R2_BUCKET_NAME,
      CacheControl: cacheControl,
      ContentType: contentType,
      Key: key,
    }),
  )

  return {
    key,
    url: buildPublicAssetUrl(key),
  }
}

function buildTraktAppReturnUrl(returnTo, params = {}) {
  const url = new URL(returnTo)

  url.searchParams.delete('trakt')
  url.searchParams.delete('trakt_message')

  for (const [key, value] of Object.entries(params)) {
    if (value) {
      url.searchParams.set(key, value)
    }
  }

  return url.toString()
}

function traktHeaders(accessToken) {
  ensureTraktClientId()

  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'trakt-api-key': TRAKT_CLIENT_ID,
    'trakt-api-version': '2',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  }
}

async function curlJsonRequest(url, options = {}) {
  const {
    body,
    headers = {},
    method = 'GET',
  } = options

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'betterer-covers-'))
  const headersPath = path.join(tempDir, 'headers.txt')
  const bodyPath = path.join(tempDir, 'body.txt')
  const args = [
    '--silent',
    '--show-error',
    '--compressed',
    '--dump-header',
    headersPath,
    '--output',
    bodyPath,
    '--request',
    method,
  ]

  for (const [key, value] of Object.entries(headers)) {
    args.push('--header', `${key}: ${value}`)
  }

  if (body !== undefined) {
    args.push('--data', JSON.stringify(body))
  }

  args.push(url)

  try {
    await execFileAsync('curl', args, {
      maxBuffer: 16 * 1024 * 1024,
    })

    const rawHeaders = fs.readFileSync(headersPath, 'utf8')
    const rawBody = fs.readFileSync(bodyPath, 'utf8')
    const headerBlocks = rawHeaders.trim().split(/\r?\n\r?\n+/).filter(Boolean)
    const headerLines = (headerBlocks.at(-1) ?? '').split(/\r?\n/).filter(Boolean)
    const statusLine = headerLines.shift() ?? ''
    const statusMatch = statusLine.match(/HTTP\/\S+\s+(\d{3})/)
    const status = Number(statusMatch?.[1] ?? '0')
    const responseHeaders = new Headers()

    for (const line of headerLines) {
      const separatorIndex = line.indexOf(':')

      if (separatorIndex === -1) {
        continue
      }

      const key = line.slice(0, separatorIndex).trim()
      const value = line.slice(separatorIndex + 1).trim()
      responseHeaders.append(key, value)
    }

    const contentType = responseHeaders.get('content-type') ?? ''
    const payload =
      rawBody.length === 0
        ? null
        : contentType.includes('application/json')
          ? JSON.parse(rawBody)
          : rawBody

    return {
      body: payload,
      headers: responseHeaders,
      status,
    }
  } finally {
    fs.rmSync(tempDir, { force: true, recursive: true })
  }
}

async function traktRequest(endpoint, options = {}) {
  const response = await curlJsonRequest(`${TRAKT_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...traktHeaders(),
      ...options.headers,
    },
  })
  const payload = response.body

  if (response.status < 200 || response.status >= 300) {
    const fallbackMessage = `Trakt request failed with ${response.status}`
    const message =
      typeof payload === 'string'
        ? payload.trim() || fallbackMessage
        : payload && typeof payload === 'object' && 'message' in payload
          ? payload.message
          : fallbackMessage

    throw createHttpError(message, response.status)
  }

  return response
}

async function traktAuthedRequest(sessionId, endpoint, options = {}) {
  const session = await ensureFreshTraktSession(sessionId)

  if (!session?.accessToken) {
    throw createHttpError('Connect Trakt to access your lists.', 401)
  }

  const response = await curlJsonRequest(`${TRAKT_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...traktHeaders(session.accessToken),
      ...options.headers,
    },
  })
  const payload = response.body

  if (response.status < 200 || response.status >= 300) {
    const fallbackMessage = `Trakt request failed with ${response.status}`
    const message =
      typeof payload === 'string'
        ? payload.trim() || fallbackMessage
        : payload && typeof payload === 'object' && 'message' in payload
          ? payload.message
          : fallbackMessage

    throw createHttpError(message, response.status)
  }

  return response
}

function getTraktSession(sessionId) {
  return sessionId ? traktSessions.get(sessionId) ?? null : null
}

async function refreshTraktSession(sessionId) {
  const session = getTraktSession(sessionId)

  if (!session?.refreshToken) {
    return null
  }

  ensureTraktOAuthConfig()

  const response = await curlJsonRequest(`${TRAKT_BASE_URL}/oauth/token`, {
    body: {
      client_id: TRAKT_CLIENT_ID,
      client_secret: TRAKT_CLIENT_SECRET,
      grant_type: 'refresh_token',
      redirect_uri: session.redirectUri,
      refresh_token: session.refreshToken,
    },
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    method: 'POST',
  })

  if (response.status < 200 || response.status >= 300) {
    traktSessions.delete(sessionId)
    return null
  }

  const tokenPayload = response.body

  if (!tokenPayload || typeof tokenPayload !== 'object') {
    traktSessions.delete(sessionId)
    return null
  }

  const nextSession = {
    ...session,
    accessToken: tokenPayload.access_token ?? session.accessToken,
    createdAt: tokenPayload.created_at ?? session.createdAt,
    expiresIn: tokenPayload.expires_in ?? session.expiresIn,
    refreshToken: tokenPayload.refresh_token ?? session.refreshToken,
  }

  traktSessions.set(sessionId, nextSession)
  return nextSession
}

async function ensureFreshTraktSession(sessionId) {
  const session = getTraktSession(sessionId)

  if (!session) {
    return null
  }

  const expiresAt = Number(session.createdAt ?? 0) + Number(session.expiresIn ?? 0)
  const now = Math.floor(Date.now() / 1000)

  if (expiresAt - 120 > now) {
    return session
  }

  return refreshTraktSession(sessionId)
}

async function fetchAllTraktPages(requestPage) {
  const firstPage = await requestPage(1)
  const pageCount = Number(firstPage.headers.get('x-pagination-page-count') ?? '1')
  const firstPayload = Array.isArray(firstPage.body) ? firstPage.body : []

  if (pageCount <= 1) {
    return firstPayload
  }

  const remainingPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) =>
      requestPage(index + 2).then((response) =>
        Array.isArray(response.body) ? response.body : [],
      ),
    ),
  )

  return [firstPayload, ...remainingPages].flat()
}

async function fetchPublicTraktLists(userId) {
  const safeUserId = encodeURIComponent(userId)

  return fetchAllTraktPages((page) =>
    traktRequest(
      `/users/${safeUserId}/lists?extended=images&page=${page}&limit=50`,
    ),
  )
}

async function fetchAuthedTraktLists(sessionId) {
  const ownLists = await fetchAllTraktPages((page) =>
    traktAuthedRequest(
      sessionId,
      `/users/me/lists?extended=images&page=${page}&limit=50`,
    ),
  )
  const likedLists = await fetchAllTraktPages((page) =>
    traktAuthedRequest(
      sessionId,
      `/users/likes/lists?extended=images&page=${page}&limit=50`,
    ),
  )

  return {
    likedLists,
    ownLists,
  }
}

function buildSourceList({
  collectionKind,
  description,
  fusionDataSources = undefined,
  id,
  itemCount,
  likeCount = 0,
  name,
  note = null,
  ownerName = null,
  sourceKind,
  sourceLabel,
  updatedAt = null,
}) {
  return {
    collectionKind,
    description,
    fusionDataSources,
    id,
    itemCount,
    likeCount,
    name,
    note,
    ownerName,
    sourceKind,
    sourceLabel,
    updatedAt,
  }
}

function buildTraktFusionDataSources(list, fallbackOwner) {
  const actualList = list?.list ?? list
  const listName = normalizeString(actualList?.name)
  const listSlug = normalizeString(actualList?.ids?.slug)
  const traktId = Number(actualList?.ids?.trakt)
  const username =
    normalizeString(actualList?.user?.ids?.slug) ??
    normalizeString(actualList?.user?.username) ??
    normalizeString(actualList?.user?.name) ??
    fallbackOwner

  if (!listName || !listSlug || !Number.isFinite(traktId) || !username) {
    return undefined
  }

  return [
    {
      kind: 'traktList',
      payload: {
        listName,
        listSlug,
        traktId,
        username,
      },
    },
  ]
}

function normalizePublicTraktList(list, userId) {
  const slug = normalizeString(list?.ids?.slug) ?? String(list?.ids?.trakt ?? randomToken())

  return buildSourceList({
    collectionKind: 'discover',
    description: normalizeString(list?.description),
    fusionDataSources: buildTraktFusionDataSources(list, userId),
    id: `discover:${userId}:${slug}`,
    itemCount: Number(list?.item_count ?? 0),
    likeCount: Number(list?.likes ?? list?.like_count ?? 0),
    name: normalizeString(list?.name) ?? 'Untitled list',
    ownerName: userId,
    sourceKind: 'trakt-public',
    sourceLabel: 'Discover',
    updatedAt: normalizeString(list?.updated_at),
  })
}

function normalizeAuthedTraktList(list, kind, fallbackOwner) {
  const actualList = list?.list ?? list
  const slug =
    normalizeString(actualList?.ids?.slug) ??
    String(actualList?.ids?.trakt ?? randomToken())
  const ownerName =
    normalizeString(actualList?.user?.ids?.slug) ??
    normalizeString(actualList?.user?.username) ??
    normalizeString(actualList?.user?.name) ??
    fallbackOwner
  const collectionKind = kind === 'liked' ? 'liked' : 'my'
  const prefix = kind === 'liked' ? `trakt:liked:${ownerName}:${slug}` : `trakt:mine:${slug}`
  const note = kind === 'liked' ? 'Liked list' : 'My list'

  return buildSourceList({
    collectionKind,
    description: normalizeString(actualList?.description),
    fusionDataSources: buildTraktFusionDataSources(actualList, ownerName),
    id: prefix,
    itemCount: Number(actualList?.item_count ?? 0),
    likeCount: Number(actualList?.likes ?? actualList?.like_count ?? 0),
    name: normalizeString(actualList?.name) ?? 'Untitled list',
    note,
    ownerName,
    sourceKind: 'trakt',
    sourceLabel: 'Trakt',
    updatedAt: normalizeString(actualList?.updated_at),
  })
}

function normalizeTraktImages(images) {
  if (!images || typeof images !== 'object') {
    return undefined
  }

  const output = {}

  for (const key of ['poster', 'fanart', 'thumb', 'banner', 'clearart', 'logo']) {
    if (Array.isArray(images[key]) && images[key].length > 0) {
      output[key] = images[key].filter(Boolean)
    }
  }

  return Object.keys(output).length > 0 ? output : undefined
}

function normalizeTraktItem(entry, fallbackType = null) {
  const type =
    fallbackType ??
    (entry?.type === 'show' || entry?.show ? 'show' : 'movie')
  const media = type === 'show' ? entry?.show ?? entry : entry?.movie ?? entry

  if (!media || typeof media !== 'object') {
    return null
  }

  return {
    id:
      normalizeString(media?.ids?.trakt ? String(media.ids.trakt) : null) ??
      normalizeString(media?.ids?.slug) ??
      normalizeString(media?.title) ??
      randomToken(),
    images: normalizeTraktImages(media.images),
    title: normalizeString(media.title) ?? 'Untitled',
    type,
    year: Number.isFinite(media.year) ? media.year : null,
  }
}

function parseYear(value) {
  if (Number.isFinite(value)) {
    return value
  }

  if (typeof value !== 'string') {
    return null
  }

  const match = value.match(/\b(19|20)\d{2}\b/)
  return match ? Number(match[0]) : null
}

function resolveRelativeUrl(value, baseUrl) {
  const normalizedValue = normalizeString(value)

  if (!normalizedValue) {
    return null
  }

  if (normalizedValue.startsWith('http://') || normalizedValue.startsWith('https://')) {
    return normalizedValue
  }

  if (normalizedValue.startsWith('//')) {
    return `https:${normalizedValue}`
  }

  try {
    return new URL(normalizedValue, baseUrl).toString()
  } catch {
    return null
  }
}

function toCoverType(type) {
  return type === 'series' || type === 'tv' || type === 'show' ? 'show' : 'movie'
}

function normalizeStremioMeta(meta, manifestUrl, fallbackType) {
  if (!meta || typeof meta !== 'object') {
    return null
  }

  return {
    id:
      normalizeString(meta.id) ??
      normalizeString(meta.imdb_id) ??
      normalizeString(meta.name) ??
      randomToken(),
    images: {
      banner: resolveRelativeUrl(meta.background, manifestUrl)
        ? [resolveRelativeUrl(meta.background, manifestUrl)]
        : undefined,
      fanart: resolveRelativeUrl(meta.background, manifestUrl)
        ? [resolveRelativeUrl(meta.background, manifestUrl)]
        : undefined,
      logo: resolveRelativeUrl(meta.logo, manifestUrl)
        ? [resolveRelativeUrl(meta.logo, manifestUrl)]
        : undefined,
      poster: resolveRelativeUrl(meta.poster, manifestUrl)
        ? [resolveRelativeUrl(meta.poster, manifestUrl)]
        : undefined,
    },
    title: normalizeString(meta.name) ?? 'Untitled',
    type: toCoverType(meta.type ?? fallbackType),
    year: parseYear(meta.year ?? meta.releaseInfo),
  }
}

function normalizeRemoteUrl(value) {
  if (!value) {
    return null
  }

  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value
  }

  return `https://${value.replace(/^\/+/, '')}`
}

function isPrivateIpv4(hostname) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    return false
  }

  const [first, second] = hostname.split('.').map((segment) => Number(segment))

  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  )
}

function isAllowedRemoteHost(urlString) {
  const url = new URL(urlString)
  const hostname = url.hostname.toLowerCase()

  if (!['http:', 'https:'].includes(url.protocol)) {
    return false
  }

  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    isPrivateIpv4(hostname) ||
    hostname.startsWith('fc') ||
    hostname.startsWith('fd')
  ) {
    return false
  }

  return true
}

async function fetchTraktAccountProfile(sessionId) {
  const response = await traktAuthedRequest(sessionId, '/users/settings')
  const payload = response.body
  const user = payload?.user ?? payload

  return {
    name: normalizeString(user?.name),
    username:
      normalizeString(user?.ids?.slug) ??
      normalizeString(user?.username) ??
      null,
  }
}

async function exchangeTraktCodeForToken({ code, redirectUri }) {
  ensureTraktOAuthConfig()

  const response = await curlJsonRequest(`${TRAKT_BASE_URL}/oauth/token`, {
    body: {
      client_id: TRAKT_CLIENT_ID,
      client_secret: TRAKT_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    },
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    method: 'POST',
  })

  if (response.status < 200 || response.status >= 300) {
    const payload = response.body
    const message =
      payload && typeof payload === 'object' && 'error_description' in payload
        ? payload.error_description
        : 'Trakt sign-in did not complete.'

    throw createHttpError(message, response.status || 502)
  }

  return response.body
}

async function publicMetaDbRequest(endpoint, apiKey, options = {}) {
  const normalizedApiKey = normalizeString(apiKey)

  if (!normalizedApiKey) {
    throw createHttpError('A PublicMetaDB API key is required.', 400)
  }

  const response = await curlJsonRequest(`${PUBLICMETADB_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${normalizedApiKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  const payload = response.body

  if (response.status < 200 || response.status >= 300) {
    const fallbackMessage = `PublicMetaDB request failed with ${response.status}`
    const message =
      typeof payload === 'string'
        ? payload.trim() || fallbackMessage
        : payload && typeof payload === 'object' && 'message' in payload
          ? payload.message
          : fallbackMessage

    throw createHttpError(message, response.status)
  }

  return response.body
}

async function fetchAllPublicMetaDbLists(apiKey) {
  const firstPage = await publicMetaDbRequest('/api/external/lists?page=1&perPage=100', apiKey)
  const firstItems = Array.isArray(firstPage?.items) ? firstPage.items : []
  const totalPages = Number(firstPage?.totalPages ?? 1)

  if (totalPages <= 1) {
    return firstItems
  }

  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      publicMetaDbRequest(
        `/api/external/lists?page=${index + 2}&perPage=100`,
        apiKey,
      ).then((payload) => (Array.isArray(payload?.items) ? payload.items : [])),
    ),
  )

  return [firstItems, ...remainingPages].flat()
}

function normalizePublicMetaDbList(list) {
  const listType = normalizeString(list?.type) === 'watchlist' ? 'watchlist' : 'my'

  return buildSourceList({
    collectionKind: listType,
    description: normalizeString(list?.description),
    id: `publicmetadb:${normalizeString(list?.id) ?? randomToken()}`,
    itemCount: Number(list?.item_count ?? list?.items_count ?? 0),
    name: normalizeString(list?.name) ?? 'Untitled list',
    note: listType === 'watchlist' ? 'Watchlist' : 'List',
    ownerName: null,
    sourceKind: 'publicmetadb',
    sourceLabel: 'PublicMetaDB',
    updatedAt: normalizeString(list?.updated ?? list?.updated_at ?? list?.created),
  })
}

async function resolveTraktMediaByTmdbId(tmdbId, mediaType) {
  const coverType = mediaType === 'tv' ? 'show' : 'movie'
  const response = await traktRequest(
    `/search/tmdb/${encodeURIComponent(String(tmdbId))}?type=${coverType}&extended=full,images`,
  )
  const results = Array.isArray(response.body) ? response.body : []

  for (const result of results) {
    const normalized = normalizeTraktItem(result, coverType)

    if (normalized) {
      return normalized
    }
  }

  return {
    id: `tmdb:${tmdbId}`,
    title: `${coverType === 'show' ? 'Show' : 'Movie'} ${tmdbId}`,
    type: coverType,
    year: null,
  }
}

async function resolvePublicMetaDbItems(apiKey, listId) {
  const normalizedListId = listId.replace(/^publicmetadb:/, '')
  const payload = await publicMetaDbRequest(
    `/api/external/lists/${encodeURIComponent(normalizedListId)}/items?page=1&perPage=60`,
    apiKey,
  )
  const items = Array.isArray(payload?.items) ? payload.items : []

  const results = await Promise.all(
    items.slice(0, 30).map(async (item) => {
      if (!Number.isFinite(item?.tmdb_id) || !normalizeString(item?.media_type)) {
        return null
      }

      try {
        return await resolveTraktMediaByTmdbId(item.tmdb_id, item.media_type)
      } catch {
        return {
          id: `tmdb:${item.tmdb_id}`,
          title: `${item.media_type === 'tv' ? 'Show' : 'Movie'} ${item.tmdb_id}`,
          type: item.media_type === 'tv' ? 'show' : 'movie',
          year: null,
        }
      }
    }),
  )

  return results.filter(Boolean)
}

function normalizeManifestUrl(manifestUrl) {
  try {
    return new URL(manifestUrl).toString()
  } catch {
    return null
  }
}

async function fetchStremioManifest(manifestUrl) {
  const normalizedManifestUrl = normalizeManifestUrl(manifestUrl)

  if (!normalizedManifestUrl) {
    throw createHttpError('A valid Stremio manifest URL is required.', 400)
  }

  const response = await fetch(normalizedManifestUrl)

  if (!response.ok) {
    throw createHttpError(
      `Stremio manifest request failed with ${response.status}.`,
      response.status,
    )
  }

  return {
    manifest: await response.json(),
    manifestUrl: normalizedManifestUrl,
  }
}

function encodeOpaqueId(payload) {
  return Buffer.from(JSON.stringify(payload)).toString('base64url')
}

function decodeOpaqueId(value) {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

function buildStremioFusionDataSources(reference) {
  const addonId = normalizeManifestUrl(reference?.manifestUrl)
  const catalogId = normalizeString(reference?.catalogId)
  const catalogType = normalizeString(reference?.catalogType)

  if (!addonId || !catalogId || !catalogType) {
    return undefined
  }

  return [
    {
      kind: 'addonCatalog',
      payload: {
        addonId,
        catalogId,
        catalogType,
        ...(normalizeString(reference?.extraName) &&
        normalizeString(reference?.extraValue)
          ? {
              extraName: normalizeString(reference.extraName),
              extraValue: normalizeString(reference.extraValue),
            }
          : {}),
      },
    },
  ]
}

function buildStremioListEntries(manifest, manifestUrl) {
  const lists = []
  const manifestName = normalizeString(manifest?.name) ?? 'Stremio Addon'
  const catalogs = Array.isArray(manifest?.catalogs) ? manifest.catalogs : []

  for (const catalog of catalogs) {
    const catalogId = normalizeString(catalog?.id)
    const catalogType = normalizeString(catalog?.type)
    const catalogName = normalizeString(catalog?.name)

    if (!catalogId || !catalogType || !catalogName) {
      continue
    }

    const extras = Array.isArray(catalog?.extra) ? catalog.extra : []
    const requiredExtras = extras.filter((extra) => extra?.isRequired)

    if (requiredExtras.length === 0) {
      const encodedId = encodeOpaqueId({
        catalogId,
        catalogName,
        catalogType,
        manifestUrl,
      })

      lists.push(
        buildSourceList({
          collectionKind: 'catalog',
          description: normalizeString(manifest?.description),
          fusionDataSources: buildStremioFusionDataSources({
            catalogId,
            catalogType,
            manifestUrl,
          }),
          id: `stremio:${encodedId}`,
          itemCount: 0,
          name: catalogName,
          ownerName: manifestName,
          sourceKind: 'stremio',
          sourceLabel: 'Stremio Addons',
          updatedAt: null,
        }),
      )

      continue
    }

    if (requiredExtras.length === 1 && Array.isArray(requiredExtras[0]?.options)) {
      for (const option of requiredExtras[0].options) {
        const extraName = normalizeString(requiredExtras[0]?.name)
        const extraValue = normalizeString(option)

        if (!extraName || !extraValue) {
          continue
        }

        const encodedId = encodeOpaqueId({
          catalogId,
          catalogName,
          catalogType,
          extraName,
          extraValue,
          manifestUrl,
        })

        lists.push(
          buildSourceList({
            collectionKind: 'catalog',
            description: normalizeString(manifest?.description),
            fusionDataSources: buildStremioFusionDataSources({
              catalogId,
              catalogType,
              extraName,
              extraValue,
              manifestUrl,
            }),
            id: `stremio:${encodedId}`,
            itemCount: 0,
            name: `${catalogName} · ${extraValue}`,
            ownerName: manifestName,
            sourceKind: 'stremio',
            sourceLabel: 'Stremio Addons',
            updatedAt: null,
          }),
        )
      }
    }
  }

  return {
    description: normalizeString(manifest?.description),
    id: normalizeString(manifest?.id),
    lists,
    name: manifestName,
    manifestUrl,
  }
}

function buildStremioCatalogUrl(manifestUrl, reference) {
  const manifest = new URL(manifestUrl)
  const basePath = manifest.pathname.replace(/\/manifest\.json$/i, '').replace(/\/+$/, '')
  const extraPath =
    reference.extraName && reference.extraValue
      ? `/${encodeURIComponent(reference.extraName)}=${encodeURIComponent(reference.extraValue)}`
      : ''

  return new URL(
    `${basePath}/catalog/${encodeURIComponent(reference.catalogType)}/${encodeURIComponent(reference.catalogId)}${extraPath}.json`,
    manifest,
  ).toString()
}

async function fetchStremioItems(manifestUrl, listId) {
  const reference = decodeOpaqueId(listId.replace(/^stremio:/, ''))

  if (!reference) {
    throw createHttpError('That Stremio list could not be read.', 400)
  }

  const catalogUrl = buildStremioCatalogUrl(manifestUrl, reference)
  const response = await fetch(catalogUrl)

  if (!response.ok) {
    throw createHttpError(
      `Stremio catalogue request failed with ${response.status}.`,
      response.status,
    )
  }

  const payload = await response.json()
  const metas = Array.isArray(payload?.metas) ? payload.metas : []

  return metas
    .map((meta) => normalizeStremioMeta(meta, manifestUrl, reference.catalogType))
    .filter(Boolean)
}

function normalizeFusionImageAspect(value) {
  return ['poster', 'square', 'wide'].includes(value) ? value : null
}

function normalizeFusionDataSource(entry) {
  if (!entry || typeof entry !== 'object') {
    return null
  }

  const kind = normalizeString(entry.kind)
  const payload = entry.payload

  if (!payload || typeof payload !== 'object') {
    return null
  }

  if (kind === 'traktList') {
    const listName = normalizeString(payload.listName)
    const listSlug = normalizeString(payload.listSlug)
    const traktId = Number(payload.traktId)
    const username = normalizeString(payload.username)

    if (!listName || !listSlug || !Number.isFinite(traktId) || !username) {
      return null
    }

    return {
      kind: 'traktList',
      payload: {
        listName,
        listSlug,
        traktId,
        username,
      },
    }
  }

  if (kind === 'addonCatalog') {
    const addonId = normalizeAbsoluteUrl(payload.addonId)
    const catalogId = normalizeString(payload.catalogId)
    const catalogType = normalizeString(payload.catalogType)
    const extraName = normalizeString(payload.extraName)
    const extraValue = normalizeString(payload.extraValue)

    if (!addonId || !catalogId || !catalogType) {
      return null
    }

    return {
      kind: 'addonCatalog',
      payload: {
        addonId,
        catalogId,
        catalogType,
        ...(extraName && extraValue ? { extraName, extraValue } : {}),
      },
    }
  }

  return null
}

function normalizeFusionExportItem(entry) {
  if (!entry || typeof entry !== 'object') {
    return null
  }

  const imageAspect = normalizeFusionImageAspect(entry.imageAspect)
  const imageUrl = normalizeAbsoluteUrl(entry.imageUrl)
  const title = normalizeString(entry.title) ?? 'Untitled list'
  const dataSources = Array.isArray(entry.dataSources)
    ? entry.dataSources.map(normalizeFusionDataSource).filter(Boolean)
    : []

  if (!imageAspect || !imageUrl || dataSources.length === 0) {
    return null
  }

  return {
    dataSources,
    imageAspect,
    imageUrl,
    title,
  }
}

function buildFusionWidgetsExport(title, items) {
  return {
    exportType: 'fusionWidgets',
    exportVersion: 1,
    widgets: [
      {
        dataSource: {
          kind: 'collection',
          payload: {
            items: items.map((item) => ({
              dataSources: item.dataSources,
              hideTitle: true,
              id: randomFusionId(),
              imageAspect: item.imageAspect,
              imageURL: item.imageUrl,
              title: item.title,
            })),
          },
        },
        id: `collection.${randomFusionId()}`,
        title,
        type: 'collection.row',
      },
    ],
  }
}

function renderTraktCallbackPage(success, message) {
  const payload = JSON.stringify({
    message,
    success,
    type: 'betterer-trakt-auth',
  })

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>betterer-covers</title>
    <style>
      :root {
        color-scheme: dark;
        font-family: "Space Grotesk", sans-serif;
        background: #0c0c0c;
        color: #f2f2f2;
      }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background:
          radial-gradient(circle at top, rgba(255, 255, 255, 0.035), transparent 28%),
          linear-gradient(180deg, #090909, #0c0c0c);
      }
      main {
        width: min(92vw, 30rem);
        padding: 2rem;
        border-radius: 1.25rem;
        border: 1px solid rgba(255, 255, 255, 0.07);
        background: rgba(21, 21, 21, 0.95);
        box-shadow:
          0 20px 48px rgba(0, 0, 0, 0.52),
          inset 0 1px 0 rgba(255, 255, 255, 0.03);
      }
      p {
        margin: 0;
        line-height: 1.5;
        color: rgba(242, 242, 242, 0.82);
      }
      strong {
        display: block;
        margin-bottom: 0.55rem;
        font-size: 0.8rem;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.56);
      }
    </style>
  </head>
  <body>
    <main>
      <strong>${success ? 'Connected' : 'Connection error'}</strong>
      <p>${message}</p>
    </main>
    <script>
      const payload = ${payload};
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, window.location.origin);
        window.setTimeout(() => window.close(), 250);
      }
    </script>
  </body>
</html>`
}

const app = express()

app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))

app.get('/api/trakt/context', (_request, response) => {
  response.json({
    defaultUser: TRAKT_DEFAULT_USER,
    oauthConfigured: Boolean(TRAKT_CLIENT_ID && TRAKT_CLIENT_SECRET),
  })
})

app.get('/api/trakt/account', async (request, response) => {
  try {
    const sessionId = getCookie(request, TRAKT_SESSION_COOKIE)
    const session = await ensureFreshTraktSession(sessionId)

    if (!session?.user?.username) {
      clearCookie(response, TRAKT_SESSION_COOKIE)
      response.json({
        connected: false,
        user: null,
      })
      return
    }

    response.json({
      connected: true,
      user: session.user,
    })
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load the Trakt account status.'),
    })
  }
})

app.get('/api/trakt/oauth/url', (request, response) => {
  try {
    ensureTraktOAuthConfig()

    const state = randomToken()
    const redirectUri = `${getBaseUrl(request)}${TRAKT_CALLBACK_PATH}`
    const fallbackReturnTo = APP_ORIGIN || getBaseUrl(request)
    const returnTo =
      normalizeAbsoluteUrl(normalizeQueryValue(request.query.returnTo)) ??
      fallbackReturnTo

    traktOAuthStates.set(state, {
      createdAt: Date.now(),
      redirectUri,
      returnTo,
    })

    response.json({
      url: `https://trakt.tv/oauth/authorize?response_type=code&client_id=${encodeURIComponent(TRAKT_CLIENT_ID)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`,
    })
  } catch (error) {
    response.status(getErrorStatus(error, 500)).json({
      message: getErrorMessage(error, 'Failed to start the Trakt sign-in flow.'),
    })
  }
})

app.get('/api/trakt/oauth/callback', async (request, response) => {
  const code = normalizeQueryValue(request.query.code)
  const state = normalizeQueryValue(request.query.state)

  if (!code || !state) {
    response
      .status(400)
      .send(renderTraktCallbackPage(false, 'Trakt did not send back a valid login code.'))
    return
  }

  const stateEntry = traktOAuthStates.get(state)
  traktOAuthStates.delete(state)

  if (!stateEntry || Date.now() - stateEntry.createdAt > 15 * 60 * 1000) {
    response
      .status(400)
      .send(renderTraktCallbackPage(false, 'This Trakt login session has expired. Please try again.'))
    return
  }

  try {
    const tokenPayload = await exchangeTraktCodeForToken({
      code,
      redirectUri: stateEntry.redirectUri,
    })
    const sessionId = randomToken()

    traktSessions.set(sessionId, {
      accessToken: tokenPayload.access_token,
      createdAt: tokenPayload.created_at,
      expiresIn: tokenPayload.expires_in,
      redirectUri: stateEntry.redirectUri,
      refreshToken: tokenPayload.refresh_token,
      user: null,
    })

    const user = await fetchTraktAccountProfile(sessionId)

    traktSessions.set(sessionId, {
      ...traktSessions.get(sessionId),
      user,
    })

    appendCookie(response, TRAKT_SESSION_COOKIE, sessionId, {
      maxAge: 60 * 60 * 24 * 30,
    })
    response.redirect(
      302,
      buildTraktAppReturnUrl(stateEntry.returnTo, {
        trakt: 'connected',
        trakt_message: user.username
          ? `Connected as @${user.username}.`
          : 'Trakt connected.',
      }),
    )
  } catch (error) {
    response.redirect(
      302,
      buildTraktAppReturnUrl(stateEntry.returnTo, {
        trakt: 'error',
        trakt_message: getErrorMessage(
          error,
          'Trakt sign-in could not be completed.',
        ),
      }),
    )
  }
})

app.get('/api/trakt/users/:user/lists', async (request, response) => {
  const userId = normalizeUserId(request.params.user) ?? TRAKT_DEFAULT_USER

  try {
    const payload = await fetchPublicTraktLists(userId)
    response.setHeader('Cache-Control', 'public, max-age=600')
    response.json(payload.map((list) => normalizePublicTraktList(list, userId)))
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load Trakt public lists.'),
    })
  }
})

app.get('/api/trakt/users/:user/lists/:slug/items', async (request, response) => {
  const userId = normalizeUserId(request.params.user) ?? TRAKT_DEFAULT_USER
  const listSlug = normalizeUserId(request.params.slug)

  if (!listSlug) {
    response.status(400).json({ message: 'A list slug is required.' })
    return
  }

  try {
    const payload = await traktRequest(
      `/users/${encodeURIComponent(userId)}/lists/${encodeURIComponent(listSlug)}/items?extended=full,images&page=1&limit=1000`,
    )
    const items = Array.isArray(payload.body) ? payload.body : []
    response.setHeader('Cache-Control', 'public, max-age=600')
    response.json(items.map((item) => normalizeTraktItem(item)).filter(Boolean))
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load Trakt list items.'),
    })
  }
})

app.get('/api/trakt/me/lists', async (request, response) => {
  try {
    const sessionId = getCookie(request, TRAKT_SESSION_COOKIE)
    const session = await ensureFreshTraktSession(sessionId)

    if (!session?.user?.username) {
      throw createHttpError('Connect Trakt to access your lists.', 401)
    }

    const { likedLists, ownLists } = await fetchAuthedTraktLists(sessionId)
    response.setHeader('Cache-Control', 'private, max-age=120')
    response.json([
      ...ownLists.map((list) => normalizeAuthedTraktList(list, 'mine', session.user.username)),
      ...likedLists.map((list) => normalizeAuthedTraktList(list, 'liked', session.user.username)),
    ])
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load your Trakt lists.'),
    })
  }
})

app.get('/api/trakt/me/items', async (request, response) => {
  const listId = normalizeQueryValue(request.query.listId)

  if (!listId) {
    response.status(400).json({ message: 'A Trakt list id is required.' })
    return
  }

  try {
    const sessionId = getCookie(request, TRAKT_SESSION_COOKIE)
    const session = await ensureFreshTraktSession(sessionId)

    if (!session?.user?.username) {
      throw createHttpError('Connect Trakt to access your lists.', 401)
    }

    let payload

    if (listId.startsWith('trakt:mine:')) {
      const slug = listId.replace(/^trakt:mine:/, '')
      payload = await traktAuthedRequest(
        sessionId,
        `/users/me/lists/${encodeURIComponent(slug)}/items?extended=full,images&page=1&limit=1000`,
      )
    } else if (listId.startsWith('trakt:liked:')) {
      const [, , ownerName, ...slugParts] = listId.split(':')
      const slug = slugParts.join(':')

      payload = await traktRequest(
        `/users/${encodeURIComponent(ownerName)}/lists/${encodeURIComponent(slug)}/items?extended=full,images&page=1&limit=1000`,
      )
    } else {
      throw createHttpError('That Trakt list could not be read.', 400)
    }

    const items = Array.isArray(payload.body) ? payload.body : []
    response.setHeader('Cache-Control', 'private, max-age=120')
    response.json(items.map((item) => normalizeTraktItem(item)).filter(Boolean))
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load your Trakt list items.'),
    })
  }
})

app.post('/api/publicmetadb/lists', async (request, response) => {
  const apiKey = normalizeString(request.body?.apiKey)

  try {
    const payload = await fetchAllPublicMetaDbLists(apiKey)
    response.setHeader('Cache-Control', 'private, max-age=120')
    response.json(payload.map((list) => normalizePublicMetaDbList(list)))
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load your PublicMetaDB lists.'),
    })
  }
})

app.post('/api/publicmetadb/items', async (request, response) => {
  const apiKey = normalizeString(request.body?.apiKey)
  const listId = normalizeString(request.body?.listId)

  if (!listId) {
    response.status(400).json({ message: 'A PublicMetaDB list id is required.' })
    return
  }

  try {
    const payload = await resolvePublicMetaDbItems(apiKey, listId)
    response.setHeader('Cache-Control', 'private, max-age=120')
    response.json(payload)
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load PublicMetaDB list items.'),
    })
  }
})

app.post('/api/stremio/manifest', async (request, response) => {
  const manifestUrl = normalizeString(request.body?.manifestUrl)

  try {
    const { manifest, manifestUrl: normalizedManifestUrl } = await fetchStremioManifest(
      manifestUrl,
    )
    const summary = buildStremioListEntries(manifest, normalizedManifestUrl)

    response.setHeader('Cache-Control', 'private, max-age=300')
    response.json({
      description: summary.description,
      id: summary.id,
      lists: summary.lists,
      name: summary.name,
    })
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load that Stremio addon manifest.'),
    })
  }
})

app.post('/api/stremio/items', async (request, response) => {
  const manifestUrl = normalizeString(request.body?.manifestUrl)
  const listId = normalizeString(request.body?.listId)

  if (!manifestUrl || !listId) {
    response.status(400).json({
      message: 'A Stremio manifest URL and list id are required.',
    })
    return
  }

  try {
    const payload = await fetchStremioItems(manifestUrl, listId)
    response.setHeader('Cache-Control', 'private, max-age=300')
    response.json(payload)
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to load that Stremio catalogue.'),
    })
  }
})

app.post(
  '/api/fusion/upload-image',
  express.raw({
    limit: '20mb',
    type: ['image/jpeg', 'image/png', 'image/webp'],
  }),
  async (request, response) => {
    const exportId = normalizeUuidLikeValue(request.query.exportId)
    const fileName = normalizeQueryValue(request.query.filename)
    const contentType = normalizeString(request.get('content-type')) ?? 'image/png'

    if (!exportId || !fileName) {
      response.status(400).json({
        message: 'An export id and filename are required.',
      })
      return
    }

    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      response.status(400).json({
        message: 'A rendered image is required.',
      })
      return
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      response.status(400).json({
        message: 'Only PNG, JPEG, and WebP uploads are supported.',
      })
      return
    }

    try {
      const baseName = sanitizeObjectKeySegment(
        fileName.replace(/\.[a-z0-9]+$/i, ''),
        'cover',
      )
      const extension = getImageExtension(contentType)
      const key = `fusion/${exportId}/images/${baseName}.${extension}`
      const asset = await uploadR2Object({
        body: request.body,
        cacheControl: 'public, max-age=31536000, immutable',
        contentType,
        key,
      })

      response.json(asset)
    } catch (error) {
      response.status(getErrorStatus(error, 502)).json({
        message: getErrorMessage(error, 'Failed to upload the rendered cover.'),
      })
    }
  },
)

app.post('/api/fusion/export', async (request, response) => {
  const exportId = normalizeUuidLikeValue(request.body?.exportId)
  const requestedItems = Array.isArray(request.body?.items) ? request.body.items : []
  const title = normalizeString(request.body?.title) ?? 'Fusion Collection'

  if (!exportId) {
    response.status(400).json({ message: 'A valid export id is required.' })
    return
  }

  if (requestedItems.length === 0) {
    response.status(400).json({ message: 'At least one Fusion item is required.' })
    return
  }

  const items = requestedItems
    .map((item) => normalizeFusionExportItem(item))
    .filter(Boolean)

  if (items.length !== requestedItems.length) {
    response.status(400).json({
      message: 'One or more Fusion items are missing required source metadata.',
    })
    return
  }

  try {
    const key = `fusion/${exportId}/config.json`
    const asset = await uploadR2Object({
      body: Buffer.from(
        JSON.stringify(buildFusionWidgetsExport(title, items), null, 2),
        'utf8',
      ),
      cacheControl: 'public, max-age=31536000, immutable',
      contentType: 'application/json; charset=utf-8',
      key,
    })

    response.json(asset)
  } catch (error) {
    response.status(getErrorStatus(error, 502)).json({
      message: getErrorMessage(error, 'Failed to publish the Fusion JSON export.'),
    })
  }
})

app.get('/api/poster', async (request, response) => {
  const src =
    typeof request.query.src === 'string'
      ? normalizeRemoteUrl(request.query.src)
      : null

  if (!src) {
    response.status(400).json({ message: 'A poster source URL is required.' })
    return
  }

  if (!isAllowedRemoteHost(src)) {
    response.status(400).json({ message: 'That poster host is not allowed.' })
    return
  }

  try {
    const remoteResponse = await fetch(src)

    if (!remoteResponse.ok) {
      response
        .status(remoteResponse.status)
        .json({ message: 'Remote poster request failed.' })
      return
    }

    response.setHeader(
      'Cache-Control',
      remoteResponse.headers.get('cache-control') ?? 'public, max-age=86400',
    )
    response.setHeader(
      'Content-Type',
      remoteResponse.headers.get('content-type') ?? 'image/webp',
    )

    if (!remoteResponse.body) {
      response.status(502).end()
      return
    }

    Readable.fromWeb(remoteResponse.body).pipe(response)
  } catch (error) {
    response.status(502).json({
      message:
        error instanceof Error ? error.message : 'Poster proxy request failed.',
    })
  }
})

if (isProduction) {
  const distPath = path.join(__dirname, 'dist')

  app.use(express.static(distPath))
  app.get('/{*path}', (_request, response) => {
    response.sendFile(path.join(distPath, 'index.html'))
  })
}

const server = app.listen(port, () => {
  const modeLabel = isProduction ? 'production' : 'api'
  console.log(`betterer-covers ${modeLabel} server listening on ${port}`)
})

globalThis.__bettererCoversServer = server
