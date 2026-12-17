import { getDatabaseUrl, getPool } from './db'
import type {
  ActivityData,
  ConnectionActivityInfo,
  CustomTypeInfo,
  ExtensionInfo,
  FunctionInfo,
  FunctionsData,
  PermissionsData,
  RlsPolicyInfo,
  RlsTableStatus,
  RoleInfo,
  SchemaGrantInfo,
  SequenceInfo,
  TableGrantInfo,
  TableHealthInfo,
  TriggerInfo,
  TypesData,
} from './types'

const SECTION_CACHE_TTL_MS = 60_000

const NON_SYSTEM_SCHEMA_SQL = `
  n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
  AND n.nspname NOT LIKE 'pg_temp_%'
  AND n.nspname NOT LIKE 'pg_toast_temp_%'
`

type CacheEntry<T> = {
  value: T
  expiresAt: number
}

type GlobalSectionCache = typeof globalThis & {
  __dbSectionCache?: Map<string, CacheEntry<unknown>>
}

const globalCache = globalThis as GlobalSectionCache

function getSectionCache() {
  if (!globalCache.__dbSectionCache) {
    globalCache.__dbSectionCache = new Map()
  }
  return globalCache.__dbSectionCache
}

export function clearSectionCache(): void {
  globalCache.__dbSectionCache?.clear()
}

async function cachedSection<T>(
  key: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const url = getDatabaseUrl() || ''
  const fullKey = `${url}::${key}`
  const cache = getSectionCache()
  const hit = cache.get(fullKey)
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value as T
  }
  const value = await fetcher()
  cache.set(fullKey, { value, expiresAt: Date.now() + SECTION_CACHE_TTL_MS })
  return value
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string')
  }
  if (
    typeof value === 'string' &&
    value.startsWith('{') &&
    value.endsWith('}')
  ) {
    const inner = value.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(',').map(s => s.replace(/^"|"$/g, ''))
  }
  return []
}

export async function getRolesData(): Promise<RoleInfo[]> {
  return cachedSection('roles', async () => {
    const pool = getPool()
    const res = await pool.query<{
      name: string
      can_login: boolean
      is_superuser: boolean
      create_db: boolean
      create_role: boolean
      replication: boolean
      bypass_rls: boolean
      conn_limit: number
      valid_until: Date | string | null
      member_of: string[] | null
    }>(`
      SELECT
        r.rolname AS name,
        r.rolcanlogin AS can_login,
        r.rolsuper AS is_superuser,
        r.rolcreatedb AS create_db,
        r.rolcreaterole AS create_role,
        r.rolreplication AS replication,
        r.rolbypassrls AS bypass_rls,
        r.rolconnlimit AS conn_limit,
        r.rolvaliduntil AS valid_until,
        COALESCE(
          ARRAY(
            SELECT g.rolname::text
            FROM pg_auth_members m
            JOIN pg_roles g ON g.oid = m.roleid
            WHERE m.member = r.oid
            ORDER BY g.rolname
          ),
          ARRAY[]::text[]
        ) AS member_of
      FROM pg_roles r
      ORDER BY r.rolcanlogin DESC, r.rolsuper DESC, r.rolname ASC
    `)

    return res.rows.map(row => ({
      name: row.name,
      canLogin: row.can_login,
      isSuperuser: row.is_superuser,
      createDb: row.create_db,
      createRole: row.create_role,
      replication: row.replication,
      bypassRls: row.bypass_rls,
      connLimit: row.conn_limit,
      validUntil:
        row.valid_until instanceof Date
          ? row.valid_until.toISOString()
          : row.valid_until,
      memberOf: toStringArray(row.member_of),
    }))
  })
}

