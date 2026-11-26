/**
 * Default category template — presentation-side metadata only.
 * The actual seeding logic lives in the FastAPI backend
 * (backend/app/services/category_service.py: DEFAULT_CATEGORIES + ensure_default_categories),
 * invoked via POST /api/v1/categories/ensure-defaults.
 */

export interface DefaultCategoryTemplate {
  name: string;
  type: "income" | "expense" | "transfer";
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

  // Transfers
  {
    name: "Transfer",
    type: "transfer",
    icon: "ArrowRightLeft",
    color: "#64748B",
    description: "Transfers and fund movements between accounts",
  },
];
