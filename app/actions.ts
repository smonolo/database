'use server'

import {
  addEnumValue,
  addTableColumn,
  createEnumType,
  createExtension,
  createRlsPolicy,
  createRole,
  createSchema,
  createSequence,
  createTable,
  createTrigger,
  dropCustomType,
  dropExtension,
  dropFunction,
  dropRelation,
  dropRlsPolicy,
  dropRole,
  dropSequence,
  dropTableColumn,
  dropTrigger,
  grantSchemaPrivileges,
  grantTablePrivileges,
  revokeTablePrivileges,
  saveFunctionDefinition,
  setSequenceValue,
  signalBackend,
  toggleTableRls,
  toggleTrigger,
  updateRole,
  vacuumAnalyzeTable,
  type NewColumnSpec,
  type RoleMutationInput,
} from '@/lib/ddl-mutations'
import {
  deleteTableRow,
  deleteTableRows,
  executeUserSql,
  insertTableRow,
  updateTableRow,
  type MutationResult,
} from '@/lib/mutations'
import { clearMetadataCache } from '@/lib/queries'
import { getSession } from '@/lib/session'
import type { SqlExecutionResult } from '@/lib/types'

async function withAuth<T extends MutationResult>(
  fn: () => Promise<T>
): Promise<T> {
  const session = await getSession()
  if (!session) {
    return { ok: false, error: 'Unauthorized. Please sign in again.' } as T
  }
  return fn()
}

export async function refreshMetadata(): Promise<void> {
  const session = await getSession()
  if (!session) return
  clearMetadataCache()
}

// ─── Rows & SQL ───────────────────────────────────────────────────────────────

export async function createRowAction(input: {
  schema: string
  table: string
  values: Record<string, unknown>
}): Promise<MutationResult> {
  return withAuth(() => insertTableRow(input))
}

export async function updateRowAction(input: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
  changes: Record<string, unknown>
}): Promise<MutationResult> {
  return withAuth(() => updateTableRow(input))
}

export async function deleteRowAction(input: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
}): Promise<MutationResult> {
  return withAuth(() => deleteTableRow(input))
}

export async function deleteRowsAction(input: {
  schema: string
  table: string
  primaryKeys: Record<string, unknown>[]
}): Promise<MutationResult & { deletedCount?: number }> {
  return withAuth(() => deleteTableRows(input))
}

export async function executeSqlAction(
  sql: string
): Promise<SqlExecutionResult> {
  const session = await getSession()
  if (!session) {
    return {
      ok: false,
      error: 'Unauthorized. Please sign in again.',
      durationMs: 0,
    }
  }
  return executeUserSql(sql)
}

// ─── Roles ────────────────────────────────────────────────────────────────────

export async function createRoleAction(
  input: RoleMutationInput
): Promise<MutationResult> {
  return withAuth(() => createRole(input))
}

export async function updateRoleAction(
  input: RoleMutationInput & { previousMemberOf?: string[] }
): Promise<MutationResult> {
  return withAuth(() => updateRole(input))
}

export async function dropRoleAction(name: string): Promise<MutationResult> {
  return withAuth(() => dropRole(name))
}

// ─── Permissions & RLS ────────────────────────────────────────────────────────

export async function grantTablePrivilegesAction(input: {
  grantee: string
  schema: string
  table: string
  privileges: string[]
  withGrantOption?: boolean
}): Promise<MutationResult> {
  return withAuth(() => grantTablePrivileges(input))
}

export async function revokeTablePrivilegesAction(input: {
  grantee: string
  schema: string
  table: string
}): Promise<MutationResult> {
  return withAuth(() => revokeTablePrivileges(input))
}

export async function grantSchemaPrivilegesAction(input: {
  grantee: string
  schema: string
  privileges: string[]
}): Promise<MutationResult> {
  return withAuth(() => grantSchemaPrivileges(input))
}

export async function toggleTableRlsAction(input: {
  schema: string
  table: string
  enabled: boolean
  forced?: boolean
}): Promise<MutationResult> {
  return withAuth(() => toggleTableRls(input))
}

export async function createRlsPolicyAction(input: {
  schema: string
  table: string
  name: string
  permissive: boolean
  command: string
  roles: string[]
  usingExpr?: string
  withCheckExpr?: string
}): Promise<MutationResult> {
  return withAuth(() => createRlsPolicy(input))
}

