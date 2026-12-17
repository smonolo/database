import { cookies } from 'next/headers'
import { SESSION_COOKIE, verifySessionToken, type SessionUser } from './auth'

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  return verifySessionToken(token)
}
