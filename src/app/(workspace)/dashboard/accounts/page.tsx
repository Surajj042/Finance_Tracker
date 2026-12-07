import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AccountsClient from './accounts-client'
import { Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone } from "lucide-react"
import { apiGet } from '@/lib/api/server'
import { convertMinorUsingBaseRates, getCurrencyMinorScale } from '@/lib/currency'
import type { Account } from '@/types/finance'

export default async function AccountsPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  const loadErrors: string[] = []
  const [dbAccounts, fxPayload] = await Promise.all([
    apiGet<Account[]>('/accounts'),
    apiGet<{ base: string; rates: Record<string, number> }>('/fx/rates').catch(() => {
      loadErrors.push('FX rates')
      return null
    }),
  ])
  const baseCurrency = (fxPayload?.base || 'NPR').toUpperCase()
  const fxRates = fxPayload?.rates ?? null
  const baseScale = getCurrencyMinorScale(baseCurrency)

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

    const accCurrency = (acc.currency || baseCurrency).toUpperCase()
    const accScale = getCurrencyMinorScale(accCurrency)
    const signedMinor = isAsset ? acc.balance : -Math.abs(acc.balance)

    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      currency: accCurrency,
      balanceMinor: signedMinor,
      institution: acc.institution || 'Personal',
      number: '••••', // Masked display
      balance: signedMinor / accScale,
      isAsset,
      isArchived: acc.isArchived,
      lastUpdated: acc.updatedAt ? new Date(acc.updatedAt).toLocaleDateString() : 'N/A',
      iconName
    }
  })

  // Aggregate active accounts in base-currency minor units before converting to major units
  const toBaseMinor = (minor: number, fromCur?: string | null) =>
    convertMinorUsingBaseRates(minor, fromCur || baseCurrency, baseCurrency, fxRates) ?? minor

  const totalAssetsCents = dbAccounts
    .filter(a => !a.isArchived && !isLiabilityAccount(a.type))
    .reduce((sum, a) => sum + toBaseMinor(a.balance || 0, a.currency), 0)
  const totalLiabilitiesCents = dbAccounts
    .filter(a => !a.isArchived && isLiabilityAccount(a.type))
    .reduce((sum, a) => sum + Math.abs(toBaseMinor(a.balance || 0, a.currency)), 0)

  const totalAssets = totalAssetsCents / baseScale
  const totalLiabilities = totalLiabilitiesCents / baseScale

  return (
    <AccountsClient
      initialAccounts={formattedAccounts}
      totalAssets={totalAssets}
      totalLiabilities={totalLiabilities}
      baseCurrency={baseCurrency}
      partialLoadErrors={loadErrors}
      user={user}
    />
  )
}
