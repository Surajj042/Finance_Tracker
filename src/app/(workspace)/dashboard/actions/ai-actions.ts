'use server'

/**
 * Thin Server Action façades for AI features — all intelligence lives in
 * FastAPI (backend/app/ai/). These forward with the user's session token,
 * revalidate affected paths, and return structured results.
 */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, getApiToken } from '@/lib/api/server'
import { apiFetch } from '@/lib/api/client'

export interface AiCategoryResult {
  categoryId: string | null
  categoryName: string | null
  confidence: number
  reasoning: string
  source: 'cache' | 'history' | 'ai' | 'rules' | 'fuzzy' | 'none'
}

export async function autoCategorize(input: {
  merchant: string
  description?: string | null
  amount?: number | null // minor units
  type?: string
}): Promise<AiCategoryResult> {
  return apiPost<AiCategoryResult>('/ai/categorize', input)
}

export async function autoCategorizeUncategorized(): Promise<{
  updated: number
  skipped: number
  remaining: number
}> {
  const result = await apiPost<{ updated: number; skipped: number; remaining: number }>(
    '/ai/categorize/bulk'
  )
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  return result
}

export interface ScanReceiptDraft {
  merchantName: string
  date: string // YYYY-MM-DD
  totalAmount: number // minor units
  taxAmount: number | null
  currency: string
  suggestedCategoryId: string | null
  suggestedCategoryName: string | null
  lineItems: { name: string; qty: number; price: number }[] // minor-unit prices
  confidence: number
  reconciliationWarning?: string | null
}

/** Uploads the receipt file to FastAPI and returns a reviewable draft —
 * nothing is saved until the user confirms in the Scan Bill dialog. */
export async function scanReceipt(formData: FormData): Promise<ScanReceiptDraft> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) throw new Error('No file uploaded')
  const payload = new FormData()
  payload.append('file', file)
  return apiFetch<ScanReceiptDraft>('/ai/scan-receipt', {
    method: 'POST',
    body: payload,
    token,
  })
}

// ---------- Feature 3: anomalies ----------

export interface AiAnomaly {
  id: string
  transactionId: string
  anomalyType: 'amount_outlier' | 'category_spike' | 'duplicate_charge'
  severity: 'low' | 'medium' | 'high'
  amount: number // minor units
  baselineAmount: number | null
  zScore: number | null
  explanation: string
  merchant: string | null
  date: string | null
  categoryName: string | null
}

export async function getAnomalies(): Promise<{ anomalies: AiAnomaly[] }> {
  return apiGet<{ anomalies: AiAnomaly[] }>('/ai/anomalies')
}

export async function dismissAnomaly(anomalyId: string): Promise<{ success: boolean }> {
  const result = await apiPatch<{ success: boolean }>(`/ai/anomalies/${anomalyId}/dismiss`)
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  return result
}

export async function dismissAllAnomalies(): Promise<{ success: boolean; count: number }> {
  const result = await apiPatch<{ success: boolean; count: number }>('/ai/anomalies/dismiss-all')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  return result
}

export async function deleteAllAnomalyTransactions(): Promise<{ success: boolean; count: number }> {
  const result = await apiDelete<{ success: boolean; count: number }>('/ai/anomalies/delete-all')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/accounts')
  return result
}

// ---------- Feature 4: forecast ----------

export interface AiForecast {
  history: { month: string; income: number; expense: number }[]
  forecast: {
    month: string
    amount: number
    method: string
    perCategory: { categoryId: string; name: string; forecast: number; trend: string; spentThisMonth: number }[]
  }
  pace: {
    month: string
    spentSoFar: number
    projectedTotal: number
    daysElapsed: number
    daysInMonth: number
    budgetAlerts: { categoryId: string; name: string; budgetAmount: number; projectedSpend: number; overBy: number }[]
  }
  narrative: string
  aiAvailable: boolean
}

export async function getForecast(): Promise<AiForecast> {
  return apiGet<AiForecast>('/ai/forecast')
}

// ---------- Feature 5: reports ----------

export interface AiReportSummary {
  id: string
  title: string
  periodType: string
  periodStart: string
  periodEnd: string
  createdAt: string | null
}

export interface AiReportFull extends AiReportSummary {
  metrics: Record<string, unknown>
  content: string
  aiGenerated?: boolean
}

