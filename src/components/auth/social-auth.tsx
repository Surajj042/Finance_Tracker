'use client'

import { Icons } from "@/components/icons"
import { signInWithProvider } from "@/app/auth/actions"

export function SocialAuth({ nextPath }: { nextPath?: string } = {}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <form action={signInWithProvider.bind(null, 'google', nextPath)} className="w-full">
        <button
          type="submit"
          aria-label="Continue with Google"
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-card/60 dark:bg-card/30 text-foreground hover:bg-muted/60 hover:border-foreground/20 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 text-xs font-medium cursor-pointer shadow-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Icons.google className="w-4 h-4 transition-transform group-hover:scale-105" />
          <span className="hidden sm:inline">Google</span>
        </button>
      </form>

      <form action={signInWithProvider.bind(null, 'github', nextPath)} className="w-full">
        <button
          type="submit"
          aria-label="Continue with GitHub"
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-card/60 dark:bg-card/30 text-foreground hover:bg-muted/60 hover:border-foreground/20 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 text-xs font-medium cursor-pointer shadow-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Icons.gitHub className="w-4 h-4 transition-transform group-hover:scale-105" />
          <span className="hidden sm:inline">GitHub</span>
        </button>
      </form>

      <form action={signInWithProvider.bind(null, 'facebook', nextPath)} className="w-full">
        <button
          type="submit"
          aria-label="Continue with Facebook"
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-card/60 dark:bg-card/30 text-foreground hover:bg-muted/60 hover:border-foreground/20 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 text-xs font-medium cursor-pointer shadow-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Icons.facebook className="w-4 h-4 text-[#1877F2] transition-transform group-hover:scale-105" />
          <span className="hidden sm:inline">Facebook</span>
        </button>
      </form>
    </div>
  )
}
