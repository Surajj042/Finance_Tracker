import { login } from './actions'
import { connection } from 'next/server'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { AuthForm } from '@/components/auth/auth-form'
import { SocialAuth } from '@/components/auth/social-auth'

export const instant = false;

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string }>
}) {
  await connection()
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      imageSrc="/images/hero-cinematic.jpg"
      imageAlt="Cinematic penthouse overlooking city at blue hour"
      brandKicker="THE DISCIPLINE OF WEALTH"
      brandHeading="Build a life that feels like yours."
      brandDescription="Bring intentional clarity to your financial picture. Every asset, account, and ambition in unified alignment."
      brandPill="FINSPACE PRIVATE"
      heading="Welcome back."
      subheading="Your financial picture, all in one place."
      alternateText="New here?"
      alternateLinkText="Create an account."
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

        <SocialAuth />
      </div>
    </AuthSplitLayout>
  )
}
