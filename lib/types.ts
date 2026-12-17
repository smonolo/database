export type RelationType = 'table' | 'view' | 'materialized_view'

export type ConnectionMeta = {
  host: string
  port: string
  database: string
  user: string
  ssl: boolean
}

export type DatabaseOverview = {
  meta: ConnectionMeta
  serverVersion: string
  totalSize: string
  schemas: SchemaSummary[]
  relations: RelationSummary[]
}

export type SchemaSummary = {
  name: string
  isSystem: boolean
  tableCount: number
  viewCount: number
}

export type RelationSummary = {
  schema: string
  name: string
  type: RelationType
  estimatedRows: number
  totalSize: string
  totalBytes: number
  columnCount: number
}

export type ForeignKeyRef = {
  schema: string
  table: string
  column: string
  constraintName: string
}

export type ColumnInfo = {
  name: string
  ordinalPosition: number
  dataType: string
  udtName: string
  isNullable: boolean
  defaultValue: string | null
  isPrimaryKey: boolean
  foreignKey: ForeignKeyRef | null
  comment: string | null
}

export type IndexInfo = {
  name: string
  isUnique: boolean
  isPrimary: boolean
  definition: string
  size: string
}

export type ConstraintInfo = {
  name: string
  type: 'PRIMARY KEY' | 'UNIQUE' | 'FOREIGN KEY' | 'CHECK' | 'OTHER'
  columns: string[]
  definition: string
  referencedSchema: string | null
  referencedTable: string | null
  referencedColumn: string | null
}

export type RelationStructure = {
  relation: RelationSummary
  columns: ColumnInfo[]
  indexes: IndexInfo[]
  constraints: ConstraintInfo[]
}

export type FilterOperator =
  | 'contains'
  | 'equals'
  | 'not_equals'
  | 'starts_with'
  | 'gt'
  | 'lt'
  | 'is_null'
  | 'is_not_null'

export type DataFilter = {
  column: string
  operator: FilterOperator
  value?: string
}

export type TableDataResult = {
  rows: Record<string, unknown>[]
  totalRows: number
  isEstimatedCount: boolean
  page: number
  pageSize: number
  totalPages: number
  durationMs: number
  filterError?: string
}
