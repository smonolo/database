import { notFound, redirect } from 'next/navigation'
import { DatabaseOverview } from '@/components/DatabaseOverview'
import { TableExplorer } from '@/components/TableExplorer'
import { ActivitySection } from '@/components/sections/ActivitySection'
import { FunctionsSection } from '@/components/sections/FunctionsSection'
import { PermissionsSection } from '@/components/sections/PermissionsSection'
import { RolesSection } from '@/components/sections/RolesSection'
import { SqlConsoleSection } from '@/components/sections/SqlConsoleSection'
import { TypesSection } from '@/components/sections/TypesSection'
import {
  getDatabaseOverview,
  getRelationData,
  getRelationStructure,
} from '@/lib/queries'
import {
  getActivityData,
  getFunctionsData,
  getPermissionsData,
  getRolesData,
  getTypesData,
} from '@/lib/sections'
import { getSession } from '@/lib/session'
import type { DataFilter, ExplorerSection, FilterOperator } from '@/lib/types'

export const dynamic = 'force-dynamic'

const VALID_SECTIONS = new Set<ExplorerSection>([
  'data',
  'sql',
  'roles',
  'permissions',
  'functions',
  'types',
  'activity',
])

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

type Params = Promise<{ section: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

function firstParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0]
  return val
}

export default async function SectionPage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  const { section } = await params
  if (!VALID_SECTIONS.has(section as ExplorerSection)) {
    notFound()
  }
  const activeSection = section as ExplorerSection

  const sp = await searchParams
  const includeSystem = false
  const activeSub = firstParam(sp.sub)

  if (activeSection === 'sql') {
    return <SqlConsoleSection />
  }

  if (activeSection === 'roles') {
    const roles = await getRolesData()
    return <RolesSection roles={roles} sub={activeSub} />
  }

  if (activeSection === 'permissions') {
    const data = await getPermissionsData()
    return <PermissionsSection data={data} sub={activeSub} />
  }

  if (activeSection === 'functions') {
    const data = await getFunctionsData()
    return <FunctionsSection data={data} sub={activeSub} />
  }

  if (activeSection === 'types') {
    const data = await getTypesData()
    return <TypesSection data={data} sub={activeSub} />
  }

  const overview = await getDatabaseOverview(false)

  if (activeSection === 'activity') {
    const data = await getActivityData()
    return (
      <ActivitySection
        data={data}
        relations={overview.relations}
        totalDatabaseSize={overview.totalSize}
        sub={activeSub}
      />
    )
  }

  // Data section
  const requestedSchema = firstParam(sp.schema)
  const requestedTable = firstParam(sp.table)
  const schemaExists = overview.schemas.some(s => s.name === requestedSchema)
  const activeSchema =
    schemaExists && requestedSchema
      ? requestedSchema
      : overview.schemas.find(s => s.name === 'public')?.name ||
        overview.schemas[0]?.name ||
        'public'

  if (!requestedTable) {
    return (
      <DatabaseOverview
        overview={overview}
        activeSchema={activeSchema}
        includeSystem={includeSystem}
      />
    )
  }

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

  const filters: DataFilter[] = []
  const rawFiltersJson = firstParam(sp.filters)
  if (rawFiltersJson) {
    try {
      const parsed = JSON.parse(rawFiltersJson)
      if (Array.isArray(parsed)) {
        for (const item of parsed.slice(0, 5)) {
          if (
            item &&
            typeof item.column === 'string' &&
            typeof item.operator === 'string' &&
            VALID_OPERATORS.has(item.operator as FilterOperator)
          ) {
            filters.push({
              column: item.column,
              operator: item.operator as FilterOperator,
              value:
                typeof item.value === 'string'
                  ? item.value.slice(0, MAX_FILTER_VAL_LENGTH)
                  : undefined,
            })
          }
        }
      }
    } catch {}
  } else {
    const filterCol = firstParam(sp.filterCol)
    const rawFilterOp = firstParam(sp.filterOp) as FilterOperator | undefined
    const rawFilterVal = firstParam(sp.filterVal)
    const filterVal =
      rawFilterVal !== undefined
        ? rawFilterVal.slice(0, MAX_FILTER_VAL_LENGTH)
        : undefined
    if (filterCol && rawFilterOp && VALID_OPERATORS.has(rawFilterOp)) {
      filters.push({
        column: filterCol,
        operator: rawFilterOp,
        value: filterVal,
      })
    }
  }

  const structure = await getRelationStructure(activeSchema, requestedTable, {
    includeDetails: tab === 'structure',
  })

  if (!structure) {
    return (
      <DatabaseOverview
        overview={overview}
        activeSchema={activeSchema}
        includeSystem={includeSystem}
      />
    )
  }

  const tableData =
    tab === 'data'
      ? await getRelationData({
          structure,
          page,
          pageSize,
          sortColumn,
          sortDir,
          filters,
        })
      : null

  return (
    <TableExplorer
      structure={structure}
      tab={tab}
      data={tableData}
      sortColumn={sortColumn}
      sortDir={sortDir}
      filters={filters}
      includeSystem={includeSystem}
    />
  )
}
