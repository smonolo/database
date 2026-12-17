import { getDatabaseUrl, getPool, parseConnectionMeta } from './db'
import { clearSectionCache } from './sections'
import type {
  ColumnInfo,
  ConstraintInfo,
  DatabaseOverview,
  DataFilter,
  IndexInfo,
  RelationStructure,
  RelationSummary,
  RelationType,
  RlsPolicyInfo,
  SchemaSummary,
  TableDataResult,
} from './types'

const SYSTEM_SCHEMAS = new Set(['pg_catalog', 'information_schema', 'pg_toast'])
const METADATA_CACHE_TTL_MS = 60_000
const ESTIMATED_COUNT_THRESHOLD = 5_000

const INDEXABLE_SCALAR_UDTS = new Set([
  'text',
  'varchar',
  'bpchar',
  'name',
  'int2',
  'int4',
  'int8',
  'float4',
  'float8',
  'numeric',
  'bool',
  'uuid',
  'date',
  'timestamp',
  'timestamptz',
  'time',
  'timetz',
])

type CacheEntry<T> = {
  value: T
  expiresAt: number
}

type GlobalMetadataCache = typeof globalThis & {
  __dbOverviewCache?: Map<string, CacheEntry<DatabaseOverview>>
  __dbStructureCache?: Map<string, CacheEntry<RelationStructure>>
}

const globalCache = globalThis as GlobalMetadataCache

function getOverviewCache() {
  if (!globalCache.__dbOverviewCache) {
    globalCache.__dbOverviewCache = new Map()
  }
  return globalCache.__dbOverviewCache
}

function getStructureCache() {
  if (!globalCache.__dbStructureCache) {
    globalCache.__dbStructureCache = new Map()
  }
  return globalCache.__dbStructureCache
}

export function clearMetadataCache(): void {
  globalCache.__dbOverviewCache?.clear()
  globalCache.__dbStructureCache?.clear()
  clearSectionCache()
}

function isSystemSchema(name: string): boolean {
  return (
    SYSTEM_SCHEMAS.has(name) ||
    name.startsWith('pg_temp_') ||
    name.startsWith('pg_toast_temp_')
  )
}

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['kB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  const formatted = value >= 100 ? Math.round(value) : Number(value.toFixed(1))
  return `${formatted} ${units[idx]}`
}

function mapRelkind(relkind: string): RelationType {
  if (relkind === 'v') return 'view'
  if (relkind === 'm') return 'materialized_view'
  return 'table'
}

function mapConstraintType(contype: string): ConstraintInfo['type'] {
  switch (contype) {
    case 'p':
      return 'PRIMARY KEY'
    case 'u':
      return 'UNIQUE'
    case 'f':
      return 'FOREIGN KEY'
    case 'c':
      return 'CHECK'
    default:
      return 'OTHER'
  }
}

function serializeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'bigint') return value.toString()
  if (Buffer.isBuffer(value)) {
    const hex = value.toString('hex')
    return `\\x${hex.length > 128 ? `${hex.slice(0, 128)}…` : hex}`
  }
  if (Array.isArray(value)) {
    return value.map(serializeValue)
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeValue(v)
    }
    return out
  }
  return value
}

