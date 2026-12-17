export type SqlTab = {
  id: string
  title: string
  sql: string
}

export type PendingSqlDraft = {
  title: string
  sql: string
}

const TABS_STORAGE_KEY = 'pg-explorer-sql-tabs'
const PENDING_DRAFT_KEY = 'pg-explorer-sql-pending-draft'
export const SQL_DRAFT_EVENT = 'pg-explorer:open-sql-draft'

export function createSqlTab(title: string, sql = ''): SqlTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    sql,
  }
}

export function deriveSqlTabTitle(sql: string): string {
  const cleaned = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .trim()
  if (!cleaned) return 'AI Draft'

  const dmlMatch = cleaned.match(
    /^(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+([^\s(;]+)/i
  )
  if (dmlMatch) {
    const verb = dmlMatch[1].split(/\s+/)[0].toUpperCase()
    const target = dmlMatch[2].replace(/["`]/g, '').split('.').pop() ?? ''
    const label = target ? `${verb} ${target}` : verb
    return label.length > 28 ? `${label.slice(0, 27)}…` : label
  }

  const ddlMatch = cleaned.match(
    /^(CREATE(?:\s+OR\s+REPLACE)?|ALTER|DROP)\s+(TABLE|VIEW|INDEX|SCHEMA|ROLE|USER|FUNCTION|PROCEDURE|TRIGGER|POLICY|TYPE|DOMAIN|SEQUENCE|EXTENSION)\b(?:\s+IF\s+(?:NOT\s+)?EXISTS)?(?:\s+([^\s(;]+))?/i
  )
  if (ddlMatch) {
    const verb = ddlMatch[1].split(/\s+/)[0].toUpperCase()
    const obj = ddlMatch[2].toUpperCase()
    const target = ddlMatch[3]
      ? ddlMatch[3].replace(/["`]/g, '').split('.').pop()
      : ''
    const label = target ? `${verb} ${target}` : `${verb} ${obj}`
    return label.length > 28 ? `${label.slice(0, 27)}…` : label
  }

  const firstWord = cleaned.match(/^([a-zA-Z]+)/)?.[1]?.toUpperCase()
  if (firstWord) return `${firstWord} draft`
  return 'AI Draft'
}

export function readSqlTabs(): SqlTab[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(TABS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (t): t is SqlTab =>
          Boolean(t) &&
          typeof t.id === 'string' &&
          typeof t.title === 'string' &&
          typeof t.sql === 'string'
      )
      .slice(0, 20)
  } catch {
    return []
  }
}

export function writeSqlTabs(tabs: SqlTab[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      TABS_STORAGE_KEY,
      JSON.stringify(tabs.slice(0, 20))
    )
  } catch {}
}

export function queueSqlDraft(draft: PendingSqlDraft): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify(draft))
  } catch {}
  window.dispatchEvent(new CustomEvent(SQL_DRAFT_EVENT, { detail: draft }))
}

export function consumePendingSqlDraft(): PendingSqlDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(PENDING_DRAFT_KEY)
    if (!raw) return null
    window.sessionStorage.removeItem(PENDING_DRAFT_KEY)
    const parsed = JSON.parse(raw) as Partial<PendingSqlDraft>
    if (typeof parsed.sql === 'string' && parsed.sql.trim()) {
      return {
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim()
            : 'AI Draft',
        sql: parsed.sql,
      }
    }
  } catch {}
  return null
}
