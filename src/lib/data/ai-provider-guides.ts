export interface ProviderGuideStep {
  title: string;
  detail: string;
  commands?: string[];
}

export interface ProviderSetupGuide {
  providerId: string;
  title: string;
  subtitle: string;
  keyFormatHint: string;
  links: { label: string; url: string }[];
  steps: ProviderGuideStep[];
  tips: string[];
}

export const AI_PROVIDER_GUIDES: Record<string, ProviderSetupGuide> = {
  openai: {
    providerId: "openai",
    title: "OpenAI API Key Setup",
    subtitle: "Connect GPT-4o Mini, GPT-4o, and text-embedding-3-small via your personal OpenAI Platform account.",
    keyFormatHint: "Starts with sk-proj-... or sk-...",
    links: [
      { label: "OpenAI API Keys Console", url: "https://platform.openai.com/api-keys" },
      { label: "OpenAI Billing & Credits", url: "https://platform.openai.com/settings/organization/billing/overview" },
    ],
    steps: [
      {
        title: "Sign in to OpenAI Platform",
        detail: "Open platform.openai.com/api-keys and sign in with your OpenAI developer account (Note: API billing is separate from a ChatGPT Plus subscription).",
      },
      {
        title: "Ensure API credits are funded",
        detail: "In Billing → Overview, verify you have at least $5 in prepaid API credits so requests do not return a quota (429) error.",
      },
      {
        title: "Create a new secret key",
        detail: "Click '+ Create new secret key', name it 'FinSpace', leave permissions as All (or Restricted with Model capabilities + Embeddings), and copy the generated sk-proj-... key right away.",
      },
      {
        title: "Paste, test, and save in FinSpace",
        detail: "Paste the key into the OpenAI card here, click 'Test Connection' to load available models, then click 'Save Provider'. Your key is encrypted at rest with AES-256-GCM.",
      },
    ],
    tips: [
      "GPT-4o Mini gives the best price-to-accuracy ratio for categorization and quick-add parsing, while GPT-4o excels at receipt photos and multi-tool Q&A.",
      "Text-embedding-3-small natively supports 1536 dimensions matching FinSpace's pgvector index.",
    ],
  },

  anthropic: {
    providerId: "anthropic",
    title: "Anthropic (Claude) API Key Setup",
    subtitle: "Connect Claude Haiku & Sonnet models with ephemeral prompt caching and strong tool reasoning.",
    keyFormatHint: "Starts with sk-ant-...",
    links: [
      { label: "Anthropic Console API Keys", url: "https://console.anthropic.com/settings/keys" },
      { label: "Anthropic Plans & Billing", url: "https://console.anthropic.com/settings/billing" },
    ],
    steps: [
      {
        title: "Open Anthropic Console",
        detail: "Visit console.anthropic.com/settings/keys and sign in (Anthropic Console API credits are separate from Claude.ai consumer Pro plans).",
      },
      {
        title: "Add API credits",
        detail: "Go to Settings → Billing and load prepaid credits ($5+ minimum) to activate API access.",
      },
      {
        title: "Generate and copy your key",
        detail: "Click 'Create Key', name it 'FinSpace', and copy the sk-ant-... secret string before closing the modal (Anthropic shows it only once).",
      },
      {
        title: "Paste, test, and save in FinSpace",
        detail: "Paste the key into the Anthropic (Claude) card, click 'Test Connection', and click 'Save Provider'. Toggle the switch ON if needed.",
      },
    ],
    tips: [
      "Anthropic does not provide an embeddings API endpoint — FinSpace automatically keeps semantic search working via PostgreSQL full-text search or your fallback embeddings provider.",
      "Claude Haiku is ideal for high-volume categorization; Claude Sonnet excels at complex multi-turn Assistant Q&A and receipt OCR.",
    ],
  },

  gemini: {
    providerId: "gemini",
    title: "Google Gemini API Key Setup",
    subtitle: "Connect Gemini Flash-Lite, Gemini 3 Flash, multimodal receipt OCR, and 1536d embeddings.",
    keyFormatHint: "Starts with AIza...",
    links: [
      { label: "Google AI Studio API Keys", url: "https://aistudio.google.com/apikey" },
      { label: "Gemini API Rate Limits & Pricing", url: "https://ai.google.dev/pricing" },
    ],
    steps: [
      {
        title: "Open Google AI Studio",
        detail: "Go to aistudio.google.com/apikey and sign in with your Google account.",
      },
      {
        title: "Create an API key",
        detail: "Click 'Create API key', select an existing Google Cloud project or let AI Studio create a new one, and copy the AIza... API key.",
      },
      {
        title: "Paste, test, and save in FinSpace",
        detail: "Paste the key into the Google (Gemini) card here, click 'Test Connection' to verify reachable models, then click 'Save Provider'.",
      },
      {
        title: "Verify your per-task models",
        detail: "Use Gemini Flash-Lite (Latest) for fast low-cost categorization, quick-add, and receipts, and Gemini 3 Flash Preview for Finance Assistant Chat.",
      },
    ],
    tips: [
      "Google AI Studio includes a free tier for Gemini Flash-Lite models (subject to Google's RPM limits and terms); link Cloud Billing if you process large bulk batches.",
      "FinSpace sends your Gemini key strictly via the x-goog-api-key HTTP header server-side — never in URL query strings or browser bundles.",
    ],
  },

  openai_compat: {
    providerId: "openai_compat",
    title: "OpenRouter / Groq / DeepSeek Gateway Setup",
    subtitle: "Use any OpenAI-compatible provider (/v1/chat/completions) via a preset Base URL + your API key.",
    keyFormatHint: "OpenRouter: sk-or-v1-... · Groq: gsk_... · DeepSeek: sk-...",
    links: [
      { label: "OpenRouter Keys", url: "https://openrouter.ai/keys" },
      { label: "Groq Console Keys", url: "https://console.groq.com/keys" },
      { label: "Together AI Keys", url: "https://api.together.xyz/settings/api-keys" },
      { label: "DeepSeek API Keys", url: "https://platform.deepseek.com/api_keys" },
    ],
    steps: [
      {
        title: "Pick an Endpoint Preset chip",
        detail: "On the OpenAI-Compatible card, click OpenRouter, Groq, Together AI, or DeepSeek (or type your own custom gateway URL ending in /v1).",
      },
      {
        title: "Generate an API key in that vendor's console",
        detail: "Open the matching console link above, create an API key (Groq offers a generous free developer tier; OpenRouter lets you access 100+ models from one balance).",
      },
      {
        title: "Paste, test, and save",
        detail: "Paste your API key into the card, click 'Test Connection' to fetch live models from that gateway, then click 'Save Provider'.",
      },
    ],
    tips: [
      "Groq's Llama 3.3 70B Versatile gives sub-second classification and tool calling.",
      "DeepSeek-Chat is text/tools only (no vision), so route Receipt & Bill Extraction to a vision-capable model or fallback provider.",
    ],
  },

  ollama: {
    providerId: "ollama",
    title: "Local AI Setup: Ollama & LM Studio (100% On-Device)",
    subtitle: "Run open-weights LLMs and embeddings locally at $0.00 cost so zero financial data leaves your machine.",
    keyFormatHint: "No API key required on localhost",
    links: [
      { label: "Download Ollama", url: "https://ollama.com/download" },
      { label: "Ollama Model Library", url: "https://ollama.com/library" },
      { label: "Download LM Studio", url: "https://lmstudio.ai" },
    ],
    steps: [
      {
        title: "1. Install Ollama on your system",
        detail: "Download the desktop installer on macOS or Windows from ollama.com/download, or run the official install script in Linux terminal:",
        commands: ["curl -fsSL https://ollama.com/install.sh | sh"],
      },
      {
        title: "2. Pull FinSpace-compatible local models",
        detail: "Open your terminal and pull a fast 3B/7B chat/tool model (and optionally a vision model for receipts + 1536d/local embedding model):",
        commands: [
          "ollama pull qwen2.5:3b-instruct",
          "ollama pull llama3.2-vision",
          "ollama pull nomic-embed-text",
        ],
      },
      {
        title: "3. Make sure the local server is running",
        detail: "On macOS/Windows the Ollama menu-bar/tray app starts automatically. On Linux or headless setups, verify the daemon is listening on port 11434 (if already running as a systemd service, `ollama list` confirms it):",
        commands: ["ollama list", "ollama serve"],
      },
      {
        title: "4. Connect Ollama (or LM Studio) inside FinSpace",
        detail: "Click the 'Ollama (:11434)' chip (or 'LM Studio (:1234/v1)' after clicking Developer → Start Server in LM Studio). Leave API Key blank, click 'Test Connection' to load your installed models, then click 'Save Provider' and select your pulled model under Per-Task Model Routing.",
      },
    ],
    tips: [
      "Running FinSpace backend inside Docker? Set Base URL to http://host.docker.internal:11434 so the container reaches Ollama running on your host.",
      "Local models remain active even when 'Local Models Only' or Private Mode (Shift+P) is enabled.",
    ],
  },
};
