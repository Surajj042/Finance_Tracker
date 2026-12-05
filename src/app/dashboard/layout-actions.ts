"use server";

/**
 * Thin façade over FastAPI /dashboard/layout (logic: backend dashboard_service).
 * Layouts are stored independently per breakpoint ("desktop" | "tablet" | "mobile")
 * using the versioned v2 schema (`BreakpointLayoutV2`).
 */

import { revalidatePath } from "next/cache";
import type { BreakpointLayoutV2 } from "@/lib/dashboard/layout-schema";
import type { BreakpointId } from "@/lib/dashboard/widget-registry";
import { apiDelete, apiGet, apiPut } from "@/lib/api/server";

export type LayoutDevice = BreakpointId;

export async function saveDashboardLayout(
  layout: BreakpointLayoutV2,
  device: LayoutDevice = "desktop"
) {
  await apiPut(
    `/dashboard/layout?device=${device}`,
    layout as unknown as Record<string, unknown>
  );
  revalidatePath("/dashboard");
}

export async function getDashboardLayout(
  device?: LayoutDevice
): Promise<BreakpointLayoutV2 | null> {
  try {
    const layout = await apiGet<BreakpointLayoutV2 | null>(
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
