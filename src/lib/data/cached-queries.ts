import { unstable_cache, revalidateTag, updateTag } from 'next/cache'
import { db } from '@/db'
import { categories, accounts, savingsGoals, profiles } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'

/**
 * Cached categories query per user.
 * Categories change rarely; caching them avoids full DB round-trips on every page switch.
 */
export const getCachedCategories = (userId: string) =>
  unstable_cache(
    async () => {
      return await db.select().from(categories).where(eq(categories.userId, userId))
    },
    [`user-categories-${userId}`],
    {
      revalidate: 3600, // 1 hour cache
      tags: [`categories-${userId}`],
    }
  )()

/**
 * Cached accounts query per user.
 */
export const getCachedAccounts = (userId: string) =>
  unstable_cache(
    async () => {
      return await db.select().from(accounts).where(eq(accounts.userId, userId)).orderBy(desc(accounts.updatedAt))
    },
    [`user-accounts-${userId}`],
    {
      revalidate: 1800, // 30 minutes cache
      tags: [`accounts-${userId}`],
    }
  )()

/**
 * Cached savings goals query per user.
 */
export const getCachedSavingsGoals = (userId: string) =>
  unstable_cache(
    async () => {
      return await db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId))
    },
    [`user-goals-${userId}`],
    {
      revalidate: 1800, // 30 minutes cache
      tags: [`goals-${userId}`],
    }
  )()

/**
 * Cached user profile query per user.
 */
export const getCachedProfile = (userId: string) =>
  unstable_cache(
    async () => {
      return await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
      })
    },
    [`user-profile-${userId}`],
    {
      revalidate: 3600, // 1 hour cache
      tags: [`profile-${userId}`],
    }
  )()

/**
 * Cache invalidation helpers for Server Actions
 */
export function invalidateCategoryCache(userId: string) {
  try {
    updateTag(`categories-${userId}`)
  } catch {
    revalidateTag(`categories-${userId}`, { expire: 0 })
  }
}

export function invalidateAccountCache(userId: string) {
  try {
    updateTag(`accounts-${userId}`)
  } catch {
    revalidateTag(`accounts-${userId}`, { expire: 0 })
  }
}

export function invalidateGoalCache(userId: string) {
  try {
    updateTag(`goals-${userId}`)
  } catch {
    revalidateTag(`goals-${userId}`, { expire: 0 })
  }
}

export function invalidateProfileCache(userId: string) {
  try {
    updateTag(`profile-${userId}`)
  } catch {
    revalidateTag(`profile-${userId}`, { expire: 0 })
  }
}

