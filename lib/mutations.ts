import { getPool } from './db'
import { clearMetadataCache, getRelationStructure } from './queries'
import type { ColumnInfo, SqlExecutionResult } from './types'

export type MutationResult = { ok: true } | { ok: false; error: string }

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Database operation failed'
  return raw.replace(
    /postgres(?:ql)?:\/\/[^\s'"]+/gi,
    'postgresql://[redacted]'
  )
}

function coerceValue(col: ColumnInfo, raw: unknown): unknown {
  if (raw === null) return null

  if (col.udtName === 'bool') {
    if (typeof raw === 'boolean') return raw
    if (typeof raw === 'string') {
      const lower = raw.trim().toLowerCase()
      if (lower === 'true') return true
      if (lower === 'false') return false
    }
    throw new Error(`Invalid boolean value for "${col.name}"`)
  }

  if (col.udtName === 'json' || col.udtName === 'jsonb') {
    if (typeof raw === 'string') {
      try {
        JSON.parse(raw)
      } catch {
        throw new Error(`Invalid JSON for "${col.name}"`)
      }
      return raw
    }
    return JSON.stringify(raw)
  }

  return raw
}

async function runWriteTransaction<T>(
  fn: (
    query: (
      sql: string,
      params: unknown[]
    ) => Promise<{ rowCount: number | null }>
  ) => Promise<T>
): Promise<T> {
  const pool = getPool()
  const client = await pool.connect()
  let destroyClient = false
  try {
    await client.query('BEGIN READ WRITE')
    const result = await fn((sql, params) => client.query(sql, params))
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch {
      destroyClient = true
    }
    throw err
  } finally {
    client.release(destroyClient)
  }
}

