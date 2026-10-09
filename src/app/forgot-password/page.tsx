import { resetPassword } from './actions'
import { Wallet, KeyRound } from "lucide-react"
import Link from 'next/link'
import Image from 'next/image'
import { connection } from 'next/server'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const instant = false;

export default async function ForgotPasswordPage(props: {
  searchParams: Promise<{ error?: string, message?: string }>
}) {
  await connection()
  const searchParams = await props.searchParams;
  
  return (
    <div className="flex min-h-screen bg-background">
      {/* Left side - Form */}
      <div className="flex w-full flex-col justify-center px-4 py-12 sm:px-6 lg:flex-none lg:w-1/2 lg:px-20 xl:px-24">
        <div className="mx-auto w-full max-w-sm lg:w-[400px]">
          <div className="flex flex-col mb-8">
            <Link href="/" className="flex items-center gap-2 mb-10 w-fit">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
              <span className="text-xl font-bold tracking-tight">FinSpace</span>
            </Link>
            
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              Reset password
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              Enter your email address and we'll send you a link to reset your password.
            </p>
          </div>

          <div className="mt-8">
            <form action={resetPassword} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium leading-none">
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

              {searchParams?.error && (
                <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive font-medium flex items-center gap-2">
                  {searchParams.error}
                </div>
              )}

              {searchParams?.message && (
                <div className="p-3 rounded-md bg-green-500/10 border border-green-500/20 text-sm text-green-600 dark:text-green-400 font-medium flex items-center gap-2">
                  {searchParams.message}
                </div>
              )}

              <div className="pt-2">
                <Button type="submit" className="w-full h-11 text-sm font-medium shadow-md transition-all hover:shadow-lg">
                  Send reset link
                </Button>
              </div>
            </form>

            <p className="mt-10 text-center text-sm text-muted-foreground">
              Remember your password?{' '}
              <Link href="/login" className="font-semibold text-primary hover:text-primary/80 transition-colors">
                Back to sign in
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Right side - Visual */}
      <div className="hidden lg:block relative w-1/2 bg-zinc-950 overflow-hidden">
        <Image src="/images/auth/auth-hero.jpg" alt="Finance Control" fill className="object-cover opacity-60" priority />
        <div className="absolute inset-0 bg-gradient-to-tr from-primary/20 via-transparent to-transparent opacity-50" />
        <div className="absolute inset-0 flex items-center justify-center p-12">
          <div className="max-w-md space-y-6 text-white relative z-10 mt-auto pb-12">
            <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center mb-8">
              <KeyRound className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-4xl font-medium leading-tight">Secure your account.</h2>
            <p className="text-zinc-400 text-lg leading-relaxed">
              We employ industry-standard encryption and security practices to ensure your financial data is always protected and private.
            </p>
          </div>
          {/* Abstract background shapes */}
          <div className="absolute top-1/2 left-1/2 w-[800px] h-[800px] bg-primary/10 rounded-full blur-3xl -translate-y-1/2 -translate-x-1/2" />
        </div>
      </div>
    </div>
  )
}
