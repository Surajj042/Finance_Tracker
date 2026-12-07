"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  HelpCircle,
  Key,
  Layers,
  Lightbulb,
  Loader2,
  PlugZap,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AI_PROVIDER_GUIDES } from "@/lib/data/ai-provider-guides";
import { toast } from "sonner";
import {
  type AiModelInfo,
  type AiProviderStatus,
  type AiSettingsOverview,
  type AiTaskSpec,
  saveAiProviderConfig,
  saveAiSettings,
  testAiProviderConnection,
} from "@/app/(workspace)/dashboard/actions/ai-actions";

function computeCostTier(model?: AiModelInfo): {
  label: string;
  className: string;
} {
  if (!model) {
    return { label: "Standard", className: "border-border text-muted-foreground" };
  }
  if (model.capabilities.isLocal || (model.inputCostPer1M === 0 && model.outputCostPer1M === 0)) {
    return {
      label: "Local · Free",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
    };
  }
  const blended = model.inputCostPer1M + model.outputCostPer1M;
  if (blended <= 1.5) {
    return {
      label: "Low Cost",
      className: "border-sky-500/30 bg-sky-500/10 text-sky-500",
    };
  }
  if (blended <= 8) {
    return {
      label: "Balanced",
      className: "border-amber-500/30 bg-amber-500/10 text-amber-500",
    };
  }
  return {
    label: "Frontier",
    className: "border-violet-500/30 bg-violet-500/10 text-violet-500",
  };
}

