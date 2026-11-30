export function resolveLandingPath(landing?: string | null): string {
  switch (landing) {
    case "transactions":
      return "/dashboard/transactions";
    case "budgets":
      return "/dashboard/budgets";
    case "investments":
      return "/dashboard/investments";
    default:
      return "/dashboard";
  }
}
