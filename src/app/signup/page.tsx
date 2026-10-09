import { signup } from './actions'
import { Wallet, PieChart } from "lucide-react"
import Link from 'next/link'
import Image from 'next/image'
import { SocialAuth } from '@/components/auth/social-auth'
import { connection } from 'next/server'
import { AuthForm } from '@/components/auth/auth-form'

export const instant = false;

export default async function SignupPage(props: {
  searchParams: Promise<{ error?: string }>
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
              Take control of your finances
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              Create your account and build a clearer picture of your money.
            </p>
          </div>

          <div className="mt-8">
            <SocialAuth />

            <div className="relative mt-8">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-background px-4 text-sm text-muted-foreground">
                  Or sign up with email
                </span>
              </div>
            </div>

            <div className="mt-8">
              <AuthForm action={signup} mode="signup" error={searchParams?.error} />
            </div>

            <p className="mt-10 text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-primary hover:text-primary/80 transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Right side - Visual */}
      <div className="hidden lg:block relative w-1/2 bg-zinc-950 overflow-hidden">
        <Image src="/images/auth/auth-hero.jpg" alt="Finance Control" fill className="object-cover opacity-60" priority />
        <div className="absolute inset-0 bg-gradient-to-bl from-primary/20 via-transparent to-transparent opacity-50" />
        <div className="absolute inset-0 flex items-center justify-center p-12">
          <div className="max-w-md space-y-6 text-white relative z-10 mt-auto pb-12">
            <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center mb-8">
              <PieChart className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-4xl font-medium leading-tight">Your financial future, visualized.</h2>
            <p className="text-zinc-400 text-lg leading-relaxed">
              Join thousands of users who are already tracking their wealth, setting smart budgets, and achieving their financial goals.
            </p>
            <div className="pt-8 flex items-center gap-4">
              <div className="flex -space-x-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="w-10 h-10 rounded-full border-2 border-zinc-950 bg-zinc-800" />
                ))}
              </div>
              <div className="text-sm font-medium text-zinc-400">
                Over <span className="text-white">10,000+</span> active users
              </div>
            </div>
          </div>
          {/* Abstract background shapes */}
          <div className="absolute left-0 top-0 w-[800px] h-[800px] bg-primary/10 rounded-full blur-3xl -translate-y-1/2 -translate-x-1/3" />
          <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-3xl translate-y-1/3 translate-x-1/4" />
        </div>
      </div>
    </div>
  )
}
