'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts, transactions } from '@/db/schema'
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
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
}
