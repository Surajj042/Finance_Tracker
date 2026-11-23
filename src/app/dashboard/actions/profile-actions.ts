'use server'

/** Thin façade over FastAPI /profile (logic: backend profile_service).
 * GoTrue metadata updates stay here — they require the user's own session. */

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { apiPatch } from '@/lib/api/server'

export async function updateProfile(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const name = formData.get('name') as string | null
  const email = formData.get('email') as string | null
  const currency = formData.get('currency') as string | null

  if (email) {
    await supabase.auth.updateUser({ email })
  }
  if (name || currency) {
    await supabase.auth.updateUser({ data: { full_name: name } })
  }

  await apiPatch('/profile', {
    fullName: name || undefined,
    email: email || undefined,
    currency: currency || undefined,
  })

  revalidatePath('/profile')
  revalidatePath('/dashboard')
}
