export interface HelpCategory {
  id: string;
  label: string;
  description: string;
  iconName: string;
  badge?: string;
}

export interface FaqItem {
  id: string;
  categoryId: string;
  question: string;
  answer: string;
  tags: string[];
}

export interface GuideStep {
  title: string;
  detail: string;
  tip?: string;
}

export interface QuickGuide {
  id: string;
  title: string;
  summary: string;
  readTime: string;
  iconName: string;
  steps: GuideStep[];
}

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: "getting-started",
    label: "Getting Started",
    description: "Workspace setup, navigation layouts, theme tokens, and dashboard overview.",
    iconName: "Compass",
    badge: "Basics",
  },
  {
    id: "transactions-budgets",
    label: "Transactions & Budgets",
    description: "Ledger entries, auto-categorization, envelope limits, and minor-unit precision.",
    iconName: "ArrowRightLeft",
    badge: "Ledger",
  },
  {
    id: "goals-analytics",
    label: "Goals & Analytics",
    description: "Savings targets, milestone tracking, monthly reports, and net worth trajectory.",
    iconName: "Target",
    badge: "Growth",
  },
  {
    id: "investments-nepse",
    label: "NEPSE Investments",
    description: "Stock portfolios, Weighted Average Cost (WAC), live market tickers, and IPOs.",
    iconName: "TrendingUp",
    badge: "Markets",
  },
  {
    id: "smart-ai",
    label: "AI & Smart Tools",
    description: "Receipt OCR scanning, AI assistant chats, anomaly alerts, and cash flow forecasts.",
    iconName: "Sparkles",
    badge: "Intelligence",
  },
  {
    id: "privacy-account",
    label: "Privacy & Account",
    description: "Data isolation with Row Level Security, export archives, and security settings.",
    iconName: "Shield",
    badge: "Security",
  },
];

