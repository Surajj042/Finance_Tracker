export default function ReportsLoading() {
  return (
    <div className="flex-1 overflow-y-auto w-full">
      <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full space-y-6 animate-pulse">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border/40">
          <div className="space-y-2">
            <div className="h-8 w-44 bg-muted/60 rounded-lg" />
            <div className="h-4 w-72 bg-muted/40 rounded-md" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-32 bg-muted/50 rounded-lg" />
            <div className="h-9 w-28 bg-muted/50 rounded-lg" />
          </div>
        </div>

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-5 rounded-2xl border border-border/60 bg-card/40 space-y-2">
              <div className="h-3.5 w-24 bg-muted/50 rounded" />
              <div className="h-7 w-32 bg-muted/70 rounded-md" />
            </div>
          ))}
        </div>

        {/* Big Chart Skeleton */}
        <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
          <div className="flex justify-between items-center">
            <div className="h-5 w-48 bg-muted/60 rounded-md" />
            <div className="h-8 w-36 bg-muted/40 rounded-lg" />
          </div>
          <div className="h-72 w-full bg-muted/20 rounded-xl flex items-end p-4 gap-3">
            {[40, 65, 45, 80, 55, 90, 70, 85, 60, 75, 50, 95].map((h, i) => (
              <div key={i} className="flex-1 bg-muted/40 rounded-t" style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>

        {/* Bottom Breakdown Grids */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
            <div className="h-5 w-40 bg-muted/60 rounded-md" />
            <div className="h-56 w-full bg-muted/20 rounded-xl" />
          </div>
          <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
            <div className="h-5 w-40 bg-muted/60 rounded-md" />
            <div className="h-56 w-full bg-muted/20 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  )
}

