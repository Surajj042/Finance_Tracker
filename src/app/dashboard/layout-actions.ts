"use server";

import { db } from "@/db";
import { dashboardLayouts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createClient } from "@/utils/supabase/server";
import { DashboardLayout } from "@/components/dashboard/types";
import { revalidatePath } from "next/cache";

export async function saveDashboardLayout(layout: DashboardLayout) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const layoutString = JSON.stringify(layout);

  const existing = await db.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, user.id));
  
  if (existing.length > 0) {
    await db.update(dashboardLayouts)
      .set({ layout: layoutString, updatedAt: new Date() })
      .where(eq(dashboardLayouts.userId, user.id));
  } else {
    await db.insert(dashboardLayouts)
      .values({ userId: user.id, layout: layoutString });
  }
  
  revalidatePath("/dashboard");
}

export async function getDashboardLayout(): Promise<DashboardLayout | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const results = await db.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, user.id));
  if (results.length === 0) return null;

  try {
    return JSON.parse(results[0].layout);
  } catch {
    return null;
  }
}
