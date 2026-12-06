import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AccountsClient from './accounts-client'
import { Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone } from "lucide-react"
import { apiGet } from '@/lib/api/server'
import type { Account } from '@/types/finance'

export default async function AccountsPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  const dbAccounts = await apiGet<Account[]>('/accounts')

  const isLiabilityAccount = (type?: string) => {
    const t = type?.toLowerCase() || ''
    return t.includes('credit') || t.includes('loan') || t.includes('liab')
  }

  // Format accounts for the client
  const formattedAccounts = dbAccounts.map(acc => {
    const isAsset = !isLiabilityAccount(acc.type)

    let iconName = 'Wallet'
    const t = acc.type?.toLowerCase() || ''
    if (t.includes('bank') || t.includes('check')) iconName = 'Building'
    else if (t.includes('saving')) iconName = 'Landmark'
    else if (t.includes('invest')) iconName = 'Briefcase'
    else if (t.includes('credit') || t.includes('loan')) iconName = 'CreditCard'
    else if (t.includes('digital') || t.includes('phone') || t.includes('wallet')) iconName = 'Smartphone'

    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      institution: acc.institution || 'Personal',
      number: '••••', // Masked display
      balance: isAsset ? acc.balance / 100 : -Math.abs(acc.balance) / 100,
      isAsset,
      isArchived: acc.isArchived,
      lastUpdated: acc.updatedAt ? new Date(acc.updatedAt).toLocaleDateString() : 'N/A',
      iconName
    }
  })

  // Aggregate active accounts in integer cents before converting to dollars
  const totalAssetsCents = dbAccounts
    .filter(a => !a.isArchived && !isLiabilityAccount(a.type))
    .reduce((sum, a) => sum + (a.balance || 0), 0)
  const totalLiabilitiesCents = dbAccounts
    .filter(a => !a.isArchived && isLiabilityAccount(a.type))
    .reduce((sum, a) => sum + Math.abs(a.balance || 0), 0)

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
