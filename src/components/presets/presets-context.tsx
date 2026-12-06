"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  PRESET_COOLDOWN_MS,
  isPresetInCooldown,
  type PresetItem,
} from "@/lib/presets";
import { formatMoney } from "@/lib/currency";
import { usePrivacy } from "@/hooks/use-privacy";
import { logPresetAction, undoPresetLogAction } from "@/app/(workspace)/dashboard/actions";

interface PresetsNavContextValue {
  presets: PresetItem[];
  setPresets: React.Dispatch<React.SetStateAction<PresetItem[]>>;
  cooldownUntilMap: Record<string, number>;
  triggerLogPreset: (
    preset: PresetItem,
    override?: { amountMinor?: number; notes?: string }
  ) => Promise<void>;
}

const NOOP_ASYNC = async () => {};

const PresetsNavContext = createContext<PresetsNavContextValue>({
  presets: [],
  setPresets: () => {},
  cooldownUntilMap: {},
  triggerLogPreset: NOOP_ASYNC,
});

export const useNavPresets = () => useContext(PresetsNavContext);

interface PresetsProviderProps {
  initialPresets?: PresetItem[];
  children: React.ReactNode;
}

export function PresetsProvider({
  initialPresets = [],
  children,
}: PresetsProviderProps) {
  const router = useRouter();
  const { isPrivacyMode } = usePrivacy();
  const [presets, setPresets] = useState<PresetItem[]>(initialPresets);
  const [cooldownUntilMap, setCooldownUntilMap] = useState<Record<string, number>>({});
  const lastLoggedAtRef = useRef<Record<string, number>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Sync SSR prop refreshes cleanly without overwriting optimistic updates unnecessarily
  const [prevPropPresets, setPrevPropPresets] = useState(initialPresets);
  if (initialPresets !== prevPropPresets) {
    setPrevPropPresets(initialPresets);
    setPresets(initialPresets);
  }

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  const triggerLogPreset = useCallback(
    async (preset: PresetItem, override?: { amountMinor?: number; notes?: string }) => {
      const now = Date.now();
      if (!override && isPresetInCooldown(lastLoggedAtRef.current[preset.id], now)) {
        return;
      }

      lastLoggedAtRef.current[preset.id] = now;
      const until = now + PRESET_COOLDOWN_MS;
      setCooldownUntilMap((prev) => ({ ...prev, [preset.id]: until }));

      if (timersRef.current[preset.id]) {
        clearTimeout(timersRef.current[preset.id]);
      }
      timersRef.current[preset.id] = setTimeout(() => {
        setCooldownUntilMap((prev) => {
          const next = { ...prev };
          delete next[preset.id];
          return next;
        });
      }, PRESET_COOLDOWN_MS + 30);

      try {
        const res = await logPresetAction(preset.id, override);
        setPresets((prev) =>
          prev.map((item) => (item.id === preset.id ? res.preset : item))
        );

        const usedMinor = override?.amountMinor ?? preset.amountMinor;
        const formatted = isPrivacyMode
          ? "Amount hidden"
          : formatMoney(usedMinor, { currency: preset.currency });
        const accLabel = preset.account?.name ? ` • ${preset.account.name}` : "";

        toast.success(`Logged ${preset.label}`, {
          description: `${formatted}${accLabel}`,
          duration: 6000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                const restored = await undoPresetLogAction(
                  preset.id,
                  res.transaction.id,
                  res.previousUseCount,
                  res.previousLastUsedAt
                );
                setPresets((prev) =>
                  prev.map((item) => (item.id === preset.id ? restored : item))
                );
                router.refresh();
                toast.success(`Undid ${preset.label}`);
              } catch {
                toast.error("Could not undo preset log");
              }
            },
          },
        });

        router.refresh();
      } catch (err: unknown) {
        delete lastLoggedAtRef.current[preset.id];
        setCooldownUntilMap((prev) => {
          const next = { ...prev };
          delete next[preset.id];
          return next;
        });
        toast.error(err instanceof Error ? err.message : "Could not log preset");
      }
    },
    [isPrivacyMode, router]
  );

  const value = useMemo(
    () => ({
      presets,
      setPresets,
      cooldownUntilMap,
      triggerLogPreset,
    }),
    [presets, cooldownUntilMap, triggerLogPreset]
  );

  return (
    <PresetsNavContext.Provider value={value}>
      {children}
    </PresetsNavContext.Provider>
  );
}
