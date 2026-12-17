import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createPkceChallenge,
  createSessionToken,
  getAllowedEmails,
  getBaseUrl,
  isEmailAllowed,
  isSameOriginRequest,
  sanitizeNextPath,
  signPayload,
  timingSafeEqualStr,
  verifyPayload,
  verifySessionToken,
  type OAuthStatePayload,
} from './auth'

const ORIGINAL_ENV = { ...process.env }

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV }
  delete process.env.ALLOWED_EMAILS
  delete process.env.AUTH_SECRET
  delete process.env.GOOGLE_CLIENT_ID
  delete process.env.GOOGLE_CLIENT_SECRET
  delete process.env.APP_URL
})

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

describe('email allowlist (default-deny)', () => {
  it('denies all emails when ALLOWED_EMAILS is unset or blank', () => {
    expect(getAllowedEmails().size).toBe(0)
    expect(isEmailAllowed('alice@example.com')).toBe(false)

    process.env.ALLOWED_EMAILS = '   , ;  '
    expect(getAllowedEmails().size).toBe(0)
    expect(isEmailAllowed('alice@example.com')).toBe(false)
  })

  it('parses comma/whitespace/semicolon lists case-insensitively', () => {
    process.env.ALLOWED_EMAILS =
      ' Alice@Example.com, bob@example.com; carol@test.io\ndave@test.io '
    expect(isEmailAllowed('alice@example.com')).toBe(true)
    expect(isEmailAllowed('BOB@EXAMPLE.COM')).toBe(true)
    expect(isEmailAllowed('carol@test.io')).toBe(true)
    expect(isEmailAllowed('dave@test.io')).toBe(true)
    expect(isEmailAllowed('eve@example.com')).toBe(false)
    expect(isEmailAllowed('')).toBe(false)
  })
})

describe('sanitizeNextPath', () => {
  it('allows safe relative paths', () => {
    expect(sanitizeNextPath('/')).toBe('/')
    expect(sanitizeNextPath('/?schema=public&table=users')).toBe(
      '/?schema=public&table=users'
    )
  })

  it('blocks open redirects, backslashes, control chars, and auth loops', () => {
    expect(sanitizeNextPath(undefined)).toBe('/')
    expect(sanitizeNextPath('')).toBe('/')
    expect(sanitizeNextPath('//evil.com')).toBe('/')
    expect(sanitizeNextPath('/\\evil.com')).toBe('/')
    expect(sanitizeNextPath('https://evil.com')).toBe('/')
    expect(sanitizeNextPath('/login')).toBe('/')
    expect(sanitizeNextPath('/api/auth/callback')).toBe('/')
    expect(sanitizeNextPath('/?a=\r\nSet-Cookie:x=1')).toBe('/')
    expect(sanitizeNextPath(`/${'a'.repeat(2000)}`)).toBe('/')
  })
})

describe('getBaseUrl', () => {
  it('prefers valid APP_URL when configured', () => {
    process.env.APP_URL = 'https://db.example.com/'
    const req = new Request('http://localhost:3000/')
    expect(getBaseUrl(req)).toBe('https://db.example.com')
  })

  it('uses validated forwarded headers and rejects spoofed ones', () => {
    const validReq = new Request('http://internal:3000/', {
      headers: {
        'x-forwarded-host': 'db.example.com:8443',
        'x-forwarded-proto': 'https',
      },
    })
    expect(getBaseUrl(validReq)).toBe('https://db.example.com:8443')

    const spoofedReq = new Request('http://localhost:3000/', {
      headers: {
        'x-forwarded-host': 'evil.com/path',
        'x-forwarded-proto': 'javascript',
      },
    })
    expect(getBaseUrl(spoofedReq)).toBe('http://localhost:3000')
  })
})

