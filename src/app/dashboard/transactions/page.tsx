import { db } from '@/db'
import { transactions, accounts, categories, recurringTransactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { createClient } from '@/utils/supabase/server'
import TransactionsClient from './transactions-client'

import { connection } from 'next/server'

export const instant = false;

export default async function TransactionsPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  // Fetch transactions with related accounts and categories
  const dbTransactions = await db.query.transactions.findMany({
    where: eq(transactions.userId, user.id),
    orderBy: [desc(transactions.date)],
    with: {
      account: true,
      category: true,
    }
  })

  // Fetch accounts and categories for the "Add Transaction" form
  const dbAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id))
  const dbCategories = await db.select().from(categories).where(eq(categories.userId, user.id))
  const dbRecurring = await db.query.recurringTransactions.findMany({
    where: eq(recurringTransactions.userId, user.id),
    orderBy: [desc(recurringTransactions.nextDate)]
  })

  // Map to the format expected by the client UI
  const formattedTransactions = dbTransactions.map(tx => ({
    id: tx.id,
    merchant: tx.merchant,
    categoryId: tx.categoryId,
    category: tx.category?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized'),
    icon: tx.type === 'transfer' ? 'Transfer' : (tx.category?.icon || 'Tag'),
    date: tx.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    time: tx.date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    dateStr: tx.date.toISOString(),
    account: tx.account?.name || 'Unknown Account',
    accountId: tx.accountId,
    amount: tx.amount / 100, // convert minor units back to dollars
    type: tx.type,
    status: tx.status,
    notes: tx.notes || '',
    isIncome: tx.amount > 0,
    isTransfer: tx.type === 'transfer',
    transferGroupId: tx.transferGroupId,
    tags: []
  }))

  return (
    <TransactionsClient 
      initialTransactions={formattedTransactions} 
      accounts={dbAccounts}
      categories={dbCategories}
      recurringTransactions={dbRecurring}
      user={user}
    />
  )
}
