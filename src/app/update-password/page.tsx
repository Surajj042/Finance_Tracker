import { updatePassword } from './actions'
import { connection } from 'next/server'
import { AuthSplitLayout } from '@/components/auth/auth-split-layout'
import { AuthFormUpdatePassword } from '@/components/auth/auth-form-update'

export const instant = false;

export default async function UpdatePasswordPage(props: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  await connection()
  const searchParams = await props.searchParams

  return (
    <AuthSplitLayout
      imageSrc="/images/cta-cinematic.jpg"
      imageAlt="Architectural curves at blue hour"
      brandKicker="SECURITY CREDENTIALS"
      brandHeading="Set your new private key."
      brandDescription="Choose a strong, unique password to maintain uninterrupted and protected access to your financial portfolio."
      brandPill="FINSPACE SECURITY"
      heading="Update password."
      subheading="Please enter your new password below."
      alternateText="Remember your current password?"
      alternateLinkText="Back to log in."
      alternateHref="/login"
    >
      <AuthFormUpdatePassword action={updatePassword} error={searchParams?.error} />
    </AuthSplitLayout>
  )
}
