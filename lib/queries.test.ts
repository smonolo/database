import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RelationStructure } from './types'

const mockQuery = vi.fn()

vi.mock('./db', () => ({
  getDatabaseUrl: () => 'postgresql://user:pass@localhost:5432/test',
  parseConnectionMeta: () => ({
    host: 'localhost',
    port: '5432',
    database: 'test',
    user: 'user',
    ssl: false,
  }),
  getPool: () => ({
    query: mockQuery,
  }),
}))

import {
  clearMetadataCache,
  getRelationData,
  getRelationStructure,
} from './queries'

const sampleStructure: RelationStructure = {
  relation: {
    schema: 'public',
    name: 'users',
    type: 'table',
    estimatedRows: 10,
    totalSize: '16 kB',
    totalBytes: 16384,
    columnCount: 2,
  },
  columns: [
    {
      name: 'id',
      ordinalPosition: 1,
      dataType: 'integer',
      udtName: 'int4',
      isNullable: false,
      defaultValue: null,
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
  ],
  indexes: [],
  constraints: [],
}

beforeEach(() => {
  mockQuery.mockReset()
  clearMetadataCache()
})

describe('getRelationStructure', () => {
  it('blocks system schemas without querying the database', async () => {
    expect(await getRelationStructure('pg_catalog', 'pg_roles')).toBeNull()
    expect(
      await getRelationStructure('information_schema', 'tables')
    ).toBeNull()
    expect(await getRelationStructure('pg_toast', 'pg_toast_1')).toBeNull()
    expect(await getRelationStructure('pg_temp_1', 'tmp')).toBeNull()
    expect(mockQuery).not.toHaveBeenCalled()
  })
})

describe('getRelationData', () => {
  it('ignores invalid sort and filter columns to prevent SQL injection', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 1, email: 'a@b.com' }] })
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })

    await getRelationData({
      structure: sampleStructure,
      page: 1,
      pageSize: 50,
      sortColumn: 'id; DROP TABLE users; --',
      sortDir: 'desc',
      filter: {
        column: '1=1; DROP TABLE users',
        operator: 'equals',
        value: 'x',
      },
    })

    const [dataSql, dataParams] = mockQuery.mock.calls[0]
    expect(dataSql).toBe('SELECT * FROM "public"."users"   LIMIT $1 OFFSET $2')
    expect(dataParams).toEqual([50, 0])
  })

  it('builds parameterized filter queries and serializes complex cell types', async () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z')
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: BigInt(42),
            email: 'alice@example.com',
            created_at: createdAt,
            raw: Buffer.from('abcd', 'hex'),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })

    const result = await getRelationData({
      structure: sampleStructure,
      page: 1,
      pageSize: 25,
      sortColumn: 'id',
      sortDir: 'desc',
      filter: {
        column: 'email',
        operator: 'contains',
        value: 'alice',
      },
    })

    const [dataSql, dataParams] = mockQuery.mock.calls[0]
    expect(dataSql).toContain('WHERE CAST("email" AS text) ILIKE $1')
    expect(dataSql).toContain('ORDER BY "id" DESC NULLS LAST')
    expect(dataParams).toEqual(['%alice%', 25, 0])

    expect(result.rows[0]).toEqual({
      id: '42',
      email: 'alice@example.com',
      created_at: '2026-01-02T03:04:05.000Z',
      raw: '\\xabcd',
    })
  })

  it('returns filterError gracefully instead of throwing on PG query error', async () => {
    mockQuery.mockRejectedValue(
      new Error('invalid input syntax for type integer: "abc"')
    )

    const result = await getRelationData({
      structure: sampleStructure,
      page: 1,
      pageSize: 50,
      filter: { column: 'id', operator: 'gt', value: 'abc' },
    })

    expect(result.rows).toEqual([])
    expect(result.filterError).toContain('invalid input syntax')
  })

  it('uses index-friendly native equality on scalar columns and skips COUNT(*) on large unfiltered tables', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 7, email: 'a@b.com' }] })
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })

    await getRelationData({
      structure: sampleStructure,
      page: 1,
      pageSize: 50,
      filter: { column: 'id', operator: 'equals', value: '7' },
    })

    const [eqSql, eqParams] = mockQuery.mock.calls[0]
    expect(eqSql).toContain('WHERE "id" = $1')
    expect(eqSql).not.toContain('CAST(')
    expect(eqParams).toEqual(['7', 50, 0])

    mockQuery.mockReset()
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 1, email: 'a@b.com' }] })

    const largeStructure: RelationStructure = {
      ...sampleStructure,
      relation: { ...sampleStructure.relation, estimatedRows: 25_000 },
    }
    const largeRes = await getRelationData({
      structure: largeStructure,
      page: 1,
      pageSize: 50,
    })

    // Only 1 query executed (no COUNT(*) scan)
    expect(mockQuery).toHaveBeenCalledTimes(1)
    expect(largeRes.isEstimatedCount).toBe(true)
    expect(largeRes.totalRows).toBe(25_000)
  })

  it('chains multiple column filters with AND', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 5, email: 'alice@example.com' }] })
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })

    await getRelationData({
      structure: sampleStructure,
      page: 1,
      pageSize: 50,
      filters: [
        { column: 'id', operator: 'gt', value: '3' },
        { column: 'email', operator: 'contains', value: 'alice' },
      ],
    })

    const [sql, params] = mockQuery.mock.calls[0]
    expect(sql).toContain('WHERE "id" > $1 AND CAST("email" AS text) ILIKE $2')
    expect(params).toEqual(['3', '%alice%', 50, 0])
  })
})