export const QUICK_GUIDES: QuickGuide[] = [
  {
    id: "guide-first-month",
    title: "Organizing Your First Month of Transactions",
    summary: "Establish your ledger foundation by importing or logging activity and categorizing cash flow.",
    readTime: "3 min read",
    iconName: "ArrowRightLeft",
    steps: [
      {
        title: "Create your primary accounts",
        detail: "Navigate to Dashboard > Accounts. Add your checking, liquid savings, digital wallets (such as eSewa/Khalti), and physical cash holdings to mirror your real-world setup.",
        tip: "Set opening balances accurately so your net worth calculates cleanly from day one.",
      },
      {
        title: "Log transactions or import your ledger",
        detail: "Use the '+ Add Transaction' button or press the quick action in the bottom mobile nav. You can enter details manually, upload an itemized receipt image using OCR, or import a bank statement via CSV.",
      },
      {
        title: "Review automated categorization",
        detail: "FinSpace intelligently maps merchant patterns to your categories. If a transaction needs adjustment, change the category once; future matching transactions will follow your custom taxonomy.",
        tip: "Manage custom categories, color tokens, and icons under Settings > Categories.",
      },
      {
        title: "Set envelope limits for discretionary spending",
        detail: "Visit Dashboard > Budgets to assign monthly envelope caps for high-frequency categories like Dining, Groceries, and Entertainment.",
      },
    ],
  },
  {
    id: "guide-savings-goal",
    title: "Setting & Tracking a Financial Goal",
    summary: "Target savings milestones with dedicated accounts, progress pacing, and completion dates.",
    readTime: "2 min read",
    iconName: "Target",
    steps: [
      {
        title: "Define your milestone",
        detail: "Go to Dashboard > Goals and click 'Create Goal'. Specify your target amount (e.g., an Emergency Fund or Home Down Payment) and target date.",
      },
      {
        title: "Link to an account or allocate funds",
        detail: "Link the goal to a dedicated savings or deposit account, or set manual allocation rules to track saved contributions independently from day-to-day liquidity.",
        tip: "FinSpace calculates required monthly contributions automatically based on your deadline.",
      },
      {
        title: "Monitor health and pace",
        detail: "Check the visual progress bar and velocity indicators on the Overview dashboard to ensure your current savings rate meets the projected finish date.",
      },
    ],
  },
  {
    id: "guide-dashboard-views",
    title: "Customizing Your Dashboard View",
    summary: "Tailor widgets, layout rails, chart timeframes, and interface density to your workflow.",
    readTime: "2 min read",
    iconName: "LayoutDashboard",
    steps: [
      {
        title: "Choose your navigation layout",
        detail: "Head to Settings > Appearance. You can toggle between the streamlined Desktop Left Rail or the expansive Top Navigation Bar according to your display preference.",
      },
      {
        title: "Open the Widget Library",
        detail: "On the Overview Dashboard, tap 'Customize Dashboard' in the header to view available metrics: Net Worth, Cash Flow Trends, Recent Activity, Goals Progress, and NEPSE Snapshot.",
      },
      {
        title: "Reorder and configure widgets",
        detail: "Drag cards into your preferred hierarchy and configure time horizons (e.g., Month-to-Date, Year-to-Date, or All Time). Your layout state persists automatically to your profile preferences.",
        tip: "On mobile devices, a lightweight bottom sheet lets you toggle card visibility on the fly.",
      },
    ],
  },
  {
    id: "guide-data-sovereignty",
    title: "Data Sovereignty & Ledger Export",
    summary: "Take full ownership of your data with instant CSV tables and complete JSON archives.",
    readTime: "2 min read",
    iconName: "Shield",
    steps: [
      {
        title: "Open Data Export settings",
        detail: "Go to Settings > Data Export (or Profile > Data Export).",
      },
      {
        title: "Download ledger CSV tables",
        detail: "Export your complete transaction history or categorized budget summaries in standard RFC 4180 CSV format, ready for Excel, Google Sheets, or tax accountants.",
      },
      {
        title: "Generate a complete JSON archive",
        detail: "Click 'Download Complete Archive' to obtain a comprehensive snapshot including accounts, transactions, investments, categories, and goals.",
        tip: "All monetary values in the export are explicitly mapped to minor units (paisa/cents) and standard decimal representations.",
      },
    ],
  },
  {
    id: "guide-ai-api-keys",
    title: "How to Add Your Own AI API Key (BYOK)",
    summary: "Connect your own Gemini, OpenAI, Anthropic, OpenRouter/Groq key — or run free local models via Ollama — in under 3 minutes.",
    readTime: "3 min read",
    iconName: "Sparkles",
    steps: [
      {
        title: "Choose a provider and create an API key",
        detail: "Sign in to your preferred provider's console to generate an API key: Google AI Studio (Gemini), OpenAI Platform, Anthropic Console, or OpenRouter / Groq. Want 100% free on-device AI with zero external calls? Install Ollama or LM Studio on your computer instead.",
        tip: "Google AI Studio offers a generous free tier on Gemini Flash-Lite models, and Ollama runs completely offline with $0 API cost.",
      },
      {
        title: "Open Settings → AI & Models",
        detail: "In FinSpace, open Settings and select the 'AI & Models' tab (/settings/ai). Toggle on the provider card you want to activate.",
      },
      {
        title: "Paste your key, test connection, and save",
        detail: "Paste your key into the password-masked API Key input, click 'Test Connection' to verify reachability and load the live model list, then click 'Save Provider'. Your key is encrypted at rest using AES-256-GCM on the server and never returned to the browser.",
        tip: "After saving, FinSpace only shows the last 4 characters (e.g., ••••4321). You can replace or delete your key anytime.",
      },
      {
        title: "Route models per task & set a monthly budget cap",
        detail: "Use 'Apply to All Tasks' for one-click setup, or assign fast low-cost models to Transaction Categorization & Quick-Add and multimodal models to Receipt Scanning. You can also drag fallback priority and set an optional monthly USD spending limit.",
      },
      {
        title: "Review privacy & local-only safeguards",
        detail: "Keep 'Redact Sensitive Fields Before Sending' enabled so card numbers, emails, phone numbers, and account IDs are stripped before prompts leave the server — or switch on 'Local Models Only' to block all cloud AI requests.",
      },
    ],
  },
  {
    id: "guide-ollama-local",
    title: "Setting Up Local AI with Ollama or LM Studio",
    summary: "Install Ollama on macOS, Windows, or Linux to run AI features completely offline at $0.00 cost.",
    readTime: "4 min read",
    iconName: "Sparkles",
    steps: [
      {
        title: "Install Ollama on your machine",
        detail: "Download the installer from ollama.com/download on macOS or Windows, or run `curl -fsSL https://ollama.com/install.sh | sh` on Linux.",
      },
      {
        title: "Pull FinSpace-compatible models",
        detail: "Run `ollama pull qwen2.5:3b-instruct` for fast chat, categorization, and quick-add parsing. Optionally run `ollama pull llama3.2-vision` for receipt scanning and `ollama pull nomic-embed-text` for semantic search.",
        tip: "Ollama runs cleanly on Apple Silicon or 8 GB+ RAM laptops with `qwen2.5:3b-instruct`.",
      },
      {
        title: "Start and verify the local server",
        detail: "Verify Ollama is running (`ollama list` or `ollama serve`) on `http://localhost:11434`. If using LM Studio instead, load a model and click Developer → Start Server on `http://localhost:1234/v1`.",
      },
      {
        title: "Connect in Settings → AI & Models",
        detail: "Open `/settings/ai`, select the matching Ollama or LM Studio chip on the Local card, click 'Test Connection' to load installed models, click 'Save Provider', and route tasks to your pulled model.",
        tip: "If FinSpace's backend runs in Docker, set Base URL to `http://host.docker.internal:11434`.",
      },
    ],
  },
];

