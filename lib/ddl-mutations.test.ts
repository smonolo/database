import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockClientQuery = vi.fn()
const mockRelease = vi.fn()
const mockClearMetadataCache = vi.fn()

vi.mock('./db', () => ({
  getPool: () => ({
    connect: vi.fn().mockResolvedValue({
      query: mockClientQuery,
      release: mockRelease,
    }),
  }),
}))

vi.mock('./queries', () => ({
  clearMetadataCache: () => mockClearMetadataCache(),
}))

import {
  addEnumValue,
  createEnumType,
  createRlsPolicy,
  createRole,
  createTable,
  dropFunction,
  dropRelation,
  dropRole,
  grantTablePrivileges,
  saveFunctionDefinition,
  setSequenceValue,
  vacuumAnalyzeTable,
} from './ddl-mutations'

beforeEach(() => {
  mockClientQuery.mockReset()
  mockRelease.mockReset()
  mockClearMetadataCache.mockReset()
  mockClientQuery.mockResolvedValue({ rowCount: 0 })
})

describe('ddl-mutations', () => {
  it('builds safe CREATE ROLE statements with quoted identifiers and clears cache', async () => {
    const res = await createRole({
      name: 'app_user',
      password: "p'ass",
      canLogin: true,
      isSuperuser: false,
      createDb: false,
      createRole: false,
      replication: false,
      bypassRls: false,
      connLimit: 10,
      memberOf: ['pg_read_all_data'],
    })

    expect(res).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[0][0]).toBe('BEGIN READ WRITE')
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      `CREATE ROLE "app_user" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 10 PASSWORD 'p''ass' IN ROLE "pg_read_all_data"`
    )
    expect(mockClearMetadataCache).toHaveBeenCalledTimes(1)
  })

  it('validates privilege allowlists in grantTablePrivileges', async () => {
    const bad = await grantTablePrivileges({
      grantee: 'app_user',
      schema: 'public',
      table: 'users',
      privileges: ['DROP; --'],
    })
    expect(bad.ok).toBe(false)
    expect(mockClientQuery).not.toHaveBeenCalled()

    const ok = await grantTablePrivileges({
      grantee: 'PUBLIC',
      schema: 'public',
      table: 'users',
      privileges: ['select', 'insert'],
    })
    expect(ok).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      'GRANT SELECT, INSERT ON "public"."users" TO PUBLIC'
    )
  })

  it('rejects non-FUNCTION/PROCEDURE statements in saveFunctionDefinition', async () => {
    const bad = await saveFunctionDefinition('DROP TABLE users;')
    expect(bad.ok).toBe(false)
    expect(mockClientQuery).not.toHaveBeenCalled()
  })

  it('creates RLS policies, enums, and runs non-transactional ADD VALUE & VACUUM ANALYZE', async () => {
    const pol = await createRlsPolicy({
      schema: 'public',
      table: 'users',
      name: 'allow_read',
      permissive: true,
      command: 'SELECT',
      roles: ['PUBLIC'],
      usingExpr: 'true',
    })
    expect(pol).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      'CREATE POLICY "allow_read" ON "public"."users" AS PERMISSIVE FOR SELECT TO PUBLIC USING (true)'
    )

    mockClientQuery.mockReset()
    mockClientQuery.mockResolvedValue({})
    const en = await createEnumType({
      schema: 'public',
      name: 'status',
      values: ['open', 'closed'],
    })
    expect(en).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      `CREATE TYPE "public"."status" AS ENUM ('open', 'closed')`
    )

    mockClientQuery.mockReset()
    mockClientQuery.mockResolvedValue({})
    await addEnumValue({ schema: 'public', name: 'status', value: 'archived' })
    expect(mockClientQuery.mock.calls[0][0]).toBe(
      'SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE'
    )
    expect(mockClientQuery.mock.calls[2][0]).toBe(
      'SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY'
    )

    mockClientQuery.mockReset()
    mockClientQuery.mockResolvedValue({})
    await vacuumAnalyzeTable({ schema: 'public', table: 'users' })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      'VACUUM ANALYZE "public"."users"'
    )
  })

  it('creates tables with primary keys and updates sequences with parameterized setval', async () => {
    const tbl = await createTable({
      schema: 'public',
      name: 'orders',
      columns: [
        {
          name: 'id',
          dataType: 'bigserial',
          isPrimaryKey: true,
          isNullable: false,
        },
        {
          name: 'total',
          dataType: 'numeric(10, 2)',
          isPrimaryKey: false,
          isNullable: false,
          defaultValue: '0',
        },
      ],
    })
    expect(tbl).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      'CREATE TABLE "public"."orders" ("id" bigserial NOT NULL, "total" numeric(10, 2) NOT NULL DEFAULT 0, PRIMARY KEY ("id"))'
    )

    mockClientQuery.mockReset()
    mockClientQuery.mockResolvedValue({})
    await setSequenceValue({
      schema: 'public',
      name: 'orders_id_seq',
      value: 100,
    })
    expect(mockClientQuery.mock.calls[1]).toEqual([
      'SELECT setval($1, $2, true)',
      ['"public"."orders_id_seq"', 100],
    ])
  })

  it('blocks system schema DDL, pg_* role drops, and SQL injection in expressions/arguments', async () => {
    const sysDrop = await dropRelation({
      schema: 'pg_catalog',
      name: 'pg_class',
      type: 'table',
    })
    expect(sysDrop.ok).toBe(false)

    const sysRole = await dropRole('pg_read_all_data')
    expect(sysRole.ok).toBe(false)

    const badFnArgs = await dropFunction({
      schema: 'public',
      name: 'foo',
      kind: 'function',
      arguments: 'int); DROP TABLE users; --',
    })
    expect(badFnArgs.ok).toBe(false)

    const badPolicy = await createRlsPolicy({
      schema: 'public',
      table: 'users',
      name: 'p1',
      permissive: true,
      command: 'SELECT',
      roles: ['PUBLIC'],
      usingExpr: 'true); DROP TABLE users; --',
    })
    expect(badPolicy.ok).toBe(false)

    const badDefault = await createTable({
      schema: 'public',
      name: 't1',
      columns: [
        {
          name: 'x',
          dataType: 'text',
          isPrimaryKey: false,
          isNullable: true,
          defaultValue: "'a'; DROP TABLE users; --",
        },
      ],
    })
    expect(badDefault.ok).toBe(false)
    expect(mockClientQuery).not.toHaveBeenCalled()
  })
})
