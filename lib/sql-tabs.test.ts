import { describe, expect, it } from 'vitest'
import { createSqlTab, deriveSqlTabTitle } from './sql-tabs'

describe('sql-tabs', () => {
  it('creates unique tab objects', () => {
    const a = createSqlTab('Query 1', 'SELECT 1;')
    const b = createSqlTab('Query 2')
    expect(a.id).toBeTruthy()
    expect(a.id).not.toBe(b.id)
    expect(a.title).toBe('Query 1')
    expect(a.sql).toBe('SELECT 1;')
    expect(b.sql).toBe('')
  })

  it('derives readable tab titles from SQL statements', () => {
    expect(
      deriveSqlTabTitle(
        'UPDATE "public"."users" SET active = false WHERE id = 1;'
      )
    ).toBe('UPDATE users')
    expect(
      deriveSqlTabTitle(
        '-- add user\nINSERT INTO public.orders (total) VALUES (42);'
      )
    ).toBe('INSERT orders')
    expect(
      deriveSqlTabTitle('DELETE FROM "public"."sessions" WHERE expired = true;')
    ).toBe('DELETE sessions')
    expect(
      deriveSqlTabTitle(
        'ALTER TABLE public.users ADD COLUMN role text NOT NULL;'
      )
    ).toBe('ALTER users')
    expect(
      deriveSqlTabTitle('CREATE TABLE IF NOT EXISTS public.audit_log (id int);')
    ).toBe('CREATE audit_log')
    expect(
      deriveSqlTabTitle('GRANT SELECT ON TABLE public.users TO readonly;')
    ).toBe('GRANT draft')
    expect(deriveSqlTabTitle('   -- only comment\n')).toBe('AI Draft')
  })
})
