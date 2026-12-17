export const SESSION_COOKIE = 'db_session'
export const OAUTH_STATE_COOKIE = 'db_oauth_state'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days
export const OAUTH_STATE_TTL_SECONDS = 60 * 10 // 10 minutes

export type SessionUser = {
  typ: 'session'
  email: string
  name: string | null
  picture: string | null
  exp: number
}

export type OAuthStatePayload = {
  typ: 'oauth_state'
  state: string
  codeVerifier: string
  next: string
  exp: number
}

export function getAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || ''
  const secret = process.env.AUTH_SECRET?.trim() || ''
  return {
    clientId,
    clientSecret,
    secret,
    isConfigured: Boolean(clientId && clientSecret && secret),
  }
}

/**
 * Returns the set of lowercased allowed emails from ALLOWED_EMAILS.
 * Default-deny: if ALLOWED_EMAILS is unset or blank, returns an empty set (no email can log in).
 */
export function getAllowedEmails(): Set<string> {
  const raw = process.env.ALLOWED_EMAILS?.trim()
  if (!raw) return new Set()
  const emails = raw
    .split(/[\s,;]+/)
    .map(e => e.trim().toLowerCase())
    .filter(Boolean)
  return new Set(emails)
}

export function isEmailAllowed(email: string): boolean {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return false
  return getAllowedEmails().has(normalized)
}

export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return '/'
  if (raw.length > 1024) return '/'
  // Block protocol-relative URLs, backslashes, and control characters
  if (
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /[\x00-\x1f\x7f]/.test(raw)
  ) {
    return '/'
  }
  if (raw.startsWith('/login') || raw.startsWith('/api/auth')) return '/'
  return raw
}

const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/

export function getBaseUrl(request: Request): string {
  const explicit = process.env.APP_URL?.trim().replace(/\/+$/, '')
  if (explicit) {
    try {
      const parsed = new URL(explicit)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin
      }
    } catch {
      // Fall through
    }
  }

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim()
  const rawProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  const forwardedProto =
    rawProto === 'http' || rawProto === 'https' ? rawProto : 'https'

  if (forwardedHost && VALID_HOST_RE.test(forwardedHost)) {
    try {
      return new URL(`${forwardedProto}://${forwardedHost}`).origin
    } catch {
      // Fall through
    }
  }

  const hostHeader = request.headers.get('host')?.trim()
  if (hostHeader && VALID_HOST_RE.test(hostHeader)) {
    try {
      const reqProto =
        rawProto === 'http' || rawProto === 'https'
          ? `${rawProto}:`
          : new URL(request.url).protocol
      return new URL(`${reqProto}//${hostHeader}`).origin
    } catch {
      // Fall through
    }
  }

  return new URL(request.url).origin
}

export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase()
  if (fetchSite === 'cross-site') {
    return false
  }

  const origin = request.headers.get('origin')?.trim()
  if (!origin) return true
  if (origin === 'null') {
    return fetchSite === 'same-origin'
  }

  const allowedOrigins = new Set<string>()
  allowedOrigins.add(getBaseUrl(request))

  try {
    const reqUrl = new URL(request.url)
    allowedOrigins.add(reqUrl.origin)

    const rawProto = request.headers
      .get('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim()
      .toLowerCase()
    const proto =
      rawProto === 'http' || rawProto === 'https'
        ? `${rawProto}:`
        : reqUrl.protocol

    for (const h of [
      request.headers.get('host')?.trim(),
      request.headers.get('x-forwarded-host')?.split(',')[0]?.trim(),
    ]) {
      if (h && VALID_HOST_RE.test(h)) {
        try {
          allowedOrigins.add(new URL(`${proto}//${h}`).origin)
        } catch {}
      }
    }
  } catch {}

  return allowedOrigins.has(origin)
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const encoder = new TextEncoder()
  const aBytes = encoder.encode(a)
  const bBytes = encoder.encode(b)
  if (aBytes.length !== bBytes.length) return false
  let diff = 0
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i]
  }
  return diff === 0
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/')
    const padLength = (4 - (padded.length % 4)) % 4
    const binary = atob(padded + '='.repeat(padLength))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder()
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
}

export async function signPayload<T extends object>(
  payload: T,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder()
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)))
  const key = await importHmacKey(secret)
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body))
  return `${body}.${toBase64Url(new Uint8Array(sig))}`
}

export async function verifyPayload<T extends { exp: number; typ: string }>(
  token: string,
  secret: string,
  expectedType: T['typ']
): Promise<T | null> {
  if (!token || !secret) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sigPart] = parts
  const sigBytes = fromBase64Url(sigPart)
  const bodyBytes = fromBase64Url(body)
  if (!sigBytes || !bodyBytes) return null

  const encoder = new TextEncoder()
  const key = await importHmacKey(secret)
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    encoder.encode(body)
  )
  if (!valid) return null

  try {
    const parsed = JSON.parse(new TextDecoder().decode(bodyBytes)) as T
    if (parsed.typ !== expectedType) return null
    if (typeof parsed.exp !== 'number' || Date.now() >= parsed.exp * 1000) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export async function createSessionToken(user: {
  email: string
  name: string | null
  picture: string | null
}): Promise<string> {
  const { secret } = getAuthConfig()
  if (!secret) throw new Error('AUTH_SECRET is not configured')
  const payload: SessionUser = {
    typ: 'session',
    email: user.email.trim().toLowerCase(),
    name: user.name,
    picture: user.picture,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  }
  return signPayload(payload, secret)
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionUser | null> {
  if (!token) return null
  const { secret } = getAuthConfig()
  if (!secret) return null

  const payload = await verifyPayload<SessionUser>(token, secret, 'session')
  if (!payload || !payload.email) return null

  // Re-check allowlist on every request so revoking an email takes effect immediately.
  if (!isEmailAllowed(payload.email)) return null

  return payload
}

export function generateRandomUrlSafe(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toBase64Url(bytes)
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier)
  )
  return toBase64Url(new Uint8Array(digest))
}
