'use client'

import { useActionState } from 'react'
import { Button } from "@/components/ui/button"
import { Icons } from "@/components/icons"
import { signInWithProvider } from "@/app/auth/actions"
import type { Provider } from '@supabase/supabase-js'

export function SocialAuth() {
  return (
    <div className="flex flex-col space-y-3">
      <form action={signInWithProvider.bind(null, 'google')}>
        <Button variant="outline" type="submit" className="w-full flex items-center justify-center gap-2 h-11 text-sm font-medium hover:bg-secondary/50 transition-colors">
          <Icons.google className="w-5 h-5" />
          Continue with Google
        </Button>
      </form>
      <form action={signInWithProvider.bind(null, 'github')}>
        <Button variant="outline" type="submit" className="w-full flex items-center justify-center gap-2 h-11 text-sm font-medium hover:bg-secondary/50 transition-colors">
          <Icons.gitHub className="w-5 h-5" />
          Continue with GitHub
        </Button>
      </form>
      <form action={signInWithProvider.bind(null, 'facebook')}>
        <Button variant="outline" type="submit" className="w-full flex items-center justify-center gap-2 h-11 text-sm font-medium hover:bg-secondary/50 transition-colors">
          <Icons.facebook className="w-5 h-5 text-blue-600" />
          Continue with Facebook
        </Button>
      </form>
    </div>
  )
}
