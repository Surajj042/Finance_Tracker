import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import DashboardClient from './dashboard-client'
import { getDashboardData, getDashboardDevice, apiGet } from '@/lib/api/server'
import { getAnomalies } from './actions/ai-actions'
import type { AiAnomaly } from './actions/ai-actions'
import { DEFAULT_LAYOUT, DEFAULT_LAYOUT_MOBILE } from '@/components/dashboard/types'
import type { DashboardLayout } from '@/components/dashboard/types'
import type { Budget } from '@/types/finance'
import type { NepseHomePageData } from '@/types/nepse'
import type { IouOverviewData } from '@/lib/ious'

export default async function DashboardPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const searchParams = props.searchParams ? await props.searchParams : undefined
  const initialEditMode =
    searchParams?.edit === 'true' ||
    searchParams?.editor === 'true' ||
    searchParams?.customize === 'true'

  // Per-device layouts: phones and desktops save to separate buckets so
  // customizations made on one never overwrite the other. The User-Agent
  // decides which bucket this render reads.
  const device = await getDashboardDevice()

  // One FastAPI round trip (request-deduplicated via React cache) replaces the
  // previous 8 parallel Postgres queries + layout fetch + seeding logic. AI
  // anomaly alerts + NEPSE market data load alongside; both degrade gracefully.
  const [data, anomalies, nepseMarket, budgets, iouOverview] = await Promise.all([
    getDashboardData(),
    getAnomalies().catch(() => ({ anomalies: [] as AiAnomaly[] })),
    apiGet<NepseHomePageData>('/investments/market').catch(() => null),
    apiGet<Budget[]>('/budgets').catch(() => [] as Budget[]),
    apiGet<IouOverviewData>('/ious').catch(() => ({ people: [], ious: [] })),
  ])

  const initialLayout: DashboardLayout =
    device === 'mobile'
      ? ((data.layoutMobile as DashboardLayout | null | undefined) ?? DEFAULT_LAYOUT_MOBILE)
      : ((data.layout as DashboardLayout | null | undefined) ?? DEFAULT_LAYOUT)

  return (
    <DashboardClient
      accounts={data.accounts}
      categories={data.categories}
      transactions={data.transactions}
      goals={data.goals}
      user={user}
      profile={data.profile}
      initialLayout={initialLayout}
      nepseMarket={nepseMarket}
      holdings={data.holdings}
      aggregates={data.aggregates}
      budgets={budgets}
      ious={iouOverview.ious || []}
      anomalies={anomalies.anomalies}
      dismissedSuggestions={
        ((data.profile?.preferences as Record<string, unknown> | undefined)
          ?.dismissedPresetSuggestions as string[] | undefined) ?? []
      }
      initialEditMode={initialEditMode}
    />
  )
}