export async function getPermissionsData(): Promise<PermissionsData> {
  return cachedSection('permissions', async () => {
    const pool = getPool()
    const [tableRes, schemaRes, policyRes, rlsTableRes] = await Promise.all([
      pool.query<{
        grantee: string
        schema: string
        table: string
        privileges: string[]
        grantable: boolean
      }>(`
        SELECT
          grantee::text AS grantee,
          table_schema::text AS schema,
          table_name::text AS table,
          ARRAY_AGG(privilege_type::text ORDER BY privilege_type) AS privileges,
          BOOL_OR(is_grantable = 'YES') AS grantable
        FROM information_schema.role_table_grants
        WHERE table_schema NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
          AND table_schema NOT LIKE 'pg_temp_%'
        GROUP BY grantee, table_schema, table_name
        ORDER BY grantee ASC, table_schema ASC, table_name ASC
        LIMIT 500
      `),
      pool.query<{
        schema: string
        owner: string
        acl: string[] | null
      }>(`
        SELECT
          n.nspname AS schema,
          pg_get_userbyid(n.nspowner) AS owner,
          COALESCE(n.nspacl::text[], ARRAY[]::text[]) AS acl
        FROM pg_namespace n
        WHERE ${NON_SYSTEM_SCHEMA_SQL}
        ORDER BY
          CASE WHEN n.nspname = 'public' THEN 0 ELSE 1 END,
          n.nspname ASC
      `),
      pool.query<{
        schema: string
        table: string
        name: string
        permissive: string
        roles: string[] | null
        cmd: string
        qual: string | null
        with_check: string | null
      }>(`
        SELECT
          schemaname::text AS schema,
          tablename::text AS table,
          policyname::text AS name,
          permissive::text AS permissive,
          roles::text[] AS roles,
          cmd::text AS cmd,
          qual::text AS qual,
          with_check::text AS with_check
        FROM pg_policies
        WHERE schemaname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
          AND schemaname NOT LIKE 'pg_temp_%'
        ORDER BY schemaname ASC, tablename ASC, policyname ASC
        LIMIT 500
      `),
      pool.query<{
        schema: string
        table: string
        rls_enabled: boolean
        rls_forced: boolean
        policy_count: string
      }>(`
        SELECT
          n.nspname::text AS schema,
          c.relname::text AS table,
          c.relrowsecurity AS rls_enabled,
          c.relforcerowsecurity AS rls_forced,
          (
            SELECT count(*)::text
            FROM pg_policy p
            WHERE p.polrelid = c.oid
          ) AS policy_count
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p')
          AND ${NON_SYSTEM_SCHEMA_SQL}
        ORDER BY c.relrowsecurity DESC, n.nspname ASC, c.relname ASC
        LIMIT 500
      `),
    ])

    const tableGrants: TableGrantInfo[] = tableRes.rows.map(r => ({
      grantee: r.grantee,
      schema: r.schema,
      table: r.table,
      privileges: toStringArray(r.privileges),
      grantable: r.grantable,
    }))

    const schemaGrants: SchemaGrantInfo[] = schemaRes.rows.map(r => ({
      schema: r.schema,
      owner: r.owner,
      acl: toStringArray(r.acl),
    }))

    const rlsPolicies: RlsPolicyInfo[] = policyRes.rows.map(r => ({
      schema: r.schema,
      table: r.table,
      name: r.name,
      permissive: r.permissive === 'PERMISSIVE',
      roles: toStringArray(r.roles),
      command: r.cmd,
      usingExpr: r.qual,
      withCheckExpr: r.with_check,
    }))

    const rlsTables: RlsTableStatus[] = rlsTableRes.rows.map(r => ({
      schema: r.schema,
      table: r.table,
      rlsEnabled: r.rls_enabled,
      rlsForced: r.rls_forced,
      policyCount: Number(r.policy_count) || 0,
    }))

    return { tableGrants, schemaGrants, rlsPolicies, rlsTables }
  })
}

