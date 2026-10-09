import { updatePassword } from './actions'
import { Wallet, ShieldCheck } from "lucide-react"
import Link from 'next/link'
import Image from 'next/image'
import { connection } from 'next/server'
import { AuthFormUpdatePassword } from '@/components/auth/auth-form-update'

export const instant = false;

export default async function UpdatePasswordPage(props: {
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
              Update password
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              Please enter your new password below.
            </p>
          </div>

          <div className="mt-8">
            <AuthFormUpdatePassword action={updatePassword} error={searchParams?.error} />
          </div>
        </div>
      </div>

      {/* Right side - Visual */}
      <div className="hidden lg:block relative w-1/2 bg-zinc-950 overflow-hidden">
        <Image src="/images/auth/auth-hero.jpg" alt="Finance Control" fill className="object-cover opacity-60" priority />
        <div className="absolute inset-0 bg-gradient-to-br from-green-500/20 via-transparent to-transparent opacity-50" />
        <div className="absolute inset-0 flex items-center justify-center p-12">
          <div className="max-w-md space-y-6 text-white relative z-10 mt-auto pb-12">
            <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center mb-8">
              <ShieldCheck className="w-8 h-8 text-green-400" />
            </div>
            <h2 className="text-4xl font-medium leading-tight">Account secured.</h2>
            <p className="text-zinc-400 text-lg leading-relaxed">
              You are almost back into your account. Create a strong password to keep your financial data safe.
            </p>
          </div>
          {/* Abstract background shapes */}
          <div className="absolute bottom-1/4 right-1/4 w-[800px] h-[800px] bg-green-500/10 rounded-full blur-3xl" />
        </div>
      </div>
    </div>
  )
}
