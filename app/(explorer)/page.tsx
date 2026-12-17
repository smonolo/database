import { redirect } from 'next/navigation'
import { HomeOverview } from '@/components/HomeOverview'
import { getDatabaseOverview } from '@/lib/queries'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  const overview = await getDatabaseOverview(false)
  return <HomeOverview overview={overview} />
}
