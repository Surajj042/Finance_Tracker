"use client";

import React, { useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { Money } from "@/components/ui/money";
import { usePrivacy } from "@/hooks/use-privacy";
import { cn } from "cn";

interface HoldingItem {
  symbol: string;
  companyName: string;
  sector: string;
  currentValue: number; // in Rupees
}

interface PortfolioDonutChartsProps {
  holdings: HoldingItem[];
}

const COLORS = [
  "#5B8CFF", // Blue
  "#10B981", // Emerald
  "#8B5CF6", // Purple
  "#F59E0B", // Amber
  "#EC4899", // Rose
  "#06B6D4", // Cyan
  "#F97316", // Orange
  "#6366F1", // Indigo
];

export function PortfolioDonutCharts({ holdings }: PortfolioDonutChartsProps) {
  const [view, setView] = useState<"sector" | "stock">("sector");
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();

  const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);

  if (holdings.length === 0 || totalValue === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl">
        <p className="text-xs text-muted-foreground font-light">
          No active stock holdings in this portfolio yet.
        </p>
      </div>
    );
  }

  // Aggregate by sector
  const sectorDataMap = new Map<string, number>();
  for (const h of holdings) {
    const sec = h.sector || "Other";
    sectorDataMap.set(sec, (sectorDataMap.get(sec) || 0) + h.currentValue);
  }

  const sectorData = Array.from(sectorDataMap.entries()).map(([name, value]) => ({
    name,
    value,
    percentage: Number(((value / totalValue) * 100).toFixed(1)),
  })).sort((a, b) => b.value - a.value);

  // Aggregate by stock
  const stockData = holdings.map((h) => ({
    name: h.symbol,
    value: h.currentValue,
    percentage: Number(((h.currentValue / totalValue) * 100).toFixed(1)),
  })).sort((a, b) => b.value - a.value);

  const activeData = view === "sector" ? sectorData : stockData;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setView("sector")}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              view === "sector" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            By Sector
          </button>
          <button
            type="button"
            onClick={() => setView("stock")}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              view === "stock" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            By Stock
          </button>
        </div>
        <span className="text-[11px] text-muted-foreground font-numbers">
          Total: <Money major={totalValue} currency="NPR" numberFormatting="indian" />
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
        {/* Donut Chart */}
        <div className={cn("h-56 w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={activeData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={80}
                paddingAngle={3}
              >
                {activeData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              {!isPrivacyMode && (
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="p-2.5 bg-card/95 border border-border shadow-lg rounded-xl text-xs space-y-1">
                        <p className="font-semibold text-foreground">{item.name}</p>
                        <p className="font-numbers text-primary font-medium">
                          Rs. {item.value.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-numbers">
                          {item.percentage}% of portfolio
                        </p>
                      </div>
                    );
                  }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Legend List */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {activeData.map((item, index) => (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span 
                  className="w-2.5 h-2.5 rounded-full shrink-0" 
                  style={{ backgroundColor: COLORS[index % COLORS.length] }} 
                />
                <span className="text-foreground truncate max-w-[140px] font-medium" title={item.name}>
                  {item.name}
                </span>
              </div>
              <div className="text-right shrink-0 font-numbers">
                <span className="font-medium text-foreground">{item.percentage}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

