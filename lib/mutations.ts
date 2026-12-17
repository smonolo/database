import { getPool } from './db'
import { getRelationStructure } from './queries'
import type { ColumnInfo } from './types'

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
