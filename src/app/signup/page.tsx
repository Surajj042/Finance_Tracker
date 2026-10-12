import { signup } from './actions'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { AuthForm } from '@/components/auth/auth-form'
import { SocialAuth } from '@/components/auth/social-auth'

export default async function SignupPage(props: {
  searchParams: Promise<{ error?: string }>
}) {
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      imageSrc="/images/goals-cinematic.jpg"
      imageAlt="Cinematic coastal view at twilight"
      brandKicker="THE NEXT ERA OF FINANCIAL INTELLIGENCE"
      brandHeading="Know where you stand. Go where you want."
      brandDescription="Experience total clarity over your net worth, expenses, and milestones. Private, secure, and thoughtfully crafted."
      brandPill="FINSPACE PRIVATE"
      heading="Start building your financial future."
      subheading="A clearer view of your money starts here."
      alternateText="Already have an account?"
      alternateLinkText="Log in."
      alternateHref="/login"
    >
      <div className="space-y-6">
        {/* First-time Welcome Tour Info Banner */}
        <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/25 flex items-center gap-2.5 text-xs text-foreground">
          <span className="text-base shrink-0">✨</span>
          <p className="font-medium leading-relaxed">
            New here? An interactive welcome tour and default setup guide will pop up automatically as soon as you sign in!
          </p>
        </div>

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

        <SocialAuth />
      </div>
    </AuthSplitLayout>
  )
}
