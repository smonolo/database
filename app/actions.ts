'use server'

import { clearMetadataCache } from '@/lib/queries'
import { getSession } from '@/lib/session'

export async function refreshMetadata(): Promise<void> {
  const session = await getSession()
  if (!session) return
  clearMetadataCache()
}
