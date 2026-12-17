import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RelationStructure } from './types'

const mockClientQuery = vi.fn()
const mockRelease = vi.fn()
const mockGetRelationStructure = vi.fn()

vi.mock('./db', () => ({
  getPool: () => ({
    connect: vi.fn().mockResolvedValue({
      query: mockClientQuery,
      release: mockRelease,
    }),
  }),
}))

const mockClearMetadataCache = vi.fn()

vi.mock('./queries', () => ({
  getRelationStructure: (...args: unknown[]) =>
    mockGetRelationStructure(...args),
  clearMetadataCache: () => mockClearMetadataCache(),
}))

import {
  deleteTableRow,
  deleteTableRows,
  executeUserSql,
  insertTableRow,
  updateTableRow,
} from './mutations'

const tableWithPk: RelationStructure = {
  relation: {
    schema: 'public',
    name: 'users',
    type: 'table',
    estimatedRows: 10,
    totalSize: '16 kB',
    totalBytes: 16384,
    columnCount: 4,
  },
  columns: [
    {
      name: 'id',
      ordinalPosition: 1,
      dataType: 'integer',
      udtName: 'int4',
      isNullable: false,
      defaultValue: "nextval('users_id_seq'::regclass)",
      isPrimaryKey: true,
      foreignKey: null,
      comment: null,
    },
    {
      name: 'email',
      ordinalPosition: 2,
      dataType: 'text',
      udtName: 'text',
      isNullable: false,
      defaultValue: null,
      isPrimaryKey: false,
      foreignKey: null,
      comment: null,
    },
    {
      name: 'active',
      ordinalPosition: 3,
      dataType: 'boolean',
      udtName: 'bool',
      isNullable: true,
      defaultValue: 'true',
      isPrimaryKey: false,
      foreignKey: null,
      comment: null,
    },
    {
      name: 'meta',
      ordinalPosition: 4,
      dataType: 'jsonb',
      udtName: 'jsonb',
      isNullable: true,
      defaultValue: null,
      isPrimaryKey: false,
      foreignKey: null,
      comment: null,
    },
  ],
  indexes: [],
  constraints: [],
}

beforeEach(() => {
  mockClientQuery.mockReset()
  mockRelease.mockReset()
  mockGetRelationStructure.mockReset()
  mockClearMetadataCache.mockReset()
})

describe('insertTableRow', () => {
  it('inserts parameterized values inside a BEGIN READ WRITE transaction and ignores unknown columns', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    mockClientQuery.mockResolvedValue({ rowCount: 1 })

    const res = await insertTableRow({
      schema: 'public',
      table: 'users',
      values: {
        email: 'alice@example.com',
        active: 'true',
        meta: '{"role":"admin"}',
        'injected"; DROP TABLE users; --': 'bad',
      },
    })

    expect(res).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[0][0]).toBe('BEGIN READ WRITE')
    expect(mockClientQuery.mock.calls[1]).toEqual([
      'INSERT INTO "public"."users" ("email", "active", "meta") VALUES ($1, $2, $3)',
      ['alice@example.com', true, '{"role":"admin"}'],
    ])
    expect(mockClientQuery.mock.calls[2][0]).toBe('COMMIT')
    expect(mockRelease).toHaveBeenCalledTimes(1)
  })

  it('uses DEFAULT VALUES when all columns are omitted and rejects views', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    mockClientQuery.mockResolvedValue({ rowCount: 1 })

    const res = await insertTableRow({
      schema: 'public',
      table: 'users',
      values: {},
    })
    expect(res).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1][0]).toBe(
      'INSERT INTO "public"."users" DEFAULT VALUES'
    )

    mockGetRelationStructure.mockResolvedValue({
      ...tableWithPk,
      relation: { ...tableWithPk.relation, type: 'view' },
    })
    const viewRes = await insertTableRow({
      schema: 'public',
      table: 'users',
      values: { email: 'a@b.com' },
    })
    expect(viewRes.ok).toBe(false)
  })

  it('rejects invalid JSON before hitting the database', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    const res = await insertTableRow({
      schema: 'public',
      table: 'users',
      values: { email: 'a@b.com', meta: '{not json' },
    })
    expect(res.ok).toBe(false)
    expect(mockClientQuery).not.toHaveBeenCalled()
  })
})

