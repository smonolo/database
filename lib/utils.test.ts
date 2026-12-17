import { describe, expect, it } from 'vitest'
import { buildExplorerUrl, formatNumber } from './utils'

describe('buildExplorerUrl', () => {
  it('omits default values for clean URLs', () => {
    expect(buildExplorerUrl({})).toBe('/')
    expect(buildExplorerUrl({ section: 'data' })).toBe('/data')
    expect(
      buildExplorerUrl({
        schema: 'public',
        table: 'users',
        tab: 'data',
        page: 1,
        pageSize: 50,
      })
    ).toBe('/data?schema=public&table=users')
  })

  it('serializes sorting, pagination, and filter parameters', () => {
    expect(
      buildExplorerUrl({
        schema: 'app',
        table: 'events',
        tab: 'structure',
        page: 3,
        pageSize: 100,
        sort: 'created_at',
        dir: 'desc',
        filterCol: 'status',
        filterOp: 'equals',
        filterVal: 'active',
      })
    ).toBe(
      '/data?schema=app&table=events&tab=structure&page=3&pageSize=100&sort=created_at&dir=desc&filterCol=status&filterOp=equals&filterVal=active'
    )
  })

  it('omits filterVal for is_null and is_not_null operators', () => {
    expect(
      buildExplorerUrl({
        schema: 'public',
        table: 'users',
        filterCol: 'deleted_at',
        filterOp: 'is_null',
        filterVal: 'ignored',
      })
    ).toBe(
      '/data?schema=public&table=users&filterCol=deleted_at&filterOp=is_null'
    )
  })

  it('uses dedicated paths for sections and sub params', () => {
    expect(buildExplorerUrl({ section: 'sql' })).toBe('/sql')
    expect(buildExplorerUrl({ section: 'roles', sub: 'login' })).toBe(
      '/roles?sub=login'
    )
  })
})

describe('formatNumber', () => {
  it('formats numbers with US thousand separators', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(1234567)).toBe('1,234,567')
  })
})