export async function dropRlsPolicyAction(input: {
  schema: string
  table: string
  name: string
}): Promise<MutationResult> {
  return withAuth(() => dropRlsPolicy(input))
}

// ─── Functions & Triggers ─────────────────────────────────────────────────────

export async function saveFunctionAction(sql: string): Promise<MutationResult> {
  return withAuth(() => saveFunctionDefinition(sql))
}

export async function dropFunctionAction(input: {
  schema: string
  name: string
  kind: 'function' | 'procedure'
  arguments: string
}): Promise<MutationResult> {
  return withAuth(() => dropFunction(input))
}

export async function createTriggerAction(input: {
  schema: string
  table: string
  name: string
  timing: string
  events: string[]
  forEach: 'ROW' | 'STATEMENT'
  functionSchema: string
  functionName: string
}): Promise<MutationResult> {
  return withAuth(() => createTrigger(input))
}

export async function toggleTriggerAction(input: {
  schema: string
  table: string
  name: string
  enabled: boolean
}): Promise<MutationResult> {
  return withAuth(() => toggleTrigger(input))
}

export async function dropTriggerAction(input: {
  schema: string
  table: string
  name: string
}): Promise<MutationResult> {
  return withAuth(() => dropTrigger(input))
}

// ─── Types & Sequences ────────────────────────────────────────────────────────

export async function createEnumTypeAction(input: {
  schema: string
  name: string
  values: string[]
}): Promise<MutationResult> {
  return withAuth(() => createEnumType(input))
}

export async function addEnumValueAction(input: {
  schema: string
  name: string
  value: string
}): Promise<MutationResult> {
  return withAuth(() => addEnumValue(input))
}

export async function dropCustomTypeAction(input: {
  schema: string
  name: string
}): Promise<MutationResult> {
  return withAuth(() => dropCustomType(input))
}

export async function createSequenceAction(input: {
  schema: string
  name: string
  dataType: string
  startWith: number
  incrementBy: number
  cycle: boolean
}): Promise<MutationResult> {
  return withAuth(() => createSequence(input))
}

export async function setSequenceValueAction(input: {
  schema: string
  name: string
  value: number
}): Promise<MutationResult> {
  return withAuth(() => setSequenceValue(input))
}

export async function dropSequenceAction(input: {
  schema: string
  name: string
}): Promise<MutationResult> {
  return withAuth(() => dropSequence(input))
}

// ─── Activity, Health & Extensions ────────────────────────────────────────────

export async function signalBackendAction(input: {
  pid: number
  terminate: boolean
}): Promise<MutationResult> {
  return withAuth(() => signalBackend(input))
}

export async function vacuumAnalyzeTableAction(input: {
  schema: string
  table: string
}): Promise<MutationResult> {
  return withAuth(() => vacuumAnalyzeTable(input))
}

export async function createExtensionAction(input: {
  name: string
  schema?: string
}): Promise<MutationResult> {
  return withAuth(() => createExtension(input))
}

export async function dropExtensionAction(
  name: string
): Promise<MutationResult> {
  return withAuth(() => dropExtension(name))
}

// ─── Schemas, Tables & Columns ────────────────────────────────────────────────

export async function createSchemaAction(
  name: string
): Promise<MutationResult> {
  return withAuth(() => createSchema(name))
}

export async function createTableAction(input: {
  schema: string
  name: string
  columns: NewColumnSpec[]
}): Promise<MutationResult> {
  return withAuth(() => createTable(input))
}

export async function dropRelationAction(input: {
  schema: string
  name: string
  type: 'table' | 'view' | 'materialized_view'
}): Promise<MutationResult> {
  return withAuth(() => dropRelation(input))
}

export async function addTableColumnAction(input: {
  schema: string
  table: string
  column: Omit<NewColumnSpec, 'isPrimaryKey'>
}): Promise<MutationResult> {
  return withAuth(() => addTableColumn(input))
}

export async function dropTableColumnAction(input: {
  schema: string
  table: string
  column: string
}): Promise<MutationResult> {
  return withAuth(() => dropTableColumn(input))
}
