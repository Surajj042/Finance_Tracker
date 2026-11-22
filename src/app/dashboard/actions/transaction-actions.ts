'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts, categories, transactions } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and, ne, sql } from 'drizzle-orm'
import { TransactionSchema, TransferSchema } from '@/lib/schemas'
import { calculateTransactionAmount, toMinorUnits, parseUserAmount } from '@/lib/financial'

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
    amount: parseUserAmount(amountStr),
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

      if (existing.transferGroupId && validatedFields.type !== 'transfer') {
        // Clean up partner leg if converted from a transfer
        const otherLegs = await tx.query.transactions.findMany({
          where: and(
            eq(transactions.transferGroupId, existing.transferGroupId),
            eq(transactions.userId, user.id),
            ne(transactions.id, existing.id)
          )
        })
        for (const leg of otherLegs) {
          const partnerAcc = await tx.query.accounts.findFirst({
            where: and(eq(accounts.id, leg.accountId), eq(accounts.userId, user.id))
          })
          if (partnerAcc) {
            await tx.update(accounts)
              .set({ balance: sql`${accounts.balance} - ${leg.amount}`, updatedAt: new Date() })
              .where(eq(accounts.id, partnerAcc.id))
          }
        }
        await tx.delete(transactions).where(and(
          eq(transactions.transferGroupId, existing.transferGroupId),
          eq(transactions.userId, user.id),
          ne(transactions.id, existing.id)
        ))
      }

      if (existing.accountId === validatedFields.accountId) {
        // Same account: apply delta
        const diff = amount - existing.amount
        await tx.update(accounts)
          .set({ balance: sql`${accounts.balance} + ${diff}`, updatedAt: new Date() })
          .where(eq(accounts.id, targetAccount.id))
      } else {
        // Changed account: reverse old account, credit new account
        const oldAccount = await tx.query.accounts.findFirst({
          where: and(eq(accounts.id, existing.accountId), eq(accounts.userId, user.id))
        })
        if (oldAccount) {
          await tx.update(accounts)
            .set({ balance: sql`${accounts.balance} - ${existing.amount}`, updatedAt: new Date() })
            .where(eq(accounts.id, oldAccount.id))
        }
        await tx.update(accounts)
          .set({ balance: sql`${accounts.balance} + ${amount}`, updatedAt: new Date() })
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
        transferGroupId: validatedFields.type === 'transfer' ? existing.transferGroupId : null,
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
        .set({ balance: sql`${accounts.balance} + ${amount}`, updatedAt: new Date() })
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
            .set({ balance: sql`${accounts.balance} - ${leg.amount}`, updatedAt: new Date() })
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
          .set({ balance: sql`${accounts.balance} - ${existing.amount}`, updatedAt: new Date() })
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

  const id = formData.get('id') as string | null
  const transferGroupIdParam = formData.get('transferGroupId') as string | null
  const amountStr = formData.get('amount') as string
  const sourceAccountId = formData.get('sourceAccountId') as string
  const destinationAccountId = formData.get('destinationAccountId') as string
  const dateStr = formData.get('date') as string
  const notes = formData.get('notes') as string | null

  const validatedFields = TransferSchema.parse({
    amount: parseUserAmount(amountStr),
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
  const transferGroupId = transferGroupIdParam || crypto.randomUUID()

  await db.transaction(async (tx) => {
    // If updating an existing transfer or transaction, reverse old legs first
    if (transferGroupIdParam || id) {
      const existingTx = await tx.query.transactions.findFirst({
        where: and(
          transferGroupIdParam ? eq(transactions.transferGroupId, transferGroupIdParam) : eq(transactions.id, id!),
          eq(transactions.userId, user.id)
        )
      })

      if (existingTx) {
        const tGroupId = existingTx.transferGroupId || transferGroupIdParam
        if (tGroupId) {
          const oldLegs = await tx.query.transactions.findMany({
            where: and(eq(transactions.transferGroupId, tGroupId), eq(transactions.userId, user.id))
          })
          for (const leg of oldLegs) {
            const acc = await tx.query.accounts.findFirst({
              where: and(eq(accounts.id, leg.accountId), eq(accounts.userId, user.id))
            })
            if (acc) {
              await tx.update(accounts)
                .set({ balance: sql`${accounts.balance} - ${leg.amount}`, updatedAt: new Date() })
                .where(eq(accounts.id, acc.id))
            }
          }
          await tx.delete(transactions).where(and(eq(transactions.transferGroupId, tGroupId), eq(transactions.userId, user.id)))
        } else {
          // If a single transaction is being replaced with a transfer
          const oldAcc = await tx.query.accounts.findFirst({
            where: and(eq(accounts.id, existingTx.accountId), eq(accounts.userId, user.id))
          })
          if (oldAcc) {
            await tx.update(accounts)
              .set({ balance: sql`${accounts.balance} - ${existingTx.amount}`, updatedAt: new Date() })
              .where(eq(accounts.id, oldAcc.id))
          }
          await tx.delete(transactions).where(and(eq(transactions.id, existingTx.id), eq(transactions.userId, user.id)))
        }
      }
    }

    // Refresh accounts after any reversal
    const currentSource = await tx.query.accounts.findFirst({
      where: and(eq(accounts.id, validatedFields.sourceAccountId), eq(accounts.userId, user.id))
    })
    const currentDest = await tx.query.accounts.findFirst({
      where: and(eq(accounts.id, validatedFields.destinationAccountId), eq(accounts.userId, user.id))
    })

    if (!currentSource || !currentDest) {
      throw new Error("Target accounts not found")
    }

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
      .set({ balance: sql`${accounts.balance} - ${amountInCents}`, updatedAt: new Date() })
      .where(eq(accounts.id, currentSource.id))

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
      .set({ balance: sql`${accounts.balance} + ${amountInCents}`, updatedAt: new Date() })
      .where(eq(accounts.id, currentDest.id))
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
}
