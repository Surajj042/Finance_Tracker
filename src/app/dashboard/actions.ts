'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts, categories, transactions, profiles, budgets, savingsGoals } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, desc, and } from 'drizzle-orm'
import { TransactionSchema, TransferSchema, AccountSchema } from '@/lib/schemas'
import { calculateTransactionAmount, calculateTransferAmount, toMinorUnits } from '@/lib/financial'

// Transactions
export async function saveTransaction(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const amountStr = formData.get('amount') as string
  const type = formData.get('type') as string
  const accountId = formData.get('accountId') as string
  const categoryId = formData.get('categoryId') as string | null
  const merchant = formData.get('merchant') as string
  const dateStr = formData.get('date') as string
  const notes = formData.get('notes') as string | null

  const validatedFields = TransactionSchema.parse({
    id: id || undefined,
    amount: parseFloat(amountStr),
    type,
    accountId,
    categoryId: categoryId || undefined,
    merchant,
    date: dateStr,
    notes: notes || undefined
  })

  const amount = calculateTransactionAmount(validatedFields.amount, validatedFields.type as any)

  await db.transaction(async (tx) => {
    if (validatedFields.id) {
      const existing = await tx.query.transactions.findFirst({
        where: and(eq(transactions.id, validatedFields.id), eq(transactions.userId, user.id))
      })
      if (!existing) throw new Error("Transaction not found")

      const oldAccount = await tx.query.accounts.findFirst({ where: eq(accounts.id, existing.accountId) })
      if (oldAccount) {
        await tx.update(accounts).set({ balance: oldAccount.balance - existing.amount }).where(eq(accounts.id, oldAccount.id))
      }

      await tx.update(transactions).set({
        accountId: validatedFields.accountId,
        categoryId: validatedFields.categoryId,
        amount,
        type: validatedFields.type,
        merchant: validatedFields.merchant,
        date: new Date(validatedFields.date),
        notes: validatedFields.notes,
        updatedAt: new Date()
      }).where(eq(transactions.id, validatedFields.id))
    } else {
      await tx.insert(transactions).values({
        userId: user.id,
        accountId: validatedFields.accountId,
        categoryId: validatedFields.categoryId,
        amount,
        type: validatedFields.type,
        merchant: validatedFields.merchant,
        date: new Date(validatedFields.date),
        notes: validatedFields.notes,
        status: 'completed'
      })
    }

    const account = await tx.query.accounts.findFirst({ where: eq(accounts.id, validatedFields.accountId) })
    if (account) {
      await tx.update(accounts).set({ balance: account.balance + amount }).where(eq(accounts.id, account.id))
    }
  })

  revalidatePath('/dashboard')
}

export async function deleteTransaction(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.transaction(async (tx) => {
    const existing = await tx.query.transactions.findFirst({
      where: and(eq(transactions.id, id), eq(transactions.userId, user.id))
    })
    if (!existing) throw new Error("Transaction not found")

    if (existing.transferGroupId) {
      const transferLegs = await tx.query.transactions.findMany({
        where: and(eq(transactions.transferGroupId, existing.transferGroupId), eq(transactions.userId, user.id))
      })
      for (const leg of transferLegs) {
        const acc = await tx.query.accounts.findFirst({ where: eq(accounts.id, leg.accountId) })
        if (acc) {
          await tx.update(accounts).set({ balance: acc.balance - leg.amount }).where(eq(accounts.id, acc.id))
        }
      }
      await tx.delete(transactions).where(and(eq(transactions.transferGroupId, existing.transferGroupId), eq(transactions.userId, user.id)))
    } else {
      const acc = await tx.query.accounts.findFirst({ where: eq(accounts.id, existing.accountId) })
      if (acc) {
        await tx.update(accounts).set({ balance: acc.balance - existing.amount }).where(eq(accounts.id, acc.id))
      }
      await tx.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    }
  })

  revalidatePath('/dashboard')
}

export async function createTransfer(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const amountStr = formData.get('amount') as string
  const sourceAccountId = formData.get('sourceAccountId') as string
  const destinationAccountId = formData.get('destinationAccountId') as string
  const dateStr = formData.get('date') as string
  const notes = formData.get('notes') as string | null

  const validatedFields = TransferSchema.parse({
    amount: parseFloat(amountStr),
    sourceAccountId,
    destinationAccountId,
    date: dateStr,
    notes: notes || undefined
  })

  if (validatedFields.sourceAccountId === validatedFields.destinationAccountId) {
    throw new Error("Source and destination accounts must be different")
  }

  const amountInCents = toMinorUnits(validatedFields.amount)
  const transferGroupId = crypto.randomUUID()

  await db.transaction(async (tx) => {
    await tx.insert(transactions).values({
      userId: user.id,
      accountId: validatedFields.sourceAccountId,
      amount: -amountInCents,
      type: 'transfer',
      merchant: 'Transfer to another account',
      date: new Date(validatedFields.date),
      notes: validatedFields.notes,
      status: 'completed',
      transferGroupId
    })

    const sourceAcc = await tx.query.accounts.findFirst({ where: eq(accounts.id, validatedFields.sourceAccountId) })
    if (sourceAcc) {
      await tx.update(accounts).set({ balance: sourceAcc.balance - amountInCents }).where(eq(accounts.id, sourceAcc.id))
    }

    await tx.insert(transactions).values({
      userId: user.id,
      accountId: validatedFields.destinationAccountId,
      amount: amountInCents,
      type: 'transfer',
      merchant: 'Transfer from another account',
      date: new Date(validatedFields.date),
      notes: validatedFields.notes,
      status: 'completed',
      transferGroupId
    })

    const destAcc = await tx.query.accounts.findFirst({ where: eq(accounts.id, validatedFields.destinationAccountId) })
    if (destAcc) {
      await tx.update(accounts).set({ balance: destAcc.balance + amountInCents }).where(eq(accounts.id, destAcc.id))
    }
  })

  revalidatePath('/dashboard')
}