export async function getDatabaseOverview(
  includeSystemSchemas = false
): Promise<DatabaseOverview> {
  const url = getDatabaseUrl()
  if (!url) {
    throw new Error('DATABASE_URL is not configured')
  }

  const cacheKey = `${url}::${includeSystemSchemas ? 'sys' : 'user'}`
  const cached = getOverviewCache().get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }

  const pool = getPool()
  const meta = parseConnectionMeta(url)

  const schemaFilterSql = includeSystemSchemas
    ? ''
    : `WHERE nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
       AND nspname NOT LIKE 'pg_temp_%'
       AND nspname NOT LIKE 'pg_toast_temp_%'`

  const relationSchemaFilterSql = includeSystemSchemas
    ? ''
    : `AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
       AND n.nspname NOT LIKE 'pg_temp_%'
       AND n.nspname NOT LIKE 'pg_toast_temp_%'`

  const [infoRes, schemasRes, relationsRes] = await Promise.all([
    pool.query<{ server_version: string; db_name: string; total_size: string }>(
      `
      SELECT
        current_setting('server_version') AS server_version,
        current_database() AS db_name,
        pg_size_pretty(pg_database_size(current_database())) AS total_size
      `
    ),
    pool.query<{ name: string }>(`
      SELECT nspname AS name
      FROM pg_namespace
      ${schemaFilterSql}
      ORDER BY
        CASE WHEN nspname = 'public' THEN 0 ELSE 1 END,
        nspname ASC
    `),
    pool.query<{
      schema: string
      name: string
      relkind: string
      estimated_rows: string
      total_bytes: string | null
      column_count: string
    }>(`
      SELECT
        n.nspname AS schema,
        c.relname AS name,
        c.relkind::text AS relkind,
        GREATEST(c.reltuples::bigint, 0)::text AS estimated_rows,
        CASE
          WHEN c.relkind IN ('r', 'p', 'm') THEN pg_total_relation_size(c.oid)::text
          ELSE NULL
        END AS total_bytes,
        (
          SELECT count(*)::text
          FROM pg_attribute a
          WHERE a.attrelid = c.oid
            AND a.attnum > 0
            AND NOT a.attisdropped
        ) AS column_count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
        ${relationSchemaFilterSql}
      ORDER BY n.nspname ASC, c.relname ASC
    `),
  ])

  const infoRow = infoRes.rows[0]
  const allRelations: RelationSummary[] = relationsRes.rows.map(r => {
    const bytes = r.total_bytes !== null ? Number(r.total_bytes) || 0 : 0
    return {
      schema: r.schema,
      name: r.name,
      type: mapRelkind(r.relkind),
      estimatedRows: Number(r.estimated_rows) || 0,
      totalSize: r.total_bytes !== null ? formatBytes(bytes) : '—',
      totalBytes: bytes,
      columnCount: Number(r.column_count) || 0,
    }
  })

  const countsBySchema = new Map<string, { tables: number; views: number }>()
  for (const rel of allRelations) {
    const entry = countsBySchema.get(rel.schema) ?? { tables: 0, views: 0 }
    if (rel.type === 'table') entry.tables += 1
    else entry.views += 1
    countsBySchema.set(rel.schema, entry)
  }

  const schemas: SchemaSummary[] = schemasRes.rows.map(s => {
    const counts = countsBySchema.get(s.name) ?? { tables: 0, views: 0 }
    return {
      name: s.name,
      isSystem: isSystemSchema(s.name),
      tableCount: counts.tables,
      viewCount: counts.views,
    }
  })

  const overview: DatabaseOverview = {
    meta: {
      ...meta,
      database: infoRow?.db_name || meta.database,
    },
    serverVersion: infoRow?.server_version || 'PostgreSQL',
    totalSize: infoRow?.total_size || '—',
    schemas,
    relations: allRelations,
  }

  getOverviewCache().set(cacheKey, {
    value: overview,
    expiresAt: Date.now() + METADATA_CACHE_TTL_MS,
  })

  return overview
}

