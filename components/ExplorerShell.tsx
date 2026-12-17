'use client'

import { useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { AiChatDrawer } from '@/components/AiChatDrawer'
import { DatabaseInfoModal } from '@/components/DatabaseInfoModal'
import { Sidebar } from '@/components/Sidebar'
import { TopBar } from '@/components/TopBar'
import type {
  DatabaseOverview as DatabaseOverviewType,
  ExplorerSection,
} from '@/lib/types'

const VALID_SECTIONS = new Set<ExplorerSection>([
  'data',
  'sql',
  'roles',
  'permissions',
  'functions',
  'types',
  'activity',
])

type ExplorerShellProps = {
  overview: DatabaseOverviewType
  userEmail: string
  children: React.ReactNode
}

export function ExplorerShell({
  overview,
  userEmail,
  children,
}: ExplorerShellProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  const segment = pathname.split('/').filter(Boolean)[0] as
    ExplorerSection | undefined
  const activeSection: ExplorerSection | null =
    segment && VALID_SECTIONS.has(segment) ? segment : null

  const requestedSchema = searchParams.get('schema')
  const schemaExists = overview.schemas.some(s => s.name === requestedSchema)
  const activeSchema =
    schemaExists && requestedSchema
      ? requestedSchema
      : overview.schemas.find(s => s.name === 'public')?.name ||
        overview.schemas[0]?.name ||
        'public'

  const activeTable =
    activeSection === 'data'
      ? (searchParams.get('table') ?? undefined)
      : undefined
  const activeSub = searchParams.get('sub') ?? undefined

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar
        includeSystem={false}
        userEmail={userEmail}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenInfo={() => setInfoOpen(true)}
        onOpenChat={() => setChatOpen(true)}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeSection={activeSection}
          activeSub={activeSub}
          schemas={overview.schemas}
          relations={overview.relations}
          activeSchema={activeSchema}
          activeTable={activeTable}
          includeSystem={false}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
          {children}
        </main>
      </div>
      <DatabaseInfoModal
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        overview={overview}
        userEmail={userEmail}
      />
      <AiChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        activeSchema={activeSchema}
        activeTable={activeTable}
      />
    </div>
  )
}
