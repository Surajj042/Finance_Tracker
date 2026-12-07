'use client'

import { useActionState, useEffect, useState } from 'react'
import { Button } from "@/components/ui/button"
import { Icons } from "@/components/icons"
import { SlowWakeNotice } from "@/components/backend-warmup"
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react"
import Link from 'next/link'
import { useFormStatus } from 'react-dom'

function PendingButtonLabel({ loadingText }: { loadingText: string }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 3000)
    return () => window.clearTimeout(id)
  }, [])

  return <span>{slow ? 'Waking up server...' : loadingText}</span>
}

function SubmitButton({ text, loadingText }: { text: string; loadingText: string }) {
  const { pending } = useFormStatus()

  return (
    <>
      <Button
        type="submit"
        disabled={pending}
        className="w-full h-12 rounded-xl text-sm font-medium bg-foreground text-background hover:bg-foreground/90 active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
      >
        {pending ? (
          <>
            <Icons.spinner className="h-4 w-4 animate-spin" />
            <PendingButtonLabel loadingText={loadingText} />
          </>
        ) : (
          <span>{text}</span>
        )}
      </Button>
      {pending && <SlowWakeNotice compact />}
    </>
  )
}

export function AuthForm({
  action,
  mode,
  error: initialError,
}: {
  action: (state: any, formData: FormData) => Promise<any>
  mode: 'login' | 'signup'
  error?: string
}) {
  const isLogin = mode === 'login'
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [clientError, setClientError] = useState<string | null>(null)

  const [state, formAction] = useActionState(action, { error: initialError })

  // Validation rules for signup
  const hasMinLength = password.length >= 6
  const hasNumber = /\d/.test(password)
  const passwordsMatch = !confirmPassword || password === confirmPassword

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!isLogin) {
      if (password.length < 6) {
        e.preventDefault()
        setClientError('Password must be at least 6 characters.')
        return
      }
      if (confirmPassword && password !== confirmPassword) {
        e.preventDefault()
        setClientError('Passwords do not match.')
        return
      }
    }
    setClientError(null)
  }

  const displayedError = clientError || state?.error

  return (
    <form
      action={formAction}
      onSubmit={handleFormSubmit}
      className="space-y-4"
      noValidate={false}
    >
      {displayedError && (
        <div
          role="alert"
          className="p-3.5 text-sm text-destructive bg-destructive/10 rounded-xl border border-destructive/25 flex items-start gap-2.5 transition-all animate-in fade-in-50 duration-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" />
          <span className="leading-snug">{displayedError}</span>
        </div>
      )}

      {!isLogin && (
        <div className="space-y-1.5">
          <label
            htmlFor="name"
            className="text-xs uppercase tracking-wider font-medium text-foreground/80 block"
          >
            Full name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder="Suraj Joshi"
            autoComplete="name"
            required
            className="w-full h-12 rounded-xl border border-border bg-card px-4 text-base lg:text-sm text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="text-xs uppercase tracking-wider font-medium text-foreground/80 block"
        >
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          required
          className="w-full h-12 rounded-xl border border-border bg-card px-4 text-base lg:text-sm text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="password"
            className="text-xs uppercase tracking-wider font-medium text-foreground/80 block"
          >
            Password
          </label>
          {isLogin && (
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:text-primary/80 transition-colors link-underline max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center"
            >
              Forgot password?
            </Link>
          )}
        </div>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={isLogin ? "current-password" : "new-password"}
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (clientError) setClientError(null)
            }}
            placeholder={isLogin ? "••••••••" : "At least 6 characters"}
            className="w-full h-12 rounded-xl border border-border bg-card px-4 pr-11 text-base lg:text-sm text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-11 w-11 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {!isLogin && (
        <>
          <div className="space-y-1.5">
            <label
              htmlFor="confirmPassword"
              className="text-xs uppercase tracking-wider font-medium text-foreground/80 block"
            >
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (clientError) setClientError(null)
                }}
                placeholder="Re-enter your password"
                className={`w-full h-12 rounded-xl border bg-card px-4 pr-11 text-base lg:text-sm text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:ring-2 ${
                  confirmPassword && !passwordsMatch
                    ? 'border-destructive/80 focus:border-destructive focus:ring-destructive/20'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-11 w-11 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Inline password requirement pills */}
          <div className="pt-1 pb-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span
                className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
                  hasMinLength ? 'text-primary font-medium' : 'text-muted-foreground'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    hasMinLength ? 'text-primary' : 'text-muted-foreground/60'
                  }`}
                />
                At least 6 characters
              </span>
              <span
                className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
                  hasNumber ? 'text-primary font-medium' : 'text-muted-foreground'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    hasNumber ? 'text-primary' : 'text-muted-foreground/60'
                  }`}
                />
                Includes number
              </span>
              {confirmPassword && (
                <span
                  className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
                    passwordsMatch ? 'text-primary font-medium' : 'text-destructive font-medium'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${
                      passwordsMatch ? 'text-primary' : 'text-destructive'
                    }`}
                  />
                  {passwordsMatch ? 'Passwords match' : 'Passwords mismatch'}
                </span>
              )}
            </div>
          </div>
        </>
      )}

      <div className="pt-2">
        <SubmitButton
          text={isLogin ? 'Log in' : 'Create account'}
          loadingText={isLogin ? 'Signing in...' : 'Creating account...'}
        />
      </div>
    </form>
  )
}
