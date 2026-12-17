'use server'

import {
  deleteTableRow,
  insertTableRow,
  updateTableRow,
  type MutationResult,
} from '@/lib/mutations'
import { clearMetadataCache } from '@/lib/queries'
import { getSession } from '@/lib/session'

export async function refreshMetadata(): Promise<void> {
  const session = await getSession()
  if (!session) return
  clearMetadataCache()
}

export async function createRowAction(input: {
  schema: string
  table: string
  values: Record<string, unknown>
}): Promise<MutationResult> {
  const session = await getSession()
  if (!session) {
    return { ok: false, error: 'Unauthorized. Please sign in again.' }
  }
  return insertTableRow(input)
}

export async function updateRowAction(input: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
  changes: Record<string, unknown>
}): Promise<MutationResult> {
  const session = await getSession()
  if (!session) {
    return { ok: false, error: 'Unauthorized. Please sign in again.' }
  }
  return updateTableRow(input)
}

export async function deleteRowAction(input: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
}): Promise<MutationResult> {
  const session = await getSession()
  if (!session) {
    return { ok: false, error: 'Unauthorized. Please sign in again.' }
  }
  return deleteTableRow(input)
}
