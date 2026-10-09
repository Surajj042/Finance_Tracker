import { db } from '@/db'
import { accounts, transactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { createClient } from '@/utils/supabase/server'
import AccountsClient from './accounts-client'
import { Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone } from "lucide-react"

import { connection } from 'next/server'

export const instant = false;

export default async function AccountsPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  const dbAccounts = await db.query.accounts.findMany({
    where: eq(accounts.userId, user.id),
    orderBy: [desc(accounts.updatedAt)]
  })

  // Format accounts for the client
  const formattedAccounts = dbAccounts.map(acc => {
    // Determine if it's an asset or liability based on type or balance
    // For simplicity, checking, savings, cash, investment are assets. credit is liability.
    const isAsset = acc.type !== 'credit' && acc.type !== 'Credit Card'
    
    let icon = Wallet
    if (acc.type?.toLowerCase().includes('bank') || acc.type === 'checking') icon = Building
    else if (acc.type?.toLowerCase().includes('savings')) icon = Landmark
    else if (acc.type?.toLowerCase().includes('investment')) icon = Briefcase
    else if (acc.type?.toLowerCase().includes('credit')) icon = CreditCard
    else if (acc.type?.toLowerCase().includes('digital')) icon = Smartphone

    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      institution: acc.institution || 'Personal',
      number: '••••', // Can't store real numbers, just mask
      balance: acc.balance / 100,
      isAsset,
      isArchived: acc.isArchived,
      lastUpdated: acc.updatedAt.toLocaleDateString(),
      iconName: icon.name // Need to map this back on client
    }
  })

  const totalAssets = formattedAccounts.filter(a => a.isAsset).reduce((sum, a) => sum + a.balance, 0)
  const totalLiabilities = formattedAccounts.filter(a => !a.isAsset).reduce((sum, a) => sum + a.balance, 0)

  return (
    <AccountsClient 
      initialAccounts={formattedAccounts}
      totalAssets={totalAssets}
      totalLiabilities={totalLiabilities}
      user={user}
    />
  )
}
