export default function SettingsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="rounded-xl border border-border/60 bg-card/50 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="size-12 rounded-full bg-muted/60 shrink-0" />
          <div className="space-y-2">
            <div className="h-4 w-36 bg-muted/60 rounded" />
            <div className="h-3 w-48 bg-muted/40 rounded" />
          </div>
        </div>
        <div className="h-8 w-24 bg-muted/50 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-border/60 bg-card/50 p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <div className="h-4 w-40 bg-muted/60 rounded" />
              <div className="h-3 w-60 bg-muted/40 rounded" />
            </div>
            <div className="space-y-3 pt-2">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between py-2 border-b border-border/40 last:border-0"
                >
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-32 bg-muted/50 rounded" />
                    <div className="h-2.5 w-48 bg-muted/35 rounded" />
                  </div>
                  <div className="h-8 w-24 bg-muted/45 rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
