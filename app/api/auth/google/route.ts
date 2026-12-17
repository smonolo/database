import { NextResponse } from 'next/server'
import {
  createPkceChallenge,
  generateRandomUrlSafe,
  getAuthConfig,
  getBaseUrl,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_SECONDS,
  sanitizeNextPath,
  signPayload,
  type OAuthStatePayload,
} from '@/lib/auth'

export async function GET(request: Request) {
  const baseUrl = getBaseUrl(request)
  const { clientId, secret, isConfigured } = getAuthConfig()

  if (!isConfigured) {
    return NextResponse.redirect(new URL('/login?error=config', baseUrl))
  }

  const url = new URL(request.url)
  const next = sanitizeNextPath(url.searchParams.get('next'))

  const state = generateRandomUrlSafe(32)
  const codeVerifier = generateRandomUrlSafe(32)
  const codeChallenge = await createPkceChallenge(codeVerifier)

  const statePayload: OAuthStatePayload = {
    typ: 'oauth_state',
    state,
    codeVerifier,
    next,
    exp: Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SECONDS,
  }
  const signedState = await signPayload(statePayload, secret)

  const redirectUri = `${baseUrl}/api/auth/callback`
  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  googleAuthUrl.searchParams.set('client_id', clientId)
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri)
  googleAuthUrl.searchParams.set('response_type', 'code')
  googleAuthUrl.searchParams.set('scope', 'openid email profile')
  googleAuthUrl.searchParams.set('state', state)
  googleAuthUrl.searchParams.set('code_challenge', codeChallenge)
  googleAuthUrl.searchParams.set('code_challenge_method', 'S256')
  googleAuthUrl.searchParams.set('prompt', 'select_account')

  const response = NextResponse.redirect(googleAuthUrl)
  response.cookies.set(OAUTH_STATE_COOKIE, signedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: OAUTH_STATE_TTL_SECONDS,
    path: '/',
  })

  return response
}
