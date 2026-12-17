import { NextResponse, type NextRequest } from 'next/server'
import {
  createSessionToken,
  getAuthConfig,
  getBaseUrl,
  isEmailAllowed,
  OAUTH_STATE_COOKIE,
  sanitizeNextPath,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  timingSafeEqualStr,
  verifyPayload,
  type OAuthStatePayload,
} from '@/lib/auth'

type GoogleTokenResponse = {
  access_token?: string
  error?: string
}

type GoogleUserInfo = {
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

function redirectWithError(baseUrl: string, error: string): NextResponse {
  const res = NextResponse.redirect(
    new URL(`/login?error=${encodeURIComponent(error)}`, baseUrl)
  )
  res.cookies.delete(OAUTH_STATE_COOKIE)
  return res
}

export async function GET(request: NextRequest) {
  const baseUrl = getBaseUrl(request)
  const { clientId, clientSecret, secret, isConfigured } = getAuthConfig()

  if (!isConfigured) {
    return redirectWithError(baseUrl, 'config')
  }

  const oauthError = request.nextUrl.searchParams.get('error')
  if (oauthError) {
    return redirectWithError(baseUrl, 'oauth_denied')
  }

  const code = request.nextUrl.searchParams.get('code')
  const state = request.nextUrl.searchParams.get('state')
  const stateCookie = request.cookies.get(OAUTH_STATE_COOKIE)?.value

  if (!code || !state || !stateCookie) {
    return redirectWithError(baseUrl, 'invalid_state')
  }

  const statePayload = await verifyPayload<OAuthStatePayload>(
    stateCookie,
    secret,
    'oauth_state'
  )
  if (!statePayload || !timingSafeEqualStr(statePayload.state, state)) {
    return redirectWithError(baseUrl, 'invalid_state')
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/callback`
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: statePayload.codeVerifier,
      }),
    })

    if (!tokenRes.ok) {
      return redirectWithError(baseUrl, 'oauth_failed')
    }

    const tokens = (await tokenRes.json()) as GoogleTokenResponse
    if (!tokens.access_token) {
      return redirectWithError(baseUrl, 'oauth_failed')
    }

    const userRes = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
        signal: AbortSignal.timeout(10_000),
      }
    )

    if (!userRes.ok) {
      return redirectWithError(baseUrl, 'oauth_failed')
    }

    const profile = (await userRes.json()) as GoogleUserInfo
    if (!profile.email || profile.email_verified !== true) {
      return redirectWithError(baseUrl, 'unverified_email')
    }

    if (!isEmailAllowed(profile.email)) {
      return redirectWithError(baseUrl, 'not_allowed')
    }

    const sessionToken = await createSessionToken({
      email: profile.email,
      name: profile.name ?? null,
      picture: profile.picture ?? null,
    })

    const nextPath = sanitizeNextPath(statePayload.next)
    const response = NextResponse.redirect(new URL(nextPath, baseUrl))
    response.cookies.delete(OAUTH_STATE_COOKIE)
    response.cookies.set(SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_TTL_SECONDS,
      path: '/',
    })

    return response
  } catch {
    return redirectWithError(baseUrl, 'oauth_failed')
  }
}
