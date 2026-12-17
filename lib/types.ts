export type ExplorerSection =
  'data' | 'sql' | 'roles' | 'permissions' | 'functions' | 'types' | 'activity'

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
  viewDefinition?: string | null
  rlsEnabled?: boolean
  rlsForced?: boolean
  policies?: RlsPolicyInfo[]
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

export type RoleInfo = {
  name: string
  canLogin: boolean
  isSuperuser: boolean
  createDb: boolean
  createRole: boolean
  replication: boolean
  bypassRls: boolean
  connLimit: number
  validUntil: string | null
  memberOf: string[]
}

export type TableGrantInfo = {
  grantee: string
  schema: string
  table: string
  privileges: string[]
  grantable: boolean
}

export type SchemaGrantInfo = {
  schema: string
  owner: string
  acl: string[]
}

export type RlsPolicyInfo = {
  schema: string
  table: string
  name: string
  permissive: boolean
  roles: string[]
  command: string
  usingExpr: string | null
  withCheckExpr: string | null
}

export type RlsTableStatus = {
  schema: string
  table: string
  rlsEnabled: boolean
  rlsForced: boolean
  policyCount: number
}

export type PermissionsData = {
  tableGrants: TableGrantInfo[]
  schemaGrants: SchemaGrantInfo[]
  rlsPolicies: RlsPolicyInfo[]
  rlsTables: RlsTableStatus[]
}

export type FunctionInfo = {
  schema: string
  name: string
  kind: 'function' | 'procedure'
  language: string
  arguments: string
  returnType: string
  securityDefiner: boolean
  volatility: string
  definition: string | null
}

export type TriggerInfo = {
  schema: string
  table: string
  name: string
  timing: string
  events: string[]
  functionName: string
  enabled: boolean
}

export type FunctionsData = {
  functions: FunctionInfo[]
  triggers: TriggerInfo[]
}

export type CustomTypeInfo = {
  schema: string
  name: string
  kind: 'enum' | 'domain' | 'composite' | 'range'
  values: string[]
  definition: string | null
}

export type SequenceInfo = {
  schema: string
  name: string
  dataType: string
  lastValue: string | null
  incrementBy: string
  minValue: string
  maxValue: string
  cycle: boolean
}

export type TypesData = {
  types: CustomTypeInfo[]
  sequences: SequenceInfo[]
}

export type ConnectionActivityInfo = {
  pid: number
  user: string
  applicationName: string
  clientAddr: string
  state: string
  duration: string
  query: string
}

export type ExtensionInfo = {
  name: string
  version: string
  schema: string
  description: string | null
}

export type TableHealthInfo = {
  schema: string
  table: string
  liveTuples: number
  deadTuples: number
  seqScan: number
  idxScan: number
  lastVacuum: string | null
  lastAnalyze: string | null
}

export type ActivityData = {
  connections: ConnectionActivityInfo[]
  extensions: ExtensionInfo[]
  tableHealth: TableHealthInfo[]
}

export type SqlExecutionResult =
  | {
      ok: true
      command: string
      columns: string[]
      rows: Record<string, unknown>[]
      rowCount: number | null
      truncated: boolean
      durationMs: number
    }
  | {
      ok: false
      error: string
      durationMs: number
    }