// Accounts
export async function saveAccount(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const balanceStr = formData.get('balance') as string
  const institution = formData.get('institution') as string | null

  const validatedFields = AccountSchema.parse({
    id: id || undefined,
    name,
    type,
    balance: parseFloat(balanceStr || "0"),
    institution: institution || undefined
  })

  const balanceInCents = toMinorUnits(validatedFields.balance)

  if (validatedFields.id) {
    await db.update(accounts)
      .set({ 
        name: validatedFields.name, 
        type: validatedFields.type, 
        institution: validatedFields.institution,
        balance: balanceInCents,
        updatedAt: new Date() 
      })
      .where(and(eq(accounts.id, validatedFields.id), eq(accounts.userId, user.id)))
  } else {
    await db.insert(accounts).values({
      userId: user.id,
      name: validatedFields.name,
      type: validatedFields.type,
      balance: balanceInCents,
      institution: validatedFields.institution
    })
  }

  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard')
}

export async function archiveAccount(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(accounts).set({ isArchived: true }).where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
  revalidatePath('/dashboard/accounts')
}

export async function saveCategory(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const icon = formData.get('icon') as string | null
  const color = formData.get('color') as string | null

  if (!name || !type) throw new Error("Missing required fields")

  if (id) {
    await db.update(categories)
      .set({ name, type, icon, color })
      .where(and(eq(categories.id, id), eq(categories.userId, user.id)))
  } else {
    await db.insert(categories).values({
      userId: user.id,
      name,
      type,
      icon,
      color
    })
  }

  revalidatePath('/profile/categories')
}

// Budgets
export async function saveBudget(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const categoryId = formData.get('categoryId') as string
  const amountStr = formData.get('amount') as string
  const period = formData.get('period') as string || 'monthly'

  if (!categoryId || !amountStr) throw new Error("Missing required fields")

  const amountInCents = toMinorUnits(parseFloat(amountStr))

  if (id) {
    await db.update(budgets)
      .set({ categoryId, amount: amountInCents, period, updatedAt: new Date() })
      .where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
  } else {
    await db.insert(budgets).values({
      userId: user.id,
      categoryId,
      amount: amountInCents,
      period
    })
  }

  revalidatePath('/dashboard/budgets')
}

export async function deleteBudget(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
  revalidatePath('/dashboard/budgets')
}

// Savings Goals
export async function saveGoal(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const targetAmountStr = formData.get('targetAmount') as string
  const deadlineStr = formData.get('deadline') as string | null
  const description = formData.get('description') as string | null
  const categoryId = formData.get('categoryId') as string | null
  const currentAmountStr = formData.get('currentAmount') as string | null

  if (!name || !targetAmountStr) throw new Error("Missing required fields")

  const targetAmountInCents = toMinorUnits(parseFloat(targetAmountStr))
  const currentAmountInCents = currentAmountStr ? toMinorUnits(parseFloat(currentAmountStr)) : 0
  const deadline = deadlineStr ? new Date(deadlineStr) : null;

  if (id) {
    await db.update(savingsGoals)
      .set({ 
        name, 
        targetAmount: targetAmountInCents, 
        deadline,
        description,
        categoryId: categoryId || null,
        updatedAt: new Date() 
      })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  } else {
    await db.insert(savingsGoals).values({
      userId: user.id,
      name,
      targetAmount: targetAmountInCents,
      deadline,
      description,
      categoryId: categoryId || null,
      currentAmount: currentAmountInCents,
      status: 'active'
    })
  }

  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function updateGoalProgress(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string
  const addAmountStr = formData.get('addAmount') as string

  if (!id || !addAmountStr) throw new Error("Missing required fields")

  const existing = await db.query.savingsGoals.findFirst({
    where: and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id))
  })

  if (!existing) throw new Error("Goal not found")

  const addAmountInCents = toMinorUnits(parseFloat(addAmountStr))
  
  await db.update(savingsGoals)
    .set({ currentAmount: existing.currentAmount + addAmountInCents, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))

  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function deleteGoal(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function changeGoalStatus(id: string, status: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(savingsGoals)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

// Profile update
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
      ...(email && { email }), 
      ...(currency && { currency }), 
      updatedAt: new Date() 
    })
    .where(eq(profiles.id, user.id))

  revalidatePath('/dashboard/settings')
}
