'use client'

import { useActionState, useState } from 'react'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Icons } from "@/components/icons"
import { Eye, EyeOff } from "lucide-react"
import Link from 'next/link'
import { useFormStatus } from 'react-dom'

function SubmitButton({ text }: { text: string }) {
  const { pending } = useFormStatus()
  
  return (
    <Button 
      type="submit" 
      disabled={pending} 
      className="w-full h-11 text-sm font-medium shadow-md transition-all hover:shadow-lg"
    >
      {pending && <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />}
      {text}
    </Button>
  )
}

export function AuthForm({ 
  action, 
  mode,
  error: initialError
}: { 
  action: (state: any, formData: FormData) => Promise<any>,
  mode: 'login' | 'signup',
  error?: string
}) {
  const [showPassword, setShowPassword] = useState(false)
  const isLogin = mode === 'login'
  const [state, formAction] = useActionState(action, { error: initialError })

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <div className="p-3 text-sm text-red-500 bg-red-500/10 rounded-md border border-red-500/20">
          {state.error}
        </div>
      )}
      {!isLogin && (
        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
            Full name
          </label>
          <Input 
            id="name" 
            name="name" 
            type="text" 
            placeholder="John Doe" 
            autoComplete="name"
            required 
            className="h-11"
          />
        </div>
      )}
      
      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
          Email address
        </label>
        <Input 
          id="email" 
          name="email" 
          type="email" 
          placeholder="name@example.com" 
          autoComplete="email"
          required 
          className="h-11"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="password" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
            Password
          </label>
          {isLogin && (
            <Link href="/forgot-password" className="text-sm font-medium text-primary hover:text-primary/80 transition-colors">
              Forgot password?
            </Link>
          )}
        </div>
        <div className="relative">
          <Input 
            id="password" 
            name="password" 
            type={showPassword ? "text" : "password"} 
            autoComplete={isLogin ? "current-password" : "new-password"}
            required 
            className="h-11 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
          </button>
        </div>
      </div>

      {!isLogin && (
        <div className="text-xs text-muted-foreground mt-2 mb-4">
          By clicking continue, you agree to our <Link href="/terms" className="underline hover:text-foreground transition-colors">Terms of Service</Link> and <Link href="/privacy" className="underline hover:text-foreground transition-colors">Privacy Policy</Link>.
        </div>
      )}

      {state?.error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive font-medium flex items-center gap-2">
          {state.error}
        </div>
      )}

      <div className="pt-2">
        <SubmitButton text={isLogin ? 'Sign In' : 'Create account'} />
      </div>
    </form>
  )
}
