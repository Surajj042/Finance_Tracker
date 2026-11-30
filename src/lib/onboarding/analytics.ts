/**
 * The only onboarding analytics hook. The repository has no analytics vendor,
 * so this is intentionally a no-op. When one is added, wire it here once —
 * never log financial values, names, or balances.
 */

export type OnboardingEvent =
  | "flow_started"
  | "step_viewed"
  | "step_completed"
  | "step_skipped"
  | "flow_completed"
  | "flow_skipped";

export function trackOnboardingEvent(
  _event: OnboardingEvent,
  _props: {
    step?: string;
    index?: number;
    total?: number;
    replay?: boolean;
  } = {}
): void {
  void _event;
  void _props;
  // Intentionally empty.
}
