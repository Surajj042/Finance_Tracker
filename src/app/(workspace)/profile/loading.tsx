export default function ProfileLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-44 bg-muted/60 rounded-lg" />
        <div className="h-4 w-72 bg-muted/40 rounded-md" />
      </div>

      <div className="p-6 rounded-2xl border border-border/60 bg-card/40 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-muted/50" />
          <div className="space-y-2">
            <div className="h-5 w-36 bg-muted/70 rounded" />
            <div className="h-3.5 w-48 bg-muted/40 rounded" />
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-border/40">
          <div className="space-y-2">
            <div className="h-4 w-28 bg-muted/50 rounded" />
            <div className="h-10 w-full bg-muted/30 rounded-xl" />
          </div>
          <div className="space-y-2">
            <div className="h-4 w-28 bg-muted/50 rounded" />
            <div className="h-10 w-full bg-muted/30 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  )
}