function formatUsd(val: number): string {
  if (val === 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

function checkModelMissingCaps(model: AiModelInfo | undefined, task: AiTaskSpec): string[] {
  if (!model) return [];
  const caps = model.capabilities as unknown as Record<string, boolean>;
  return (task.requiredCapabilities || []).filter((req) => !caps[req]);
}

export function AiSettingsForm({ initialData }: { initialData: AiSettingsOverview }) {
  // Master & routing state
  const [aiEnabled, setAiEnabled] = useState(initialData.aiEnabled);
  const [shortcutProvider, setShortcutProvider] = useState<string>(
    initialData.defaultProvider ||
      initialData.providers.find((p) => p.isEnabled)?.id ||
      initialData.providers[0]?.id ||
      ""
  );
  const [providers, setProviders] = useState<AiProviderStatus[]>(initialData.providers);
  const [taskRoutes, setTaskRoutes] = useState<Record<string, { providerId: string; model: string }>>(
    initialData.taskRoutes
  );
  const [fallbackOrder, setFallbackOrder] = useState<string[]>(initialData.fallbackOrder);

  // Privacy & budget state
  const [redactPii, setRedactPii] = useState(initialData.redactPii);
  const [localOnly, setLocalOnly] = useState(initialData.localOnly);
  const [allowRedactedInPrivacyMode, setAllowRedactedInPrivacyMode] = useState(
    initialData.allowRedactedInPrivacyMode
  );
  const [debugRedactedLogs, setDebugRedactedLogs] = useState(initialData.debugRedactedLogs);
  const [budgetInput, setBudgetInput] = useState<string>(
    initialData.monthlyBudgetUsd !== null && initialData.monthlyBudgetUsd !== undefined
      ? String(initialData.monthlyBudgetUsd)
      : ""
  );

  // Per-provider transient inputs (raw keys NEVER pre-filled from server)
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [baseUrls, setBaseUrls] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialData.providers.map((p) => [p.id, p.baseUrl || p.defaultBaseUrl]))
  );
  const [presets, setPresets] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(initialData.providers.map((p) => [p.id, p.preset]))
  );
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initialData.providers.map((p) => [p.id, p.isEnabled]))
  );
  const [savingProvider, setSavingProvider] = useState<Record<string, boolean>>({});
  const [testingProvider, setTestingProvider] = useState<Record<string, boolean>>({});
  const [isSavingGlobal, setIsSavingGlobal] = useState(false);
  const [helpProviderId, setHelpProviderId] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const activeGuide = helpProviderId ? AI_PROVIDER_GUIDES[helpProviderId] || null : null;

  async function handleCopyCommand(cmd: string) {
    try {
      await navigator.clipboard?.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 1800);
      toast.success("Copied command to clipboard");
    } catch {
      toast.error("Copy unavailable — please select and copy the command manually");
    }
  }

  const hasConfiguredProvider = useMemo(
    () => providers.some((p) => Boolean(enabledMap[p.id]) && (p.hasKey || p.isLocal)),
    [providers, enabledMap]
  );

  const providersById = useMemo(
    () => Object.fromEntries(providers.map((p) => [p.id, p])),
    [providers]
  );

  // Compute inline capability checks dynamically
  const taskDiagnostics = useMemo(() => {
    const out: Record<
      string,
      { missing: string[]; blocking: boolean; message: string | null }
    > = {};
    for (const task of initialData.tasks) {
      const route = taskRoutes[task.id];
      const prov = route ? providersById[route.providerId] : undefined;
      const model = prov?.models.find((m) => m.id === route?.model);
      const missing = checkModelMissingCaps(model, task);
      if (missing.length === 0) {
        out[task.id] = { missing: [], blocking: false, message: null };
        continue;
      }
      const blocking =
        (task.id === "ocr" && missing.includes("vision")) ||
        (task.id === "embeddings" && missing.includes("embeddings"));
      out[task.id] = {
        missing,
        blocking,
        message: blocking
          ? `${model?.name || route?.model} lacks required ${missing.join(", ")} support for ${task.label}. Choose a compatible model.`
          : `${model?.name || route?.model} lacks ${missing.join(", ")} — FinSpace will fall back to deterministic SQL/rules when needed.`,
      };
    }
    return out;
  }, [initialData.tasks, taskRoutes, providersById]);

  const hasBlockingRouteError = useMemo(
    () => Object.values(taskDiagnostics).some((d) => d.blocking),
    [taskDiagnostics]
  );

  function handleApplyProviderShortcut() {
    const prov = providersById[shortcutProvider];
    if (!prov) return;
    const updated = { ...taskRoutes };
    const skippedTasks: string[] = [];

    for (const task of initialData.tasks) {
      const defaultMid = prov.taskDefaults?.[task.id];
      const candidateModel =
        prov.models.find((m) => m.id === defaultMid) ||
        prov.models.find((m) => checkModelMissingCaps(m, task).length === 0);

      if (candidateModel && checkModelMissingCaps(candidateModel, task).length === 0) {
        updated[task.id] = { providerId: prov.id, model: candidateModel.id };
      } else {
        skippedTasks.push(task.label);
      }
    }

    setTaskRoutes(updated);
    if (!enabledMap[prov.id]) {
      setEnabledMap((prev) => ({ ...prev, [prov.id]: true }));
    }
    if (skippedTasks.length > 0) {
      toast.info(
        `Applied ${prov.displayName} to compatible tasks (${skippedTasks.join(", ")} kept an eligible model).`
      );
    } else {
      toast.success(`Set ${prov.displayName} across all AI tasks. Click Save to persist.`);
    }
  }

  function handleSelectTaskProvider(taskId: string, newProviderId: string) {
    const prov = providersById[newProviderId];
    if (!prov) return;
    const taskSpec = initialData.tasks.find((t) => t.id === taskId);
    const preferredId = prov.taskDefaults?.[taskId];
    const preferredModel =
      prov.models.find((m) => m.id === preferredId) ||
      (taskSpec
        ? prov.models.find((m) => checkModelMissingCaps(m, taskSpec).length === 0)
        : undefined) ||
      prov.models[0];

    setTaskRoutes((prev) => ({
      ...prev,
      [taskId]: {
        providerId: newProviderId,
        model: preferredModel?.id || "",
      },
    }));
  }

  function handleMoveFallback(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= fallbackOrder.length) return;
    const copy = [...fallbackOrder];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setFallbackOrder(copy);
  }

  async function handleToggleProviderEnabled(providerId: string) {
    const prov = providersById[providerId];
    if (!prov) return;
    const prevEnabled = Boolean(enabledMap[providerId]);
    const nextEnabled = !prevEnabled;
    setEnabledMap((prev) => ({ ...prev, [providerId]: nextEnabled }));

    // Persist immediately if provider already has credentials or is local so switching it on
    // takes effect without having to re-click Save Provider.
    if (!prov.hasKey && !prov.isLocal) {
      return;
    }
    try {
      setSavingProvider((s) => ({ ...s, [providerId]: true }));
      const res = await saveAiProviderConfig(providerId, {
        isEnabled: nextEnabled,
        apiKey: null,
        clearApiKey: false,
        baseUrl: prov.supportsCustomBaseUrl ? baseUrls[providerId] : null,
        preset: presets[providerId] || null,
      });
      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId
            ? {
                ...p,
                isEnabled: res.isEnabled,
                hasKey: res.hasKey,
                keySource: res.keySource,
                maskedKey: res.maskedKey,
                baseUrl: res.baseUrl || p.defaultBaseUrl,
              }
            : p
        )
      );
      toast.success(
        `${prov.displayName} ${res.isEnabled ? "enabled" : "disabled"}`
      );
    } catch (err: unknown) {
      setEnabledMap((prev) => ({ ...prev, [providerId]: prevEnabled }));
      toast.error(err instanceof Error ? err.message : "Failed to update provider status");
    } finally {
      setSavingProvider((s) => ({ ...s, [providerId]: false }));
    }
  }

  async function handleSaveProvider(providerId: string, clearKey = false) {
    const prov = providersById[providerId];
    if (!prov) return;
    try {
      setSavingProvider((s) => ({ ...s, [providerId]: true }));
      const typedKey = (keyInputs[providerId] || "").trim();
      const nextEnabled = !clearKey && typedKey.length > 0 ? true : Boolean(enabledMap[providerId]);
      const res = await saveAiProviderConfig(providerId, {
        isEnabled: nextEnabled,
        apiKey: clearKey ? null : typedKey || null,
        clearApiKey: clearKey,
        baseUrl: prov.supportsCustomBaseUrl ? baseUrls[providerId] : null,
        preset: presets[providerId] || null,
      });

      setEnabledMap((prev) => ({ ...prev, [providerId]: res.isEnabled }));
      setKeyInputs((s) => ({ ...s, [providerId]: "" }));
      setShowKey((s) => ({ ...s, [providerId]: false }));
      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId
            ? {
                ...p,
                isEnabled: res.isEnabled,
                hasKey: res.hasKey,
                keySource: res.keySource,
                maskedKey: res.maskedKey,
                baseUrl: res.baseUrl || p.defaultBaseUrl,
              }
            : p
        )
      );
      toast.success(
        clearKey
          ? `Removed stored API key for ${prov.displayName}`
          : `Saved ${prov.displayName} configuration`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save provider configuration");
    } finally {
      setSavingProvider((s) => ({ ...s, [providerId]: false }));
    }
  }

  async function handleTestProvider(providerId: string) {
    const prov = providersById[providerId];
    if (!prov) return;
    try {
      setTestingProvider((s) => ({ ...s, [providerId]: true }));
      const typedKey = (keyInputs[providerId] || "").trim();
      const res = await testAiProviderConnection(providerId, {
        apiKey: typedKey || null,
        baseUrl: prov.supportsCustomBaseUrl ? baseUrls[providerId] : null,
      });

      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId
            ? {
                ...p,
                lastHealthStatus: res.status,
                lastHealthMessage: res.ok
                  ? `${res.message} · ${res.latencyMs}ms`
                  : res.message,
                models: res.models && res.models.length > 0 ? res.models : p.models,
              }
            : p
        )
      );

      if (res.ok) {
        toast.success(`${prov.displayName}: ${res.message} (${res.latencyMs}ms)`);
      } else {
        toast.error(res.message || `Connection test failed for ${prov.displayName}`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTestingProvider((s) => ({ ...s, [providerId]: false }));
    }
  }

  async function handleSaveAllSettings() {
    if (hasBlockingRouteError) {
      toast.error("Resolve incompatible task models before saving.");
      return;
    }
    let parsedBudget: number | null = null;
    if (budgetInput.trim() !== "") {
      const n = Number(budgetInput.trim());
      if (Number.isNaN(n) || n < 0) {
        toast.error("Monthly AI budget must be a non-negative USD amount.");
        return;
      }
      parsedBudget = n;
    }

    try {
      setIsSavingGlobal(true);
      // Persist any pending provider enable switches for providers that already have credentials/local endpoints.
      const pendingProviderSyncs = providers.filter(
        (p) => (p.hasKey || p.isLocal) && Boolean(enabledMap[p.id]) !== p.isEnabled
      );
      for (const p of pendingProviderSyncs) {
        const res = await saveAiProviderConfig(p.id, {
          isEnabled: Boolean(enabledMap[p.id]),
          apiKey: null,
          clearApiKey: false,
          baseUrl: p.supportsCustomBaseUrl ? baseUrls[p.id] : null,
          preset: presets[p.id] || null,
        });
        setProviders((prev) =>
          prev.map((item) =>
            item.id === p.id ? { ...item, isEnabled: res.isEnabled } : item
          )
        );
      }
      await saveAiSettings({
        aiEnabled,
        defaultProvider: shortcutProvider || null,
        redactPii,
        localOnly,
        allowRedactedInPrivacyMode,
        debugRedactedLogs,
        monthlyBudgetUsd: parsedBudget,
        taskRoutes,
        fallbackOrder,
      });
      toast.success("AI routing, privacy safeguards, and budget settings saved");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save AI settings");
    } finally {
      setIsSavingGlobal(false);
    }
  }

  const parsedBudgetNum =
    budgetInput.trim() !== "" && !Number.isNaN(Number(budgetInput))
      ? Number(budgetInput)
      : null;
  const monthSpend = initialData.usage.currentMonthSpendUsd;
  const budgetRatio =
    parsedBudgetNum && parsedBudgetNum > 0
      ? Math.min(100, Math.round((monthSpend / parsedBudgetNum) * 100))
      : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      {/* LEFT MAIN CONFIGURATION COLUMN */}
      <div className="space-y-6 min-w-0">
        {/* 1. Master Switch + Quick "Use One Provider" Shortcut */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles size={16} className="text-primary shrink-0" />
                <CardTitle className="text-base font-semibold">
                  Master AI Controls &amp; Quick Setup
                </CardTitle>
                <Badge
                  variant="outline"
                  className={
                    aiEnabled
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-[10px] uppercase font-semibold"
                      : "border-border text-muted-foreground text-[10px] uppercase font-semibold"
                  }
                >
                  {aiEnabled ? "AI Enabled" : "AI Disabled"}
                </Badge>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={aiEnabled}
                aria-label="Toggle master AI features"
                onClick={() => setAiEnabled(!aiEnabled)}
                className={`w-11 h-6 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${
                  aiEnabled ? "bg-primary" : "bg-muted border border-border"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    aiEnabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <CardDescription>
              When turned off, FinSpace runs 100% deterministically using SQL aggregates, merchant
              rules, and regex parsers with zero external AI requests.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-1 space-y-3">
            {aiEnabled && !hasConfiguredProvider && (
              <div
                data-testid="byok-setup-callout"
                className="p-3.5 rounded-xl border border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="font-semibold text-foreground">
                    Bring Your Own API Key (BYOK)
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    FinSpace never shares a host API key across accounts. Add your own OpenAI,
                    Google Gemini, Anthropic, or OpenRouter/Groq key below — or connect local
                    Ollama for free on-device AI.
                  </p>
                </div>
                <Link
                  href="/dashboard/help"
                  className="text-primary hover:underline font-medium shrink-0 inline-flex items-center gap-1"
                >
                  <span>Step-by-step setup guide →</span>
                </Link>
              </div>
            )}
            <div className="p-3.5 rounded-xl border border-border/80 bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Wand2 size={14} className="text-primary shrink-0" />
                  <span>Use one provider for everything</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Quickly map every compatible AI task to your preferred provider&apos;s recommended
                  defaults.
                </p>
              </div>
              <div className="flex flex-col min-[440px]:flex-row items-stretch min-[440px]:items-center gap-2 shrink-0">
                <Select
                  value={shortcutProvider}
                  onValueChange={(val) => {
                    if (val) setShortcutProvider(val);
                  }}
                >
                  <SelectTrigger
                    className="w-full min-[440px]:w-52 bg-background border-border max-lg:min-h-[44px]"
                    aria-label="Select default provider for all tasks"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyProviderShortcut}
                  disabled={!aiEnabled}
                  className="max-lg:min-h-[44px] cursor-pointer shrink-0"
                >
                  Apply to All Tasks
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 2. Providers & Encrypted BYOK Credentials */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Key size={16} className="text-primary shrink-0" />
              <CardTitle className="text-base font-semibold">
                AI Providers &amp; Encrypted Keys
              </CardTitle>
            </div>
            <CardDescription>
              Bring your own API keys or connect a local Ollama / LM Studio server. Keys are
              encrypted at rest with AES-256-GCM and never sent back to the browser.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {providers.map((prov) => {
              const isEnabled = Boolean(enabledMap[prov.id]);
              const isSaving = Boolean(savingProvider[prov.id]);
              const isTesting = Boolean(testingProvider[prov.id]);
              const typedKey = keyInputs[prov.id] || "";
              const isKeyVisible = Boolean(showKey[prov.id]);

              return (
                <div
                  key={prov.id}
                  data-testid={`provider-card-${prov.id}`}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                    isEnabled
                      ? "border-primary/40 bg-background/80"
                      : "border-border/70 bg-background/40"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Card Top Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-foreground">
                            {prov.displayName}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setHelpProviderId(prov.id)}
                            aria-label={`How to set up ${prov.displayName}`}
                            title={`Setup guide for ${prov.displayName}`}
                            className="inline-flex items-center justify-center size-6 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
                          >
                            <HelpCircle size={15} />
                          </button>
                          {prov.isLocal && (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-[10px] uppercase font-semibold"
                            >
                              <HardDrive size={10} className="mr-1" />
                              On-Device
                            </Badge>
                          )}
                          {prov.keySource === "user" && (
                            <Badge
                              variant="outline"
                              className="border-primary/30 bg-primary/10 text-primary text-[10px] uppercase font-semibold"
                            >
                              Saved Key
                            </Badge>
                          )}
                          {prov.keySource === "env" && (
                            <Badge
                              variant="outline"
                              className="border-sky-500/30 bg-sky-500/10 text-sky-500 text-[10px] uppercase font-semibold"
                            >
                              Server Env
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {prov.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`Enable ${prov.displayName}`}
                        onClick={() => handleToggleProviderEnabled(prov.id)}
                        className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 mt-0.5 ${
                          isEnabled ? "bg-primary" : "bg-muted border border-border"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                            isEnabled ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Presets for OpenAI-Compatible or Local */}
                    {prov.presets && prov.presets.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Endpoint Presets
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {prov.presets.map((preset) => {
                            const active = baseUrls[prov.id] === preset.baseUrl;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setBaseUrls((prev) => ({ ...prev, [prov.id]: preset.baseUrl }));
                                  setPresets((prev) => ({ ...prev, [prov.id]: preset.id }));
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                  active
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Local Server Presets for Ollama vs LM Studio */}
                    {prov.isLocal && (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: "ollama", label: "Ollama (:11434)", url: "http://localhost:11434" },
                          {
                            id: "lmstudio",
                            label: "LM Studio (:1234/v1)",
                            url: "http://localhost:1234/v1",
                          },
                        ].map((lp) => {
                          const active = baseUrls[prov.id] === lp.url;
                          return (
                            <button
                              key={lp.id}
                              type="button"
                              onClick={() => {
                                setBaseUrls((prev) => ({ ...prev, [prov.id]: lp.url }));
                                setPresets((prev) => ({ ...prev, [prov.id]: lp.id }));
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                active
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {lp.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Custom Base URL Input */}
                    {prov.supportsCustomBaseUrl && (
                      <div className="space-y-1">
                        <label
                          htmlFor={`base-url-${prov.id}`}
                          className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          Base URL
                        </label>
                        <Input
                          id={`base-url-${prov.id}`}
                          type="url"
                          value={baseUrls[prov.id] || ""}
                          onChange={(e) =>
                            setBaseUrls((prev) => ({ ...prev, [prov.id]: e.target.value }))
                          }
                          placeholder={prov.defaultBaseUrl}
                          className="bg-background border-border text-xs h-9 max-lg:min-h-[44px]"
                        />
                      </div>
                    )}

                    {/* Masked API Key Input */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`api-key-${prov.id}`}
                          className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {prov.requiresKey ? "API Key" : "API Key (Optional)"}
                        </label>
                        {prov.maskedKey && (
                          <span
                            data-testid={`masked-key-${prov.id}`}
                            className="text-[11px] font-mono text-muted-foreground"
                          >
                            Stored: {prov.maskedKey}
                          </span>
                        )}
                      </div>
                      <div className="relative flex items-center gap-1.5">
                        <div className="relative flex-1 min-w-0">
                          <Input
                            id={`api-key-${prov.id}`}
                            type={isKeyVisible ? "text" : "password"}
                            autoComplete="off"
                            value={typedKey}
                            onChange={(e) =>
                              setKeyInputs((prev) => ({ ...prev, [prov.id]: e.target.value }))
                            }
                            placeholder={
                              prov.maskedKey
                                ? `${prov.maskedKey} (enter new key to replace)`
                                : prov.requiresKey
                                  ? "Paste secret API key..."
                                  : "No key needed for localhost"
                            }
                            className="bg-background border-border pr-9 text-xs h-9 max-lg:min-h-[44px]"
                          />
                          {typedKey && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowKey((prev) => ({ ...prev, [prov.id]: !isKeyVisible }))
                              }
                              aria-label={`Toggle ${prov.displayName} key visibility`}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              {isKeyVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                          )}
                        </div>
                        {prov.keySource === "user" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleSaveProvider(prov.id, true)}
                            disabled={isSaving}
                            aria-label={`Clear saved key for ${prov.displayName}`}
                            className="h-9 max-lg:min-h-[44px] px-2.5 text-rose-500 hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <Trash2 size={13} />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Health Banner + Action Buttons */}
                  <div className="pt-2 border-t border-border/60 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs min-h-[20px]">
                      {prov.lastHealthStatus === "healthy" ? (
                        <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                      ) : prov.lastHealthStatus === "error" ? (
                        <XCircle size={13} className="text-rose-500 shrink-0" />
                      ) : (
                        <PlugZap size={13} className="text-muted-foreground shrink-0" />
                      )}
                      <span
                        data-testid={`health-msg-${prov.id}`}
                        className={`truncate ${
                          prov.lastHealthStatus === "healthy"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : prov.lastHealthStatus === "error"
                              ? "text-rose-500"
                              : "text-muted-foreground"
                        }`}
                      >
                        {prov.lastHealthMessage ||
                          (prov.hasKey || prov.isLocal
                            ? `${prov.models.length} models available`
                            : "Not configured")}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestProvider(prov.id)}
                        disabled={isTesting || isSaving}
                        className="flex-1 text-xs h-8 max-lg:min-h-[44px] cursor-pointer"
                      >
                        {isTesting ? (
                          <>
                            <Loader2 size={12} className="animate-spin mr-1.5" />
                            Testing...
                          </>
                        ) : (
                          <>
                            <PlugZap size={12} className="mr-1.5" />
                            Test Connection
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleSaveProvider(prov.id, false)}
                        disabled={isSaving || isTesting}
                        className="flex-1 text-xs h-8 max-lg:min-h-[44px] cursor-pointer"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 size={12} className="animate-spin mr-1.5" />
                            Saving...
                          </>
                        ) : (
                          "Save Provider"
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* 3. Per-Task Model Routing */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Cpu size={16} className="text-primary shrink-0" />
              <CardTitle className="text-base font-semibold">Per-Task Model Routing</CardTitle>
            </div>
            <CardDescription>
              Route fast, low-cost models to high-volume tasks like categorization and reserve
              vision or tool-calling models for receipts and ledger Q&amp;A.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3 pt-1">
            {initialData.tasks.map((task) => {
              const currentRoute = taskRoutes[task.id] || {
                providerId: providers[0]?.id || "",
                model: "",
              };
              const selectedProv = providersById[currentRoute.providerId] || providers[0];
              const availableModels = selectedProv?.models || [];
              const selectedModel = availableModels.find((m) => m.id === currentRoute.model);
              const tier = computeCostTier(selectedModel);
              const diag = taskDiagnostics[task.id];

              return (
                <div
                  key={task.id}
                  data-testid={`task-row-${task.id}`}
                  className="p-3.5 rounded-xl border border-border/70 bg-background/60 space-y-2.5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-semibold text-foreground">{task.label}</h4>
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold ${tier.className}`}
                        >
                          {tier.label}
                        </Badge>
                        {selectedModel?.capabilities.vision && (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Vision
                          </Badge>
                        )}
                        {selectedModel?.capabilities.tools && (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Tools
                          </Badge>
                        )}
                        {selectedModel?.capabilities.embeddings && (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Embeddings
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{task.description}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full lg:w-auto lg:min-w-[380px] shrink-0">
                      <Select
                        value={currentRoute.providerId}
                        onValueChange={(val) => {
                          if (val) handleSelectTaskProvider(task.id, val);
                        }}
                      >
                        <SelectTrigger
                          aria-label={`Provider for ${task.label}`}
                          className="w-full bg-background border-border text-xs max-lg:min-h-[44px]"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {providers.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.displayName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select
                        value={currentRoute.model}
                        onValueChange={(val) => {
                          if (val) {
                            setTaskRoutes((prev) => ({
                              ...prev,
                              [task.id]: { ...currentRoute, model: val },
                            }));
                          }
                        }}
                      >
                        <SelectTrigger
                          aria-label={`Model for ${task.label}`}
                          className="w-full bg-background border-border text-xs max-lg:min-h-[44px]"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {availableModels.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {diag?.message && (
                    <div
                      role="alert"
                      className={`flex items-start gap-2 rounded-lg p-2.5 text-xs ${
                        diag.blocking
                          ? "bg-rose-500/10 border border-rose-500/30 text-rose-500"
                          : "bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <span>{diag.message}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* 4. Ordered Fallback Chain */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Layers size={16} className="text-primary shrink-0" />
              <CardTitle className="text-base font-semibold">
                Resilience &amp; Ordered Fallback Chain
              </CardTitle>
            </div>
            <CardDescription>
              If a task&apos;s primary provider times out, hits a rate limit, or trips the circuit
              breaker (3 consecutive failures), FinSpace automatically tries the next enabled
              compatible provider below before falling back to deterministic SQL/rules.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-2 pt-1">
            {fallbackOrder.map((pid, idx) => {
              const prov = providersById[pid];
              if (!prov) return null;
              const active = Boolean(enabledMap[pid]);
              return (
                <div
                  key={pid}
                  data-testid={`fallback-item-${pid}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-border/70 bg-background/60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-muted text-xs font-semibold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground truncate">
                          {prov.displayName}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            active
                              ? "border-emerald-500/30 text-emerald-500 text-[10px]"
                              : "border-border text-muted-foreground text-[10px]"
                          }
                        >
                          {active ? "Enabled" : "Skipped (Disabled)"}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={idx === 0}
                      onClick={() => handleMoveFallback(idx, -1)}
                      aria-label={`Move ${prov.displayName} up in fallback order`}
                      className="h-8 w-8 p-0 max-lg:min-h-[44px] max-lg:min-w-[44px] cursor-pointer"
                    >
                      <ArrowUp size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={idx === fallbackOrder.length - 1}
                      onClick={() => handleMoveFallback(idx, 1)}
                      aria-label={`Move ${prov.displayName} down in fallback order`}
                      className="h-8 w-8 p-0 max-lg:min-h-[44px] max-lg:min-w-[44px] cursor-pointer"
                    >
                      <ArrowDown size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
            <p className="text-xs text-muted-foreground">
              Deterministic non-AI fallback is always last in the chain so the app stays usable
              offline.
            </p>
            <Button
              type="button"
              onClick={handleSaveAllSettings}
              disabled={isSavingGlobal || hasBlockingRouteError}
              className="max-lg:min-h-[44px] cursor-pointer shrink-0"
            >
              {isSavingGlobal ? (
                <>
                  <Loader2 size={14} className="animate-spin mr-1.5" />
                  Saving AI Settings...
                </>
              ) : (
                "Save AI Routing & Controls"
              )}
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* RIGHT STICKY RAIL: PRIVACY CONTROLS + BUDGET CAP + 30D TELEMETRY */}
      <div className="space-y-6 xl:sticky xl:top-6 min-w-0">
        {/* Privacy & Data Boundaries */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Shield size={16} className="text-primary shrink-0" />
              <CardTitle className="text-base font-semibold">AI Privacy Safeguards</CardTitle>
            </div>
            <CardDescription>
              Control what financial context may leave your server when hosted AI models are used.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3.5 pt-1">
            {initialData.privacyModeActive && (
              <div className="p-3 rounded-xl border border-primary/30 bg-primary/10 text-xs space-y-1">
                <p className="font-semibold text-primary">Privacy Mode is currently Active</p>
                <p className="text-muted-foreground leading-relaxed">
                  Hosted cloud AI calls and receipt image uploads are paused unless allowed below or
                  routed to an on-device model.{" "}
                  <Link href="/settings/privacy-security" className="text-primary hover:underline">
                    Manage Privacy Mode →
                  </Link>
                </p>
              </div>
            )}

            {/* Redact PII */}
            <div className="flex items-start justify-between gap-3 py-2 border-b border-border/60">
              <div className="space-y-0.5 min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-foreground">
                  Redact Sensitive Fields Before Sending
                </h4>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Strips card PANs, bank account numbers, phone/wallet IDs, and emails before
                  prompts leave the server.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={redactPii}
                aria-label="Toggle redact sensitive fields"
                onClick={() => setRedactPii(!redactPii)}
                className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 mt-0.5 ${
                  redactPii ? "bg-primary" : "bg-muted border border-border"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    redactPii ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Local Models Only */}
            <div className="flex items-start justify-between gap-3 py-2 border-b border-border/60">
              <div className="space-y-0.5 min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-foreground">Local Models Only</h4>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Restrict AI strictly to on-device Ollama / LM Studio endpoints so zero financial
                  data touches external clouds.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={localOnly}
                aria-label="Toggle local models only"
                onClick={() => setLocalOnly(!localOnly)}
                className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 mt-0.5 ${
                  localOnly ? "bg-primary" : "bg-muted border border-border"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    localOnly ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Allow Redacted in Privacy Mode */}
            <div className="flex items-start justify-between gap-3 py-2 border-b border-border/60">
              <div className="space-y-0.5 min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-foreground">
                  Allow Redacted Text AI in Privacy Mode
                </h4>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Permit PII-redacted text prompts while Privacy Mode (Shift+P) is on. Raw receipt
                  images stay blocked on cloud providers.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={allowRedactedInPrivacyMode}
                aria-label="Toggle allow redacted AI in privacy mode"
                onClick={() => setAllowRedactedInPrivacyMode(!allowRedactedInPrivacyMode)}
                className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 mt-0.5 ${
                  allowRedactedInPrivacyMode ? "bg-primary" : "bg-muted border border-border"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    allowRedactedInPrivacyMode ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Redacted Debug Telemetry */}
            <div className="flex items-start justify-between gap-3 py-1">
              <div className="space-y-0.5 min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-foreground">
                  Server Latency &amp; Token Diagnostics
                </h4>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Emit structured metadata-only logs (provider, latency, token counts — never raw
                  prompts or keys).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={debugRedactedLogs}
                aria-label="Toggle server AI diagnostic logs"
                onClick={() => setDebugRedactedLogs(!debugRedactedLogs)}
                className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 mt-0.5 ${
                  debugRedactedLogs ? "bg-primary" : "bg-muted border border-border"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    debugRedactedLogs ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Monthly Budget Cap & 30-Day Usage Summary */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-primary shrink-0" />
              <CardTitle className="text-base font-semibold">
                Usage &amp; Monthly Budget Cap
              </CardTitle>
            </div>
            <CardDescription>
              Last {initialData.usage.windowDays} days of AI calls, token volume, and estimated API
              cost.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-1">
            {/* Monthly USD Cap */}
            <div className="space-y-1.5">
              <label
                htmlFor="monthly-ai-budget"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1"
              >
                <DollarSign size={12} />
                <span>Monthly Cloud AI Cap (USD, Optional)</span>
              </label>
              <Input
                id="monthly-ai-budget"
                type="number"
                min="0"
                step="0.5"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="No limit (e.g. 5.00)"
                className="bg-background border-border text-xs h-9 max-lg:min-h-[44px]"
              />
              {parsedBudgetNum !== null && parsedBudgetNum > 0 && (
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">This month:</span>
                    <span className="font-mono font-semibold text-foreground">
                      {formatUsd(monthSpend)} / {formatUsd(parsedBudgetNum)} ({budgetRatio}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        budgetRatio >= 100
                          ? "bg-rose-500"
                          : budgetRatio >= 80
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${budgetRatio}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* KPI Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  30d Calls
                </p>
                <p
                  data-testid="usage-total-calls"
                  className="text-sm font-semibold font-mono text-foreground mt-0.5"
                >
                  {initialData.usage.totalCalls}
                </p>
              </div>
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  30d Tokens
                </p>
                <p
                  data-testid="usage-total-tokens"
                  className="text-sm font-semibold font-mono text-foreground mt-0.5"
                >
                  {formatCompactTokens(initialData.usage.totalTokens)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl border border-border/70 bg-background/60">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Est. Cost
                </p>
                <p
                  data-testid="usage-total-cost"
                  className="text-sm font-semibold font-mono text-foreground mt-0.5"
                >
                  {formatUsd(initialData.usage.totalEstimatedCostUsd)}
                </p>
              </div>
            </div>

            {/* Breakdown by Provider */}
            {initialData.usage.byProvider.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  By Provider
                </h4>
                <div className="space-y-1.5">
                  {initialData.usage.byProvider.map((row) => (
                    <div
                      key={row.providerId}
                      className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-background/60 border border-border/50"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-foreground">
                          {providersById[row.providerId]?.displayName || row.providerId}
                        </span>
                        <span className="text-muted-foreground ml-1.5 text-[11px]">
                          {row.calls} calls · {Math.round(row.avgLatencyMs)}ms
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-foreground shrink-0">
                        {formatUsd(row.estimatedCostUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-2 text-center border border-dashed border-border rounded-xl">
                No AI usage recorded in the last 30 days yet.
              </p>
            )}

            {/* Breakdown by Task */}
            {initialData.usage.byTask.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  By Feature Task
                </h4>
                <div className="space-y-1.5">
                  {initialData.usage.byTask.map((row) => {
                    const taskLabel =
                      initialData.tasks.find((t) => t.id === row.task)?.label || row.task;
                    return (
                      <div
                        key={row.task}
                        className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-background/60 border border-border/50"
                      >
                        <span className="text-foreground truncate pr-2">{taskLabel}</span>
                        <span className="font-mono text-muted-foreground shrink-0">
                          {row.calls} · {formatUsd(row.estimatedCostUsd)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-3">
            <Button
              type="button"
              size="sm"
              onClick={handleSaveAllSettings}
              disabled={isSavingGlobal || hasBlockingRouteError}
              className="w-full max-lg:min-h-[44px] cursor-pointer"
            >
              {isSavingGlobal ? "Saving..." : "Save Privacy & Budget Controls"}
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Per-Provider Step-by-Step Setup & System Installation Modal */}
      <Dialog
        open={Boolean(activeGuide)}
        onOpenChange={(open) => {
          if (!open) setHelpProviderId(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto p-6 sm:p-7">
          {activeGuide && (
            <>
              <DialogHeader className="space-y-2 text-left border-b border-border/60 pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-primary">
                  <HelpCircle size={14} />
                  <span>Provider Setup Guide</span>
                  <span className="text-muted-foreground/60">•</span>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {activeGuide.keyFormatHint}
                  </Badge>
                </div>
                <DialogTitle className="text-lg sm:text-xl font-semibold text-foreground">
                  {activeGuide.title}
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {activeGuide.subtitle}
                </DialogDescription>

                {activeGuide.links.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {activeGuide.links.map((lnk) => (
                      <a
                        key={lnk.url}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-primary/25 bg-primary/5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                      >
                        <span>{lnk.label}</span>
                        <ExternalLink size={12} />
                      </a>
                    ))}
                  </div>
                )}
              </DialogHeader>

              <div className="mt-4 space-y-3.5">
                {activeGuide.steps.map((step, idx) => (
                  <div
                    key={step.title}
                    className="flex gap-3.5 items-start rounded-xl p-3.5 bg-muted/30 border border-border/60"
                  >
                    <div className="shrink-0 size-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-mono text-xs font-semibold">
                      {idx + 1}
                    </div>
                    <div className="space-y-2 flex-1 min-w-0">
                      <h4 className="text-sm font-semibold text-foreground">{step.title}</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {step.detail}
                      </p>
                      {step.commands && step.commands.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {step.commands.map((cmd) => (
                            <div
                              key={cmd}
                              className="flex items-center justify-between gap-2 rounded-lg bg-background border border-border/80 px-3 py-2 font-mono text-xs text-foreground"
                            >
                              <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
                                <Terminal size={12} className="text-primary shrink-0" />
                                <code className="whitespace-nowrap">{cmd}</code>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyCommand(cmd)}
                                aria-label={`Copy command: ${cmd}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                              >
                                {copiedCmd === cmd ? (
                                  <>
                                    <Check size={12} className="text-emerald-500" />
                                    <span className="text-emerald-500">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {activeGuide.tips.length > 0 && (
                  <div className="rounded-xl p-3.5 bg-primary/5 border border-primary/20 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-primary">
                      <Lightbulb size={14} />
                      <span>Good to Know</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-muted-foreground leading-relaxed">
                      {activeGuide.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-border/60 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setHelpProviderId(null)}
                  className="cursor-pointer"
                >
                  Done
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
