'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts, categories, transactions, profiles } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, desc, and } from 'drizzle-orm'
import { z } from 'zod'
import { budgets, savingsGoals } from '@/db/schema'

const TransactionSchema = z.object({
  id: z.string().uuid().optional(),
  amount: z.number().positive("Amount must be positive"),
  type: z.enum(['income', 'expense', 'transfer']),
  accountId: z.string().uuid("Invalid account"),
  categoryId: z.string().uuid("Invalid category").optional().nullable(),
  merchant: z.string().min(1, "Description is required"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional()
})

const TransferSchema = z.object({
  amount: z.number().positive("Amount must be positive"),
  sourceAccountId: z.string().uuid("Invalid source account"),
  destinationAccountId: z.string().uuid("Invalid destination account"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional()
})

const AccountSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Name is required"),
  type: z.string().min(1, "Type is required"),
  balance: z.number(), // initial balance can be negative or positive
  institution: z.string().optional(),
  creditLimit: z.number().optional()
})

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

  let amount = Math.round(validatedFields.amount * 100)
  if (validatedFields.type === 'expense') {
    amount = -Math.abs(amount)
  } else if (validatedFields.type === 'income') {
    amount = Math.abs(amount)
  }

  await db.transaction(async (tx) => {
    // If editing, reverse the previous transaction impact first
    if (validatedFields.id) {
      const existing = await tx.query.transactions.findFirst({
        where: and(eq(transactions.id, validatedFields.id), eq(transactions.userId, user.id))
      })
      if (!existing) throw new Error("Transaction not found")

      // Reverse from account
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

    // Apply new impact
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

    // If it's part of a transfer, delete both legs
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

  const amountInCents = Math.round(validatedFields.amount * 100)
  const transferGroupId = crypto.randomUUID()

  await db.transaction(async (tx) => {
    // 1. Source (Negative amount)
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

    // 2. Destination (Positive amount)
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
  
  const validatedFields = AccountSchema.parse({
    id: id || undefined,
    name,
    type,
    balance: parseFloat(balanceStr || "0")
  })

  const balanceInCents = Math.round(validatedFields.balance * 100)

  if (validatedFields.id) {
    await db.update(accounts)
      .set({ name: validatedFields.name, type: validatedFields.type }) // Balance isn't directly updated for existing accounts here normally, but keeping simple
      .where(and(eq(accounts.id, validatedFields.id), eq(accounts.userId, user.id)))
  } else {
    await db.insert(accounts).values({
      userId: user.id,
      name: validatedFields.name,
      type: validatedFields.type,
      balance: balanceInCents
    })
  }

  revalidatePath('/dashboard')
}

export async function archiveAccount(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(accounts)
    .set({ isArchived: true })
    .where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))

  revalidatePath('/dashboard')
}

// Categories
export async function saveCategory(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const name = formData.get('name') as string
  const type = formData.get('type') as string // 'income' | 'expense'

  if (!name || !type) throw new Error("Missing required fields")

  await db.insert(categories).values({
    userId: user.id,
    name,
    type
  })

  revalidatePath('/dashboard')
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

  const amountInCents = Math.round(parseFloat(amountStr) * 100)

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

  if (!name || !targetAmountStr) throw new Error("Missing required fields")

  const targetAmountInCents = Math.round(parseFloat(targetAmountStr) * 100)
  const deadline = deadlineStr ? new Date(deadlineStr) : null;

  if (id) {
    await db.update(savingsGoals)
      .set({ name, targetAmount: targetAmountInCents, deadline, updatedAt: new Date() })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  } else {
    await db.insert(savingsGoals).values({
      userId: user.id,
      name,
      targetAmount: targetAmountInCents,
      deadline,
      currentAmount: 0,
      status: 'active'
    })
  }

  revalidatePath('/dashboard/budgets')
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

  const addAmountInCents = Math.round(parseFloat(addAmountStr) * 100)
  
  await db.update(savingsGoals)
    .set({ currentAmount: existing.currentAmount + addAmountInCents, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))

  revalidatePath('/dashboard/budgets')
}

export async function deleteGoal(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  revalidatePath('/dashboard/budgets')
}

export async function changeGoalStatus(id: string, status: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(savingsGoals)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  
  revalidatePath('/dashboard/budgets')
}

export async function getDashboardData() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: "Unauthorized" }

  const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id))
  const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id))
  const userTransactions = await db.select().from(transactions).where(eq(transactions.userId, user.id)).orderBy(desc(transactions.date)).limit(10)

  const totalBalance = userAccounts.reduce((acc, account) => acc + account.balance, 0)
  
  return { accounts: userAccounts, categories: userCategories, transactions: userTransactions, totalBalance }
}
