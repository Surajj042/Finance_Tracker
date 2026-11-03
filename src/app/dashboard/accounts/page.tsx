import { db } from '@/db'
import { accounts } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AccountsClient from './accounts-client'
import { Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone } from "lucide-react"

export default async function AccountsPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  const dbAccounts = await db.query.accounts.findMany({
    where: eq(accounts.userId, user.id),
    orderBy: [desc(accounts.updatedAt)]
  })

  // Format accounts for the client
  const formattedAccounts = dbAccounts.map(acc => {
    // Determine if it's an asset or liability based on type or balance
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
      number: '••••', // Masked display
      balance: acc.balance / 100,
      isAsset,
      isArchived: acc.isArchived,
      lastUpdated: acc.updatedAt.toLocaleDateString(),
      iconName: icon.name
    }
  })

  // Aggregate active accounts in integer cents before converting to dollars
  const totalAssetsCents = dbAccounts
    .filter(a => !a.isArchived && a.type !== 'credit' && a.type !== 'Credit Card')
    .reduce((sum, a) => sum + a.balance, 0)
  const totalLiabilitiesCents = dbAccounts
    .filter(a => !a.isArchived && (a.type === 'credit' || a.type === 'Credit Card'))
    .reduce((sum, a) => sum + a.balance, 0)

  const totalAssets = totalAssetsCents / 100
  const totalLiabilities = totalLiabilitiesCents / 100

  return (
    <AccountsClient 
      initialAccounts={formattedAccounts}
      totalAssets={totalAssets}
      totalLiabilities={totalLiabilities}
      user={user}
    />
  )
}
