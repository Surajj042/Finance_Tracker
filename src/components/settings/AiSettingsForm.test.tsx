import { describe, it, expect, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AiSettingsForm } from "./AiSettingsForm";
import * as aiActions from "@/app/(workspace)/dashboard/actions/ai-actions";
import type { AiSettingsOverview } from "@/app/(workspace)/dashboard/actions/ai-actions";

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  saveAiSettings: vi.fn().mockResolvedValue({ success: true, warnings: [] }),
  saveAiProviderConfig: vi.fn().mockResolvedValue({
    providerId: "openai",
    isEnabled: true,
    hasKey: true,
    keySource: "user",
    maskedKey: "••••9988",
    baseUrl: "https://api.openai.com/v1",
  }),
  testAiProviderConnection: vi.fn().mockResolvedValue({
    ok: true,
    providerId: "openai",
    status: "healthy",
    message: "Connected (12 models reachable)",
    latencyMs: 118.4,
    modelsCount: 12,
    models: [
      {
        id: "gpt-4o-mini",
        name: "GPT-4o Mini",
        providerId: "openai",
        maxContext: 128000,
        inputCostPer1M: 0.15,
        outputCostPer1M: 0.6,
        cachedInputCostPer1M: 0.075,
        capabilities: {
          structured: true,
          tools: true,
          vision: true,
          embeddings: false,
          streaming: true,
          isLocal: false,
        },
      },
    ],
  }),
}));

function buildMockOverview(): AiSettingsOverview {
  return {
    aiEnabled: true,
    defaultProvider: "gemini",
    redactPii: true,
    localOnly: false,
    allowRedactedInPrivacyMode: false,
    debugRedactedLogs: false,
    monthlyBudgetUsd: 10,
    privacyModeActive: true,
    tasks: [
      {
        id: "categorization",
        label: "Transaction Categorization",
        description: "Assign categories after rules & fuzzy matching.",
        requiredCapabilities: ["structured"],
      },
      {
        id: "ocr",
        label: "Receipt & Bill Extraction",
        description: "Extract totals and line items from receipt images.",
        requiredCapabilities: ["structured", "vision"],
      },
    ],
    taskRoutes: {
      categorization: { providerId: "gemini", model: "gemini-flash-lite-latest" },
      ocr: { providerId: "openai", model: "gpt-4o-mini" },
    },
    fallbackOrder: ["gemini", "openai", "ollama"],
    routeWarnings: [],
    providers: [
      {
        id: "openai",
        displayName: "OpenAI",
        description: "Hosted GPT-4o models.",
        isLocal: false,
        requiresKey: true,
        supportsCustomBaseUrl: false,
        defaultBaseUrl: "https://api.openai.com/v1",
        presets: [],
        taskDefaults: { categorization: "gpt-4o-mini", ocr: "gpt-4o-mini" },
        isEnabled: true,
        hasKey: true,
        keySource: "user",
        maskedKey: "••••4321",
        baseUrl: "https://api.openai.com/v1",
        preset: null,
        lastHealthStatus: "healthy",
        lastHealthMessage: "Connected",
        lastCheckedAt: null,
        models: [
          {
            id: "gpt-4o-mini",
            name: "GPT-4o Mini",
            providerId: "openai",
            maxContext: 128000,
            inputCostPer1M: 0.15,
            outputCostPer1M: 0.6,
            cachedInputCostPer1M: 0.075,
            capabilities: {
              structured: true,
              tools: true,
              vision: true,
              embeddings: false,
              streaming: true,
              isLocal: false,
            },
          },
          {
            id: "text-only-model",
            name: "Text Only Model",
            providerId: "openai",
            maxContext: 32000,
            inputCostPer1M: 0.1,
            outputCostPer1M: 0.2,
            cachedInputCostPer1M: 0.05,
            capabilities: {
              structured: true,
              tools: true,
              vision: false,
              embeddings: false,
              streaming: true,
              isLocal: false,
            },
          },
        ],
      },
      {
        id: "gemini",
        displayName: "Google (Gemini)",
        description: "Gemini Flash & Pro models.",
        isLocal: false,
        requiresKey: true,
        supportsCustomBaseUrl: false,
        defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        presets: [],
        taskDefaults: {
          categorization: "gemini-flash-lite-latest",
          ocr: "gemini-flash-lite-latest",
        },
        isEnabled: true,
        hasKey: true,
        keySource: "env",
        maskedKey: "••••7711",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta",
        preset: null,
        lastHealthStatus: "healthy",
        lastHealthMessage: "Connected",
        lastCheckedAt: null,
        models: [
          {
            id: "gemini-flash-lite-latest",
            name: "Gemini Flash-Lite (Latest)",
            providerId: "gemini",
            maxContext: 1048576,
            inputCostPer1M: 0.1,
            outputCostPer1M: 0.4,
            cachedInputCostPer1M: 0.025,
            capabilities: {
              structured: true,
              tools: true,
              vision: true,
              embeddings: false,
              streaming: true,
              isLocal: false,
            },
          },
        ],
      },
      {
        id: "ollama",
        displayName: "Ollama / LM Studio (Local)",
        description: "Run local models with zero cloud data transfer.",
        isLocal: true,
        requiresKey: false,
        supportsCustomBaseUrl: true,
        defaultBaseUrl: "http://localhost:11434",
        presets: [],
        taskDefaults: { categorization: "llama3.2", ocr: "llama3.2-vision" },
        isEnabled: false,
        hasKey: false,
        keySource: "none",
        maskedKey: null,
        baseUrl: "http://localhost:11434",
        preset: null,
        lastHealthStatus: "unconfigured",
        lastHealthMessage: null,
        lastCheckedAt: null,
        models: [
          {
            id: "llama3.2",
            name: "Llama 3.2 (Local)",
            providerId: "ollama",
            maxContext: 128000,
            inputCostPer1M: 0,
            outputCostPer1M: 0,
            cachedInputCostPer1M: 0,
            capabilities: {
              structured: true,
              tools: true,
              vision: false,
              embeddings: false,
              streaming: true,
              isLocal: true,
            },
          },
        ],
      },
    ],
    usage: {
      windowDays: 30,
      totalCalls: 42,
      totalTokens: 18500,
      totalEstimatedCostUsd: 0.0142,
      currentMonthSpendUsd: 2.5,
      byProvider: [
        {
          providerId: "gemini",
          calls: 35,
          inputTokens: 12000,
          outputTokens: 3000,
          cachedTokens: 2000,
          estimatedCostUsd: 0.0092,
          avgLatencyMs: 620,
          errorCount: 0,
        },
      ],
      byTask: [
        {
          task: "categorization",
          calls: 30,
          totalTokens: 9000,
          estimatedCostUsd: 0.004,
          avgLatencyMs: 540,
        },
      ],
    },
  };
}

