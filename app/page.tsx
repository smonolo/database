import { redirect } from 'next/navigation'
import { ConnectionError } from '@/components/ConnectionError'
import { ExplorerShell } from '@/components/ExplorerShell'
import { TableExplorer } from '@/components/TableExplorer'
import { getDatabaseUrl } from '@/lib/db'
import {
  getDatabaseOverview,
  getRelationData,
  getRelationStructure,
} from '@/lib/queries'
import { getSession } from '@/lib/session'
import type { DataFilter, FilterOperator } from '@/lib/types'

export const dynamic = 'force-dynamic'

const VALID_OPERATORS = new Set<FilterOperator>([
  'contains',
  'equals',
  'not_equals',
  'starts_with',
  'gt',
  'lt',
  'is_null',
  'is_not_null',
])

const VALID_PAGE_SIZES = new Set([25, 50, 100])
const MAX_PAGE = 100_000
const MAX_FILTER_VAL_LENGTH = 500

function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to reach database'
  // Redact any embedded postgres connection URIs so credentials can never leak
  return raw.replace(
    /postgres(?:ql)?:\/\/[^\s'"]+/gi,
    'postgresql://[redacted]'
  )
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function firstParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0]
  return val
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  if (!getDatabaseUrl()) {
    return <ConnectionError missingUrl />
  }

  const sp = await searchParams
  const includeSystem = false
  const requestedSchema = firstParam(sp.schema)
  const requestedTable = firstParam(sp.table)
  const tab = firstParam(sp.tab) === 'structure' ? 'structure' : 'data'

  const rawPage = Number(firstParam(sp.page))
  const page =
    Number.isFinite(rawPage) && rawPage >= 1
      ? Math.min(MAX_PAGE, Math.floor(rawPage))
      : 1

  const rawPageSize = Number(firstParam(sp.pageSize))
  const pageSize = VALID_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 50

  const sortColumn = firstParam(sp.sort)
  const sortDir = firstParam(sp.dir) === 'desc' ? 'desc' : 'asc'

  const filterCol = firstParam(sp.filterCol)
  const rawFilterOp = firstParam(sp.filterOp) as FilterOperator | undefined
  const rawFilterVal = firstParam(sp.filterVal)
  const filterVal =
    rawFilterVal !== undefined
      ? rawFilterVal.slice(0, MAX_FILTER_VAL_LENGTH)
      : undefined
  const filter: DataFilter | null =
    filterCol && rawFilterOp && VALID_OPERATORS.has(rawFilterOp)
      ? { column: filterCol, operator: rawFilterOp, value: filterVal }
      : null

  let overview
  try {
    overview = await getDatabaseOverview(false)
  } catch (err) {
    return <ConnectionError missingUrl={false} message={sanitizeDbError(err)} />
  }

  const schemaExists = overview.schemas.some(s => s.name === requestedSchema)
  const activeSchema =
    schemaExists && requestedSchema
      ? requestedSchema
      : overview.schemas.find(s => s.name === 'public')?.name ||
        overview.schemas[0]?.name ||
        'public'

  let structure = null
  let tableData = null

  if (requestedTable) {
    structure = await getRelationStructure(activeSchema, requestedTable, {
      includeDetails: tab === 'structure',
    })
    if (structure && tab === 'data') {
      tableData = await getRelationData({
        structure,
        page,
        pageSize,
        sortColumn,
        sortDir,
        filter,
      })
    }
  }

  return (
    <ExplorerShell
      overview={overview}
      activeSchema={activeSchema}
      activeTable={structure?.relation.name}
      includeSystem={includeSystem}
      userEmail={session.email}
    >
      {structure ? (
        <TableExplorer
          structure={structure}
          tab={tab}
          data={tableData}
          sortColumn={sortColumn}
          sortDir={sortDir}
          filter={filter}
          includeSystem={includeSystem}
        />
      ) : null}
    </ExplorerShell>
  )
}
