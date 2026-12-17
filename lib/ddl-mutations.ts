import { getPool } from './db'
import { clearMetadataCache } from './queries'
import type { MutationResult } from './mutations'

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Database operation failed'
  return raw.replace(
    /postgres(?:ql)?:\/\/[^\s'"]+/gi,
    'postgresql://[redacted]'
  )
}

const SYSTEM_SCHEMAS = new Set(['pg_catalog', 'information_schema', 'pg_toast'])

function assertValidIdent(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 63 || /[\x00-\x1f]/.test(trimmed)) {
    throw new Error(`Invalid ${label}.`)
  }
  return trimmed
}

function assertNonSystemSchema(schema: string): string {
  const valid = assertValidIdent(schema, 'schema')
  if (SYSTEM_SCHEMAS.has(valid) || valid.startsWith('pg_toast_temp_')) {
    throw new Error(`Cannot modify system schema "${valid}".`)
  }
  return valid
}

function assertSafeSqlExpr(value: string, label: string, maxLen = 500): string {
  const trimmed = value.trim()
  if (
    trimmed.length > maxLen ||
    /[\x00-\x1f]/.test(trimmed) ||
    trimmed.includes(';') ||
    trimmed.includes('--') ||
    trimmed.includes('/*') ||
    trimmed.includes('*/')
  ) {
    throw new Error(`Invalid ${label}.`)
  }
  return trimmed
}

function assertSafeFnArguments(args: string): string {
  const trimmed = args.trim()
  if (!trimmed) return ''
  if (
    trimmed.length > 1000 ||
    /[\x00-\x1f;$]/.test(trimmed) ||
    trimmed.includes('--') ||
    trimmed.includes('/*') ||
    trimmed.includes('*/')
  ) {
    throw new Error('Invalid function argument signature.')
  }
  let depth = 0
  for (const ch of trimmed) {
    if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth < 0) throw new Error('Invalid function argument signature.')
    }
  }
  if (depth !== 0) {
    throw new Error('Invalid function argument signature.')
  }
  return trimmed
}

async function runAdminQuery(
  fn: (
    query: (sql: string, params?: unknown[]) => Promise<unknown>
  ) => Promise<void>,
  options?: { transactional?: boolean; clearCache?: boolean }
): Promise<MutationResult> {
  const transactional = options?.transactional ?? true
  const shouldClear = options?.clearCache ?? true
  const pool = getPool()
  const client = await pool.connect()
  let destroyClient = false

  try {
    if (transactional) {
      await client.query('BEGIN READ WRITE')
      await fn((sql, params) => client.query(sql, params))
      await client.query('COMMIT')
    } else {
      await client.query(
        'SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE'
      )
      await fn((sql, params) => client.query(sql, params))
    }
    if (shouldClear) clearMetadataCache()
    return { ok: true }
  } catch (err) {
    if (transactional) {
      try {
        await client.query('ROLLBACK')
      } catch {
        destroyClient = true
      }
    }
    return { ok: false, error: sanitizeDbError(err) }
  } finally {
    if (!transactional) {
      try {
        await client.query(
          'SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY'
        )
      } catch {
        destroyClient = true
      }
    }
    client.release(destroyClient)
  }
}

// ─── Roles ────────────────────────────────────────────────────────────────────

export type RoleMutationInput = {
  name: string
  password?: string
  canLogin: boolean
  isSuperuser: boolean
  createDb: boolean
  createRole: boolean
  replication: boolean
  bypassRls: boolean
  connLimit?: number
  validUntil?: string | null
  memberOf?: string[]
}

