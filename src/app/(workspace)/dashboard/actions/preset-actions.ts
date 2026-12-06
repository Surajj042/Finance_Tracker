'use server'

import { revalidatePath } from 'next/cache'
import { apiDelete, apiGet, apiPatch, apiPost, getApiToken } from '@/lib/api/server'
import type { PresetItem, PresetSuggestion } from '@/lib/presets'
import { PresetLogOverrideSchema, PresetSaveSchema, type PresetSaveInput } from '@/lib/schemas'
import type { Transaction } from '@/types/finance'

const REVALIDATE_PATHS = ['/dashboard', '/dashboard/transactions', '/dashboard/accounts', '/dashboard/presets']

function revalidateAll() {
  for (const path of REVALIDATE_PATHS) revalidatePath(path)
}

export interface PresetLogResponse {
  transaction: Transaction
  preset: PresetItem
  previousUseCount: number
  previousLastUsedAt: string | null
}

export async function getPresetsAction(dayStartIso?: string): Promise<PresetItem[]> {
  const query = dayStartIso ? `?day_start=${encodeURIComponent(dayStartIso)}` : ''
  return apiGet<PresetItem[]>(`/presets${query}`)
}

export async function savePresetAction(input: PresetSaveInput): Promise<PresetItem> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const parsed = PresetSaveSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid preset details')
  }

  const saved = await apiPost<PresetItem>('/presets', parsed.data)
  revalidateAll()
  return saved
}

export async function deletePresetAction(presetId: string): Promise<void> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/presets/${presetId}`)
  revalidateAll()
}

export async function reorderPresetsAction(orderedIds: string[]): Promise<PresetItem[]> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const updated = await apiPatch<PresetItem[]>('/presets/reorder', { orderedIds })
  revalidateAll()
  return updated
}

export async function logPresetAction(
  presetId: string,
  override?: { amountMinor?: number; notes?: string; date?: string }
): Promise<PresetLogResponse> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  if (override) {
    const parsed = PresetLogOverrideSchema.safeParse(override)
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Invalid amount')
    }
  }

  const res = await apiPost<PresetLogResponse>(`/presets/${presetId}/log`, override || {})
  revalidateAll()
  return res
}

export async function undoPresetLogAction(
  presetId: string,
  transactionId: string,
  previousUseCount: number,
  previousLastUsedAt: string | null
): Promise<PresetItem> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const preset = await apiPost<PresetItem>(`/presets/${presetId}/undo`, {
    transactionId,
    previousUseCount,
    previousLastUsedAt,
  })
  revalidateAll()
  return preset
}

export async function getPresetSuggestionsAction(): Promise<PresetSuggestion[]> {
  return apiGet<PresetSuggestion[]>('/presets/suggestions')
}

export async function dismissPresetSuggestionAction(key: string): Promise<void> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiPost('/presets/suggestions/dismiss', { key })
  revalidateAll()
}
