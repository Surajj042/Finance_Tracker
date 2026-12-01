import { beforeEach, describe, expect, it } from "vitest";
import {
  extractProfileUiPrefs,
  extractProfileUserPreferences,
  mergeClientUiPrefsCookie,
} from "./profile-preferences";
import { DEFAULT_CURRENCY, formatMoney, getCurrencySymbol } from "./currency";
import type { Profile } from "@/types/finance";

describe("profile currency defaults & preference syncing", () => {
  beforeEach(() => {
    document.cookie = "finspace_ui_prefs=; Max-Age=0; path=/";
  });

  it("defaults core currency helpers to NPR when currency is omitted", () => {
    expect(DEFAULT_CURRENCY).toBe("NPR");
    expect(getCurrencySymbol()).toBe("Rs.");
    expect(formatMoney(50000)).toBe("Rs. 500.00");
  });

  it("extracts currency and formatting preferences from DB Profile with NPR fallback", () => {
    const profile: Profile = {
      id: "u1",
      email: "a@b.com",
      currency: "npr",
      themePreference: "dark",
      preferences: {
        numberFormatting: "indian",
        decimalPrecision: "2",
        navPlacement: "top",
        budgetCycle: { cycleStartDay: 15, shiftWeekendToFriday: true },
      },
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    };

    expect(extractProfileUiPrefs(profile)).toMatchObject({
      currency: "NPR",
      numberFormatting: "indian",
      decimalPrecision: "2",
      nav: "top",
      budgetCycle: { cycleStartDay: 15, shiftWeekendToFriday: true },
    });

    expect(extractProfileUserPreferences(profile)).toMatchObject({
      currency: "NPR",
      numberFormatting: "indian",
      decimalPrecision: "2",
    });

    expect(extractProfileUiPrefs({ ...profile, currency: "" }).currency).toBe("NPR");
  });

  it("mergeClientUiPrefsCookie preserves existing currency when updating unrelated keys", () => {
    mergeClientUiPrefsCookie({ currency: "NPR", numberFormatting: "indian" });
    mergeClientUiPrefsCookie({ nav: "top" });
    mergeClientUiPrefsCookie({ privacy: { privacyMask: true } });

    const match = document.cookie.match(/(?:^|; )finspace_ui_prefs=([^;]*)/);
    expect(match).not.toBeNull();
    const parsed = JSON.parse(decodeURIComponent(match![1]));
    expect(parsed.currency).toBe("NPR");
    expect(parsed.numberFormatting).toBe("indian");
    expect(parsed.nav).toBe("top");
    expect(parsed.privacy).toEqual({ privacyMask: true });
  });
});
