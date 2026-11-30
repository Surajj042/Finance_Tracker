import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { loadOnboardingInitialState } from "./state-loader";

export default async function OnboardingEntryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fonboarding");

  const state = await loadOnboardingInitialState();
  if (state?.progress?.completedAt || state?.progress?.skippedAt) {
    redirect("/dashboard");
  }

  const resume = state?.progress?.currentStep;
  redirect(resume ? `/onboarding/${resume}` : "/onboarding/welcome");
}
