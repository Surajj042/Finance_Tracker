import { signup } from './actions'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { AuthForm } from '@/components/auth/auth-form'
import { SocialAuth } from '@/components/auth/social-auth'

export default async function SignupPage(props: {
  searchParams: Promise<{ error?: string; next?: string }>
}) {
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      lightImageSrc="/images/screenshots/investments-light.webp"
      darkImageSrc="/images/screenshots/investments-dark.webp"
      imageAlt="FinSpace NEPSE Investments workspace showing index benchmark, market breadth, and portfolio holdings"
      brandKicker="Built for Clarity"
      brandHeading="Know where you stand. Plan where you go."
      brandDescription="Organize accounts with integer precision, monitor NEPSE portfolios, and keep full control over your financial records."
      heading="Create your workspace."
      subheading="Start with a clearer view of your money."
      alternateText="Already have an account?"
      alternateLinkText="Log in"
      alternateHref="/login"
    >
      <div className="space-y-6">

        <AuthForm action={signup} mode="signup" error={searchParams?.error} />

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
