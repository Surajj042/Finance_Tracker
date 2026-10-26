'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { profiles } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq } from 'drizzle-orm'

export async function updateProfile(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const name = formData.get('name') as string | null
  const email = formData.get('email') as string | null
  const currency = formData.get('currency') as string | null

  if (email) {
    await supabase.auth.updateUser({ email })
  }
  if (name || currency) {
    await supabase.auth.updateUser({ data: { full_name: name } })
  }

  // Update profile in DB
  await db.update(profiles)
    .set({ 
      ...(name && { fullName: name }),
      ...(email && { email }), 
      ...(currency && { currency }), 
      updatedAt: new Date() 
    })
    .where(eq(profiles.id, user.id))

  revalidatePath('/profile')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/settings')
}
