import { NextResponse, type NextRequest } from 'next/server'
import {
  getBaseUrl,
  sanitizeNextPath,
  SESSION_COOKIE,
  verifySessionToken,
} from '@/lib/auth'

const PUBLIC_PATHS = [
  '/login',
  '/api/auth/google',
  '/api/auth/callback',
  '/api/auth/logout',
]

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(p => pathname === p || pathname.startsWith(`${p}/`))
}

function withNoStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store, max-age=0')
  return response
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const token = request.cookies.get(SESSION_COOKIE)?.value
  const session = await verifySessionToken(token)

  if (pathname === '/login') {
    if (session) {
      return withNoStore(
        NextResponse.redirect(new URL('/', getBaseUrl(request)))
      )
    }
    return withNoStore(NextResponse.next())
  }

  if (isPublicPath(pathname)) {
    return withNoStore(NextResponse.next())
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return withNoStore(
        NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      )
    }

    const baseUrl = getBaseUrl(request)
    const loginUrl = new URL('/login', baseUrl)
    const requestedPath = sanitizeNextPath(`${pathname}${search}`)
    if (requestedPath !== '/') {
      loginUrl.searchParams.set('next', requestedPath)
    }

    const response = NextResponse.redirect(loginUrl)
    if (token) {
      response.cookies.delete(SESSION_COOKIE)
    }
    return withNoStore(response)
  }

  return withNoStore(NextResponse.next())
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
