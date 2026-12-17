'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ExternalLink, Plus, Search, Shield, Trash2 } from 'lucide-react'
import {
  createRlsPolicyAction,
  dropRlsPolicyAction,
  grantSchemaPrivilegesAction,
  grantTablePrivilegesAction,
  revokeTablePrivilegesAction,
  toggleTableRlsAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  PermissionsData,
  RlsPolicyInfo,
  RlsTableStatus,
  SchemaGrantInfo,
  TableGrantInfo,
} from '@/lib/types'
import { buildExplorerUrl, cn } from '@/lib/utils'

const TABLE_PRIVS = [
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'TRUNCATE',
  'REFERENCES',
  'TRIGGER',
]

const POLICY_CMDS = ['ALL', 'SELECT', 'INSERT', 'UPDATE', 'DELETE']

type PermissionsSectionProps = {
  data: PermissionsData
  sub?: string
}

type InspectedItem =
  | { kind: 'table-grant'; item: TableGrantInfo }
  | { kind: 'schema-grant'; item: SchemaGrantInfo }
  | { kind: 'rls-policy'; item: RlsPolicyInfo }
  | { kind: 'rls-table'; item: RlsTableStatus }

export function PermissionsSection({
  data,
  sub = 'tables',
}: PermissionsSectionProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [inspected, setInspected] = useState<InspectedItem | null>(null)
  const [createDrawer, setCreateDrawer] = useState<
    null | 'table-grant' | 'schema-grant' | 'rls-policy'
  >(null)
  const [confirmAction, setConfirmAction] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Table grant form
  const [tgRole, setTgRole] = useState('')
  const [tgSchema, setTgSchema] = useState('public')
  const [tgTable, setTgTable] = useState('')
  const [tgPrivs, setTgPrivs] = useState<string[]>(['SELECT'])
  const [tgGrantOpt, setTgGrantOpt] = useState(false)

  // Schema grant form
  const [sgRole, setSgRole] = useState('')
  const [sgSchema, setSgSchema] = useState('public')
  const [sgPrivs, setSgPrivs] = useState<string[]>(['USAGE'])

  // RLS policy form
  const [polSchema, setPolSchema] = useState('public')
  const [polTable, setPolTable] = useState('')
  const [polName, setPolName] = useState('')
  const [polPermissive, setPolPermissive] = useState(true)
  const [polCmd, setPolCmd] = useState('SELECT')
  const [polRoles, setPolRoles] = useState('PUBLIC')
  const [polUsing, setPolUsing] = useState('')
  const [polCheck, setPolCheck] = useState('')

  const q = query.trim().toLowerCase()

  const filteredTables = useMemo(() => {
    if (!q) return data.tableGrants
    return data.tableGrants.filter(
      g =>
        g.grantee.toLowerCase().includes(q) ||
        g.table.toLowerCase().includes(q) ||
        g.schema.toLowerCase().includes(q) ||
        g.privileges.some(p => p.toLowerCase().includes(q))
    )
  }, [data.tableGrants, q])

  const filteredSchemas = useMemo(() => {
    if (!q) return data.schemaGrants
    return data.schemaGrants.filter(
      s =>
        s.schema.toLowerCase().includes(q) ||
        s.owner.toLowerCase().includes(q) ||
        s.acl.some(a => a.toLowerCase().includes(q))
    )
  }, [data.schemaGrants, q])

  const filteredPolicies = useMemo(() => {
    if (!q) return data.rlsPolicies
    return data.rlsPolicies.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.table.toLowerCase().includes(q) ||
        p.schema.toLowerCase().includes(q) ||
        p.roles.some(r => r.toLowerCase().includes(q))
    )
  }, [data.rlsPolicies, q])

  const filteredRlsTables = useMemo(() => {
    if (!q) return data.rlsTables
    return data.rlsTables.filter(
      t =>
        t.table.toLowerCase().includes(q) || t.schema.toLowerCase().includes(q)
    )
  }, [data.rlsTables, q])

  const isSchemas = sub === 'schemas'
  const isRls = sub === 'rls'
  const count = isRls
    ? filteredPolicies.length
    : isSchemas
      ? filteredSchemas.length
      : filteredTables.length

  const title = isRls
    ? 'Row-Level Security'
    : isSchemas
      ? 'Schema grants'
      : 'Table grants'

  const closeAll = () => {
    setInspected(null)
    setCreateDrawer(null)
    setConfirmAction(false)
    setError(null)
  }

  const openInspector = (next: InspectedItem) => {
    setCreateDrawer(null)
    setConfirmAction(false)
    setError(null)
    setInspected(next)
  }

  const handleGrantTable = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await grantTablePrivilegesAction({
      grantee: tgRole,
      schema: tgSchema,
      table: tgTable,
      privileges: tgPrivs,
      withGrantOption: tgGrantOpt,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleRevokeTable = async (
    grantee: string,
    schema: string,
    table: string
  ) => {
    setBusy(true)
    setError(null)
    const res = await revokeTablePrivilegesAction({ grantee, schema, table })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleGrantSchema = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await grantSchemaPrivilegesAction({
      grantee: sgRole,
      schema: sgSchema,
      privileges: sgPrivs,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleToggleRls = async (
    schema: string,
    table: string,
    enabled: boolean
  ) => {
    setBusy(true)
    setError(null)
    const res = await toggleTableRlsAction({ schema, table, enabled })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setInspected(prev =>
      prev?.kind === 'rls-table'
        ? { kind: 'rls-table', item: { ...prev.item, rlsEnabled: enabled } }
        : prev
    )
    router.refresh()
  }

  const handleCreatePolicy = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createRlsPolicyAction({
      schema: polSchema,
      table: polTable,
      name: polName,
      permissive: polPermissive,
      command: polCmd,
      roles: polRoles
        .split(',')
        .map(r => r.trim())
        .filter(Boolean),
      usingExpr: polUsing || undefined,
      withCheckExpr: polCheck || undefined,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleDropPolicy = async (
    schema: string,
    table: string,
    name: string
  ) => {
    setBusy(true)
    setError(null)
    const res = await dropRlsPolicyAction({ schema, table, name })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full flex-col gap-4">
        <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">{title}</h1>
              <Badge variant="muted" className="tabular-nums">
                {count}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-60 sm:flex-none">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder"
                  strokeWidth={1.75}
                />
                <Input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={
                    isRls
                      ? 'Search policies or tables…'
                      : isSchemas
                        ? 'Search schemas or owners…'
                        : 'Search role, table, or grant…'
                  }
                  className="h-9 rounded-[0.625rem] bg-canvas pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
                />
              </div>
              <Button
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  setInspected(null)
                  setConfirmAction(false)
                  setError(null)
                  setCreateDrawer(
                    isRls
                      ? 'rls-policy'
                      : isSchemas
                        ? 'schema-grant'
                        : 'table-grant'
                  )
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                {isRls ? 'New policy' : 'Grant'}
              </Button>
            </div>
          </div>

          {isRls ? (
            filteredPolicies.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-muted">
                No RLS policies defined.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredPolicies.map(pol => {
                  const key = `pol:${pol.schema}.${pol.table}.${pol.name}`
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        openInspector({ kind: 'rls-policy', item: pol })
                      }
                      className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[13px] font-medium text-fg">
                            {pol.name}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {pol.command}
                          </Badge>
                          <Badge variant="muted" className="text-[10px]">
                            {pol.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'}
                          </Badge>
                          {pol.roles.length > 0 ? (
                            <span className="font-mono text-[11.5px] text-muted">
                              roles: {pol.roles.join(', ')}
                            </span>
                          ) : null}
                        </div>
                        <span className="font-mono text-[12px] text-muted">
                          {pol.schema}.{pol.table}
                        </span>
                      </div>
                      {pol.usingExpr ? (
                        <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                          USING ({pol.usingExpr})
                        </code>
                      ) : null}
                      {pol.withCheckExpr ? (
                        <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                          WITH CHECK ({pol.withCheckExpr})
                        </code>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )
          ) : isSchemas ? (
            filteredSchemas.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No schema grants found.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredSchemas.map(item => (
                  <button
                    key={item.schema}
                    type="button"
                    onClick={() =>
                      openInspector({ kind: 'schema-grant', item })
                    }
                    className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[13px] font-medium text-fg">
                        {item.schema}
                      </span>
                      <span className="font-mono text-[12px] text-muted">
                        owner: <span className="text-fg">{item.owner}</span>
                      </span>
                    </div>
                    {item.acl.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {item.acl.map((entry, idx) => (
                          <Badge
                            key={idx}
                            variant="outline"
                            className="font-mono text-[11px]"
                          >
                            {entry}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[12px] text-placeholder">
                        Default privileges
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )
          ) : filteredTables.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              No table grants found.
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border sm:hidden">
                {filteredTables.map(g => (
                  <li key={`tg:${g.grantee}:${g.schema}.${g.table}`}>
                    <button
                      type="button"
                      onClick={() =>
                        openInspector({ kind: 'table-grant', item: g })
                      }
                      className="flex w-full flex-col gap-2 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[13px] font-medium text-fg">
                          {g.grantee}
                        </span>
                        <span className="truncate font-mono text-[12px] text-muted">
                          {g.schema}.{g.table}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {g.privileges.map(p => (
                          <Badge
                            key={p}
                            variant="outline"
                            className="text-[10px]"
                          >
                            {p}
                          </Badge>
                        ))}
                        {g.grantable ? (
                          <Badge variant="default" className="text-[10px]">
                            GRANT OPTION
                          </Badge>
                        ) : null}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-border bg-canvas/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                      <th className="px-4 py-2.5">Role / Grantee</th>
                      <th className="px-4 py-2.5">Table</th>
                      <th className="px-4 py-2.5">Privileges</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredTables.map(g => {
                      const key = `tg:${g.grantee}:${g.schema}.${g.table}`
                      return (
                        <tr
                          key={key}
                          onClick={() =>
                            openInspector({ kind: 'table-grant', item: g })
                          }
                          className="cursor-pointer transition-colors hover:bg-surface-hover"
                        >
                          <td className="px-4 py-3 font-mono font-medium text-fg">
                            {g.grantee}
                          </td>
                          <td className="px-4 py-3 font-mono text-fg">
                            {g.schema}.{g.table}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {g.privileges.map(p => (
                                <Badge
                                  key={p}
                                  variant="outline"
                                  className="text-[10px]"
                                >
                                  {p}
                                </Badge>
                              ))}
                              {g.grantable ? (
                                <Badge
                                  variant="default"
                                  className="text-[10px]"
                                >
                                  GRANT OPTION
                                </Badge>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {isRls && filteredRlsTables.length > 0 ? (
          <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-[14px] font-semibold text-fg">
                RLS status by table
              </h2>
              <Badge variant="muted" className="tabular-nums">
                {filteredRlsTables.length}
              </Badge>
            </div>
            <div className="divide-y divide-border">
              {filteredRlsTables.map(t => (
                <button
                  key={`${t.schema}.${t.table}`}
                  type="button"
                  onClick={() => openInspector({ kind: 'rls-table', item: t })}
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-surface-hover"
                >
                  <span className="font-mono text-[12.5px] font-medium text-fg">
                    {t.schema}.{t.table}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={t.rlsEnabled ? 'solid' : 'muted'}
                      className="text-[10px]"
                    >
                      {t.rlsEnabled ? 'ENABLED' : 'DISABLED'}
                    </Badge>
                    <span className="font-mono text-[11.5px] text-muted tabular-nums">
                      {t.policyCount}{' '}
                      {t.policyCount === 1 ? 'policy' : 'policies'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* Inspector Drawer */}
      <ItemDrawer
        open={Boolean(inspected)}
        onClose={closeAll}
        title={
          inspected?.kind === 'table-grant'
            ? 'Table grant'
            : inspected?.kind === 'schema-grant'
              ? 'Schema grant'
              : inspected?.kind === 'rls-policy'
                ? 'RLS policy'
                : 'Table RLS status'
        }
        subtitle={
          inspected?.kind === 'table-grant'
            ? `${inspected.item.grantee} → ${inspected.item.schema}.${inspected.item.table}`
            : inspected?.kind === 'schema-grant'
              ? inspected.item.schema
              : inspected?.kind === 'rls-policy'
                ? `${inspected.item.schema}.${inspected.item.table}`
                : inspected?.kind === 'rls-table'
                  ? `${inspected.item.schema}.${inspected.item.table}`
                  : undefined
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          inspected?.kind === 'table-grant' ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.item.schema,
                  table: inspected.item.table,
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open table
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label="Revoke all privileges"
                title="Revoke all privileges"
                disabled={busy}
                onClick={() => {
                  setConfirmAction(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : inspected?.kind === 'schema-grant' ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.item.schema,
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open schema
              </Link>
              <Button
                size="xs"
                className="h-8 sm:h-7"
                onClick={() => {
                  setSgSchema(inspected.item.schema)
                  setInspected(null)
                  setError(null)
                  setCreateDrawer('schema-grant')
                }}
              >
                <Plus className="size-3" strokeWidth={2} />
                Grant privileges
              </Button>
            </>
          ) : inspected?.kind === 'rls-policy' ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.item.schema,
                  table: inspected.item.table,
                  tab: 'structure',
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open table
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Drop policy ${inspected.item.name}`}
                title="Drop policy"
                disabled={busy}
                onClick={() => {
                  setConfirmAction(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : inspected?.kind === 'rls-table' ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.item.schema,
                  table: inspected.item.table,
                  tab: 'structure',
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open table
              </Link>
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                onClick={() => {
                  setPolSchema(inspected.item.schema)
                  setPolTable(inspected.item.table)
                  setInspected(null)
                  setError(null)
                  setCreateDrawer('rls-policy')
                }}
              >
                <Plus className="size-3" strokeWidth={2} />
                New policy
              </Button>
              <Button
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() =>
                  void handleToggleRls(
                    inspected.item.schema,
                    inspected.item.table,
                    !inspected.item.rlsEnabled
                  )
                }
              >
                <Shield className="size-3" strokeWidth={1.75} />
                {inspected.item.rlsEnabled ? 'Disable RLS' : 'Enable RLS'}
              </Button>
            </>
          ) : undefined
        }
        confirmBanner={
          confirmAction && inspected?.kind === 'table-grant'
            ? {
                message: `Revoke all privileges for "${inspected.item.grantee}" on ${inspected.item.schema}.${inspected.item.table}?`,
                confirmLabel: 'Revoke all',
                onCancel: () => setConfirmAction(false),
                onConfirm: () =>
                  void handleRevokeTable(
                    inspected.item.grantee,
                    inspected.item.schema,
                    inspected.item.table
                  ),
              }
            : confirmAction && inspected?.kind === 'rls-policy'
              ? {
                  message: `Drop policy "${inspected.item.name}" permanently?`,
                  confirmLabel: 'Drop policy',
                  onCancel: () => setConfirmAction(false),
                  onConfirm: () =>
                    void handleDropPolicy(
                      inspected.item.schema,
                      inspected.item.table,
                      inspected.item.name
                    ),
                }
              : null
        }
      >
        {inspected?.kind === 'table-grant' ? (
          <DetailList>
            <DetailRow label="Role / Grantee">
              <span className="font-mono font-medium">
                {inspected.item.grantee}
              </span>
            </DetailRow>
            <DetailRow label="Table">
              <span className="font-mono">
                {inspected.item.schema}.{inspected.item.table}
              </span>
            </DetailRow>
            <DetailRow label="Privileges">
              <div className="flex flex-wrap gap-1.5">
                {inspected.item.privileges.map(p => (
                  <Badge key={p} variant="outline" className="text-[10.5px]">
                    {p}
                  </Badge>
                ))}
              </div>
            </DetailRow>
            <DetailRow label="Grant option">
              <Badge variant={inspected.item.grantable ? 'default' : 'muted'}>
                {inspected.item.grantable ? 'WITH GRANT OPTION' : 'No'}
              </Badge>
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'schema-grant' ? (
          <DetailList>
            <DetailRow label="Schema">
              <span className="font-mono font-medium">
                {inspected.item.schema}
              </span>
            </DetailRow>
            <DetailRow label="Owner">
              <span className="font-mono">{inspected.item.owner}</span>
            </DetailRow>
            <DetailRow label="ACL entries">
              {inspected.item.acl.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {inspected.item.acl.map((entry, idx) => (
                    <Badge
                      key={idx}
                      variant="outline"
                      className="font-mono text-[11px]"
                    >
                      {entry}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted">Default privileges</span>
              )}
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'rls-policy' ? (
          <DetailList>
            <DetailRow label="Policy name">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Table">
              <span className="font-mono">
                {inspected.item.schema}.{inspected.item.table}
              </span>
            </DetailRow>
            <DetailRow label="Command & Mode">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline">{inspected.item.command}</Badge>
                <Badge variant="muted">
                  {inspected.item.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'}
                </Badge>
              </div>
            </DetailRow>
            <DetailRow label="Roles">
              {inspected.item.roles.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {inspected.item.roles.map(r => (
                    <Badge
                      key={r}
                      variant="muted"
                      className="font-mono text-[11px]"
                    >
                      {r}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="font-mono text-muted">PUBLIC</span>
              )}
            </DetailRow>
            {inspected.item.usingExpr ? (
              <DetailRow label="USING expression">
                <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] text-fg">
                  <code>{inspected.item.usingExpr}</code>
                </pre>
              </DetailRow>
            ) : null}
            {inspected.item.withCheckExpr ? (
              <DetailRow label="WITH CHECK expression">
                <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] text-fg">
                  <code>{inspected.item.withCheckExpr}</code>
                </pre>
              </DetailRow>
            ) : null}
          </DetailList>
        ) : inspected?.kind === 'rls-table' ? (
          <DetailList>
            <DetailRow label="Table">
              <span className="font-mono font-medium">
                {inspected.item.schema}.{inspected.item.table}
              </span>
            </DetailRow>
            <DetailRow label="Row-Level Security">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={inspected.item.rlsEnabled ? 'solid' : 'muted'}>
                  {inspected.item.rlsEnabled ? 'ENABLED' : 'DISABLED'}
                </Badge>
                {inspected.item.rlsForced ? (
                  <Badge variant="outline">FORCED</Badge>
                ) : null}
              </div>
            </DetailRow>
            <DetailRow label="Policies">
              <span className="font-mono tabular-nums">
                {inspected.item.policyCount}
              </span>
            </DetailRow>
          </DetailList>
        ) : null}
      </ItemDrawer>

      {/* Create Grant / Policy Drawer */}
      <ItemDrawer
        open={Boolean(createDrawer)}
        onClose={closeAll}
        title={
          createDrawer === 'table-grant'
            ? 'Grant table privileges'
            : createDrawer === 'schema-grant'
              ? 'Grant schema privileges'
              : 'New RLS policy'
        }
        size="md"
        busy={busy}
        error={error}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={closeAll}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="permissions-create-form"
              disabled={busy}
            >
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <form
          id="permissions-create-form"
          onSubmit={e =>
            void (createDrawer === 'table-grant'
              ? handleGrantTable(e)
              : createDrawer === 'schema-grant'
                ? handleGrantSchema(e)
                : handleCreatePolicy(e))
          }
          className="flex flex-col gap-4"
        >
          {createDrawer === 'table-grant' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Role / Grantee (or PUBLIC)
                </label>
                <Input
                  required
                  value={tgRole}
                  onChange={e => setTgRole(e.target.value)}
                  placeholder="app_user"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Schema
                  </label>
                  <Input
                    required
                    value={tgSchema}
                    onChange={e => setTgSchema(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Table
                  </label>
                  <Input
                    required
                    value={tgTable}
                    onChange={e => setTgTable(e.target.value)}
                    placeholder="users"
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[12px] font-medium text-muted">
                  Privileges
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {TABLE_PRIVS.map(p => (
                    <label
                      key={p}
                      className="flex cursor-pointer items-center gap-2 rounded-[0.625rem] border border-border bg-canvas px-3 py-2 font-mono text-[12px] text-fg"
                    >
                      <input
                        type="checkbox"
                        checked={tgPrivs.includes(p)}
                        onChange={e =>
                          setTgPrivs(prev =>
                            e.target.checked
                              ? [...prev, p]
                              : prev.filter(x => x !== p)
                          )
                        }
                        className="size-3.5 rounded accent-fg"
                      />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-fg">
                <input
                  type="checkbox"
                  checked={tgGrantOpt}
                  onChange={e => setTgGrantOpt(e.target.checked)}
                  className="size-3.5 rounded accent-fg"
                />
                WITH GRANT OPTION
              </label>
            </>
          ) : createDrawer === 'schema-grant' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Role / Grantee (or PUBLIC)
                </label>
                <Input
                  required
                  value={sgRole}
                  onChange={e => setSgRole(e.target.value)}
                  placeholder="app_user"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Schema
                </label>
                <Input
                  required
                  value={sgSchema}
                  onChange={e => setSgSchema(e.target.value)}
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="flex gap-2">
                {['USAGE', 'CREATE'].map(p => (
                  <label
                    key={p}
                    className="flex flex-1 cursor-pointer items-center gap-2 rounded-[0.625rem] border border-border bg-canvas px-3 py-2 font-mono text-[12px] text-fg"
                  >
                    <input
                      type="checkbox"
                      checked={sgPrivs.includes(p)}
                      onChange={e =>
                        setSgPrivs(prev =>
                          e.target.checked
                            ? [...prev, p]
                            : prev.filter(x => x !== p)
                        )
                      }
                      className="size-3.5 rounded accent-fg"
                    />
                    {p}
                  </label>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Schema
                  </label>
                  <Input
                    required
                    value={polSchema}
                    onChange={e => setPolSchema(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Table
                  </label>
                  <Input
                    required
                    value={polTable}
                    onChange={e => setPolTable(e.target.value)}
                    placeholder="users"
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Policy name
                </label>
                <Input
                  required
                  value={polName}
                  onChange={e => setPolName(e.target.value)}
                  placeholder="users_select_own"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Command
                  </label>
                  <select
                    value={polCmd}
                    onChange={e => setPolCmd(e.target.value)}
                    className="h-9 rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none sm:text-[13px]"
                  >
                    {POLICY_CMDS.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Mode
                  </label>
                  <select
                    value={polPermissive ? 'permissive' : 'restrictive'}
                    onChange={e =>
                      setPolPermissive(e.target.value === 'permissive')
                    }
                    className="h-9 rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none sm:text-[13px]"
                  >
                    <option value="permissive">PERMISSIVE</option>
                    <option value="restrictive">RESTRICTIVE</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Roles (comma-separated, or PUBLIC)
                </label>
                <Input
                  value={polRoles}
                  onChange={e => setPolRoles(e.target.value)}
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  USING expression (optional)
                </label>
                <Input
                  value={polUsing}
                  onChange={e => setPolUsing(e.target.value)}
                  placeholder="user_id = current_user"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  WITH CHECK expression (optional)
                </label>
                <Input
                  value={polCheck}
                  onChange={e => setPolCheck(e.target.value)}
                  placeholder="user_id = current_user"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
            </>
          )}
        </form>
      </ItemDrawer>
    </div>
  )
}