export async function getFunctionsData(): Promise<FunctionsData> {
  return cachedSection('functions', async () => {
    const pool = getPool()
    const [fnRes, trigRes] = await Promise.all([
      pool.query<{
        schema: string
        name: string
        prokind: string
        language: string
        arguments: string
        return_type: string
        security_definer: boolean
        volatility: string
        definition: string | null
      }>(`
        SELECT
          n.nspname AS schema,
          p.proname AS name,
          p.prokind::text AS prokind,
          l.lanname AS language,
          pg_get_function_identity_arguments(p.oid) AS arguments,
          CASE
            WHEN p.prokind = 'p' THEN 'void'
            ELSE pg_get_function_result(p.oid)
          END AS return_type,
          p.prosecdef AS security_definer,
          CASE p.provolatile
            WHEN 'i' THEN 'IMMUTABLE'
            WHEN 's' THEN 'STABLE'
            ELSE 'VOLATILE'
          END AS volatility,
          CASE
            WHEN l.lanname IN ('sql', 'plpgsql') THEN pg_get_functiondef(p.oid)
            ELSE NULL
          END AS definition
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        JOIN pg_language l ON l.oid = p.prolang
        WHERE ${NON_SYSTEM_SCHEMA_SQL}
          AND p.prokind IN ('f', 'p')
        ORDER BY n.nspname ASC, p.proname ASC
        LIMIT 300
      `),
      pool.query<{
        schema: string
        table: string
        name: string
        timing: string
        events: string[]
        function_name: string
        enabled: string
      }>(`
        SELECT
          n.nspname AS schema,
          c.relname AS table,
          t.tgname AS name,
          CASE
            WHEN (t.tgtype & 2) <> 0 THEN 'BEFORE'
            WHEN (t.tgtype & 64) <> 0 THEN 'INSTEAD OF'
            ELSE 'AFTER'
          END AS timing,
          ARRAY_REMOVE(ARRAY[
            CASE WHEN (t.tgtype & 4) <> 0 THEN 'INSERT' END,
            CASE WHEN (t.tgtype & 8) <> 0 THEN 'DELETE' END,
            CASE WHEN (t.tgtype & 16) <> 0 THEN 'UPDATE' END,
            CASE WHEN (t.tgtype & 32) <> 0 THEN 'TRUNCATE' END
          ], NULL) AS events,
          p.proname AS function_name,
          t.tgenabled::text AS enabled
        FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE NOT t.tgisinternal
          AND ${NON_SYSTEM_SCHEMA_SQL}
        ORDER BY n.nspname ASC, c.relname ASC, t.tgname ASC
        LIMIT 300
      `),
    ])

    const functions: FunctionInfo[] = fnRes.rows.map(r => ({
      schema: r.schema,
      name: r.name,
      kind: r.prokind === 'p' ? 'procedure' : 'function',
      language: r.language,
      arguments: r.arguments,
      returnType: r.return_type,
      securityDefiner: r.security_definer,
      volatility: r.volatility,
      definition: r.definition,
    }))

    const triggers: TriggerInfo[] = trigRes.rows.map(r => ({
      schema: r.schema,
      table: r.table,
      name: r.name,
      timing: r.timing,
      events: toStringArray(r.events),
      functionName: r.function_name,
      enabled: r.enabled !== 'D',
    }))

    return { functions, triggers }
  })
}

export async function getTypesData(): Promise<TypesData> {
  return cachedSection('types', async () => {
    const pool = getPool()
    const [typesRes, seqRes] = await Promise.all([
      pool.query<{
        schema: string
        name: string
        typtype: string
        values: string[] | null
        definition: string | null
      }>(`
        SELECT
          n.nspname AS schema,
          t.typname AS name,
          t.typtype::text AS typtype,
          CASE
            WHEN t.typtype = 'e' THEN ARRAY(
              SELECT e.enumlabel::text
              FROM pg_enum e
              WHERE e.enumtypid = t.oid
              ORDER BY e.enumsortorder
            )
            ELSE ARRAY[]::text[]
          END AS values,
          CASE
            WHEN t.typtype = 'd' THEN format_type(t.typbasetype, t.typtypmod)
            ELSE NULL
          END AS definition
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        LEFT JOIN pg_class c ON c.oid = t.typrelid
        WHERE ${NON_SYSTEM_SCHEMA_SQL}
          AND (
            t.typtype IN ('e', 'd', 'r')
            OR (t.typtype = 'c' AND c.relkind = 'c')
          )
        ORDER BY n.nspname ASC, t.typname ASC
        LIMIT 300
      `),
      pool.query<{
        schema: string
        name: string
        data_type: string
        last_value: string | null
        increment_by: string
        min_value: string
        max_value: string
        cycle: boolean
      }>(`
        SELECT
          schemaname AS schema,
          sequencename AS name,
          data_type::text AS data_type,
          last_value::text AS last_value,
          increment_by::text AS increment_by,
          min_value::text AS min_value,
          max_value::text AS max_value,
          cycle
        FROM pg_sequences
        WHERE schemaname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
          AND schemaname NOT LIKE 'pg_temp_%'
        ORDER BY schemaname ASC, sequencename ASC
        LIMIT 300
      `),
    ])

    const types: CustomTypeInfo[] = typesRes.rows.map(r => ({
      schema: r.schema,
      name: r.name,
      kind:
        r.typtype === 'e'
          ? 'enum'
          : r.typtype === 'd'
            ? 'domain'
            : r.typtype === 'r'
              ? 'range'
              : 'composite',
      values: toStringArray(r.values),
      definition: r.definition,
    }))

    const sequences: SequenceInfo[] = seqRes.rows.map(r => ({
      schema: r.schema,
      name: r.name,
      dataType: r.data_type,
      lastValue: r.last_value,
      incrementBy: r.increment_by,
      minValue: r.min_value,
      maxValue: r.max_value,
      cycle: r.cycle,
    }))

    return { types, sequences }
  })
}

