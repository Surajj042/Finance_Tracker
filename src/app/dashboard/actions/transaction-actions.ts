'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts, categories, transactions } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { TransactionSchema, TransferSchema } from '@/lib/schemas'
import { calculateTransactionAmount, toMinorUnits } from '@/lib/financial'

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

  // Verify target account belongs to the authenticated user (prevents IDOR)
  const targetAccount = await db.query.accounts.findFirst({
    where: and(eq(accounts.id, validatedFields.accountId), eq(accounts.userId, user.id))
  })
  if (!targetAccount) {
    throw new Error("Target account not found or access denied")
  }

  // If category is provided, verify it belongs to user
  if (validatedFields.categoryId) {
    const targetCategory = await db.query.categories.findFirst({
      where: and(eq(categories.id, validatedFields.categoryId), eq(categories.userId, user.id))
    })
    if (!targetCategory) {
      throw new Error("Category not found or access denied")
    }
  }

  const amount = calculateTransactionAmount(validatedFields.amount, validatedFields.type as any)

  await db.transaction(async (tx) => {
    if (validatedFields.id) {
      const existing = await tx.query.transactions.findFirst({
        where: and(eq(transactions.id, validatedFields.id), eq(transactions.userId, user.id))
      })
      if (!existing) throw new Error("Transaction not found")

      if (existing.accountId === validatedFields.accountId) {
        // Same account: apply delta
        const diff = amount - existing.amount
        await tx.update(accounts)
          .set({ balance: targetAccount.balance + diff, updatedAt: new Date() })
          .where(eq(accounts.id, targetAccount.id))
      } else {
        // Changed account: reverse old account, credit new account
        const oldAccount = await tx.query.accounts.findFirst({
          where: and(eq(accounts.id, existing.accountId), eq(accounts.userId, user.id))
        })
        if (oldAccount) {
          await tx.update(accounts)
            .set({ balance: oldAccount.balance - existing.amount, updatedAt: new Date() })
            .where(eq(accounts.id, oldAccount.id))
        }
        await tx.update(accounts)
          .set({ balance: targetAccount.balance + amount, updatedAt: new Date() })
          .where(eq(accounts.id, targetAccount.id))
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

      await tx.update(accounts)
        .set({ balance: targetAccount.balance + amount, updatedAt: new Date() })
        .where(eq(accounts.id, targetAccount.id))
    }
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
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
        const acc = await tx.query.accounts.findFirst({
          where: and(eq(accounts.id, leg.accountId), eq(accounts.userId, user.id))
        })
        if (acc) {
          await tx.update(accounts)
            .set({ balance: acc.balance - leg.amount, updatedAt: new Date() })
            .where(eq(accounts.id, acc.id))
        }
      }
      await tx.delete(transactions).where(and(eq(transactions.transferGroupId, existing.transferGroupId), eq(transactions.userId, user.id)))
    } else {
      const acc = await tx.query.accounts.findFirst({
        where: and(eq(accounts.id, existing.accountId), eq(accounts.userId, user.id))
      })
      if (acc) {
        await tx.update(accounts)
          .set({ balance: acc.balance - existing.amount, updatedAt: new Date() })
          .where(eq(accounts.id, acc.id))
      }
      await tx.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    }
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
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

  // Ensure BOTH accounts belong to the authenticated user (prevents IDOR)
  const [sourceAcc, destAcc] = await Promise.all([
    db.query.accounts.findFirst({
      where: and(eq(accounts.id, validatedFields.sourceAccountId), eq(accounts.userId, user.id))
    }),
    db.query.accounts.findFirst({
      where: and(eq(accounts.id, validatedFields.destinationAccountId), eq(accounts.userId, user.id))
    })
  ])

  if (!sourceAcc || !destAcc) {
    throw new Error("One or both accounts not found or access denied")
  }

  const amountInCents = toMinorUnits(validatedFields.amount)
  const transferGroupId = crypto.randomUUID()

  await db.transaction(async (tx) => {
    // 1. Debit source account
    await tx.insert(transactions).values({
      userId: user.id,
      accountId: validatedFields.sourceAccountId,
      amount: -amountInCents,
      type: 'transfer',
      merchant: `Transfer to ${destAcc.name}`,
      date: new Date(validatedFields.date),
      notes: validatedFields.notes,
      status: 'completed',
      transferGroupId
    })

    await tx.update(accounts)
      .set({ balance: sourceAcc.balance - amountInCents, updatedAt: new Date() })
      .where(eq(accounts.id, sourceAcc.id))

    // 2. Credit destination account
    await tx.insert(transactions).values({
      userId: user.id,
      accountId: validatedFields.destinationAccountId,
      amount: amountInCents,
      type: 'transfer',
      merchant: `Transfer from ${sourceAcc.name}`,
      date: new Date(validatedFields.date),
      notes: validatedFields.notes,
      status: 'completed',
      transferGroupId
    })

    await tx.update(accounts)
      .set({ balance: destAcc.balance + amountInCents, updatedAt: new Date() })
      .where(eq(accounts.id, destAcc.id))
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
}
