import { db } from '@/db'
import { categories } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { createClient } from '@/utils/supabase/server'
import SettingsClient from './settings-client'

export const instant = false;

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  const dbCategories = await db.query.categories.findMany({
    where: eq(categories.userId, user.id)
  })

  return (
    <SettingsClient 
      categories={dbCategories}
    />
  )
}