export async function getAiReports(): Promise<{ reports: AiReportSummary[] }> {
  return apiGet<{ reports: AiReportSummary[] }>('/ai/reports')
}

export async function getAiReport(reportId: string): Promise<AiReportFull> {
  return apiGet<AiReportFull>(`/ai/reports/${reportId}`)
}

export async function generateAiReport(
  periodType: 'monthly' | 'quarterly' | 'custom',
  startDate?: string,
  endDate?: string
): Promise<AiReportFull> {
  const result = await apiPost<AiReportFull>('/ai/reports/generate', {
    periodType,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  })
  revalidatePath('/dashboard/reports')
  return result
}

/** Downloads an export through the authenticated server action (a plain <a>
 * link cannot attach the Bearer token) and hands the bytes to the browser. */
export async function exportAiReport(
  reportId: string,
  format: 'md' | 'pdf'
): Promise<{ filename: string; mime: string; dataBase64: string }> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const res = await fetch(`${apiUrl().replace(/\/$/, '')}/api/v1/ai/reports/${reportId}/export?format=${format}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(process.env.API_INTERNAL_KEY ? { 'X-Internal-Key': process.env.API_INTERNAL_KEY } : {}),
    },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Export failed (${res.status})`)
  const buffer = await res.arrayBuffer()
  // Chunked binary→latin1: spreading one huge Uint8Array overflows the stack.
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return {
    filename: format === 'pdf' ? `finspace-report-${reportId}.pdf` : `finspace-report-${reportId}.md`,
    mime: format === 'pdf' ? 'application/pdf' : 'text/markdown',
    dataBase64: btoa(binary),
  }
}

