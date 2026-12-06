import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import ReportsClient from './reports-client'
import { apiGet } from '@/lib/api/server'
import type { ReportData } from '@/types/finance'

export default async function ReportsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // 12-month buckets, backward net-worth reconstruction, category rankings,
  // key metrics and insights are computed by the FastAPI backend in minor units.
  const report = await apiGet<ReportData>('/reports')

  return (
    <ReportsClient
      yearlyData={report.yearlyData}
      categoryRankings={report.categoryRankings}
      insights={report.insights}
      keyMetrics={report.keyMetrics}
      user={user}
      isCustomCycle={report.isCustomCycle}
      activeCycleLabel={report.activeCycleLabel}
    />
  )
}
