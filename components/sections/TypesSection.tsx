'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Search, Trash2 } from 'lucide-react'
import {
  addEnumValueAction,
  createEnumTypeAction,
  createSequenceAction,
  dropCustomTypeAction,
  dropSequenceAction,
  setSequenceValueAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { CustomTypeInfo, SequenceInfo, TypesData } from '@/lib/types'

type TypesSectionProps = {
  data: TypesData
  sub?: string
}

type InspectedItem =
  | { kind: 'type'; item: CustomTypeInfo }
  | { kind: 'sequence'; item: SequenceInfo }

export function TypesSection({ data, sub = 'types' }: TypesSectionProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [inspected, setInspected] = useState<InspectedItem | null>(null)
  const [createDrawer, setCreateDrawer] = useState<null | 'enum' | 'sequence'>(
    null
  )
  const [confirmDrop, setConfirmDrop] = useState(false)
  const [newEnumVal, setNewEnumVal] = useState('')
  const [newSeqVal, setNewSeqVal] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Enum create form
  const [enumSchema, setEnumSchema] = useState('public')
  const [enumName, setEnumName] = useState('')
  const [enumValues, setEnumValues] = useState('')

  // Sequence create form
  const [seqSchema, setSeqSchema] = useState('public')
  const [seqName, setSeqName] = useState('')
  const [seqType, setSeqType] = useState('bigint')
  const [seqStart, setSeqStart] = useState('1')
  const [seqInc, setSeqInc] = useState('1')
  const [seqCycle, setSeqCycle] = useState(false)

  const q = query.trim().toLowerCase()
  const isSequences = sub === 'sequences'

  const filteredTypes = useMemo(() => {
    if (!q) return data.types
    return data.types.filter(
      t =>
        t.name.toLowerCase().includes(q) ||
        t.schema.toLowerCase().includes(q) ||
        t.values.some(v => v.toLowerCase().includes(q))
    )
  }, [data.types, q])

  const filteredSeqs = useMemo(() => {
    if (!q) return data.sequences
    return data.sequences.filter(
      s =>
        s.name.toLowerCase().includes(q) || s.schema.toLowerCase().includes(q)
    )
  }, [data.sequences, q])

  const count = isSequences ? filteredSeqs.length : filteredTypes.length

  const closeAll = () => {
    setInspected(null)
    setCreateDrawer(null)
    setConfirmDrop(false)
    setNewEnumVal('')
    setNewSeqVal('')
    setError(null)
  }

  const handleCreateEnum = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const values = enumValues
      .split(/[\n,]+/)
      .map(v => v.trim())
      .filter(Boolean)
    const res = await createEnumTypeAction({
      schema: enumSchema,
      name: enumName,
      values,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setEnumName('')
    setEnumValues('')
    closeAll()
    router.refresh()
  }

  const handleAddEnumValue = async (
    e: FormEvent,
    schema: string,
    name: string
  ) => {
    e.preventDefault()
    const val = newEnumVal.trim()
    if (!val) return
    setBusy(true)
    setError(null)
    const res = await addEnumValueAction({ schema, name, value: val })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setInspected(prev =>
      prev?.kind === 'type'
        ? {
            kind: 'type',
            item: { ...prev.item, values: [...prev.item.values, val] },
          }
        : prev
    )
    setNewEnumVal('')
    router.refresh()
  }

  const handleDropType = async (schema: string, name: string) => {
    setBusy(true)
    setError(null)
    const res = await dropCustomTypeAction({ schema, name })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleCreateSeq = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createSequenceAction({
      schema: seqSchema,
      name: seqName,
      dataType: seqType,
      startWith: Number(seqStart),
      incrementBy: Number(seqInc),
      cycle: seqCycle,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setSeqName('')
    closeAll()
    router.refresh()
  }

  const handleSetSeqVal = async (
    e: FormEvent,
    schema: string,
    name: string
  ) => {
    e.preventDefault()
    const val = Number(newSeqVal)
    if (!Number.isFinite(val)) return
    setBusy(true)
    setError(null)
    const res = await setSequenceValueAction({ schema, name, value: val })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setInspected(prev =>
      prev?.kind === 'sequence'
        ? {
            kind: 'sequence',
            item: { ...prev.item, lastValue: String(val) },
          }
        : prev
    )
    router.refresh()
  }

  const handleDropSeq = async (schema: string, name: string) => {
    setBusy(true)
    setError(null)
    const res = await dropSequenceAction({ schema, name })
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
      <div className="flex w-full flex-col gap-3">
        <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">
                {isSequences ? 'Sequences' : 'Enums & Custom types'}
              </h1>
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
                    isSequences
                      ? 'Search sequences…'
                      : 'Search types or values…'
                  }
                  className="h-9 rounded-[0.625rem] bg-canvas pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
                />
              </div>
              <Button
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  closeAll()
                  setCreateDrawer(isSequences ? 'sequence' : 'enum')
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                {isSequences ? 'New sequence' : 'New enum'}
              </Button>
            </div>
          </div>

          {isSequences ? (
            filteredSeqs.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No sequences found.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredSeqs.map(s => (
                  <button
                    key={`seq:${s.schema}.${s.name}`}
                    type="button"
                    onClick={() => {
                      closeAll()
                      setNewSeqVal(s.lastValue ?? '1')
                      setInspected({ kind: 'sequence', item: s })
                    }}
                    className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-medium text-fg">
                        {s.schema}.{s.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px]"
                      >
                        {s.dataType}
                      </Badge>
                      <Badge variant={s.cycle ? 'default' : 'muted'}>
                        {s.cycle ? 'CYCLE' : 'NO CYCLE'}
                      </Badge>
                    </div>
                    <span className="font-mono text-[12px] text-muted tabular-nums">
                      last:{' '}
                      <span className="text-fg">{s.lastValue ?? '—'}</span> ·
                      step: {s.incrementBy}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : filteredTypes.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              No custom types or enums found.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredTypes.map(t => (
                <button
                  key={`type:${t.schema}.${t.name}`}
                  type="button"
                  onClick={() => {
                    closeAll()
                    setInspected({ kind: 'type', item: t })
                  }}
                  className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-fg">
                      {t.schema}.{t.name}
                    </span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {t.kind}
                    </Badge>
                    {t.definition ? (
                      <span className="font-mono text-[12px] text-muted">
                        base: {t.definition}
                      </span>
                    ) : null}
                  </div>
                  {t.values.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {t.values.map(v => (
                        <Badge
                          key={v}
                          variant="muted"
                          className="font-mono text-[11px]"
                        >
                          {v}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Type / Sequence Inspector Drawer */}
      <ItemDrawer
        open={Boolean(inspected)}
        onClose={closeAll}
        title={
          inspected?.kind === 'sequence' ? 'Sequence details' : 'Type details'
        }
        subtitle={
          inspected
            ? `${inspected.item.schema}.${inspected.item.name}`
            : undefined
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          inspected ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
              aria-label={`Drop ${inspected.item.name}`}
              title={
                inspected.kind === 'sequence' ? 'Drop sequence' : 'Drop type'
              }
              disabled={busy}
              onClick={() => {
                setConfirmDrop(v => !v)
                setError(null)
              }}
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} />
            </Button>
          ) : undefined
        }
        confirmBanner={
          confirmDrop && inspected?.kind === 'type'
            ? {
                message: `Drop type "${inspected.item.schema}.${inspected.item.name}" permanently?`,
                confirmLabel: 'Drop type',
                onCancel: () => setConfirmDrop(false),
                onConfirm: () =>
                  void handleDropType(
                    inspected.item.schema,
                    inspected.item.name
                  ),
              }
            : confirmDrop && inspected?.kind === 'sequence'
              ? {
                  message: `Drop sequence "${inspected.item.schema}.${inspected.item.name}" permanently?`,
                  confirmLabel: 'Drop sequence',
                  onCancel: () => setConfirmDrop(false),
                  onConfirm: () =>
                    void handleDropSeq(
                      inspected.item.schema,
                      inspected.item.name
                    ),
                }
              : null
        }
      >
        {inspected?.kind === 'type' ? (
          <div className="flex flex-col gap-4">
            <DetailList>
              <DetailRow label="Name">
                <span className="font-mono font-medium">
                  {inspected.item.schema}.{inspected.item.name}
                </span>
              </DetailRow>
              <DetailRow label="Kind">
                <Badge variant="outline" className="uppercase">
                  {inspected.item.kind}
                </Badge>
              </DetailRow>
              {inspected.item.definition ? (
                <DetailRow label="Base type">
                  <span className="font-mono">{inspected.item.definition}</span>
                </DetailRow>
              ) : null}
              {inspected.item.kind === 'enum' ? (
                <DetailRow label="Values">
                  {inspected.item.values.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {inspected.item.values.map(v => (
                        <Badge
                          key={v}
                          variant="muted"
                          className="font-mono text-[11px]"
                        >
                          {v}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted">None</span>
                  )}
                </DetailRow>
              ) : null}
            </DetailList>

            {inspected.item.kind === 'enum' ? (
              <form
                onSubmit={e =>
                  void handleAddEnumValue(
                    e,
                    inspected.item.schema,
                    inspected.item.name
                  )
                }
                className="flex flex-col gap-2 rounded-[0.75rem] border border-border bg-canvas/40 p-3.5"
              >
                <label className="text-[11px] font-medium tracking-wide text-muted uppercase">
                  Add enum value
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    value={newEnumVal}
                    onChange={e => setNewEnumVal(e.target.value)}
                    placeholder="new_enum_value"
                    className="h-9 flex-1 bg-canvas font-mono text-[16px] sm:h-8 sm:text-[12.5px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9 sm:h-8"
                    disabled={busy || !newEnumVal.trim()}
                  >
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        ) : inspected?.kind === 'sequence' ? (
          <div className="flex flex-col gap-4">
            <DetailList>
              <DetailRow label="Sequence">
                <span className="font-mono font-medium">
                  {inspected.item.schema}.{inspected.item.name}
                </span>
              </DetailRow>
              <DetailRow label="Data type">
                <Badge variant="outline" className="font-mono">
                  {inspected.item.dataType}
                </Badge>
              </DetailRow>
              <DetailRow label="Last value">
                <span className="font-mono tabular-nums">
                  {inspected.item.lastValue ?? '—'}
                </span>
              </DetailRow>
              <DetailRow label="Increment">
                <span className="font-mono tabular-nums">
                  {inspected.item.incrementBy}
                </span>
              </DetailRow>
              <DetailRow label="Cycle">
                <Badge variant={inspected.item.cycle ? 'default' : 'muted'}>
                  {inspected.item.cycle ? 'CYCLE' : 'NO CYCLE'}
                </Badge>
              </DetailRow>
            </DetailList>

            <form
              onSubmit={e =>
                void handleSetSeqVal(
                  e,
                  inspected.item.schema,
                  inspected.item.name
                )
              }
              className="flex flex-col gap-2 rounded-[0.75rem] border border-border bg-canvas/40 p-3.5"
            >
              <label className="text-[11px] font-medium tracking-wide text-muted uppercase">
                Set current value
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  required
                  value={newSeqVal}
                  onChange={e => setNewSeqVal(e.target.value)}
                  className="h-9 flex-1 bg-canvas font-mono text-[16px] sm:h-8 sm:text-[12.5px]"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 sm:h-8"
                  disabled={busy}
                >
                  Save
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </ItemDrawer>

      {/* Create Enum / Sequence Drawer */}
      <ItemDrawer
        open={Boolean(createDrawer)}
        onClose={closeAll}
        title={createDrawer === 'enum' ? 'New enum type' : 'New sequence'}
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
            <Button type="submit" form="types-create-form" disabled={busy}>
              {busy ? 'Creating…' : 'Create'}
            </Button>
          </>
        }
      >
        <form
          id="types-create-form"
          onSubmit={e =>
            void (createDrawer === 'enum'
              ? handleCreateEnum(e)
              : handleCreateSeq(e))
          }
          className="flex flex-col gap-4"
        >
          {createDrawer === 'enum' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Schema
                  </label>
                  <Input
                    required
                    value={enumSchema}
                    onChange={e => setEnumSchema(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Type name
                  </label>
                  <Input
                    required
                    value={enumName}
                    onChange={e => setEnumName(e.target.value)}
                    placeholder="order_status"
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Values (comma or newline separated)
                </label>
                <textarea
                  required
                  rows={4}
                  value={enumValues}
                  onChange={e => setEnumValues(e.target.value)}
                  placeholder={'pending\npaid\ncancelled'}
                  className="w-full rounded-[0.75rem] border border-border bg-canvas p-3 font-mono text-[16px] text-fg outline-none sm:text-[12.5px]"
                />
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
                    value={seqSchema}
                    onChange={e => setSeqSchema(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Sequence name
                  </label>
                  <Input
                    required
                    value={seqName}
                    onChange={e => setSeqName(e.target.value)}
                    placeholder="invoice_seq"
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Data type
                </label>
                <select
                  value={seqType}
                  onChange={e => setSeqType(e.target.value)}
                  className="h-9 rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none sm:text-[13px]"
                >
                  <option value="bigint">bigint</option>
                  <option value="integer">integer</option>
                  <option value="smallint">smallint</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Start with
                  </label>
                  <Input
                    type="number"
                    required
                    value={seqStart}
                    onChange={e => setSeqStart(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-medium text-muted">
                    Increment by
                  </label>
                  <Input
                    type="number"
                    required
                    value={seqInc}
                    onChange={e => setSeqInc(e.target.value)}
                    className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-fg">
                <input
                  type="checkbox"
                  checked={seqCycle}
                  onChange={e => setSeqCycle(e.target.checked)}
                  className="size-3.5 rounded accent-fg"
                />
                CYCLE
              </label>
            </>
          )}
        </form>
      </ItemDrawer>
    </div>
  )
}
