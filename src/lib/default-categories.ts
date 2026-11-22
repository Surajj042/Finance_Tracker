import { db } from "@/db";
import { categories, profiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export interface DefaultCategoryTemplate {
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  description: string;
}

export const DEFAULT_CATEGORIES: DefaultCategoryTemplate[] = [
  // Income Sources
  {
    name: "Salary & Wages",
    type: "income",
    icon: "Briefcase",
    color: "#10B981",
    description: "Primary paycheck, wages, or regular employment earnings",
  },
  {
    name: "Investments & Dividends",
    type: "income",
    icon: "TrendingUp",
    color: "#8B5CF6",
    description: "Stock dividends, capital gains, interest, crypto yields",
  },
  {
    name: "Freelance & Extra",
    type: "income",
    icon: "DollarSign",
    color: "#06B6D4",
    description: "Consulting, side projects, contracts, gig work",
  },
  {
    name: "Other Income",
    type: "income",
    icon: "Wallet",
    color: "#14B8A6",
    description: "Gifts, refunds, cashbacks, and miscellaneous receipts",
  },

  // Everyday Expenses
  {
    name: "Housing & Rent",
    type: "expense",
    icon: "Home",
    color: "#2563FF",
    description: "Mortgage, rent, property maintenance, home insurance",
  },
  {
    name: "Groceries & Food",
    type: "expense",
    icon: "Coffee",
    color: "#38BDF8",
    description: "Supermarket runs, farmers markets, daily home essentials",
  },
  {
    name: "Dining & Drinks",
    type: "expense",
    icon: "Utensils",
    color: "#F59E0B",
    description: "Restaurants, cafes, food deliveries, bars, social meals",
  },
  {
    name: "Transportation",
    type: "expense",
    icon: "Car",
    color: "#818CF8",
    description: "Fuel, public transit, ride shares, vehicle maintenance",
  },
  {
    name: "Utilities & Bills",
    type: "expense",
    icon: "Zap",
    color: "#34D399",
    description: "Electricity, water, gas, internet, mobile phone bills",
  },
  {
    name: "Shopping",
    type: "expense",
    icon: "ShoppingBag",
    color: "#F472B6",
    description: "Apparel, electronics, personal gear, online orders",
  },
  {
    name: "Entertainment",
    type: "expense",
    icon: "Film",
    color: "#A855F7",
    description: "Movies, concerts, gaming, subscriptions, hobbies",
  },
  {
    name: "Health & Wellness",
    type: "expense",
    icon: "HeartPulse",
    color: "#EC4899",
    description: "Medical, dental, pharmacy, gym memberships, wellbeing",
  },
];

/**
 * Ensures a user has default categories. If they currently have 0 categories,
 * seeds the standard set. Always safe and idempotent.
 */
export async function ensureDefaultCategories(userId: string, email?: string, metadata?: Record<string, any>) {
  if (!userId) return [];

  try {
    const fullName = (metadata?.full_name || metadata?.name || null) as string | null;
    const avatarUrl = (metadata?.avatar_url || metadata?.picture || null) as string | null;

    // 1. Ensure profile exists so foreign key references never fail
    const existingProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
    });

    if (!existingProfile && email) {
      await db
        .insert(profiles)
        .values({
          id: userId,
          email,
          fullName,
          avatarUrl,
          currency: "USD",
        })
        .onConflictDoNothing();
    } else if (existingProfile && (fullName || avatarUrl)) {
      const updates: Record<string, any> = {};
      if (!existingProfile.fullName && fullName) updates.fullName = fullName;
      if (!existingProfile.avatarUrl && avatarUrl) updates.avatarUrl = avatarUrl;
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = new Date();
        await db.update(profiles).set(updates).where(eq(profiles.id, userId));
      }
    }

    // 2. Check if user already has categories
    const userCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, userId));

    if (userCategories.length > 0) {
      return userCategories;
    }

    // 3. User has 0 categories -> seed default categories
    const rowsToInsert = DEFAULT_CATEGORIES.map((cat) => ({
      userId,
      name: cat.name,
      type: cat.type,
      icon: cat.icon,
      color: cat.color,
    }));

    await db.insert(categories).values(rowsToInsert);

    // Return the newly seeded categories
    return await db
      .select()
      .from(categories)
      .where(eq(categories.userId, userId));
  } catch (error) {
    console.error("Failed to ensure default categories for user:", userId, error);
    return [];
  }
}

/**
 * Seeds a custom selected subset of categories during onboarding
 */
export async function seedCategoriesForUser(
  userId: string,
  categoriesToSeed: { name: string; type: string; icon?: string; color?: string }[]
) {
  if (!userId || !categoriesToSeed || categoriesToSeed.length === 0) {
    return ensureDefaultCategories(userId);
  }

  try {
    const existing = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, userId));

    if (existing.length === 0) {
      const rows = categoriesToSeed.map((c) => ({
        userId,
        name: c.name,
        type: c.type,
        icon: c.icon || "Tag",
        color: c.color || "#2563FF",
      }));
      await db.insert(categories).values(rows);
    }

    return await db
      .select()
      .from(categories)
      .where(eq(categories.userId, userId));
  } catch (err) {
    console.error("Error seeding custom categories:", err);
    return [];
  }
}
