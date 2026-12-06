import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AssistantClient from './assistant-client'

export default async function AssistantPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  return <AssistantClient user={user} />
}
