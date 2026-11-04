export default function InvestmentsLoading() {
  return (
    <div className="flex-1 overflow-y-auto w-full">
      <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full space-y-6 animate-pulse">
        {/* Header & Market Status */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border/40">
          <div className="space-y-2">
            <div className="h-8 w-48 bg-muted/60 rounded-lg" />
            <div className="h-4 w-72 bg-muted/40 rounded-md" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-8 w-24 bg-muted/40 rounded-full" />
            <div className="h-9 w-32 bg-primary/20 rounded-lg" />
          </div>
        </div>

        {/* Investment Nav Tabs Skeleton */}
        <div className="flex gap-2 border-b border-border/40 pb-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 w-28 bg-muted/40 rounded-lg" />
          ))}
        </div>

        {/* Main Index Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-6 rounded-2xl border border-border/60 bg-card/40 space-y-4">
            <div className="h-5 w-48 bg-muted/60 rounded-md" />
            <div className="h-64 w-full bg-muted/20 rounded-xl" />
          </div>
          <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-3">
            <div className="h-5 w-32 bg-muted/60 rounded-md" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 w-full bg-muted/20 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

