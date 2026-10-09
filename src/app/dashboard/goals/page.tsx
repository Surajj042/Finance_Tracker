import { createClient } from '@/utils/supabase/server'
import GoalsClient from './goals-client'
import { db } from '@/db'
import { savingsGoals, categories } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { connection } from 'next/server'

export const instant = false;

export default async function GoalsPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null;

  const userGoals = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id));
  const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));

  return <GoalsClient goals={userGoals} categories={userCategories} user={user} />
}
