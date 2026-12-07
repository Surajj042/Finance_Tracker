import { SlowWakeNotice } from '@/components/backend-warmup'

export default function DashboardLoading() {
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <SlowWakeNotice />
      <div className="space-y-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border/40">
        <div className="space-y-2">
          <div className="h-8 w-48 bg-muted/60 rounded-lg" />
          <div className="h-4 w-72 bg-muted/40 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 bg-muted/50 rounded-lg" />
          <div className="h-9 w-32 bg-primary/20 rounded-lg" />
        </div>
      </div>

      {/* Metric Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-5 rounded-2xl border border-border/60 bg-card/40 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 bg-muted/50 rounded" />
              <div className="h-8 w-8 rounded-xl bg-muted/40" />
            </div>
            <div className="h-7 w-36 bg-muted/70 rounded-md" />
            <div className="h-3 w-28 bg-muted/40 rounded" />
          </div>
        ))}
      </div>

      {/* Charts & Content Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-5 w-40 bg-muted/60 rounded-md" />
            <div className="h-8 w-24 bg-muted/40 rounded-lg" />
          </div>
          <div className="h-64 sm:h-72 w-full bg-muted/20 rounded-xl flex items-end p-4 gap-3">
            {[40, 65, 45, 80, 55, 90, 70, 85, 60, 75, 50, 95].map((h, i) => (
              <div
                key={i}
                className="flex-1 bg-muted/40 rounded-t"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
          <div className="h-5 w-36 bg-muted/60 rounded-md" />
          <div className="space-y-3 pt-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-border/30 last:border-0">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-muted/50" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-28 bg-muted/60 rounded" />
                    <div className="h-2.5 w-16 bg-muted/40 rounded" />
                  </div>
                </div>
                <div className="h-4 w-16 bg-muted/60 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}
