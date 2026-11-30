import { redirect } from "next/navigation";

/**
 * Legacy onboarding entry point. The real first-run flow now lives at
 * `/onboarding/[step]`; keep this redirect so old links do not 404.
 */
export default function WelcomePage() {
  redirect("/onboarding/welcome");
}