describe('session and state token signing', () => {
  it('signs and verifies a valid session for an allowed email', async () => {
    process.env.AUTH_SECRET = 'test-secret-key-for-unit-tests-1234567890'
    process.env.ALLOWED_EMAILS = 'alice@example.com'

    const token = await createSessionToken({
      email: 'Alice@Example.com',
      name: 'Alice',
      picture: null,
    })

    const session = await verifySessionToken(token)
    expect(session).not.toBeNull()
    expect(session?.email).toBe('alice@example.com')
    expect(session?.typ).toBe('session')
  })

  it('immediately invalidates a session when email is removed from ALLOWED_EMAILS', async () => {
    process.env.AUTH_SECRET = 'test-secret-key-for-unit-tests-1234567890'
    process.env.ALLOWED_EMAILS = 'alice@example.com'

    const token = await createSessionToken({
      email: 'alice@example.com',
      name: null,
      picture: null,
    })

    delete process.env.ALLOWED_EMAILS
    expect(await verifySessionToken(token)).toBeNull()
  })

  it('rejects tampered tokens, expired tokens, and token type confusion', async () => {
    const secret = 'test-secret-key-for-unit-tests-1234567890'
    process.env.AUTH_SECRET = secret
    process.env.ALLOWED_EMAILS = 'alice@example.com'

    const token = await createSessionToken({
      email: 'alice@example.com',
      name: null,
      picture: null,
    })

    // Tampered signature
    expect(await verifySessionToken(`${token}x`)).toBeNull()

    // Expired token
    const expired = await signPayload(
      {
        typ: 'session',
        email: 'alice@example.com',
        name: null,
        picture: null,
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      secret
    )
    expect(await verifySessionToken(expired)).toBeNull()

    // Token type confusion: oauth_state token used as session cookie
    const oauthStateToken = await signPayload<OAuthStatePayload>(
      {
        typ: 'oauth_state',
        state: 'abc',
        codeVerifier: 'def',
        next: '/',
        exp: Math.floor(Date.now() / 1000) + 600,
      },
      secret
    )
    expect(await verifySessionToken(oauthStateToken)).toBeNull()
    expect(
      await verifyPayload<OAuthStatePayload>(
        oauthStateToken,
        secret,
        'oauth_state'
      )
    ).not.toBeNull()
  })

  it('compares strings in constant time and generates S256 PKCE challenges', async () => {
    expect(timingSafeEqualStr('secret', 'secret')).toBe(true)
    expect(timingSafeEqualStr('secret', 'secrex')).toBe(false)
    expect(timingSafeEqualStr('secret', 'short')).toBe(false)

    const challenge = await createPkceChallenge('test-verifier')
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('validates same-origin requests across Host/APP_URL and blocks cross-site origins', () => {
    process.env.APP_URL = 'http://localhost:3000'
    const sameViaHost = new Request('http://0.0.0.0:3000/api/auth/logout', {
      method: 'POST',
      headers: {
        host: '192.168.1.10:3000',
        origin: 'http://192.168.1.10:3000',
        'sec-fetch-site': 'same-origin',
      },
    })
    expect(isSameOriginRequest(sameViaHost)).toBe(true)

    const evilOrigin = new Request('http://localhost:3000/api/auth/logout', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil.example',
      },
    })
    expect(isSameOriginRequest(evilOrigin)).toBe(false)

    const crossSiteFetch = new Request(
      'http://localhost:3000/api/auth/logout',
      {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          'sec-fetch-site': 'cross-site',
        },
      }
    )
    expect(isSameOriginRequest(crossSiteFetch)).toBe(false)

    const noReferrerSameOriginForm = new Request(
      'http://localhost:3000/api/auth/logout',
      {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'null',
          'sec-fetch-site': 'same-origin',
        },
      }
    )
    expect(isSameOriginRequest(noReferrerSameOriginForm)).toBe(true)

    const sandboxedCrossSiteForm = new Request(
      'http://localhost:3000/api/auth/logout',
      {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'null',
          'sec-fetch-site': 'cross-site',
        },
      }
    )
    expect(isSameOriginRequest(sandboxedCrossSiteForm)).toBe(false)
  })
})
