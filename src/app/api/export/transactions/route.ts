import { createClient } from '@/utils/supabase/server';
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

function escapeCsvField(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  // Neutralize CSV formula injection triggers (=, +, -, @, \t, \r)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function POST() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return new Response("Unauthorized", { status: 401 });
    }

    const userTransactions = await db.query.transactions.findMany({
      where: eq(transactions.userId, user.id),
      orderBy: [desc(transactions.date)],
      with: {
        account: true,
        category: true
      }
    });

    // Generate CSV
    const headers = ["Date", "Account", "Category", "Type", "Amount", "Status", "Merchant", "Notes"];
    
    if (userTransactions.length === 0) {
      return new Response(headers.join(',') + '\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="transactions_export_${new Date().toISOString().split('T')[0]}.csv"`
        }
      });
    }
    
    const rows = userTransactions.map(t => {
      // Amount is in minor units (cents), convert to major
      const amountMajor = (t.amount / 100).toFixed(2);
      
      return [
        escapeCsvField(new Date(t.date).toISOString().split('T')[0]),
        escapeCsvField(t.account?.name || 'Unknown'),
        escapeCsvField(t.category?.name || 'Uncategorized'),
        escapeCsvField(t.type),
        escapeCsvField(amountMajor),
        escapeCsvField(t.status),
        escapeCsvField(t.merchant || ''),
        escapeCsvField(t.notes || '')
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');

    return new Response(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="transactions_export_${new Date().toISOString().split('T')[0]}.csv"`
      }
    });

  } catch (error) {
    console.error("Export error:", error);
    return new Response("Failed to export data", { status: 500 });
  }
}

export const GET = POST;
