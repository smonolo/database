'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import {
  createRoleAction,
  dropRoleAction,
  updateRoleAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { RoleInfo } from '@/lib/types'

type RolesSectionProps = {
  roles: RoleInfo[]
  sub?: string
}

type RoleDraft = {
  mode: 'create' | 'edit'
  name: string
  password: string
  canLogin: boolean
  isSuperuser: boolean
  createDb: boolean
  createRole: boolean
  replication: boolean
  bypassRls: boolean
  connLimit: string
  validUntil: string
  memberOf: string
  previousMemberOf: string[]
}

function emptyDraft(): RoleDraft {
  return {
    mode: 'create',
    name: '',
    password: '',
    canLogin: true,
    isSuperuser: false,
    createDb: false,
    createRole: false,
    replication: false,
    bypassRls: false,
    connLimit: '-1',
    validUntil: '',
    memberOf: '',
    previousMemberOf: [],
  }
}

function draftFromRole(role: RoleInfo): RoleDraft {
  return {
    mode: 'edit',
    name: role.name,
    password: '',
    canLogin: role.canLogin,
    isSuperuser: role.isSuperuser,
    createDb: role.createDb,
    createRole: role.createRole,
    replication: role.replication,
    bypassRls: role.bypassRls,
    connLimit: String(role.connLimit),
    validUntil: role.validUntil ? role.validUntil.slice(0, 10) : '',
    memberOf: role.memberOf.join(', '),
    previousMemberOf: role.memberOf,
  }
}

function roleBadges(role: RoleInfo): { label: string; solid?: boolean }[] {
  const out: { label: string; solid?: boolean }[] = []
  if (role.isSuperuser) out.push({ label: 'SUPERUSER', solid: true })
  if (role.canLogin) out.push({ label: 'LOGIN' })
  if (role.createDb) out.push({ label: 'CREATEDB' })
  if (role.createRole) out.push({ label: 'CREATEROLE' })
  if (role.replication) out.push({ label: 'REPLICATION' })
  if (role.bypassRls) out.push({ label: 'BYPASSRLS' })
  return out
}

