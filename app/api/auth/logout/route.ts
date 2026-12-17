import { NextResponse } from 'next/server'
import {
  getBaseUrl,
  isSameOriginRequest,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
} from '@/lib/auth'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const origin = request.headers.get('origin')
  const redirectBase =
    origin && origin !== 'null' ? origin : getBaseUrl(request)
  const response = NextResponse.redirect(new URL('/login', redirectBase), 303)
  response.cookies.delete(SESSION_COOKIE)
  response.cookies.delete(OAUTH_STATE_COOKIE)
  return response
}
