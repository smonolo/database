import { describe, expect, it } from 'vitest'
import { parseConnectionMeta } from './db'

describe('parseConnectionMeta', () => {
  it('extracts host, port, database, user, and ssl without exposing password', () => {
    const meta = parseConnectionMeta(
      'postgresql://admin:super-secret@db.example.com:5433/prod_db?sslmode=require'
    )
    expect(meta).toEqual({
      host: 'db.example.com',
      port: '5433',
      database: 'prod_db',
      user: 'admin',
      ssl: true,
    })
    expect(JSON.stringify(meta)).not.toContain('super-secret')
  })

  it('handles disabled SSL and fallback values for invalid URLs', () => {
    const local = parseConnectionMeta(
      'postgresql://postgres@localhost/mydb?sslmode=disable'
    )
    expect(local.ssl).toBe(false)
    expect(local.port).toBe('5432')

    const invalid = parseConnectionMeta('not-a-url')
    expect(invalid.host).toBe('unknown')
    expect(invalid.database).toBe('postgres')
  })
})
