import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { db } from "@/db";
import { transactions, accounts, categories } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    await connection();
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

    if (userTransactions.length === 0) {
      return new Response("No transactions found", { status: 404 });
    }

    // Generate CSV
    const headers = ["Date", "Account", "Category", "Type", "Amount", "Status", "Merchant", "Notes"];
    
    const rows = userTransactions.map(t => {
      // Amount is in minor units (cents), convert to major
      const amountMajor = (t.amount / 100).toFixed(2);
      
      return [
        new Date(t.date).toISOString().split('T')[0],
        `"${t.account?.name || 'Unknown'}"`,
        `"${t.category?.name || 'Uncategorized'}"`,
        t.type,
        amountMajor,
        t.status,
        `"${t.merchant || ''}"`,
        `"${(t.notes || '').replace(/"/g, '""')}"`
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
