import { Pool, type PoolConfig } from 'pg'
import type { ConnectionMeta } from './types'

type GlobalPg = typeof globalThis & {
  __dbPool?: Pool
  __dbPoolUrl?: string
}

const globalForPg = globalThis as GlobalPg

export function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim()
  return url ? url : null
}

function resolveSslConfig(connectionString: string): PoolConfig['ssl'] {
  const override = process.env.DATABASE_SSL?.trim().toLowerCase()
  if (override === 'false' || override === '0' || override === 'disable') {
    return false
  }
  if (override === 'no-verify') {
    return { rejectUnauthorized: false }
  }
  if (override === 'true' || override === '1') {
    return { rejectUnauthorized: true }
  }

  try {
    const parsed = new URL(connectionString)
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase()
    if (sslMode === 'disable') return false
    if (sslMode === 'verify-full' || sslMode === 'verify-ca') {
      return { rejectUnauthorized: true }
    }
    if (sslMode === 'require' || sslMode === 'prefer' || sslMode === 'allow') {
      return { rejectUnauthorized: false }
    }
  } catch {
    // Fall through to default
  }

  return undefined
}

export function parseConnectionMeta(connectionString: string): ConnectionMeta {
  try {
    const parsed = new URL(connectionString)
    const ssl = resolveSslConfig(connectionString)
    return {
      host: parsed.hostname || 'localhost',
      port: parsed.port || '5432',
      database: parsed.pathname.replace(/^\//, '') || 'postgres',
      user: decodeURIComponent(parsed.username || 'postgres'),
      ssl: Boolean(ssl),
    }
  } catch {
    return {
      host: 'unknown',
      port: '5432',
      database: 'postgres',
      user: 'postgres',
      ssl: false,
    }
  }
}

export function getPool(): Pool {
  const connectionString = getDatabaseUrl()
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured')
  }

  if (globalForPg.__dbPool && globalForPg.__dbPoolUrl === connectionString) {
    return globalForPg.__dbPool
  }

  if (globalForPg.__dbPool) {
    void globalForPg.__dbPool.end().catch(() => {})
  }

  const ssl = resolveSslConfig(connectionString)

  const pool = new Pool({
    connectionString,
    ssl,
    max: 3,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 10_000,
    allowExitOnIdle: true,
    options: '-c default_transaction_read_only=on',
  })

  globalForPg.__dbPool = pool
  globalForPg.__dbPoolUrl = connectionString

  return pool
}
