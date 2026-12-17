import { NextResponse } from 'next/server'
import { getBaseUrl, OAUTH_STATE_COOKIE, SESSION_COOKIE } from '@/lib/auth'

export async function POST(request: Request) {
  const baseUrl = getBaseUrl(request)
  const origin = request.headers.get('origin')
  if (origin && origin !== baseUrl) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const response = NextResponse.redirect(new URL('/login', baseUrl), 303)
  response.cookies.delete(SESSION_COOKIE)
  response.cookies.delete(OAUTH_STATE_COOKIE)
  return response
}
