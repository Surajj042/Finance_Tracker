export default function AccountsLoading() {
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
            <div className="h-9 w-32 bg-primary/20 rounded-lg" />
          </div>
        </div>

        {/* Balance Metric Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-5 rounded-2xl border border-border/60 bg-card/40 space-y-3">
              <div className="h-3.5 w-24 bg-muted/50 rounded" />
              <div className="h-7 w-32 bg-muted/70 rounded-md" />
            </div>
          ))}
        </div>

        {/* Accounts List Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="p-5 rounded-2xl border border-border/60 bg-card/30 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-muted/50" />
                  <div className="space-y-1">
                    <div className="h-4 w-28 bg-muted/60 rounded" />
                    <div className="h-3 w-20 bg-muted/40 rounded" />
                  </div>
                </div>
                <div className="h-5 w-20 bg-muted/60 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

