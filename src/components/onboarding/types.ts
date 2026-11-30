import type { OnboardingInitialState } from "@/app/onboarding/state-loader";
import type { OnboardingStepId } from "@/lib/onboarding/steps";

export interface PreviewAccount {
  name: string;
  type: string;
  balance: number; // minor units
}

export interface OnboardingPreviewState {
  currency: string;
  numberFormatting: string;
  decimalPrecision: string;
  cycleStartDay: number;
  shiftWeekendToFriday: boolean;
  accounts: PreviewAccount[];
  categoryCount: number;
  budgetTotal: number; // minor units
  privacyMask: boolean;
}

export interface OnboardingStepProps {
  state: OnboardingInitialState;
  stepId: OnboardingStepId;
  preview: OnboardingPreviewState;
  updatePreview: (partial: Partial<OnboardingPreviewState>) => void;
  nextStep: OnboardingStepId | null;
  previousStep: OnboardingStepId | null;
  replay: boolean;
  goToStep: (step: OnboardingStepId) => void;
  finish: (skipped?: boolean) => Promise<void>;
}

export interface StepActionProps {
  onBack?: () => void;
  onSkip?: () => void;
  onNext: () => void;
  nextLabel?: string;
  skipLabel?: string;
  saving?: boolean;
  error?: string | null;
  nextDisabled?: boolean;
  hideBack?: boolean;
}
