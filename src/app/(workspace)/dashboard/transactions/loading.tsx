export default function TransactionsLoading() {
  return (
    <div className="flex-1 overflow-y-auto w-full">
      <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-2">
          <div className="space-y-2">
            <div className="h-8 w-48 bg-muted/60 rounded-lg" />
            <div className="h-4 w-72 bg-muted/40 rounded-md" />
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="h-9 w-24 bg-muted/50 rounded-lg" />
            <div className="h-9 w-24 bg-muted/50 rounded-lg" />
            <div className="h-9 w-36 bg-primary/20 rounded-lg" />
          </div>
        </div>

        {/* Tab & Filter Bar Skeleton */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-3 bg-card/40 border border-border/60 rounded-xl">
          <div className="flex gap-2 w-full sm:w-auto">
            <div className="h-9 w-24 bg-muted/60 rounded-lg" />
            <div className="h-9 w-28 bg-muted/40 rounded-lg" />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="h-9 w-48 bg-muted/40 rounded-lg" />
            <div className="h-9 w-24 bg-muted/40 rounded-lg" />
          </div>
        </div>

        {/* Transactions Table Skeleton */}
        <div className="border border-border/60 rounded-xl overflow-hidden bg-card/20">
          <div className="h-12 bg-muted/40 border-b border-border/40 px-6 flex items-center justify-between">
            <div className="h-4 w-28 bg-muted/60 rounded" />
            <div className="h-4 w-20 bg-muted/60 rounded" />
            <div className="h-4 w-24 bg-muted/60 rounded" />
            <div className="h-4 w-20 bg-muted/60 rounded" />
            <div className="h-4 w-16 bg-muted/60 rounded" />
          </div>
          <div className="divide-y divide-border/30">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-muted/50 shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-36 bg-muted/60 rounded" />
                    <div className="h-3 w-20 bg-muted/40 rounded" />
                  </div>
                </div>
                <div className="h-6 w-20 bg-muted/40 rounded-full hidden sm:block" />
                <div className="h-4 w-28 bg-muted/40 rounded hidden md:block" />
                <div className="h-4 w-24 bg-muted/40 rounded hidden lg:block" />
                <div className="h-5 w-16 bg-muted/60 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

