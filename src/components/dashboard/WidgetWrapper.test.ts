import { describe, expect, it } from "vitest";
import { getPromotedFullIds } from "./WidgetWrapper";
import { DEFAULT_LAYOUT, DEFAULT_LAYOUT_MOBILE, type WidgetConfig } from "./types";

describe("getPromotedFullIds", () => {
  it("promotes the leading KPI card for DEFAULT_LAYOUT on phone & tablet, and recent-transactions on tablet", () => {
    const { promotePhone, promoteTablet } = getPromotedFullIds(DEFAULT_LAYOUT.widgets);

    expect(Array.from(promotePhone)).toEqual(["kpi-balance-1"]);
    expect(Array.from(promoteTablet)).toEqual(["kpi-balance-1", "recent-transactions-1"]);
  });

  it("does not promote any widget in DEFAULT_LAYOUT_MOBILE (balance is already full, spending+income are paired)", () => {
    const { promotePhone, promoteTablet } = getPromotedFullIds(DEFAULT_LAYOUT_MOBILE.widgets);

    expect(promotePhone.size).toBe(0);
    expect(promoteTablet.size).toBe(0);
  });

  it("only promotes leading widgets for odd runs of length >= 3", () => {
    const makeSmallKpi = (id: string): WidgetConfig => ({
      id,
      type: "kpi-balance",
      size: "small",
      title: id,
    });

    // 1 widget -> not promoted
    expect(getPromotedFullIds([makeSmallKpi("a")]).promotePhone.size).toBe(0);
    // 2 widgets -> paired, not promoted
    expect(getPromotedFullIds([makeSmallKpi("a"), makeSmallKpi("b")]).promotePhone.size).toBe(0);
    // 4 widgets -> two pairs, not promoted
    expect(
      getPromotedFullIds([makeSmallKpi("a"), makeSmallKpi("b"), makeSmallKpi("c"), makeSmallKpi("d")]).promotePhone.size
    ).toBe(0);
    // 5 widgets -> lead promoted, leaving 4 paired
    expect(
      Array.from(
        getPromotedFullIds([
          makeSmallKpi("a"),
          makeSmallKpi("b"),
          makeSmallKpi("c"),
          makeSmallKpi("d"),
          makeSmallKpi("e"),
        ]).promotePhone
      )
    ).toEqual(["a"]);
  });
});