export function RolesSection({ roles, sub = 'all' }: RolesSectionProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [draft, setDraft] = useState<RoleDraft | null>(null)
  const [confirmDrop, setConfirmDrop] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return roles.filter(r => {
      if (sub === 'login' && !r.canLogin) return false
      if (sub === 'groups' && r.canLogin) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.memberOf.some(m => m.toLowerCase().includes(q))
      )
    })
  }, [roles, sub, query])

  const selectedRole = useMemo(
    () =>
      selectedName ? (roles.find(r => r.name === selectedName) ?? null) : null,
    [roles, selectedName]
  )

  const title =
    sub === 'login'
      ? 'Login users'
      : sub === 'groups'
        ? 'Group roles'
        : 'All roles'

  const closeAll = () => {
    setSelectedName(null)
    setDraft(null)
    setConfirmDrop(false)
    setError(null)
  }

  const openInspector = (role: RoleInfo) => {
    setDraft(null)
    setConfirmDrop(false)
    setError(null)
    setSelectedName(role.name)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    setBusy(true)
    setError(null)

    const memberOf = draft.memberOf
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    const parsedLimit = Number(draft.connLimit)
    const connLimit = Number.isFinite(parsedLimit) ? parsedLimit : -1

    const payload = {
      name: draft.name.trim(),
      password: draft.password || undefined,
      canLogin: draft.canLogin,
      isSuperuser: draft.isSuperuser,
      createDb: draft.createDb,
      createRole: draft.createRole,
      replication: draft.replication,
      bypassRls: draft.bypassRls,
      connLimit,
      validUntil: draft.validUntil.trim() || null,
      memberOf,
    }

    const res =
      draft.mode === 'create'
        ? await createRoleAction(payload)
        : await updateRoleAction({
            ...payload,
            previousMemberOf: draft.previousMemberOf,
          })

    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    const mode = draft.mode
    setDraft(null)
    if (mode === 'create') {
      setSelectedName(null)
    }
    router.refresh()
  }

  const handleDrop = async (name: string) => {
    setBusy(true)
    setError(null)
    const res = await dropRoleAction(name)
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const drawerOpen = Boolean(draft || selectedRole)

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full flex-col gap-3">
        <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">{title}</h1>
              <Badge variant="muted" className="tabular-nums">
                {filtered.length}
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
                  placeholder="Search roles…"
                  className="h-9 rounded-[0.625rem] bg-canvas pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
                />
              </div>
              <Button
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  setSelectedName(null)
                  setConfirmDrop(false)
                  setError(null)
                  setDraft(emptyDraft())
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                New role
              </Button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              No roles found.
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border sm:hidden">
                {filtered.map(role => {
                  const badges = roleBadges(role)
                  return (
                    <li key={role.name}>
                      <button
                        type="button"
                        onClick={() => openInspector(role)}
                        className="flex w-full flex-col gap-2 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[13px] font-medium text-fg">
                            {role.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11.5px] text-muted tabular-nums">
                            {role.connLimit < 0
                              ? '∞'
                              : `${role.connLimit} conns`}
                          </span>
                        </div>
                        {badges.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {badges.map(b => (
                              <Badge
                                key={b.label}
                                variant={b.solid ? 'solid' : 'outline'}
                                className="text-[10px]"
                              >
                                {b.label}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                        {role.memberOf.length > 0 ? (
                          <div className="font-mono text-[11.5px] text-muted">
                            Member of: {role.memberOf.join(', ')}
                          </div>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-border bg-canvas/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Attributes</th>
                      <th className="px-4 py-2.5">Member of</th>
                      <th className="px-4 py-2.5 text-right">Conn limit</th>
                      <th className="px-4 py-2.5">Valid until</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map(role => {
                      const badges = roleBadges(role)
                      return (
                        <tr
                          key={role.name}
                          onClick={() => openInspector(role)}
                          className="cursor-pointer transition-colors hover:bg-surface-hover"
                        >
                          <td className="px-4 py-3 font-mono font-medium text-fg">
                            {role.name}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {badges.length === 0 ? (
                                <span className="text-placeholder">—</span>
                              ) : (
                                badges.map(b => (
                                  <Badge
                                    key={b.label}
                                    variant={b.solid ? 'solid' : 'outline'}
                                    className="text-[10px]"
                                  >
                                    {b.label}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-muted">
                            {role.memberOf.length > 0
                              ? role.memberOf.join(', ')
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                            {role.connLimit < 0 ? '∞' : role.connLimit}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-muted">
                            {role.validUntil
                              ? role.validUntil.slice(0, 10)
                              : '—'}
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
      </div>

      {/* Role Inspector / Create / Edit Drawer */}
      <ItemDrawer
        open={drawerOpen}
        onClose={() => {
          if (draft && draft.mode === 'edit' && selectedRole) {
            setDraft(null)
            setError(null)
          } else {
            closeAll()
          }
        }}
        title={
          draft
            ? draft.mode === 'create'
              ? 'New role'
              : 'Edit role'
            : 'Role details'
        }
        subtitle={
          draft
            ? draft.mode === 'edit'
              ? draft.name
              : undefined
            : selectedRole?.name
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          !draft && selectedRole ? (
            <>
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() => {
                  setConfirmDrop(false)
                  setError(null)
                  setDraft(draftFromRole(selectedRole))
                }}
              >
                <Pencil className="size-3" strokeWidth={1.75} />
                Edit
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Delete ${selectedRole.name}`}
                title="Drop role"
                disabled={busy}
                onClick={() => {
                  setConfirmDrop(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : undefined
        }
        confirmBanner={
          !draft && selectedRole && confirmDrop
            ? {
                message: `Drop role "${selectedRole.name}" permanently?`,
                confirmLabel: 'Drop role',
                onCancel: () => setConfirmDrop(false),
                onConfirm: () => void handleDrop(selectedRole.name),
              }
            : null
        }
        footer={
          draft ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (draft.mode === 'edit' && selectedRole) {
                    setDraft(null)
                    setError(null)
                  } else {
                    closeAll()
                  }
                }}
              >
                Cancel
              </Button>
              <Button type="submit" form="role-editor-form" disabled={busy}>
                {busy
                  ? 'Saving…'
                  : draft.mode === 'create'
                    ? 'Create role'
                    : 'Save changes'}
              </Button>
            </>
          ) : undefined
        }
      >
        {draft ? (
          <form
            id="role-editor-form"
            onSubmit={e => void handleSave(e)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Role name
              </label>
              <Input
                required
                disabled={draft.mode === 'edit'}
                value={draft.name}
                onChange={e => setDraft({ ...draft, name: e.target.value })}
                placeholder="app_readonly"
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                {draft.mode === 'create'
                  ? 'Password (optional)'
                  : 'New password (leave blank to keep)'}
              </label>
              <Input
                type="password"
                value={draft.password}
                onChange={e => setDraft({ ...draft, password: e.target.value })}
                placeholder="••••••••"
                className="h-9 bg-canvas text-[16px] sm:text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-medium text-muted">
                Attributes
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['canLogin', 'LOGIN'],
                    ['isSuperuser', 'SUPERUSER'],
                    ['createDb', 'CREATEDB'],
                    ['createRole', 'CREATEROLE'],
                    ['replication', 'REPLICATION'],
                    ['bypassRls', 'BYPASSRLS'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-[0.625rem] border border-border bg-canvas px-3 py-2 font-mono text-[12px] text-fg"
                  >
                    <input
                      type="checkbox"
                      checked={draft[key]}
                      onChange={e =>
                        setDraft({ ...draft, [key]: e.target.checked })
                      }
                      className="size-3.5 rounded accent-fg"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Conn limit (-1 = ∞)
                </label>
                <Input
                  type="number"
                  value={draft.connLimit}
                  onChange={e =>
                    setDraft({ ...draft, connLimit: e.target.value })
                  }
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Valid until (optional)
                </label>
                <Input
                  type="date"
                  value={draft.validUntil}
                  onChange={e =>
                    setDraft({ ...draft, validUntil: e.target.value })
                  }
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Member of roles (comma-separated)
              </label>
              <Input
                value={draft.memberOf}
                onChange={e => setDraft({ ...draft, memberOf: e.target.value })}
                placeholder="pg_read_all_data"
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
          </form>
        ) : selectedRole ? (
          <DetailList>
            <DetailRow label="Role name">
              <span className="font-mono font-medium">{selectedRole.name}</span>
            </DetailRow>
            <DetailRow label="Attributes">
              {roleBadges(selectedRole).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {roleBadges(selectedRole).map(b => (
                    <Badge
                      key={b.label}
                      variant={b.solid ? 'solid' : 'outline'}
                      className="text-[10.5px]"
                    >
                      {b.label}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted">None</span>
              )}
            </DetailRow>
            <DetailRow label="Member of">
              {selectedRole.memberOf.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRole.memberOf.map(m => (
                    <Badge
                      key={m}
                      variant="muted"
                      className="font-mono text-[11px]"
                    >
                      {m}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted">None</span>
              )}
            </DetailRow>
            <DetailRow label="Connection limit">
              <span className="font-mono tabular-nums">
                {selectedRole.connLimit < 0
                  ? 'Unlimited (∞)'
                  : selectedRole.connLimit}
              </span>
            </DetailRow>
            <DetailRow label="Valid until">
              <span className="font-mono">
                {selectedRole.validUntil
                  ? selectedRole.validUntil.slice(0, 10)
                  : 'No expiration'}
              </span>
            </DetailRow>
          </DetailList>
        ) : null}
      </ItemDrawer>
    </div>
  )
}