describe('updateTableRow', () => {
  it('updates strictly by primary key and rolls back if rowCount !== 1', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 1 }) // UPDATE
      .mockResolvedValueOnce({}) // COMMIT

    const okRes = await updateTableRow({
      schema: 'public',
      table: 'users',
      primaryKey: { id: 7 },
      changes: { email: 'new@example.com', active: null },
    })

    expect(okRes).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1]).toEqual([
      'UPDATE "public"."users" SET "email" = $1, "active" = $2 WHERE "id" = $3',
      ['new@example.com', null, 7],
    ])

    mockClientQuery.mockReset()
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 2 }) // UPDATE matched 2 rows -> rollback
      .mockResolvedValueOnce({}) // ROLLBACK

    const rollbackRes = await updateTableRow({
      schema: 'public',
      table: 'users',
      primaryKey: { id: 7 },
      changes: { email: 'x@y.com' },
    })

    expect(rollbackRes.ok).toBe(false)
    expect(mockClientQuery.mock.calls[2][0]).toBe('ROLLBACK')
  })

  it('rejects tables without a primary key', async () => {
    mockGetRelationStructure.mockResolvedValue({
      ...tableWithPk,
      columns: tableWithPk.columns.map(c => ({ ...c, isPrimaryKey: false })),
    })

    const res = await updateTableRow({
      schema: 'public',
      table: 'users',
      primaryKey: { id: 1 },
      changes: { email: 'a@b.com' },
    })
    expect(res.ok).toBe(false)
    expect(mockClientQuery).not.toHaveBeenCalled()
  })
})

describe('deleteTableRow', () => {
  it('deletes strictly by primary key and rolls back if 0 rows matched', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 1 }) // DELETE
      .mockResolvedValueOnce({}) // COMMIT

    const okRes = await deleteTableRow({
      schema: 'public',
      table: 'users',
      primaryKey: { id: 42 },
    })
    expect(okRes).toEqual({ ok: true })
    expect(mockClientQuery.mock.calls[1]).toEqual([
      'DELETE FROM "public"."users" WHERE "id" = $1',
      [42],
    ])

    mockClientQuery.mockReset()
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 0 }) // DELETE
      .mockResolvedValueOnce({}) // ROLLBACK

    const missingRes = await deleteTableRow({
      schema: 'public',
      table: 'users',
      primaryKey: { id: 999 },
    })
    expect(missingRes.ok).toBe(false)
    expect(mockClientQuery.mock.calls[2][0]).toBe('ROLLBACK')
  })
})

describe('deleteTableRows (bulk)', () => {
  it('deletes multiple rows by PK in one transaction and rolls back on count mismatch', async () => {
    mockGetRelationStructure.mockResolvedValue(tableWithPk)
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 2 }) // DELETE
      .mockResolvedValueOnce({}) // COMMIT

    const okRes = await deleteTableRows({
      schema: 'public',
      table: 'users',
      primaryKeys: [{ id: 1 }, { id: 2 }],
    })
    expect(okRes).toEqual({ ok: true, deletedCount: 2 })
    expect(mockClientQuery.mock.calls[1]).toEqual([
      'DELETE FROM "public"."users" WHERE ("id" = $1) OR ("id" = $2)',
      [1, 2],
    ])

    mockClientQuery.mockReset()
    mockClientQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rowCount: 1 }) // mismatch (expected 2)
      .mockResolvedValueOnce({}) // ROLLBACK

    const badRes = await deleteTableRows({
      schema: 'public',
      table: 'users',
      primaryKeys: [{ id: 1 }, { id: 999 }],
    })
    expect(badRes.ok).toBe(false)
    expect(mockClientQuery.mock.calls[2][0]).toBe('ROLLBACK')
  })
})

describe('executeUserSql', () => {
  it('switches session to READ WRITE, executes SQL, resets to READ ONLY, and clears cache on DDL', async () => {
    mockClientQuery
      .mockResolvedValueOnce({}) // SET READ WRITE
      .mockResolvedValueOnce({
        command: 'CREATE',
        fields: [],
        rows: [],
        rowCount: null,
      })
      .mockResolvedValueOnce({}) // SET READ ONLY

    const res = await executeUserSql('CREATE TABLE test_t (id int);')
    expect(res.ok).toBe(true)
    expect(mockClientQuery.mock.calls[0][0]).toBe(
      'SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE'
    )
    expect(mockClientQuery.mock.calls[2][0]).toBe(
      'SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY'
    )
    expect(mockClearMetadataCache).toHaveBeenCalledTimes(1)
    expect(mockRelease).toHaveBeenCalledWith(false)
  })
})
