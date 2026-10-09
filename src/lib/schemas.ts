import { z } from 'zod'

export const TransactionSchema = z.object({
  id: z.string().uuid().optional(),
  amount: z.number().positive("Amount must be positive"),
  type: z.enum(['income', 'expense', 'transfer']),
  accountId: z.string().uuid("Invalid account"),
  categoryId: z.string().uuid("Invalid category").optional().nullable(),
  merchant: z.string().min(1, "Description is required"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional()
})

export const TransferSchema = z.object({
  amount: z.number().positive("Amount must be positive"),
  sourceAccountId: z.string().uuid("Invalid source account"),
  destinationAccountId: z.string().uuid("Invalid destination account"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional()
})

export const AccountSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Name is required"),
  type: z.string().min(1, "Type is required"),
  balance: z.number(),
  institution: z.string().optional(),
  creditLimit: z.number().optional()
})
