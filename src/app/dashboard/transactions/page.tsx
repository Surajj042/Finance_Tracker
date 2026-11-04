import { db } from '@/db'
import { transactions, recurringTransactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import TransactionsClient from './transactions-client'
import { getCachedAccounts, getCachedCategories } from '@/lib/data/cached-queries'

export default async function TransactionsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch cached semi-static records and transactions concurrently
  const [dbTransactions, dbAccounts, dbCategories, dbRecurring] = await Promise.all([
    db.query.transactions.findMany({
      where: eq(transactions.userId, user.id),
      orderBy: [desc(transactions.date)],
      limit: 100, // Capped to avoid serializing unbounded records into RSC
      with: {
        account: true,
        category: true,
      },
    }),
    getCachedAccounts(user.id),
    getCachedCategories(user.id),
    db.query.recurringTransactions.findMany({
      where: eq(recurringTransactions.userId, user.id),
      orderBy: [desc(recurringTransactions.nextDate)],
    }),
  ])

  // Map to the format expected by the client UI
  const formattedTransactions = dbTransactions.map(tx => {
    const txDate = new Date(tx.date)
    const isValidDate = !isNaN(txDate.getTime())
    return {
      id: tx.id,
      merchant: tx.merchant,
      categoryId: tx.categoryId,
      category: tx.category?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized'),
      icon: tx.type === 'transfer' ? 'Transfer' : (tx.category?.icon || 'Tag'),
      date: isValidDate ? txDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '',
      time: isValidDate ? txDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '',
      dateStr: isValidDate ? txDate.toISOString() : '',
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
    }
  })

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
