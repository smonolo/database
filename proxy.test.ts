import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { createSessionToken, SESSION_COOKIE } from './lib/auth'
import { proxy } from './proxy'

const ORIGINAL_ENV = { ...process.env }

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV }
  process.env.AUTH_SECRET = 'proxy-test-secret-1234567890'
  process.env.ALLOWED_EMAILS = 'alice@example.com'
})

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

describe('proxy auth guard', () => {
  it('redirects unauthenticated page requests to /login with safe next param', async () => {
    const req = new NextRequest(
      'http://localhost:3000/?schema=public&table=users'
    )
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(
      'http://localhost:3000/login?next=%2F%3Fschema%3Dpublic%26table%3Dusers'
    )
    expect(res.headers.get('cache-control')).toBe('no-store, max-age=0')
  })

  it('returns 401 for unauthenticated non-auth API requests', async () => {
    const req = new NextRequest('http://localhost:3000/api/private')
    const res = await proxy(req)

    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store, max-age=0')
  })

  it('allows authenticated allowed users through and redirects them away from /login', async () => {
    const token = await createSessionToken({
      email: 'alice@example.com',
      name: 'Alice',
      picture: null,
    })

    const homeReq = new NextRequest('http://localhost:3000/', {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
    const homeRes = await proxy(homeReq)
    expect(homeRes.status).toBe(200)
    expect(homeRes.headers.get('cache-control')).toBe('no-store, max-age=0')

    const loginReq = new NextRequest('http://localhost:3000/login', {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
    const loginRes = await proxy(loginReq)
    expect(loginRes.status).toBe(307)
    expect(loginRes.headers.get('location')).toBe('http://localhost:3000/')
  })

  it('blocks previously signed-in users whose email was removed from ALLOWED_EMAILS', async () => {
    const token = await createSessionToken({
      email: 'alice@example.com',
      name: 'Alice',
      picture: null,
    })

    process.env.ALLOWED_EMAILS = 'other@example.com'

    const req = new NextRequest('http://localhost:3000/', {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
    const res = await proxy(req)
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost:3000/login')
  })
})
