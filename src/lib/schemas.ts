import { z } from 'zod'

// Max $20,000,000 to prevent 32-bit signed integer overflow in PostgreSQL minor unit columns
const MAX_AMOUNT = 20_000_000

export const TransactionSchema = z.object({
  id: z.string().uuid().optional(),
  amount: z.number().finite().positive("Amount must be positive").max(MAX_AMOUNT, "Amount exceeds allowed limit"),
  type: z.enum(['income', 'expense', 'transfer']),
  accountId: z.string().uuid("Invalid account"),
  categoryId: z.string().uuid("Invalid category").optional().nullable(),
  merchant: z.string().max(255).optional().nullable(),
  date: z.string().min(1, "Date is required"),
  notes: z.string().max(1000).optional().nullable()
})

export const TransferSchema = z.object({
  amount: z.number().finite().positive("Amount must be positive").max(MAX_AMOUNT, "Amount exceeds allowed limit"),
  sourceAccountId: z.string().uuid("Invalid source account"),
  destinationAccountId: z.string().uuid("Invalid destination account"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().max(1000).optional().nullable()
}).refine(data => data.sourceAccountId !== data.destinationAccountId, {
  message: "Source and destination accounts must be different",
  path: ["destinationAccountId"]
})

export const AccountSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Name is required").max(100),
  type: z.string().min(1, "Type is required"),
  balance: z.number().finite().max(MAX_AMOUNT).min(-MAX_AMOUNT),
  institution: z.string().max(100).optional().nullable(),
  creditLimit: z.number().finite().positive().max(MAX_AMOUNT).optional().nullable()
})

export const BudgetSchema = z.object({
  id: z.string().uuid().optional(),
  categoryId: z.string().uuid("Invalid category"),
  amount: z.number().finite().positive("Amount must be positive").max(MAX_AMOUNT),
  period: z.enum(['monthly', 'weekly']).default('monthly')
})

export const GoalSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Goal name is required").max(100),
  targetAmount: z.number().finite().positive("Target amount must be positive").max(MAX_AMOUNT),
  currentAmount: z.number().finite().min(0).max(MAX_AMOUNT).default(0),
  deadline: z.string().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  status: z.enum(['active', 'paused', 'archived', 'completed']).default('active')
})

export const PrivacySettingsSchema = z.object({
  privacyMask: z.boolean().default(false),
  startInPrivacyMode: z.boolean().default(false),
  inactivityMinutes: z.number().int().min(0).max(120).default(0),
  peekOnHold: z.boolean().default(true),
  blurCharts: z.boolean().default(false),
  telemetry: z.boolean().default(true),
  autoLockMinutes: z.number().int().min(0).max(240).default(0),
})

export const PartialPrivacySettingsSchema = PrivacySettingsSchema.partial()

export type PrivacySettingsInput = z.infer<typeof PrivacySettingsSchema>

export const BudgetCycleSettingsSchema = z.object({
  cycleStartDay: z.number().int().min(1).max(31).default(1),
  shiftWeekendToFriday: z.boolean().default(false),
})

export type BudgetCycleSettingsInput = z.infer<typeof BudgetCycleSettingsSchema>

export const QuickAddTransactionSchema = z.object({
  amountCents: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Amount must be positive")
    .max(MAX_AMOUNT * 100, "Amount exceeds allowed limit"),
  type: z.enum(["income", "expense"]),
  accountId: z.string().uuid("Invalid account"),
  categoryId: z.string().uuid("Invalid category").nullable().optional(),
  merchant: z.string().min(1, "Merchant or description is required").max(255),
  date: z.string().min(1, "Date is required"),
  notes: z.string().max(1000).nullable().optional(),
  currency: z.string().max(8).optional(),
})

export const QuickAddBatchSchema = z.object({
  items: z.array(QuickAddTransactionSchema).min(1, "At least one transaction is required").max(100),
})

export type QuickAddTransactionInput = z.infer<typeof QuickAddTransactionSchema>

export const PresetSaveSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1, "Preset label is required").max(60, "Label too long"),
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Amount must be positive")
    .max(MAX_AMOUNT * 100, "Amount exceeds allowed limit"),
  currency: z.string().trim().min(3).max(6).default("USD"),
  type: z.enum(["expense", "income"]).default("expense"),
  categoryId: z.string().uuid("Invalid category").nullable().optional(),
  accountId: z.string().uuid("Please choose an account"),
  merchant: z.string().trim().max(255).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(12).default([]),
  icon: z.string().trim().max(32).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color hex").nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
  pinned: z.boolean().default(true),
})

export type PresetSaveInput = z.infer<typeof PresetSaveSchema>

export const PresetLogOverrideSchema = z.object({
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Amount must be positive")
    .max(MAX_AMOUNT * 100, "Amount exceeds allowed limit")
    .optional(),
  notes: z.string().max(1000).optional(),
  date: z.string().optional(),
})

export const PersonSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  contact: z.string().trim().max(120).nullable().optional(),
  avatarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#5B8CFF"),
})

export const IouCreateSchema = z.object({
  personId: z.string().uuid().nullable().optional(),
  personName: z.string().trim().min(1).max(120).optional(),
  personContact: z.string().trim().max(120).nullable().optional(),
  personAvatarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  direction: z.enum(["lent", "borrowed"]),
  principalMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Amount must be positive")
    .max(MAX_AMOUNT * 100, "Amount exceeds allowed limit"),
  currency: z.string().trim().min(3).max(6).default("USD"),
  date: z.string().optional(),
  dueDate: z.string().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  linkedAccountId: z.string().uuid().nullable().optional(),
  recordCashMovement: z.boolean().default(true),
}).refine((data) => Boolean(data.personId || data.personName), {
  message: "Select a person or enter a name",
  path: ["personName"],
})

export const IouPaymentSchema = z.object({
  amountMinor: z
    .number()
    .int("Amount must be integer minor units")
    .positive("Payment must be positive")
    .max(MAX_AMOUNT * 100, "Amount exceeds allowed limit"),
  date: z.string().optional(),
  accountId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
})

export const IouForgiveSchema = z.object({
  convertToExpense: z.boolean().default(false),
  accountId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  date: z.string().optional(),
  note: z.string().trim().max(500).nullable().optional(),
})

export const IouUpdateSchema = z.object({
  dueDate: z.string().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  snoozedUntil: z.string().nullable().optional(),
})

export const IouSplitConvertSchema = z.object({
  sourceTransactionId: z.string().uuid().nullable().optional(),
  currency: z.string().trim().min(3).max(6).default("USD"),
  date: z.string().optional(),
  dueDate: z.string().nullable().optional(),
  shares: z
    .array(
      z.object({
        personName: z.string().trim().min(1, "Person name is required").max(120),
        personContact: z.string().trim().max(120).nullable().optional(),
        amountMinor: z
          .number()
          .int("Share must be integer minor units")
          .positive("Share must be positive")
          .max(MAX_AMOUNT * 100),
        note: z.string().trim().max(500).nullable().optional(),
      })
    )
    .min(1, "At least one split share is required")
    .max(30),
})