export async function insertTableRow(options: {
  schema: string
  table: string
  values: Record<string, unknown>
}): Promise<MutationResult> {
  const structure = await getRelationStructure(options.schema, options.table, {
    includeDetails: false,
  })
  if (!structure) {
    return { ok: false, error: 'Table not found.' }
  }
  if (structure.relation.type !== 'table') {
    return { ok: false, error: 'Inserting rows is only supported on tables.' }
  }

  const colMap = new Map(structure.columns.map(c => [c.name, c]))
  const colNames: string[] = []
  const params: unknown[] = []

  try {
    for (const [key, rawVal] of Object.entries(options.values)) {
      if (rawVal === undefined) continue
      const col = colMap.get(key)
      if (!col) continue
      colNames.push(quoteIdent(col.name))
      params.push(coerceValue(col, rawVal))
    }

    const qualified = `${quoteIdent(structure.relation.schema)}.${quoteIdent(structure.relation.name)}`
    const sql =
      colNames.length === 0
        ? `INSERT INTO ${qualified} DEFAULT VALUES`
        : `INSERT INTO ${qualified} (${colNames.join(', ')}) VALUES (${params.map((_, i) => `$${i + 1}`).join(', ')})`

    await runWriteTransaction(async query => {
      await query(sql, params)
    })

    return { ok: true }
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function updateTableRow(options: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
  changes: Record<string, unknown>
}): Promise<MutationResult> {
  const structure = await getRelationStructure(options.schema, options.table, {
    includeDetails: false,
  })
  if (!structure) {
    return { ok: false, error: 'Table not found.' }
  }
  if (structure.relation.type !== 'table') {
    return { ok: false, error: 'Updating rows is only supported on tables.' }
  }

  const pkColumns = structure.columns.filter(c => c.isPrimaryKey)
  if (pkColumns.length === 0) {
    return {
      ok: false,
      error: 'Cannot update rows in a table without a primary key.',
    }
  }

  const colMap = new Map(structure.columns.map(c => [c.name, c]))
  const setClauses: string[] = []
  const whereClauses: string[] = []
  const params: unknown[] = []

  try {
    for (const [key, rawVal] of Object.entries(options.changes)) {
      if (rawVal === undefined) continue
      const col = colMap.get(key)
      if (!col) continue
      params.push(coerceValue(col, rawVal))
      setClauses.push(`${quoteIdent(col.name)} = $${params.length}`)
    }

    if (setClauses.length === 0) {
      return { ok: true }
    }

    for (const pkCol of pkColumns) {
      const pkVal = options.primaryKey[pkCol.name]
      if (pkVal === undefined || pkVal === null) {
        return {
          ok: false,
          error: `Missing primary key value for "${pkCol.name}".`,
        }
      }
      params.push(pkVal)
      whereClauses.push(`${quoteIdent(pkCol.name)} = $${params.length}`)
    }

    const qualified = `${quoteIdent(structure.relation.schema)}.${quoteIdent(structure.relation.name)}`
    const sql = `UPDATE ${qualified} SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' AND ')}`

    await runWriteTransaction(async query => {
      const res = await query(sql, params)
      if (res.rowCount !== 1) {
        throw new Error(
          res.rowCount === 0
            ? 'Row no longer exists.'
            : `Expected 1 row to be updated, but ${res.rowCount} matched. Rolled back.`
        )
      }
    })

    return { ok: true }
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function deleteTableRow(options: {
  schema: string
  table: string
  primaryKey: Record<string, unknown>
}): Promise<MutationResult> {
  const structure = await getRelationStructure(options.schema, options.table, {
    includeDetails: false,
  })
  if (!structure) {
    return { ok: false, error: 'Table not found.' }
  }
  if (structure.relation.type !== 'table') {
    return { ok: false, error: 'Deleting rows is only supported on tables.' }
  }

  const pkColumns = structure.columns.filter(c => c.isPrimaryKey)
  if (pkColumns.length === 0) {
    return {
      ok: false,
      error: 'Cannot delete rows in a table without a primary key.',
    }
  }

  const whereClauses: string[] = []
  const params: unknown[] = []

  try {
    for (const pkCol of pkColumns) {
      const pkVal = options.primaryKey[pkCol.name]
      if (pkVal === undefined || pkVal === null) {
        return {
          ok: false,
          error: `Missing primary key value for "${pkCol.name}".`,
        }
      }
      params.push(pkVal)
      whereClauses.push(`${quoteIdent(pkCol.name)} = $${params.length}`)
    }

    const qualified = `${quoteIdent(structure.relation.schema)}.${quoteIdent(structure.relation.name)}`
    const sql = `DELETE FROM ${qualified} WHERE ${whereClauses.join(' AND ')}`

    await runWriteTransaction(async query => {
      const res = await query(sql, params)
      if (res.rowCount !== 1) {
        throw new Error(
          res.rowCount === 0
            ? 'Row no longer exists.'
            : `Expected 1 row to be deleted, but ${res.rowCount} matched. Rolled back.`
        )
      }
    })

    return { ok: true }
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function deleteTableRows(options: {
  schema: string
  table: string
  primaryKeys: Record<string, unknown>[]
}): Promise<MutationResult & { deletedCount?: number }> {
  if (options.primaryKeys.length === 0) {
    return { ok: true, deletedCount: 0 }
  }
  if (options.primaryKeys.length > 100) {
    return { ok: false, error: 'Cannot delete more than 100 rows at once.' }
  }

  const structure = await getRelationStructure(options.schema, options.table, {
    includeDetails: false,
  })
  if (!structure) {
    return { ok: false, error: 'Table not found.' }
  }
  if (structure.relation.type !== 'table') {
    return { ok: false, error: 'Deleting rows is only supported on tables.' }
  }

  const pkColumns = structure.columns.filter(c => c.isPrimaryKey)
  if (pkColumns.length === 0) {
    return {
      ok: false,
      error: 'Cannot delete rows in a table without a primary key.',
    }
  }

  const params: unknown[] = []
  const rowPredicates: string[] = []

  try {
    for (const pkObj of options.primaryKeys) {
      const colPreds: string[] = []
      for (const pkCol of pkColumns) {
        const pkVal = pkObj[pkCol.name]
        if (pkVal === undefined || pkVal === null) {
          return {
            ok: false,
            error: `Missing primary key value for "${pkCol.name}".`,
          }
        }
        params.push(pkVal)
        colPreds.push(`${quoteIdent(pkCol.name)} = $${params.length}`)
      }
      rowPredicates.push(`(${colPreds.join(' AND ')})`)
    }

    const qualified = `${quoteIdent(structure.relation.schema)}.${quoteIdent(structure.relation.name)}`
    const sql = `DELETE FROM ${qualified} WHERE ${rowPredicates.join(' OR ')}`

    await runWriteTransaction(async query => {
      const res = await query(sql, params)
      if (res.rowCount !== options.primaryKeys.length) {
        throw new Error(
          `Expected ${options.primaryKeys.length} rows to be deleted, but ${res.rowCount ?? 0} matched. Rolled back.`
        )
      }
    })

    return { ok: true, deletedCount: options.primaryKeys.length }
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

function serializeSqlValue(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'bigint') return value.toString()
  if (Buffer.isBuffer(value)) {
    const hex = value.toString('hex')
    return `\\x${hex.length > 128 ? `${hex.slice(0, 128)}…` : hex}`
  }
  if (Array.isArray(value)) return value.map(serializeSqlValue)
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeSqlValue(v)
    }
    return out
  }
  return value
}

const MAX_SQL_RESULT_ROWS = 500
const DDL_COMMANDS = new Set([
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
])

/**
 * Executes an arbitrary SQL query initiated directly by an authenticated user.
 * NEVER exposed to the AI assistant.
 */
export async function executeUserSql(sql: string): Promise<SqlExecutionResult> {
  const trimmed = sql.trim()
  if (!trimmed) {
    return { ok: false, error: 'Query is empty.', durationMs: 0 }
  }
  if (trimmed.length > 50_000) {
    return {
      ok: false,
      error: 'Query exceeds the 50,000 character limit.',
      durationMs: 0,
    }
  }

  const pool = getPool()
  const client = await pool.connect()
  let destroyClient = false
  const start = performance.now()

  try {
    await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE')
    const raw = await client.query(trimmed)
    const durationMs = Math.max(1, Math.round(performance.now() - start))

    const lastResult = Array.isArray(raw) ? raw[raw.length - 1] : raw
    const command = lastResult?.command || 'OK'
    if (DDL_COMMANDS.has(command.toUpperCase())) {
      clearMetadataCache()
    }

    const columns: string[] = Array.isArray(lastResult?.fields)
      ? lastResult.fields.map((f: { name: string }) => f.name)
      : []
    const allRows: Record<string, unknown>[] = Array.isArray(lastResult?.rows)
      ? lastResult.rows
      : []
    const truncated = allRows.length > MAX_SQL_RESULT_ROWS
    const rows = allRows.slice(0, MAX_SQL_RESULT_ROWS).map(row => {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(row)) {
        out[k] = serializeSqlValue(v)
      }
      return out
    })

    return {
      ok: true,
      command,
      columns,
      rows,
      rowCount:
        typeof lastResult?.rowCount === 'number' ? lastResult.rowCount : null,
      truncated,
      durationMs,
    }
  } catch (err) {
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    return {
      ok: false,
      error: sanitizeDbError(err),
      durationMs,
    }
  } finally {
    try {
      await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY')
    } catch {
      destroyClient = true
    }
    client.release(destroyClient)
  }
}
