import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import {
  normalizeRequestedStep,
  resolveResumeStep,
} from "@/lib/onboarding/state";
import { loadOnboardingInitialState } from "../state-loader";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";

export default async function OnboardingStepPage({
  params,
  searchParams,
}: {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ replay?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fonboarding");

  const [{ step }, query] = await Promise.all([params, searchParams]);
  const replay = query.replay === "1";

  const state = await loadOnboardingInitialState();
  if (!state) redirect("/login?next=%2Fonboarding");

  if ((state.progress?.completedAt || state.progress?.skippedAt) && !replay) {
    redirect("/dashboard");
  }

  const requested = normalizeRequestedStep(step, state.progress?.currentStep, undefined);
  if (requested !== step) {
    redirect(`/onboarding/${requested}${replay ? "?replay=1" : ""}`);
  }

  const resumed = resolveResumeStep(state.progress?.currentStep, undefined);

  return (
    <OnboardingFlow
      stepId={requested}
      initialState={state}
      replay={replay}
      resumeStepId={resumed}
    />
  );
}