function apiUrl(): string {
  return (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000')
}

// ---------- Feature 6: AI Finance Assistant (hybrid SQL + RAG chat) ----------

export interface ChatSource {
  transactionId: string | null
  merchant: string | null
  date: string | null
  amount: number | null
  categoryName: string | null
}

export interface ChatTurn {
  sessionId: string
  answer: string
  sources: ChatSource[]
  queryType: string
  aiAvailable: boolean
}

export async function sendChatMessage(
  sessionId: string | null,
  content: string,
  currentPath?: string | null
): Promise<ChatTurn> {
  return apiPost<ChatTurn>('/ai/chat', {
    sessionId: sessionId || undefined,
    content,
    currentPath: currentPath || undefined,
  })
}

export interface ChatSessionSummary {
  id: string
  title: string
  updatedAt: string | null
}

export async function getChatSessions(): Promise<{ sessions: ChatSessionSummary[] }> {
  return apiGet<{ sessions: ChatSessionSummary[] }>('/ai/chat/sessions')
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  grounding: Record<string, unknown> | null
  createdAt: string | null
}

export async function getChatMessages(sessionId: string): Promise<{ messages: ChatMessage[] }> {
  return apiGet<{ messages: ChatMessage[] }>(`/ai/chat/sessions/${sessionId}`)
}

export async function backfillEmbeddings(): Promise<{
  embedded: number
  remaining: number
  aiAvailable: boolean
}> {
  return apiPost<{ embedded: number; remaining: number; aiAvailable: boolean }>(
    '/ai/embeddings/backfill'
  )
}

export async function recordCategoryCorrection(
  merchant: string,
  categoryId: string
): Promise<{ success: boolean }> {
  const cleanMerchant = merchant.trim()
  if (!cleanMerchant || !categoryId) return { success: false }
  return apiPost<{ success: boolean }>('/ai/categorize/correction', {
    merchant: cleanMerchant,
    categoryId,
  })
}

export interface AiQuickParseResult {
  type: 'expense' | 'income'
  merchant: string | null
  amountCents: number | null
  currency: string
  categoryId: string | null
  categoryName: string | null
  accountId: string | null
  accountName: string | null
  date: string | null
  confidence: number
  reasoning: string
  aiAvailable: boolean
}

export async function quickParseWithAi(input: {
  text: string
  referenceDate?: string
  defaultCurrency?: string
}): Promise<AiQuickParseResult> {
  return apiPost<AiQuickParseResult>('/ai/quick-parse', input)
}

// ---------- Phase 3: Multi-Provider AI Settings & Observability ----------

export interface AiModelCapabilities {
  structured: boolean
  tools: boolean
  vision: boolean
  embeddings: boolean
  streaming: boolean
  isLocal: boolean
}

export interface AiModelInfo {
  id: string
  name: string
  providerId: string
  maxContext: number
  inputCostPer1M: number
  outputCostPer1M: number
  cachedInputCostPer1M: number
  embeddingDimensions?: number | null
  capabilities: AiModelCapabilities
}

export interface AiProviderPreset {
  id: string
  label: string
  baseUrl: string
}

export interface AiProviderStatus {
  id: string
  displayName: string
  description: string
  isLocal: boolean
  requiresKey: boolean
  supportsCustomBaseUrl: boolean
  defaultBaseUrl: string
  presets: AiProviderPreset[]
  taskDefaults: Record<string, string>
  isEnabled: boolean
  hasKey: boolean
  keySource: 'user' | 'env' | 'none'
  maskedKey: string | null
  baseUrl: string
  preset: string | null
  lastHealthStatus: 'healthy' | 'error' | 'unconfigured' | string
  lastHealthMessage: string | null
  lastCheckedAt: string | null
  models: AiModelInfo[]
}

export interface AiTaskSpec {
  id: string
  label: string
  description: string
  requiredCapabilities: string[]
}

export interface AiUsageSummary {
  windowDays: number
  totalCalls: number
  totalTokens: number
  totalEstimatedCostUsd: number
  currentMonthSpendUsd: number
  byProvider: {
    providerId: string
    calls: number
    inputTokens: number
    outputTokens: number
    cachedTokens: number
    estimatedCostUsd: number
    avgLatencyMs: number
    errorCount: number
  }[]
  byTask: {
    task: string
    calls: number
    totalTokens: number
    estimatedCostUsd: number
    avgLatencyMs: number
  }[]
}

export interface AiSettingsOverview {
  aiEnabled: boolean
  defaultProvider: string | null
  redactPii: boolean
  localOnly: boolean
  allowRedactedInPrivacyMode: boolean
  debugRedactedLogs: boolean
  monthlyBudgetUsd: number | null
  privacyModeActive: boolean
  tasks: AiTaskSpec[]
  taskRoutes: Record<string, { providerId: string; model: string }>
  fallbackOrder: string[]
  routeWarnings: { task: string; message: string }[]
  providers: AiProviderStatus[]
  usage: AiUsageSummary
}

export async function getAiSettingsOverview(): Promise<AiSettingsOverview> {
  return apiGet<AiSettingsOverview>('/ai/settings')
}

export async function saveAiSettings(payload: {
  aiEnabled: boolean
  defaultProvider?: string | null
  applyProviderToAll?: string | null
  redactPii: boolean
  localOnly: boolean
  allowRedactedInPrivacyMode: boolean
  debugRedactedLogs: boolean
  monthlyBudgetUsd: number | null
  taskRoutes: Record<string, { providerId: string; model: string }>
  fallbackOrder: string[]
}): Promise<{ success: boolean; warnings: { task: string; message: string }[] }> {
  const res = await apiPut<{ success: boolean; warnings: { task: string; message: string }[] }>(
    '/ai/settings',
    payload
  )
  revalidatePath('/settings/ai')
  revalidatePath('/dashboard')
  return res
}

export async function saveAiProviderConfig(
  providerId: string,
  payload: {
    isEnabled: boolean
    apiKey?: string | null
    clearApiKey?: boolean
    baseUrl?: string | null
    preset?: string | null
  }
): Promise<{
  providerId: string
  isEnabled: boolean
  hasKey: boolean
  keySource: 'user' | 'env' | 'none'
  maskedKey: string | null
  baseUrl: string
}> {
  const res = await apiPut<{
    providerId: string
    isEnabled: boolean
    hasKey: boolean
    keySource: 'user' | 'env' | 'none'
    maskedKey: string | null
    baseUrl: string
  }>(`/ai/settings/providers/${encodeURIComponent(providerId)}`, payload)
  revalidatePath('/settings/ai')
  return res
}

export async function testAiProviderConnection(
  providerId: string,
  payload: {
    apiKey?: string | null
    baseUrl?: string | null
  }
): Promise<{
  ok: boolean
  providerId: string
  status: string
  message: string
  latencyMs: number
  modelsCount: number
  models: AiModelInfo[]
}> {
  return apiPost(`/ai/settings/providers/${encodeURIComponent(providerId)}/test`, payload)
}

export async function getAiUsageSummary(): Promise<AiUsageSummary> {
  return apiGet<AiUsageSummary>('/ai/settings/usage')
}
