import { apiGet, apiPost } from '@/lib/api/server'
import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import TransactionsClient from './transactions-client'
import { getAnomalies } from '@/app/(workspace)/dashboard/actions/ai-actions'
import type {
  Account,
  Category,
  RecurringTransaction,
  Transaction,
} from '@/types/finance'
import type { IouOverviewData } from '@/lib/ious'
import { parseUtcDate } from '@/lib/budget-cycle'

export default async function TransactionsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const loadErrors: string[] = []
  const track = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
    p.catch(() => {
      loadErrors.push(label)
      return fallback
    })

  // Fetch ledger, cached reference data, recurring schedules, and open AI
  // anomaly flags concurrently from the FastAPI backend.
  const [dbTransactions, dbAccounts, dbCategories, dbRecurring, anomalies, iouOverview] = await Promise.all([
    apiGet<Transaction[]>('/transactions?limit=100'),
    apiGet<Account[]>('/accounts'),
    apiPost<Category[]>('/categories/ensure-defaults'),
    apiGet<RecurringTransaction[]>('/recurring'),
    track('anomalies', getAnomalies(), { anomalies: [] }),
    track('IOUs', apiGet<IouOverviewData>('/ious'), { people: [], ious: [] }),
  ])

  // Map to the format expected by the client UI
  const formattedTransactions = dbTransactions.map(tx => {
    const txDate = parseUtcDate(tx.date)
    const isValidDate = !isNaN(txDate.getTime())
    const isIou = tx.type === 'iou_lend' || tx.type === 'iou_borrow' || tx.type === 'iou_repayment'
    const isInvestment = tx.type === 'investment_buy' || tx.type === 'investment_sell'
    const iouLabel =
      tx.type === 'iou_lend'
        ? 'IOU • Lent'
        : tx.type === 'iou_borrow'
          ? 'IOU • Borrowed'
          : 'IOU • Repayment'
    const investmentLabel = tx.type === 'investment_buy' ? 'Investment • Buy' : 'Investment • Sell'
    return {
      id: tx.id,
      merchant: tx.merchant,
      categoryId: tx.categoryId,
      category:
        tx.category?.name ||
        (tx.type === 'transfer'
          ? 'Transfer'
          : isIou
            ? iouLabel
            : isInvestment
              ? investmentLabel
              : 'Uncategorized'),
      icon: tx.type === 'transfer' || isIou ? 'Transfer' : isInvestment ? 'TrendingUp' : (tx.category?.icon || 'Tag'),
      date: isValidDate ? txDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '',
      time: isValidDate ? txDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '',
      dateStr: isValidDate ? txDate.toISOString() : '',
      account: tx.account?.name || 'Unknown Account',
      accountId: tx.accountId,
      amount: tx.amount / 100, // convert minor units back to major
      type: tx.type,
      status: tx.status,
      notes: tx.notes || '',
      isIncome: tx.type === 'income',
      isTransfer: tx.type === 'transfer',
      isIou,
      isInvestment,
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
      flaggedIds={anomalies.anomalies.map(a => a.transactionId)}
      initialPeople={iouOverview.people || []}
      partialLoadErrors={loadErrors}
    />
  )
}
