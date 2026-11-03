import { createClient } from '@/utils/supabase/server';
import { db } from "@/db";
import { 
  profiles, accounts, categories, transactions, savingsGoals, budgets, 
  portfolios, portfolioHoldings, watchlists 
} from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return new Response("Unauthorized", { status: 401 });
    }

    const userProfile = await db.query.profiles.findFirst({ where: eq(profiles.id, user.id) });
    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id));
    const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));
    const userTransactions = await db.select().from(transactions).where(eq(transactions.userId, user.id));
    const userSavingsGoals = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id));
    const userBudgets = await db.select().from(budgets).where(eq(budgets.userId, user.id));
    const userPortfolios = await db.select().from(portfolios).where(eq(portfolios.userId, user.id));
    const userHoldings = await db.select().from(portfolioHoldings).where(eq(portfolioHoldings.userId, user.id));
    const userWatchlists = await db.select().from(watchlists).where(eq(watchlists.userId, user.id));

    const archive = {
      generatedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        profile: userProfile
      },
      data: {
        accounts: userAccounts,
        categories: userCategories,
        transactions: userTransactions,
        savingsGoals: userSavingsGoals,
        budgets: userBudgets,
        portfolios: userPortfolios,
        holdings: userHoldings,
        watchlists: userWatchlists,
      }
    };

    const jsonContent = JSON.stringify(archive, null, 2);

    return new Response(jsonContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="finance_tracker_archive_${new Date().toISOString().split('T')[0]}.json"`
      }
    });

  } catch (error) {
    console.error("Export error:", error);
    return new Response("Failed to generate archive", { status: 500 });
  }
}

export const GET = POST;
