'use server'

import { revalidatePath } from 'next/cache'
import { apiDelete, apiGet, apiPatch, apiPost, getApiToken } from '@/lib/api/server'
import type { IouOverviewData, IouRecord, PersonRecord } from '@/lib/ious'
import {
  IouCreateSchema,
  IouForgiveSchema,
  IouPaymentSchema,
  IouSplitConvertSchema,
  IouUpdateSchema,
  PersonSchema,
} from '@/lib/schemas'
import type { z } from 'zod'

const REVALIDATE_PATHS = [
  '/dashboard',
  '/dashboard/ious',
  '/dashboard/accounts',
  '/dashboard/transactions',
  '/dashboard/reports',
]

function revalidateAll() {
  for (const path of REVALIDATE_PATHS) revalidatePath(path)
}

export async function getIouOverviewAction(): Promise<IouOverviewData> {
  return apiGet<IouOverviewData>('/ious')
}

export async function createPersonAction(
  input: z.infer<typeof PersonSchema>
): Promise<PersonRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = PersonSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid person details')
  }
  const person = await apiPost<PersonRecord>('/people', parsed.data)
  revalidateAll()
  return person
}

export async function updatePersonAction(
  personId: string,
  input: Partial<z.infer<typeof PersonSchema>>
): Promise<PersonRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = PersonSchema.partial().safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid person details')
  }
  const person = await apiPatch<PersonRecord>(`/people/${personId}`, parsed.data)
  revalidateAll()
  return person
}

export async function createIouAction(
  input: z.input<typeof IouCreateSchema>
): Promise<IouRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = IouCreateSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid IOU details')
  }
  const iou = await apiPost<IouRecord>('/ious', parsed.data)
  revalidateAll()
  return iou
}

export async function updateIouAction(
  iouId: string,
  input: z.input<typeof IouUpdateSchema>
): Promise<IouRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = IouUpdateSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid IOU update')
  }
  const iou = await apiPatch<IouRecord>(`/ious/${iouId}`, parsed.data)
  revalidateAll()
  return iou
}

export async function snoozeIouAction(
  iouId: string,
  days = 3
): Promise<IouRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const safeDays = Math.max(1, Math.min(90, Math.trunc(days)))
  const iou = await apiPost<IouRecord>(`/ious/${iouId}/snooze?days=${safeDays}`, {})
  revalidateAll()
  return iou
}

export async function recordIouPaymentAction(
  iouId: string,
  input: z.input<typeof IouPaymentSchema>
): Promise<IouRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = IouPaymentSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid repayment details')
  }
  const iou = await apiPost<IouRecord>(`/ious/${iouId}/payments`, parsed.data)
  revalidateAll()
  return iou
}

export async function forgiveIouAction(
  iouId: string,
  input: z.input<typeof IouForgiveSchema>
): Promise<IouRecord> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = IouForgiveSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid forgive options')
  }
  const iou = await apiPost<IouRecord>(`/ious/${iouId}/forgive`, parsed.data)
  revalidateAll()
  return iou
}

export async function deleteIouAction(iouId: string): Promise<void> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/ious/${iouId}`)
  revalidateAll()
}

export async function convertSplitToIousAction(
  input: z.input<typeof IouSplitConvertSchema>
): Promise<IouRecord[]> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const parsed = IouSplitConvertSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid split conversion details')
  }
  const created = await apiPost<IouRecord[]>('/ious/from-split', parsed.data)
  revalidateAll()
  return created
}