describe("AiSettingsForm Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders providers with masked keys, active privacy notice, and 30d usage summary", () => {
    render(<AiSettingsForm initialData={buildMockOverview()} />);

    expect(screen.getByText("Master AI Controls & Quick Setup")).toBeInTheDocument();
    expect(screen.getByTestId("masked-key-openai")).toHaveTextContent("Stored: ••••4321");
    expect(screen.getByTestId("masked-key-gemini")).toHaveTextContent("Stored: ••••7711");
    expect(screen.getByText("Privacy Mode is currently Active")).toBeInTheDocument();
    expect(screen.getByTestId("usage-total-calls")).toHaveTextContent("42");
    expect(screen.getByTestId("usage-total-tokens")).toHaveTextContent("18.5k");
    expect(screen.getByTestId("usage-total-cost")).toHaveTextContent("$0.01");

    // Password field starts empty — raw stored key is never present in input value
    const keyInput = document.getElementById("api-key-openai") as HTMLInputElement;
    expect(keyInput.value).toBe("");
    expect(keyInput.type).toBe("password");
  });

  it("saves new BYOK key, clears transient input, and updates masked last-4 display", async () => {
    render(<AiSettingsForm initialData={buildMockOverview()} />);

    const keyInput = document.getElementById("api-key-openai") as HTMLInputElement;
    fireEvent.change(keyInput, { target: { value: "sk-new-secret-9988" } });
    expect(keyInput.value).toBe("sk-new-secret-9988");

    const openaiCard = screen.getByTestId("provider-card-openai");
    const saveBtn = Array.from(openaiCard.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Save Provider")
    )!;
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(aiActions.saveAiProviderConfig).toHaveBeenCalledWith(
        "openai",
        expect.objectContaining({
          isEnabled: true,
          apiKey: "sk-new-secret-9988",
          clearApiKey: false,
        })
      );
    });

    // Input cleared and masked badge updated to ••••9988
    expect(keyInput.value).toBe("");
    expect(screen.getByTestId("masked-key-openai")).toHaveTextContent("Stored: ••••9988");
  });

  it("runs connection health check and displays latency message", async () => {
    render(<AiSettingsForm initialData={buildMockOverview()} />);

    const openaiCard = screen.getByTestId("provider-card-openai");
    const testBtn = Array.from(openaiCard.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Test Connection")
    )!;
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(aiActions.testAiProviderConnection).toHaveBeenCalledWith("openai", {
        apiKey: null,
        baseUrl: null,
      });
    });
    expect(screen.getByTestId("health-msg-openai")).toHaveTextContent(
      "Connected (12 models reachable) · 118.4ms"
    );
  });

  it("reorders fallback chain and persists master switch + privacy + budget controls", async () => {
    render(<AiSettingsForm initialData={buildMockOverview()} />);

    // Move OpenAI (index 1) up to index 0
    const moveUpBtn = screen.getByRole("button", {
      name: "Move OpenAI up in fallback order",
    });
    fireEvent.click(moveUpBtn);

    // Toggle Local Models Only
    const localSwitch = screen.getByRole("switch", { name: "Toggle local models only" });
    fireEvent.click(localSwitch);

    const saveGlobalBtn = screen.getByRole("button", {
      name: "Save AI Routing & Controls",
    });
    fireEvent.click(saveGlobalBtn);

    await waitFor(() => {
      expect(aiActions.saveAiSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          aiEnabled: true,
          localOnly: true,
          monthlyBudgetUsd: 10,
          fallbackOrder: ["openai", "gemini", "ollama"],
        })
      );
    });
  });

  it("blocks saving when a non-vision model is selected for Receipt & Bill Extraction", async () => {
    const overview = buildMockOverview();
    overview.taskRoutes.ocr = { providerId: "openai", model: "text-only-model" };
    render(<AiSettingsForm initialData={overview} />);

    expect(screen.getByRole("alert")).toHaveTextContent(/lacks required vision support/i);
    const saveBtn = screen.getByRole("button", { name: "Save AI Routing & Controls" });
    expect(saveBtn).toBeDisabled();
  });

  it("shows BYOK setup callout when no provider is configured and hides it when one is enabled", () => {
    const unconfigured = buildMockOverview();
    unconfigured.providers = unconfigured.providers.map((p) => ({
      ...p,
      isEnabled: false,
      hasKey: false,
      keySource: "none",
      maskedKey: null,
    }));

    const { unmount } = render(<AiSettingsForm initialData={unconfigured} />);
    const callout = screen.getByTestId("byok-setup-callout");
    expect(callout).toHaveTextContent("Bring Your Own API Key (BYOK)");
    expect(screen.getByRole("link", { name: /step-by-step setup guide/i })).toHaveAttribute(
      "href",
      "/dashboard/help"
    );
    unmount();

    render(<AiSettingsForm initialData={buildMockOverview()} />);
    expect(screen.queryByTestId("byok-setup-callout")).not.toBeInTheDocument();
  });

  it("persists provider toggle immediately when provider has a saved key and auto-enables on new key save", async () => {
    const overview = buildMockOverview();
    overview.providers[1] = {
      ...overview.providers[1],
      isEnabled: false, // Gemini has a key in DB, but toggle is off
      hasKey: true,
    };

    render(<AiSettingsForm initialData={overview} />);

    // Toggling Gemini switch persists immediately via saveAiProviderConfig
    const geminiSwitch = screen.getByRole("switch", { name: "Enable Google (Gemini)" });
    fireEvent.click(geminiSwitch);

    await waitFor(() => {
      expect(aiActions.saveAiProviderConfig).toHaveBeenCalledWith(
        "gemini",
        expect.objectContaining({ isEnabled: true })
      );
    });

    // Saving a new key for a disabled provider auto-enables it
    vi.clearAllMocks();
    const ollamaCard = screen.getByTestId("provider-card-ollama");
    const ollamaKeyInput = document.getElementById("api-key-ollama") as HTMLInputElement;
    fireEvent.change(ollamaKeyInput, { target: { value: "local-secret-1111" } });
    const saveOllamaBtn = Array.from(ollamaCard.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Save Provider")
    )!;
    fireEvent.click(saveOllamaBtn);

    await waitFor(() => {
      expect(aiActions.saveAiProviderConfig).toHaveBeenCalledWith(
        "ollama",
        expect.objectContaining({
          isEnabled: true,
          apiKey: "local-secret-1111",
        })
      );
    });
  });

  it("opens detailed '?' setup guides for hosted API keys and local Ollama installation", async () => {
    render(<AiSettingsForm initialData={buildMockOverview()} />);

    // Open Gemini setup modal via '?' button
    fireEvent.click(screen.getByRole("button", { name: "How to set up Google (Gemini)" }));
    expect(await screen.findByText("Google Gemini API Key Setup")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Google AI Studio API Keys/i })).toHaveAttribute(
      "href",
      "https://aistudio.google.com/apikey"
    );

    // Close modal and open Ollama local system setup modal
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(
      screen.getByRole("button", { name: "How to set up Ollama / LM Studio (Local)" })
    );
    expect(
      await screen.findByText("Local AI Setup: Ollama & LM Studio (100% On-Device)")
    ).toBeInTheDocument();
    expect(screen.getByText(/ollama pull qwen2.5:3b-instruct/)).toBeInTheDocument();
    expect(screen.getByText(/curl -fsSL https:\/\/ollama\.com\/install\.sh \| sh/)).toBeInTheDocument();
  });
});
