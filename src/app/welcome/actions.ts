'use server'

import { createClient } from '@/utils/supabase/server'
import { db } from '@/db'
import { profiles, categories, accounts, transactions } from '@/db/schema'
import { eq, and } from 'drizzle-orm'
import { ensureDefaultCategories, DEFAULT_CATEGORIES } from '@/lib/default-categories'
import { toMinorUnits, calculateTransactionAmount } from '@/lib/financial'
import { revalidatePath } from 'next/cache'

export async function getTutorialInitialState() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return {
      isAuthenticated: false,
      user: null,
      categories: DEFAULT_CATEGORIES.map(c => ({
        id: c.name,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
        description: c.description
      })),
      currency: 'USD'
    }
  }

  // User is authenticated, ensure default categories exist
  const userCats = await ensureDefaultCategories(user.id, user.email ?? '')
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  })

  return {
    isAuthenticated: true,
    user: {
      id: user.id,
      email: user.email || '',
      name: profile?.fullName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
    },
    categories: userCats.length > 0 ? userCats : DEFAULT_CATEGORIES,
    currency: profile?.currency || 'USD'
  }
}

export async function tutorialSignUp(formData: FormData) {
  const supabase = await createClient()

  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string
  const name = (formData.get('name') as string)?.trim()

  if (!email || !password) {
    return { error: 'Please enter both email and password.' }
  }

  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' }
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name || email.split('@')[0],
      },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/auth/callback`,
    }
  })

  if (error) {
    return { error: error.message }
  }

  if (data?.user && data?.user?.identities?.length === 0) {
    return { error: 'This email is already registered. Please sign in.' }
  }

  const userId = data?.user?.id
  if (userId) {
    // Ensure profile row exists
    try {
      await db.insert(profiles).values({
        id: userId,
        email,
        fullName: name || null,
        currency: 'USD',
      }).onConflictDoUpdate({
        target: profiles.id,
        set: {
          fullName: name || undefined,
          email
        }
      })
    } catch (e) {
      console.error('Error creating profile in tutorialSignUp:', e)
    }

    // Seed default categories
    const seededCategories = await ensureDefaultCategories(userId, email)

    revalidatePath('/dashboard')

    return {
      success: true,
      requiresEmailConfirmation: data?.session === null,
      user: {
        id: userId,
        email,
        name: name || email.split('@')[0],
      },
      categories: seededCategories
    }
  }

  return { error: 'Unable to initialize account. Please try again.' }
}

export async function tutorialSignIn(formData: FormData) {
  const supabase = await createClient()

  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Please enter both email and password.' }
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  })

  if (error) {
    return { error: error.message }
  }

  const user = data.user
  if (user) {
    const seededCategories = await ensureDefaultCategories(user.id, user.email ?? email)
    const profile = await db.query.profiles.findFirst({
      where: eq(profiles.id, user.id)
    })

    revalidatePath('/', 'layout')

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email || email,
        name: profile?.fullName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
      },
      categories: seededCategories,
      currency: profile?.currency || 'USD'
    }
  }

  return { error: 'Failed to sign in.' }
}

export async function tutorialUpdatePreferences(data: { currency: string }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized' }
  }

  try {
    await db.update(profiles)
      .set({
        currency: data.currency || 'USD',
        updatedAt: new Date()
      })
      .where(eq(profiles.id, user.id))

    revalidatePath('/', 'layout')
    return { success: true }
  } catch (error: any) {
    console.error('Error updating tutorial preferences:', error)
    return { error: error.message || 'Failed to update preferences' }
  }
}

export async function tutorialAddCategory(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized' }
  }

  const name = (formData.get('name') as string)?.trim()
  const type = (formData.get('type') as 'income' | 'expense') || 'expense'
  const icon = (formData.get('icon') as string) || 'Tag'
  const color = (formData.get('color') as string) || '#2563FF'

  if (!name) {
    return { error: 'Category name is required' }
  }

  try {
    await db.insert(categories).values({
      userId: user.id,
      name,
      type,
      icon,
      color
    })

    const updated = await db.select().from(categories).where(eq(categories.userId, user.id))
    revalidatePath('/', 'layout')
    return { success: true, categories: updated }
  } catch (error: any) {
    console.error('Error adding category in tutorial:', error)
    return { error: error.message || 'Failed to add category' }
  }
}

export async function markWelcomeTourCompleted() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized' }
  }

  try {
    const currentProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, user.id)
    })

    const preferences = (currentProfile?.preferences as Record<string, any>) || {}

    await db.update(profiles)
      .set({
        preferences: {
          ...preferences,
          hasSeenWelcomeTour: true
        },
        updatedAt: new Date()
      })
      .where(eq(profiles.id, user.id))

    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    console.error('Error marking welcome tour completed:', error)
    return { error: error.message || 'Failed to update preferences' }
  }
}

export async function resetWelcomeTour() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  try {
    const currentProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, user.id)
    })

    const preferences = (currentProfile?.preferences as Record<string, any>) || {}

    await db.update(profiles)
      .set({
        preferences: {
          ...preferences,
          hasSeenWelcomeTour: false
        },
        updatedAt: new Date()
      })
      .where(eq(profiles.id, user.id))

    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to reset tour' }
  }
}

export async function trainingCreateAccount(params: {
  name: string
  type: string
  balance: number
  institution?: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  try {
    const balanceInCents = toMinorUnits(params.balance)

    const [newAccount] = await db.insert(accounts).values({
      userId: user.id,
      name: params.name,
      type: params.type,
      balance: balanceInCents,
      institution: params.institution || null
    }).returning()

    const allAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id))

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/accounts')
    return { success: true, account: newAccount, accounts: allAccounts }
  } catch (error: any) {
    console.error('Error in trainingCreateAccount:', error)
    return { error: error.message || 'Failed to create account' }
  }
}

export async function trainingCreateTransaction(params: {
  accountId: string
  amount: number
  type: 'income' | 'expense'
  categoryId?: string | null
  merchant: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  try {
    const amountInCents = calculateTransactionAmount(params.amount, params.type)

    const result = await db.transaction(async (tx) => {
      const [newTx] = await tx.insert(transactions).values({
        userId: user.id,
        accountId: params.accountId,
        categoryId: params.categoryId || null,
        amount: amountInCents,
        type: params.type,
        merchant: params.merchant,
        date: new Date(),
        status: 'completed',
        notes: 'Recorded during FinSpace Training'
      }).returning()

      const targetAccount = await tx.query.accounts.findFirst({
        where: and(eq(accounts.id, params.accountId), eq(accounts.userId, user.id))
      })

      if (!targetAccount) {
        throw new Error('Account not found or access denied')
      }

      const updatedBalance = targetAccount.balance + amountInCents
      await tx.update(accounts)
        .set({ balance: updatedBalance, updatedAt: new Date() })
        .where(eq(accounts.id, targetAccount.id))

      return { newTx, updatedBalance }
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/transactions')
    return { 
      success: true, 
      transaction: result.newTx, 
      newBalance: result.updatedBalance 
    }
  } catch (error: any) {
    console.error('Error in trainingCreateTransaction:', error)
    return { error: error.message || 'Failed to record transaction' }
  }
}

export async function trainingDeleteTransaction(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  try {
    let restoredBalance = 0

    await db.transaction(async (tx) => {
      const existing = await tx.query.transactions.findFirst({
        where: and(eq(transactions.id, id), eq(transactions.userId, user.id))
      })
      if (!existing) throw new Error('Transaction not found')

      const acc = await tx.query.accounts.findFirst({
        where: eq(accounts.id, existing.accountId)
      })

      if (acc) {
        restoredBalance = acc.balance - existing.amount
        await tx.update(accounts)
          .set({ balance: restoredBalance, updatedAt: new Date() })
          .where(eq(accounts.id, acc.id))
      }

      await tx.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/transactions')
    return { success: true, restoredBalance }
  } catch (error: any) {
    console.error('Error in trainingDeleteTransaction:', error)
    return { error: error.message || 'Failed to remove transaction' }
  }
}