export async function getActivityData(): Promise<ActivityData> {
  const pool = getPool()

  const [connRes, extensions, tableHealth] = await Promise.all([
    pool.query<{
      pid: number
      user: string | null
      app_name: string | null
      client_addr: string | null
      state: string | null
      duration: string | null
      query: string | null
    }>(`
      SELECT
        pid,
        usename AS user,
        application_name AS app_name,
        COALESCE(client_addr::text, 'local') AS client_addr,
        COALESCE(state, 'unknown') AS state,
        CASE
          WHEN query_start IS NOT NULL THEN
            ROUND(EXTRACT(EPOCH FROM (clock_timestamp() - query_start))::numeric, 2)::text || 's'
          ELSE '—'
        END AS duration,
        LEFT(COALESCE(query, ''), 300) AS query
      FROM pg_stat_activity
      WHERE datname = current_database()
      ORDER BY
        CASE WHEN state = 'active' THEN 0 ELSE 1 END,
        query_start DESC NULLS LAST
      LIMIT 100
    `),
    cachedSection<ExtensionInfo[]>('extensions', async () => {
      const extRes = await pool.query<{
        name: string
        version: string
        schema: string
        description: string | null
      }>(`
        SELECT
          e.extname AS name,
          e.extversion AS version,
          n.nspname AS schema,
          d.description
        FROM pg_extension e
        JOIN pg_namespace n ON n.oid = e.extnamespace
        LEFT JOIN pg_description d
          ON d.objoid = e.oid
          AND d.classoid = 'pg_extension'::regclass
        ORDER BY e.extname ASC
      `)
      return extRes.rows
    }),
    cachedSection<TableHealthInfo[]>('table_health', async () => {
      const healthRes = await pool.query<{
        schema: string
        table: string
        live_tuples: string
        dead_tuples: string
        seq_scan: string
        idx_scan: string
        last_vacuum: Date | string | null
        last_analyze: Date | string | null
      }>(`
        SELECT
          schemaname::text AS schema,
          relname::text AS table,
          COALESCE(n_live_tup, 0)::text AS live_tuples,
          COALESCE(n_dead_tup, 0)::text AS dead_tuples,
          COALESCE(seq_scan, 0)::text AS seq_scan,
          COALESCE(idx_scan, 0)::text AS idx_scan,
          GREATEST(last_vacuum, last_autovacuum) AS last_vacuum,
          GREATEST(last_analyze, last_autoanalyze) AS last_analyze
        FROM pg_stat_user_tables
        ORDER BY COALESCE(n_dead_tup, 0) DESC, COALESCE(n_live_tup, 0) DESC
        LIMIT 300
      `)
      return healthRes.rows.map(r => ({
        schema: r.schema,
        table: r.table,
        liveTuples: Number(r.live_tuples) || 0,
        deadTuples: Number(r.dead_tuples) || 0,
        seqScan: Number(r.seq_scan) || 0,
        idxScan: Number(r.idx_scan) || 0,
        lastVacuum:
          r.last_vacuum instanceof Date
            ? r.last_vacuum.toISOString()
            : r.last_vacuum,
        lastAnalyze:
          r.last_analyze instanceof Date
            ? r.last_analyze.toISOString()
            : r.last_analyze,
      }))
    }),
  ])

  const connections: ConnectionActivityInfo[] = connRes.rows.map(r => ({
    pid: r.pid,
    user: r.user || '—',
    applicationName: r.app_name || '—',
    clientAddr: r.client_addr || 'local',
    state: r.state || 'unknown',
    duration: r.duration || '—',
    query: r.query || '',
  }))

  return { connections, extensions, tableHealth }
}