export async function getRelationStructure(
  schema: string,
  table: string,
  options?: { includeDetails?: boolean }
): Promise<RelationStructure | null> {
  if (isSystemSchema(schema)) return null

  const includeDetails = options?.includeDetails ?? true
  const url = getDatabaseUrl() || ''
  const fullCacheKey = `${url}::${schema}.${table}::full`
  const lightCacheKey = `${url}::${schema}.${table}::light`

  const cache = getStructureCache()
  const now = Date.now()

  // A cached full structure satisfies both full and light requests.
  const cachedFull = cache.get(fullCacheKey)
  if (cachedFull && cachedFull.expiresAt > now) {
    return cachedFull.value
  }
  if (!includeDetails) {
    const cachedLight = cache.get(lightCacheKey)
    if (cachedLight && cachedLight.expiresAt > now) {
      return cachedLight.value
    }
  }

  const pool = getPool()

  const relRes = await pool.query<{
    oid: number
    schema: string
    name: string
    relkind: string
    estimated_rows: string
    total_bytes: string | null
    rls_enabled: boolean
    rls_forced: boolean
    view_def: string | null
  }>(
    `
    SELECT
      c.oid,
      n.nspname AS schema,
      c.relname AS name,
      c.relkind::text AS relkind,
      GREATEST(c.reltuples::bigint, 0)::text AS estimated_rows,
      CASE
        WHEN c.relkind IN ('r', 'p', 'm') THEN pg_total_relation_size(c.oid)::text
        ELSE NULL
      END AS total_bytes,
      c.relrowsecurity AS rls_enabled,
      c.relforcerowsecurity AS rls_forced,
      CASE
        WHEN c.relkind IN ('v', 'm') THEN pg_get_viewdef(c.oid, true)
        ELSE NULL
      END AS view_def
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = $1
      AND c.relname = $2
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    LIMIT 1
    `,
    [schema, table]
  )

  const relRow = relRes.rows[0]
  if (!relRow) return null

  const oid = relRow.oid

  const columnsPromise = pool.query<{
    name: string
    ordinal_position: number
    data_type: string
    udt_name: string
    is_nullable: boolean
    default_value: string | null
    comment: string | null
  }>(
    `
    SELECT
      a.attname AS name,
      a.attnum AS ordinal_position,
      format_type(a.atttypid, a.atttypmod) AS data_type,
      t.typname AS udt_name,
      NOT a.attnotnull AS is_nullable,
      pg_get_expr(ad.adbin, ad.adrelid) AS default_value,
      col_description($1, a.attnum) AS comment
    FROM pg_attribute a
    JOIN pg_type t ON t.oid = a.atttypid
    LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
    WHERE a.attrelid = $1
      AND a.attnum > 0
      AND NOT a.attisdropped
    ORDER BY a.attnum ASC
    `,
    [oid]
  )

  const pkPromise = pool.query<{ attname: string }>(
    `
    SELECT a.attname
    FROM pg_index i
    JOIN pg_attribute a
      ON a.attrelid = i.indrelid
      AND a.attnum = ANY(i.indkey)
    WHERE i.indrelid = $1
      AND i.indisprimary
    `,
    [oid]
  )

  const fkPromise = pool.query<{
    column_name: string
    constraint_name: string
    ref_schema: string
    ref_table: string
    ref_column: string
  }>(
    `
    SELECT
      a.attname AS column_name,
      con.conname AS constraint_name,
      rn.nspname AS ref_schema,
      rc.relname AS ref_table,
      ra.attname AS ref_column
    FROM pg_constraint con
    JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS k(attnum, ref_attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
    JOIN pg_class rc ON rc.oid = con.confrelid
    JOIN pg_namespace rn ON rn.oid = rc.relnamespace
    JOIN pg_attribute ra ON ra.attrelid = con.confrelid AND ra.attnum = k.ref_attnum
    WHERE con.conrelid = $1
      AND con.contype = 'f'
    `,
    [oid]
  )

  const indexesPromise = includeDetails
    ? pool.query<{
        name: string
        is_unique: boolean
        is_primary: boolean
        definition: string
        size: string
      }>(
        `
        SELECT
          ic.relname AS name,
          i.indisunique AS is_unique,
          i.indisprimary AS is_primary,
          pg_get_indexdef(i.indexrelid) AS definition,
          pg_size_pretty(pg_relation_size(i.indexrelid)) AS size
        FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        WHERE i.indrelid = $1
        ORDER BY i.indisprimary DESC, i.indisunique DESC, ic.relname ASC
        `,
        [oid]
      )
    : Promise.resolve({ rows: [] })

  const constraintsPromise = includeDetails
    ? pool.query<{
        name: string
        contype: string
        columns: string[]
        definition: string
        ref_schema: string | null
        ref_table: string | null
        ref_column: string | null
      }>(
        `
        SELECT
          con.conname AS name,
          con.contype::text AS contype,
          COALESCE(
            ARRAY(
              SELECT a.attname::text
              FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
              ORDER BY k.ord
            ),
            ARRAY[]::text[]
          ) AS columns,
          pg_get_constraintdef(con.oid) AS definition,
          rn.nspname AS ref_schema,
          rc.relname AS ref_table,
          (
            SELECT ra.attname
            FROM unnest(con.confkey) WITH ORDINALITY AS fk(attnum, ord)
            JOIN pg_attribute ra ON ra.attrelid = con.confrelid AND ra.attnum = fk.attnum
            ORDER BY fk.ord
            LIMIT 1
          ) AS ref_column
        FROM pg_constraint con
        LEFT JOIN pg_class rc ON rc.oid = con.confrelid
        LEFT JOIN pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE con.conrelid = $1
        ORDER BY
          CASE con.contype
            WHEN 'p' THEN 0
            WHEN 'f' THEN 1
            WHEN 'u' THEN 2
            ELSE 3
          END,
          con.conname ASC
        `,
        [oid]
      )
    : Promise.resolve({ rows: [] })

  const policiesPromise =
    includeDetails && (relRow.relkind === 'r' || relRow.relkind === 'p')
      ? pool.query<{
          name: string
          permissive: string
          roles: string[] | null
          cmd: string
          qual: string | null
          with_check: string | null
        }>(
          `
          SELECT
            policyname::text AS name,
            permissive::text AS permissive,
            roles::text[] AS roles,
            cmd::text AS cmd,
            qual::text AS qual,
            with_check::text AS with_check
          FROM pg_policies
          WHERE schemaname = $1
            AND tablename = $2
          ORDER BY policyname ASC
          `,
          [schema, table]
        )
      : Promise.resolve({ rows: [] })

  const [columnsRes, pkRes, fkRes, indexesRes, constraintsRes, policiesRes] =
    await Promise.all([
      columnsPromise,
      pkPromise,
      fkPromise,
      indexesPromise,
      constraintsPromise,
      policiesPromise,
    ])

  const pkSet = new Set(pkRes.rows.map(r => r.attname))
  const fkMap = new Map(
    fkRes.rows.map(r => [
      r.column_name,
      {
        schema: r.ref_schema,
        table: r.ref_table,
        column: r.ref_column,
        constraintName: r.constraint_name,
      },
    ])
  )

  const columns: ColumnInfo[] = columnsRes.rows.map(col => ({
    name: col.name,
    ordinalPosition: col.ordinal_position,
    dataType: col.data_type,
    udtName: col.udt_name,
    isNullable: col.is_nullable,
    defaultValue: col.default_value,
    isPrimaryKey: pkSet.has(col.name),
    foreignKey: fkMap.get(col.name) ?? null,
    comment: col.comment,
  }))

  const indexes: IndexInfo[] = indexesRes.rows.map(idx => ({
    name: idx.name,
    isUnique: idx.is_unique,
    isPrimary: idx.is_primary,
    definition: idx.definition,
    size: idx.size,
  }))

  const constraints: ConstraintInfo[] = constraintsRes.rows.map(con => ({
    name: con.name,
    type: mapConstraintType(con.contype),
    columns: con.columns || [],
    definition: con.definition,
    referencedSchema: con.ref_schema,
    referencedTable: con.ref_table,
    referencedColumn: con.ref_column,
  }))

  const totalBytes =
    relRow.total_bytes !== null ? Number(relRow.total_bytes) || 0 : 0

  const policies: RlsPolicyInfo[] = policiesRes.rows.map(p => ({
    schema: relRow.schema,
    table: relRow.name,
    name: p.name,
    permissive: p.permissive === 'PERMISSIVE',
    roles: Array.isArray(p.roles) ? p.roles : [],
    command: p.cmd,
    usingExpr: p.qual,
    withCheckExpr: p.with_check,
  }))

  const structure: RelationStructure = {
    relation: {
      schema: relRow.schema,
      name: relRow.name,
      type: mapRelkind(relRow.relkind),
      estimatedRows: Number(relRow.estimated_rows) || 0,
      totalSize: relRow.total_bytes !== null ? formatBytes(totalBytes) : '—',
      totalBytes,
      columnCount: columns.length,
    },
    columns,
    indexes,
    constraints,
    viewDefinition: relRow.view_def,
    rlsEnabled: relRow.rls_enabled,
    rlsForced: relRow.rls_forced,
    policies,
  }

  cache.set(includeDetails ? fullCacheKey : lightCacheKey, {
    value: structure,
    expiresAt: Date.now() + METADATA_CACHE_TTL_MS,
  })

  return structure
}

