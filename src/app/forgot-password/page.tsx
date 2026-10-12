import { resetPassword } from './actions'
import { connection } from 'next/server'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { Button } from "@/components/ui/button"
import { AlertCircle, CheckCircle2 } from "lucide-react"

export const instant = false;

export default async function ForgotPasswordPage(props: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  await connection()
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      imageSrc="/images/cta-cinematic.jpg"
      imageAlt="Architectural curves at blue hour"
      brandKicker="BANK-GRADE ACCOUNT SECURITY"
      brandHeading="Restoring access to your capital."
      brandDescription="We employ end-to-end cryptographic verification to ensure your financial identity and private assets remain protected."
      brandPill="FINSPACE SECURITY"
      heading="Reset password."
      subheading="Enter your email address and we'll send a recovery link."
      alternateText="Remember your password?"
      alternateLinkText="Back to log in."
      alternateHref="/login"
    >
      <form action={resetPassword} className="space-y-4">
        {searchParams?.error && (
          <div
            role="alert"
            className="p-3.5 text-sm text-destructive bg-destructive/10 rounded-xl border border-destructive/25 flex items-start gap-2.5 transition-all"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" />
            <span className="leading-snug">{searchParams.error}</span>
          </div>
        )}

        {searchParams?.message && (
          <div
            role="alert"
            className="p-3.5 text-sm text-green-600 dark:text-green-400 bg-green-500/10 rounded-xl border border-green-500/25 flex items-start gap-2.5 transition-all"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-500" />
            <span className="leading-snug">{searchParams.message}</span>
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
            className="w-full h-12 rounded-xl border border-border/80 bg-card/60 dark:bg-card/30 px-4 text-sm text-foreground placeholder:text-muted-foreground/60 transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
          />
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            className="w-full h-12 rounded-xl text-sm font-medium tracking-wide bg-primary text-primary-foreground hover:bg-primary/90 hover-lift shadow-lg shadow-primary/20 hover:shadow-primary/30 active:scale-[0.99] transition-all duration-200 cursor-pointer"
          >
            Send recovery link
          </Button>
        </div>
      </form>
    </AuthSplitLayout>
  )
}
