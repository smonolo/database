'use client'

import { useState } from 'react'
import { AiChatDrawer } from '@/components/AiChatDrawer'
import { DatabaseInfoModal } from '@/components/DatabaseInfoModal'
import { DatabaseOverview } from '@/components/DatabaseOverview'
import { Sidebar } from '@/components/Sidebar'
import { TopBar } from '@/components/TopBar'
import type { DatabaseOverview as DatabaseOverviewType } from '@/lib/types'

type ExplorerShellProps = {
  overview: DatabaseOverviewType
  activeSchema: string
  activeTable?: string
  includeSystem: boolean
  userEmail: string
  children?: React.ReactNode
}

export function ExplorerShell({
  overview,
  activeSchema,
  activeTable,
  includeSystem,
  userEmail,
  children,
}: ExplorerShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar
        includeSystem={includeSystem}
        userEmail={userEmail}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenInfo={() => setInfoOpen(true)}
        onOpenChat={() => setChatOpen(true)}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          schemas={overview.schemas}
          relations={overview.relations}
          activeSchema={activeSchema}
          activeTable={activeTable}
          includeSystem={includeSystem}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
          {children ?? (
            <DatabaseOverview
              overview={overview}
              activeSchema={activeSchema}
              includeSystem={includeSystem}
            />
          )}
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
