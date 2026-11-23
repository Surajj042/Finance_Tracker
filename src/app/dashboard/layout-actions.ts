"use server";

/** Thin façade over FastAPI /dashboard/layout (logic: backend dashboard_service).
 *  Layouts are stored per device ("desktop" | "mobile") so phone and desktop
 *  customizations never overwrite each other. */

import { revalidatePath } from "next/cache";
import { DashboardLayout } from "@/components/dashboard/types";
import { apiDelete, apiGet, apiPut } from "@/lib/api/server";

export type LayoutDevice = "desktop" | "mobile";

export async function saveDashboardLayout(layout: DashboardLayout, device: LayoutDevice = "desktop") {
  await apiPut(`/dashboard/layout?device=${device}`, layout as unknown as Record<string, unknown>);
  revalidatePath("/dashboard");
}

export async function getDashboardLayout(device?: LayoutDevice): Promise<DashboardLayout | null> {
  try {
    const layout = await apiGet<DashboardLayout | null>(
      device ? `/dashboard/layout?device=${device}` : "/dashboard/layout"
    );
    return layout ?? null;
  } catch {
    return null;
  }
}

export async function resetDashboardLayoutAction() {
  await apiDelete("/dashboard/layout");
  revalidatePath("/dashboard");
  revalidatePath("/settings/dashboard-preferences");
  revalidatePath("/profile/dashboard-preferences");
  return { success: true };
}