function buildRoleOptions(input: RoleMutationInput): string[] {
  const opts: string[] = [
    input.canLogin ? 'LOGIN' : 'NOLOGIN',
    input.isSuperuser ? 'SUPERUSER' : 'NOSUPERUSER',
    input.createDb ? 'CREATEDB' : 'NOCREATEDB',
    input.createRole ? 'CREATEROLE' : 'NOCREATEROLE',
    input.replication ? 'REPLICATION' : 'NOREPLICATION',
    input.bypassRls ? 'BYPASSRLS' : 'NOBYPASSRLS',
  ]
  if (typeof input.connLimit === 'number' && Number.isFinite(input.connLimit)) {
    opts.push(`CONNECTION LIMIT ${Math.floor(input.connLimit)}`)
  }
  if (input.password && input.password.length > 0) {
    opts.push(`PASSWORD ${quoteLiteral(input.password)}`)
  }
  if (input.validUntil === null || input.validUntil === '') {
    opts.push("VALID UNTIL 'infinity'")
  } else if (input.validUntil) {
    opts.push(`VALID UNTIL ${quoteLiteral(input.validUntil)}`)
  }
  return opts
}

export async function createRole(
  input: RoleMutationInput
): Promise<MutationResult> {
  try {
    const name = assertValidIdent(input.name, 'role name')
    const opts = buildRoleOptions(input)
    const members = (input.memberOf ?? [])
      .map(m => m.trim())
      .filter(Boolean)
      .map(m => quoteIdent(assertValidIdent(m, 'group role')))
    if (members.length > 0) {
      opts.push(`IN ROLE ${members.join(', ')}`)
    }
    const sql = `CREATE ROLE ${quoteIdent(name)} WITH ${opts.join(' ')}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function updateRole(
  input: RoleMutationInput & { previousMemberOf?: string[] }
): Promise<MutationResult> {
  try {
    const name = assertValidIdent(input.name, 'role name')
    const opts = buildRoleOptions(input)
    const alterSql = `ALTER ROLE ${quoteIdent(name)} WITH ${opts.join(' ')}`

    const prevSet = new Set(input.previousMemberOf ?? [])
    const nextSet = new Set(
      (input.memberOf ?? []).map(m => m.trim()).filter(Boolean)
    )
    const toGrant = [...nextSet].filter(m => !prevSet.has(m))
    const toRevoke = [...prevSet].filter(m => !nextSet.has(m))

    return await runAdminQuery(async query => {
      await query(alterSql)
      for (const g of toGrant) {
        const gIdent = quoteIdent(assertValidIdent(g, 'group role'))
        await query(`GRANT ${gIdent} TO ${quoteIdent(name)}`)
      }
      for (const g of toRevoke) {
        const gIdent = quoteIdent(assertValidIdent(g, 'group role'))
        await query(`REVOKE ${gIdent} FROM ${quoteIdent(name)}`)
      }
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropRole(name: string): Promise<MutationResult> {
  try {
    const safeName = assertValidIdent(name, 'role name')
    if (safeName.startsWith('pg_')) {
      return { ok: false, error: 'Cannot drop built-in PostgreSQL roles.' }
    }
    return await runAdminQuery(async query => {
      await query(`DROP ROLE ${quoteIdent(safeName)}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

// ─── Permissions & RLS ────────────────────────────────────────────────────────

const VALID_TABLE_PRIVS = new Set([
  'ALL',
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'TRUNCATE',
  'REFERENCES',
  'TRIGGER',
])

const VALID_SCHEMA_PRIVS = new Set(['ALL', 'USAGE', 'CREATE'])
const VALID_POLICY_CMDS = new Set([
  'ALL',
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
])

export async function grantTablePrivileges(input: {
  grantee: string
  schema: string
  table: string
  privileges: string[]
  withGrantOption?: boolean
}): Promise<MutationResult> {
  try {
    const grantee =
      input.grantee.trim().toUpperCase() === 'PUBLIC'
        ? 'PUBLIC'
        : quoteIdent(assertValidIdent(input.grantee, 'role'))
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const privs = input.privileges
      .map(p => p.trim().toUpperCase())
      .filter(p => VALID_TABLE_PRIVS.has(p))
    if (privs.length === 0) {
      return { ok: false, error: 'Select at least one valid privilege.' }
    }
    const grantOpt = input.withGrantOption ? ' WITH GRANT OPTION' : ''
    const sql = `GRANT ${privs.join(', ')} ON ${schema}.${table} TO ${grantee}${grantOpt}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function revokeTablePrivileges(input: {
  grantee: string
  schema: string
  table: string
}): Promise<MutationResult> {
  try {
    const grantee =
      input.grantee.trim().toUpperCase() === 'PUBLIC'
        ? 'PUBLIC'
        : quoteIdent(assertValidIdent(input.grantee, 'role'))
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const sql = `REVOKE ALL PRIVILEGES ON ${schema}.${table} FROM ${grantee}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function grantSchemaPrivileges(input: {
  grantee: string
  schema: string
  privileges: string[]
}): Promise<MutationResult> {
  try {
    const grantee =
      input.grantee.trim().toUpperCase() === 'PUBLIC'
        ? 'PUBLIC'
        : quoteIdent(assertValidIdent(input.grantee, 'role'))
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const privs = input.privileges
      .map(p => p.trim().toUpperCase())
      .filter(p => VALID_SCHEMA_PRIVS.has(p))
    if (privs.length === 0) {
      return { ok: false, error: 'Select at least one valid schema privilege.' }
    }
    const sql = `GRANT ${privs.join(', ')} ON SCHEMA ${schema} TO ${grantee}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function toggleTableRls(input: {
  schema: string
  table: string
  enabled: boolean
  forced?: boolean
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const enableSql = `ALTER TABLE ${schema}.${table} ${input.enabled ? 'ENABLE' : 'DISABLE'} ROW LEVEL SECURITY`
    return await runAdminQuery(async query => {
      await query(enableSql)
      if (typeof input.forced === 'boolean') {
        await query(
          `ALTER TABLE ${schema}.${table} ${input.forced ? 'FORCE' : 'NO FORCE'} ROW LEVEL SECURITY`
        )
      }
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function createRlsPolicy(input: {
  schema: string
  table: string
  name: string
  permissive: boolean
  command: string
  roles: string[]
  usingExpr?: string
  withCheckExpr?: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertNonSystemSchema(input.schema))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const name = quoteIdent(assertValidIdent(input.name, 'policy name'))
    const cmd = input.command.trim().toUpperCase()
    if (!VALID_POLICY_CMDS.has(cmd)) {
      return { ok: false, error: 'Invalid policy command.' }
    }
    const mode = input.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'
    const roleList = input.roles
      .map(r => r.trim())
      .filter(Boolean)
      .map(r =>
        r.toUpperCase() === 'PUBLIC'
          ? 'PUBLIC'
          : quoteIdent(assertValidIdent(r, 'role'))
      )
    const toClause = roleList.length > 0 ? ` TO ${roleList.join(', ')}` : ''
    const usingClause = input.usingExpr?.trim()
      ? ` USING (${assertSafeSqlExpr(input.usingExpr, 'USING expression')})`
      : ''
    const checkClause = input.withCheckExpr?.trim()
      ? ` WITH CHECK (${assertSafeSqlExpr(input.withCheckExpr, 'WITH CHECK expression')})`
      : ''

    const sql = `CREATE POLICY ${name} ON ${schema}.${table} AS ${mode} FOR ${cmd}${toClause}${usingClause}${checkClause}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropRlsPolicy(input: {
  schema: string
  table: string
  name: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const name = quoteIdent(assertValidIdent(input.name, 'policy name'))
    return await runAdminQuery(async query => {
      await query(`DROP POLICY ${name} ON ${schema}.${table}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

// ─── Functions & Triggers ─────────────────────────────────────────────────────

export async function saveFunctionDefinition(
  sql: string
): Promise<MutationResult> {
  const trimmed = sql.trim()
  if (!trimmed) {
    return { ok: false, error: 'Function SQL definition is empty.' }
  }
  if (trimmed.length > 50_000) {
    return {
      ok: false,
      error: 'Function definition exceeds the 50,000 character limit.',
    }
  }
  if (
    !/^CREATE\s+(?:OR\s+REPLACE\s+)?(?:FUNCTION|PROCEDURE)\b/i.test(trimmed)
  ) {
    return {
      ok: false,
      error:
        'Definition must start with CREATE [OR REPLACE] FUNCTION or PROCEDURE.',
    }
  }
  return runAdminQuery(async query => {
    await query(trimmed)
  })
}

export async function dropFunction(input: {
  schema: string
  name: string
  kind: 'function' | 'procedure'
  arguments: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertNonSystemSchema(input.schema))
    const name = quoteIdent(assertValidIdent(input.name, 'function name'))
    const safeArgs = assertSafeFnArguments(input.arguments)
    const keyword = input.kind === 'procedure' ? 'PROCEDURE' : 'FUNCTION'
    const sql = `DROP ${keyword} ${schema}.${name}(${safeArgs})`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

const VALID_TIMINGS = new Set(['BEFORE', 'AFTER', 'INSTEAD OF'])
const VALID_EVENTS = new Set(['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'])

export async function createTrigger(input: {
  schema: string
  table: string
  name: string
  timing: string
  events: string[]
  forEach: 'ROW' | 'STATEMENT'
  functionSchema: string
  functionName: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const name = quoteIdent(assertValidIdent(input.name, 'trigger name'))
    const timing = input.timing.trim().toUpperCase()
    if (!VALID_TIMINGS.has(timing)) {
      return { ok: false, error: 'Invalid trigger timing.' }
    }
    const events = input.events
      .map(e => e.trim().toUpperCase())
      .filter(e => VALID_EVENTS.has(e))
    if (events.length === 0) {
      return { ok: false, error: 'Select at least one trigger event.' }
    }
    const forEach = input.forEach === 'STATEMENT' ? 'STATEMENT' : 'ROW'
    const fnSchema = quoteIdent(
      assertValidIdent(input.functionSchema, 'function schema')
    )
    const fnName = quoteIdent(
      assertValidIdent(input.functionName, 'function name')
    )
    const sql = `CREATE TRIGGER ${name} ${timing} ${events.join(' OR ')} ON ${schema}.${table} FOR EACH ${forEach} EXECUTE FUNCTION ${fnSchema}.${fnName}()`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function toggleTrigger(input: {
  schema: string
  table: string
  name: string
  enabled: boolean
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const name = quoteIdent(assertValidIdent(input.name, 'trigger name'))
    const action = input.enabled ? 'ENABLE' : 'DISABLE'
    return await runAdminQuery(async query => {
      await query(`ALTER TABLE ${schema}.${table} ${action} TRIGGER ${name}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropTrigger(input: {
  schema: string
  table: string
  name: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const name = quoteIdent(assertValidIdent(input.name, 'trigger name'))
    return await runAdminQuery(async query => {
      await query(`DROP TRIGGER ${name} ON ${schema}.${table}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

// ─── Types & Sequences ────────────────────────────────────────────────────────

export async function createEnumType(input: {
  schema: string
  name: string
  values: string[]
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const name = quoteIdent(assertValidIdent(input.name, 'type name'))
    const vals = input.values.map(v => v.trim()).filter(Boolean)
    if (vals.length === 0) {
      return { ok: false, error: 'Provide at least one enum value.' }
    }
    const literals = vals.map(quoteLiteral).join(', ')
    return await runAdminQuery(async query => {
      await query(`CREATE TYPE ${schema}.${name} AS ENUM (${literals})`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function addEnumValue(input: {
  schema: string
  name: string
  value: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const name = quoteIdent(assertValidIdent(input.name, 'type name'))
    const val = input.value.trim()
    if (!val) return { ok: false, error: 'Enum value cannot be empty.' }
    return await runAdminQuery(
      async query => {
        await query(
          `ALTER TYPE ${schema}.${name} ADD VALUE ${quoteLiteral(val)}`
        )
      },
      { transactional: false }
    )
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropCustomType(input: {
  schema: string
  name: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const name = quoteIdent(assertValidIdent(input.name, 'type name'))
    return await runAdminQuery(async query => {
      await query(`DROP TYPE ${schema}.${name}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

const VALID_SEQ_TYPES = new Set(['smallint', 'integer', 'bigint'])

export async function createSequence(input: {
  schema: string
  name: string
  dataType: string
  startWith: number
  incrementBy: number
  cycle: boolean
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const name = quoteIdent(assertValidIdent(input.name, 'sequence name'))
    const dataType = input.dataType.trim().toLowerCase()
    if (!VALID_SEQ_TYPES.has(dataType)) {
      return { ok: false, error: 'Invalid sequence data type.' }
    }
    const start = Math.floor(input.startWith)
    const inc = Math.floor(input.incrementBy)
    if (!Number.isFinite(start) || !Number.isFinite(inc) || inc === 0) {
      return { ok: false, error: 'Invalid start or increment value.' }
    }
    const cycleSql = input.cycle ? 'CYCLE' : 'NO CYCLE'
    const sql = `CREATE SEQUENCE ${schema}.${name} AS ${dataType} INCREMENT BY ${inc} START WITH ${start} ${cycleSql}`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function setSequenceValue(input: {
  schema: string
  name: string
  value: number
}): Promise<MutationResult> {
  try {
    const schema = assertValidIdent(input.schema, 'schema')
    const name = assertValidIdent(input.name, 'sequence name')
    const val = Math.floor(input.value)
    if (!Number.isFinite(val)) {
      return { ok: false, error: 'Invalid sequence value.' }
    }
    const qualified = `${quoteIdent(schema)}.${quoteIdent(name)}`
    return await runAdminQuery(async query => {
      await query('SELECT setval($1, $2, true)', [qualified, val])
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropSequence(input: {
  schema: string
  name: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const name = quoteIdent(assertValidIdent(input.name, 'sequence name'))
    return await runAdminQuery(async query => {
      await query(`DROP SEQUENCE ${schema}.${name}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

// ─── Activity, Health & Extensions ────────────────────────────────────────────

export async function signalBackend(input: {
  pid: number
  terminate: boolean
}): Promise<MutationResult> {
  const pid = Math.floor(input.pid)
  if (!Number.isFinite(pid) || pid <= 0) {
    return { ok: false, error: 'Invalid process ID.' }
  }
  const fn = input.terminate ? 'pg_terminate_backend' : 'pg_cancel_backend'
  return runAdminQuery(
    async query => {
      await query(`SELECT ${fn}($1)`, [pid])
    },
    { clearCache: false }
  )
}

export async function vacuumAnalyzeTable(input: {
  schema: string
  table: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    return await runAdminQuery(
      async query => {
        await query(`VACUUM ANALYZE ${schema}.${table}`)
      },
      { transactional: false }
    )
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function createExtension(input: {
  name: string
  schema?: string
}): Promise<MutationResult> {
  try {
    const name = quoteIdent(assertValidIdent(input.name, 'extension name'))
    const schemaClause = input.schema?.trim()
      ? ` SCHEMA ${quoteIdent(assertValidIdent(input.schema, 'schema'))}`
      : ''
    return await runAdminQuery(async query => {
      await query(`CREATE EXTENSION IF NOT EXISTS ${name}${schemaClause}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropExtension(name: string): Promise<MutationResult> {
  try {
    const safe = quoteIdent(assertValidIdent(name, 'extension name'))
    return await runAdminQuery(async query => {
      await query(`DROP EXTENSION ${safe}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

// ─── Schemas, Tables & Columns ────────────────────────────────────────────────

export async function createSchema(name: string): Promise<MutationResult> {
  try {
    const safe = quoteIdent(assertValidIdent(name, 'schema name'))
    return await runAdminQuery(async query => {
      await query(`CREATE SCHEMA ${safe}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export type NewColumnSpec = {
  name: string
  dataType: string
  isPrimaryKey: boolean
  isNullable: boolean
  defaultValue?: string
}

const SAFE_TYPE_RE = /^[a-zA-Z0-9_ ,()[\]]{1,80}$/

export async function createTable(input: {
  schema: string
  name: string
  columns: NewColumnSpec[]
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertNonSystemSchema(input.schema))
    const name = quoteIdent(assertValidIdent(input.name, 'table name'))
    if (input.columns.length === 0) {
      return { ok: false, error: 'Add at least one column.' }
    }

    const colDefs: string[] = []
    const pkCols: string[] = []
    for (const col of input.columns) {
      const colName = quoteIdent(assertValidIdent(col.name, 'column name'))
      const dataType = col.dataType.trim()
      if (!SAFE_TYPE_RE.test(dataType)) {
        return {
          ok: false,
          error: `Invalid data type "${dataType}" for column "${col.name}".`,
        }
      }
      const parts = [colName, dataType]
      if (!col.isNullable || col.isPrimaryKey) parts.push('NOT NULL')
      if (col.defaultValue?.trim()) {
        parts.push(
          `DEFAULT ${assertSafeSqlExpr(col.defaultValue, 'default expression', 200)}`
        )
      }
      colDefs.push(parts.join(' '))
      if (col.isPrimaryKey) pkCols.push(colName)
    }

    if (pkCols.length > 0) {
      colDefs.push(`PRIMARY KEY (${pkCols.join(', ')})`)
    }

    const sql = `CREATE TABLE ${schema}.${name} (${colDefs.join(', ')})`
    return await runAdminQuery(async query => {
      await query(sql)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropRelation(input: {
  schema: string
  name: string
  type: 'table' | 'view' | 'materialized_view'
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertNonSystemSchema(input.schema))
    const name = quoteIdent(assertValidIdent(input.name, 'relation name'))
    const keyword =
      input.type === 'view'
        ? 'VIEW'
        : input.type === 'materialized_view'
          ? 'MATERIALIZED VIEW'
          : 'TABLE'
    return await runAdminQuery(async query => {
      await query(`DROP ${keyword} ${schema}.${name}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function addTableColumn(input: {
  schema: string
  table: string
  column: Omit<NewColumnSpec, 'isPrimaryKey'>
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertNonSystemSchema(input.schema))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const colName = quoteIdent(
      assertValidIdent(input.column.name, 'column name')
    )
    const dataType = input.column.dataType.trim()
    if (!SAFE_TYPE_RE.test(dataType)) {
      return { ok: false, error: `Invalid data type "${dataType}".` }
    }
    const parts = [`ADD COLUMN ${colName} ${dataType}`]
    if (!input.column.isNullable) parts.push('NOT NULL')
    if (input.column.defaultValue?.trim()) {
      parts.push(
        `DEFAULT ${assertSafeSqlExpr(input.column.defaultValue, 'default expression', 200)}`
      )
    }
    return await runAdminQuery(async query => {
      await query(`ALTER TABLE ${schema}.${table} ${parts.join(' ')}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}

export async function dropTableColumn(input: {
  schema: string
  table: string
  column: string
}): Promise<MutationResult> {
  try {
    const schema = quoteIdent(assertValidIdent(input.schema, 'schema'))
    const table = quoteIdent(assertValidIdent(input.table, 'table'))
    const colName = quoteIdent(assertValidIdent(input.column, 'column name'))
    return await runAdminQuery(async query => {
      await query(`ALTER TABLE ${schema}.${table} DROP COLUMN ${colName}`)
    })
  } catch (err) {
    return { ok: false, error: sanitizeDbError(err) }
  }
}