export async function getRelationData(options: {
  structure: RelationStructure
  page: number
  pageSize: number
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
  filter?: DataFilter | null
  filters?: DataFilter[]
}): Promise<TableDataResult> {
  const { structure, pageSize, sortColumn, sortDir, filter, filters } = options
  const page = Math.max(1, options.page)
  const columnMap = new Map(structure.columns.map(c => [c.name, c]))
  const pool = getPool()

  const qualified = `${quoteIdent(structure.relation.schema)}.${quoteIdent(structure.relation.name)}`
  const params: unknown[] = []
  const whereParts: string[] = []

  const filterList: DataFilter[] =
    filters && filters.length > 0 ? filters : filter ? [filter] : []

  for (const f of filterList) {
    const filterColInfo = columnMap.get(f.column)
    if (!filterColInfo) continue
    const colIdent = quoteIdent(f.column)
    const val = f.value ?? ''
    const canCompareNatively = INDEXABLE_SCALAR_UDTS.has(filterColInfo.udtName)

    switch (f.operator) {
      case 'is_null':
        whereParts.push(`${colIdent} IS NULL`)
        break
      case 'is_not_null':
        whereParts.push(`${colIdent} IS NOT NULL`)
        break
      case 'contains':
        if (val !== '') {
          params.push(`%${val}%`)
          whereParts.push(`CAST(${colIdent} AS text) ILIKE $${params.length}`)
        }
        break
      case 'starts_with':
        if (val !== '') {
          params.push(`${val}%`)
          whereParts.push(`CAST(${colIdent} AS text) ILIKE $${params.length}`)
        }
        break
      case 'equals':
        if (val !== '') {
          params.push(val)
          whereParts.push(
            canCompareNatively
              ? `${colIdent} = $${params.length}`
              : `CAST(${colIdent} AS text) = $${params.length}`
          )
        }
        break
      case 'not_equals':
        if (val !== '') {
          params.push(val)
          whereParts.push(
            canCompareNatively
              ? `${colIdent} <> $${params.length}`
              : `CAST(${colIdent} AS text) <> $${params.length}`
          )
        }
        break
      case 'gt':
        if (val !== '') {
          params.push(val)
          whereParts.push(`${colIdent} > $${params.length}`)
        }
        break
      case 'lt':
        if (val !== '') {
          params.push(val)
          whereParts.push(`${colIdent} < $${params.length}`)
        }
        break
    }
  }

  const activeFilter = whereParts.length > 0
  const whereSql = activeFilter ? `WHERE ${whereParts.join(' AND ')}` : ''

  let orderSql = ''
  if (sortColumn && columnMap.has(sortColumn)) {
    const dir = sortDir === 'desc' ? 'DESC' : 'ASC'
    orderSql = `ORDER BY ${quoteIdent(sortColumn)} ${dir} NULLS LAST`
  }

  const offset = (page - 1) * pageSize
  const start = performance.now()

  try {
    const useEstimated =
      !activeFilter &&
      structure.relation.type === 'table' &&
      structure.relation.estimatedRows > ESTIMATED_COUNT_THRESHOLD

    const dataParams = [...params, pageSize, offset]
    const limitIdx = params.length + 1
    const offsetIdx = params.length + 2

    const dataPromise = pool.query<Record<string, unknown>>(
      `SELECT * FROM ${qualified} ${whereSql} ${orderSql} LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      dataParams
    )

    const countPromise = useEstimated
      ? Promise.resolve(structure.relation.estimatedRows)
      : pool
          .query<{ total: string }>(
            `SELECT COUNT(*)::bigint::text AS total FROM ${qualified} ${whereSql}`,
            params
          )
          .then(res => Number(res.rows[0]?.total ?? 0))

    const [dataRes, totalRows] = await Promise.all([dataPromise, countPromise])
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))

    const rows = dataRes.rows.map(row => {
      const serialized: Record<string, unknown> = {}
      for (const [key, val] of Object.entries(row)) {
        serialized[key] = serializeValue(val)
      }
      return serialized
    })

    return {
      rows,
      totalRows,
      isEstimatedCount: useEstimated,
      page: Math.min(page, totalPages),
      pageSize,
      totalPages,
      durationMs,
    }
  } catch (err) {
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    const message = err instanceof Error ? err.message : 'Query failed'
    return {
      rows: [],
      totalRows: 0,
      isEstimatedCount: false,
      page: 1,
      pageSize,
      totalPages: 1,
      durationMs,
      filterError: message,
    }
  }
}