export const FAQS: FaqItem[] = [
  {
    id: "faq-precision",
    categoryId: "transactions-budgets",
    question: "How does FinSpace prevent monetary rounding errors?",
    answer: "FinSpace stores and computes all monetary values strictly as 64-bit integer minor units (e.g., paisa for Nepalese Rupees, cents for US Dollars and Euros). By avoiding standard floating-point representation in our database and API pipelines, rounding drift and fractional cent errors are mathematically eliminated across your ledgers and summaries.",
    tags: ["precision", "currency", "paisa", "cents", "calculations", "accuracy"],
  },
  {
    id: "faq-nepse-wac",
    categoryId: "investments-nepse",
    question: "How is the Weighted Average Cost (WAC) calculated for NEPSE investments?",
    answer: "FinSpace follows the standard SEBON/NEPSE capital gains tax methodology. When you log buy orders, right shares, or bonus allotments under Dashboard > Investments, FinSpace factors purchase price, commissions, SEBON fees, and DP charges to establish an exact Weighted Average Cost per share. Realized profits for sales and unrealized gains against live market tickers update automatically.",
    tags: ["nepse", "wac", "stocks", "investments", "taxes", "shares", "portfolio"],
  },
  {
    id: "faq-nepse-privacy",
    categoryId: "investments-nepse",
    question: "Are my stock portfolio holdings or net worth shared with market data providers?",
    answer: "Never. FinSpace uses a secure, cached server gateway to fetch public Nepal Stock Exchange market data, sector breadth, and index values. Your portfolio holdings, transaction prices, share counts, and watchlists execute strictly in your private session behind Row Level Security. External market APIs never receive any identifiable user information or portfolio data.",
    tags: ["nepse", "privacy", "security", "market data", "holdings"],
  },
  {
    id: "faq-receipt-ocr",
    categoryId: "smart-ai",
    question: "How does the receipt scanning feature work?",
    answer: "In the Transactions tab or quick action menu on mobile, tap 'Scan Receipt'. You can snap a photo or upload an image of a paper or digital receipt. Our vision OCR pipeline securely parses the total amount, merchant name, date, and line items, pre-filling a new transaction draft for your one-click approval.",
    tags: ["receipts", "ocr", "scan", "camera", "ai", "smart"],
  },
  {
    id: "faq-ai-assistant",
    categoryId: "smart-ai",
    question: "What can the FinSpace AI Assistant do, and is my data used to train public models?",
    answer: "The AI Assistant (reachable at Dashboard > Assistant) provides conversational intelligence over your personal ledger. You can ask queries like 'How much did I spend on dining this month vs last month?' or 'Analyze my cash flow for upcoming bills'. Your financial transactions are queried ephemerally in-session and are never used to train foundational or public AI models.",
    tags: ["ai", "assistant", "privacy", "queries", "chat", "insights"],
  },
  {
    id: "faq-ai-byok-keys",
    categoryId: "smart-ai",
    question: "Why do I need my own AI API key, and how do I add it?",
    answer: "FinSpace uses a Bring-Your-Own-Key (BYOK) model so no single host key is shared or billed across accounts, giving you direct control over cost, provider choice, and data privacy. Core ledger tracking, budgets, rules categorization, and cash flow math work 100% without AI. To enable AI features, create a key from Gemini, OpenAI, Anthropic, or OpenRouter (or run Ollama locally), open Settings > AI & Models, paste your key, click 'Test Connection', and save. Follow the 'How to Add Your Own AI API Key (BYOK)' Quick Guide on this page for full step-by-step instructions.",
    tags: ["api key", "byok", "ai", "openai", "gemini", "anthropic", "ollama", "settings"],
  },
  {
    id: "faq-ai-anomalies",
    categoryId: "smart-ai",
    question: "How does anomaly detection alert me to irregular spending?",
    answer: "FinSpace computes rolling statistical baselines for your frequent spending categories. If an unexpected transaction occurs—such as a duplicate charge, an unusually high bill, or an abrupt category spike—an alert is surfaced with an explanation. You can review and verify the transaction or dismiss the alert with one click.",
    tags: ["anomalies", "alerts", "fraud", "duplicate", "spending spikes"],
  },
  {
    id: "faq-envelope-budgeting",
    categoryId: "transactions-budgets",
    question: "How does FinSpace handle category budgets and roll-overs?",
    answer: "Under Dashboard > Budgets, you set monthly envelope allocations for each category. As transactions are logged, visual progress meters display consumed and remaining capacity. FinSpace warns you when approaching threshold limits (80% and 100%) and provides clear month-over-month variance comparisons.",
    tags: ["budgets", "envelopes", "limits", "roll-over", "spending"],
  },
  {
    id: "faq-savings-goals",
    categoryId: "goals-analytics",
    question: "Can I link financial goals to specific bank accounts?",
    answer: "Yes. When creating or editing a goal in Dashboard > Goals, you can link it directly to a dedicated savings or deposit account, or manage it as an allocated target within your general net worth. Progress updates automatically as linked balances grow, with pace indicators highlighting whether you are ahead of or behind your schedule.",
    tags: ["goals", "savings", "targets", "accounts", "milestones"],
  },
  {
    id: "faq-export-data",
    categoryId: "privacy-account",
    question: "How do I export my financial data or download a complete archive?",
    answer: "Navigate to Settings > Data Export. You can instantly generate CSV files of your transaction ledger, accounts, or budgets. To download your complete financial history for local backup, click 'Download Complete Archive' to receive a comprehensive, portable JSON export file.",
    tags: ["export", "csv", "json", "backup", "data sovereignty"],
  },
  {
    id: "faq-nav-layout",
    categoryId: "getting-started",
    question: "Can I customize the navigation bar layout and theme?",
    answer: "Yes. In Settings > Appearance, you can choose between a collapsible Side Rail navigation layout or an expansive Top Navigation Bar. You can also switch between Light (Editorial Luxury) and Dark (Dark Cinematic) modes, or select system appearance matching.",
    tags: ["layout", "theme", "dark mode", "sidebar", "top nav", "appearance"],
  },
  {
    id: "faq-custom-dashboard",
    categoryId: "getting-started",
    question: "How do I customize the widgets on my Overview dashboard?",
    answer: "On the Overview page (/dashboard), click 'Customize Dashboard' in the upper right. A dialog lets you toggle individual cards (Net Worth chart, Recent Activity, Monthly Budgets, Goals, NEPSE Ticker) on or off, and arrange cards to prioritize the numbers you care about most.",
    tags: ["dashboard", "widgets", "customization", "overview", "cards"],
  },
  {
    id: "faq-categories-manage",
    categoryId: "transactions-budgets",
    question: "How do I add, rename, or delete spending categories?",
    answer: "Go to Settings > Categories. Here you can create custom categories, assign distinctive accent colors, choose visual icons, and view how many transactions currently belong to each category. FinSpace prevents accidental deletion by offering re-assignment for affected transactions.",
    tags: ["categories", "customization", "tags", "editing", "icons"],
  },
  {
    id: "faq-multi-currency",
    categoryId: "getting-started",
    question: "Does FinSpace support multiple currencies?",
    answer: "Yes. In Settings > Financial Preferences, you can designate your primary display currency (such as NPR, USD, EUR, GBP, or INR). Individual accounts can be maintained in their native currency, and FinSpace handles clean ledger formatting across all views.",
    tags: ["multi-currency", "currency", "npr", "usd", "preferences"],
  },
  {
    id: "faq-connected-accounts",
    categoryId: "privacy-account",
    question: "Can I track accounts manually without linking bank credentials?",
    answer: "Absolutely. FinSpace is built with privacy-first flexibility. You can connect financial institutions via Plaid if desired, or operate 100% manually by creating custom cash, bank, investment, and liability accounts without ever sharing third-party banking credentials.",
    tags: ["accounts", "plaid", "manual", "privacy", "bank syncing"],
  },
  {
    id: "faq-security-rls",
    categoryId: "privacy-account",
    question: "How does Row Level Security (RLS) protect my ledger?",
    answer: "Every single database table in FinSpace (transactions, accounts, portfolios, goals, budgets) enforces PostgreSQL Row Level Security policies tied directly to your verified cryptographic session ID (auth.uid()). No user can read, query, or mutate records belonging to another tenant under any circumstance.",
    tags: ["rls", "security", "encryption", "isolation", "database"],
  },
  {
    id: "faq-password-profile",
    categoryId: "privacy-account",
    question: "How do I change my password or update my email address?",
    answer: "Visit Settings > Personal Information to modify your display name and contact details. To update your password, use the 'Update Password' flow under Account Security or initiate a secure reset link from the login screen.",
    tags: ["password", "profile", "account", "email", "security"],
  },
];
