'use server'

import * as txActions from './actions/transaction-actions'
import * as accActions from './actions/account-actions'
import * as catActions from './actions/category-actions'
import * as budgetActions from './actions/budget-actions'
import * as goalActions from './actions/goal-actions'
import * as profActions from './actions/profile-actions'
import * as plaidActions from './actions/plaid-actions'
import * as presetActions from './actions/preset-actions'
import type { QuickAddTransactionInput, PresetSaveInput } from '@/lib/schemas'

export async function saveTransaction(formData: FormData) {
  return txActions.saveTransaction(formData)
}

export async function quickSaveTransactions(items: QuickAddTransactionInput[]) {
  return txActions.quickSaveTransactions(items)
}

export async function deleteTransaction(id: string) {
  return txActions.deleteTransaction(id)
}

export async function deleteTransactions(ids: string[]) {
  return txActions.deleteTransactions(ids)
}

export async function updateTransactionsCategory(
  items: txActions.BulkCategoryItem[],
  categoryId: string | null
) {
  return txActions.updateTransactionsCategory(items, categoryId)
}

export async function createTransfer(formData: FormData) {
  return txActions.createTransfer(formData)
}

export async function saveAccount(formData: FormData) {
  return accActions.saveAccount(formData)
}

export async function archiveAccount(id: string) {
  return accActions.archiveAccount(id)
}

export async function unarchiveAccount(id: string) {
  return accActions.unarchiveAccount(id)
}

export async function deleteAccount(id: string) {
  return accActions.deleteAccount(id)
}

export async function saveCategory(input: catActions.SaveCategoryInput) {
  return catActions.saveCategory(input)
}

export async function deleteCategory(id: string) {
  return catActions.deleteCategory(id)
}

export async function getBudgetsForCycle(params?: {
  startDate?: string
  endDate?: string
  cycleOffset?: number
}) {
  return budgetActions.getBudgetsForCycle(params)
}

export async function saveBudget(formData: FormData) {
  return budgetActions.saveBudget(formData)
}

export async function deleteBudget(id: string) {
  return budgetActions.deleteBudget(id)
}

export async function saveGoal(formData: FormData) {
  return goalActions.saveGoal(formData)
}

export async function updateGoalProgress(formData: FormData) {
  return goalActions.updateGoalProgress(formData)
}

export async function deleteGoal(id: string) {
  return goalActions.deleteGoal(id)
}

export async function changeGoalStatus(goalId: string, status: string) {
  return goalActions.changeGoalStatus(goalId, status)
}

export async function updateProfile(formData: FormData) {
  return profActions.updateProfile(formData)
}

export async function createPlaidLinkToken() {
  return plaidActions.createPlaidLinkToken()
}

export async function exchangePlaidToken(
  publicToken: string,
  institutionName?: string,
  institutionId?: string,
) {
  return plaidActions.exchangePlaidToken(publicToken, institutionName, institutionId)
}

export async function syncPlaidTransactions() {
  return plaidActions.syncPlaidTransactions()
}

export async function savePresetAction(input: PresetSaveInput) {
  return presetActions.savePresetAction(input)
}

export async function deletePresetAction(presetId: string) {
  return presetActions.deletePresetAction(presetId)
}

export async function reorderPresetsAction(orderedIds: string[]) {
  return presetActions.reorderPresetsAction(orderedIds)
}

export async function logPresetAction(
  presetId: string,
  override?: { amountMinor?: number; notes?: string; date?: string }
) {
  return presetActions.logPresetAction(presetId, override)
}

export async function undoPresetLogAction(
  presetId: string,
  transactionId: string,
  previousUseCount: number,
  previousLastUsedAt: string | null
) {
  return presetActions.undoPresetLogAction(
    presetId,
    transactionId,
    previousUseCount,
    previousLastUsedAt
  )
}

export async function dismissPresetSuggestionAction(key: string) {
  return presetActions.dismissPresetSuggestionAction(key)
}
