import { login } from './actions'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { AuthForm } from '@/components/auth/auth-form'
import { SocialAuth } from '@/components/auth/social-auth'

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; next?: string }>
}) {
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      lightImageSrc="/images/screenshots/dashboard-light.webp"
      darkImageSrc="/images/screenshots/dashboard-dark.webp"
      imageAlt="FinSpace Overview dashboard showing balance KPIs, cash flow curve, live NEPSE ticker, and category breakdown"
      brandKicker="Personal Wealth Workspace"
      brandHeading="Your financial picture, ready when you are."
      brandDescription="Pick up right where you left off across accounts, custom budget cycles, live NEPSE holdings, and AI insights."
      heading="Welcome back."
      subheading="Log in to open your FinSpace workspace."
      alternateText="New to FinSpace?"
      alternateLinkText="Create an account"
      alternateHref="/signup"
    >
      <div className="space-y-6">
        <AuthForm action={login} mode="login" error={searchParams?.error} />

        <div className="relative my-7">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-border/80" />
          </div>
          <div className="relative flex justify-center text-xs tracking-wider">
            <span className="bg-background px-3 text-muted-foreground/80 font-medium">
              or continue with
            </span>
          </div>
        </div>

        <SocialAuth nextPath={searchParams?.next} />
      </div>
    </AuthSplitLayout>
  )
}
