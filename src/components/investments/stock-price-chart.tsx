"use client";

import React, { useState } from "react";
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, 
  Tooltip, BarChart, Bar 
} from "recharts";
import { OHLCVData } from "@/types/nepse";
import { usePrivacy } from "@/hooks/use-privacy";
import { cn } from "cn";

interface StockPriceChartProps {
  data: OHLCVData[];
  symbol: string;
  onTimeframeChange?: (timeframe: string) => void;
  activeTimeframe?: string;
}

const TIMEFRAMES = ["1D", "1W", "1M", "3M", "6M", "1Y", "5Y", "ALL"];

export function StockPriceChart({ 
  data, 
  symbol, 
  onTimeframeChange, 
  activeTimeframe = "1M" 
}: StockPriceChartProps) {
  const [chartType, setChartType] = useState<"area" | "line">("area");
  const [selectedTf, setSelectedTf] = useState(activeTimeframe);
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();

  const handleTfClick = (tf: string) => {
    setSelectedTf(tf);
    onTimeframeChange?.(tf);
  };

  const isNetPositive = data.length >= 2 
    ? (data[data.length - 1].close >= data[0].open) 
    : true;

  const strokeColor = isNetPositive ? "#10b981" : "#ef4444";
  const gradientId = `stockGradient-${symbol}`;

  // Find min and max for clean YAxis domain
  const prices = data.map(d => d.close);
  const minPrice = Math.floor(Math.min(...prices) * 0.98);
  const maxPrice = Math.ceil(Math.max(...prices) * 1.02);

  return (
    <div className="space-y-4">
      {/* Controls Bar: Timeframe pills + Chart type switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => handleTfClick(tf)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                selectedTf === tf
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setChartType("area")}
            className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              chartType === "area" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Area
          </button>
          <button
            type="button"
            onClick={() => setChartType("line")}
            className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              chartType === "line" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Line
          </button>
        </div>
      </div>

      {/* Main Price Area Chart */}
      <div className={cn("h-72 w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.25} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <XAxis 
              dataKey="time" 
              stroke="#888888" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false}
              minTickGap={25}
            />
            <YAxis 
              domain={[minPrice, maxPrice]} 
              stroke="#888888" 
              fontSize={10} 
              tickLine={false} 
              axisLine={false}
              width={isPrivacyMode ? 8 : undefined}
              tick={isPrivacyMode ? false : undefined}
              tickFormatter={(val) => isPrivacyMode ? "" : `Rs.${val}`}
              orientation="right"
            />
            {!isPrivacyMode && (
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as OHLCVData;
                  return (
                    <div className="p-3 bg-card/95 border border-border shadow-xl rounded-xl text-xs space-y-1.5">
                      <p className="font-semibold text-foreground">{d.time}</p>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-numbers">
                        <span className="text-muted-foreground">Close:</span>
                        <span className="font-semibold text-foreground">Rs. {d.close.toFixed(2)}</span>
                        <span className="text-muted-foreground">Open:</span>
                        <span>Rs. {d.open.toFixed(2)}</span>
                        <span className="text-muted-foreground">High:</span>
                        <span className="text-emerald-500">Rs. {d.high.toFixed(2)}</span>
                        <span className="text-muted-foreground">Low:</span>
                        <span className="text-rose-500">Rs. {d.low.toFixed(2)}</span>
                        <span className="text-muted-foreground">Volume:</span>
                        <span>{d.volume.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                }}
              />
            )}
            <Area
              type="monotone"
              dataKey="close"
              stroke={strokeColor}
              strokeWidth={2}
              fillOpacity={1}
              fill={chartType === "area" ? `url(#${gradientId})` : "transparent"}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Volume Sub-Chart */}
      <div className={cn("h-16 w-full pt-1 transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 0, right: 10, left: -15, bottom: 0 }}>
            <XAxis dataKey="time" hide />
            <YAxis hide />
            <Bar 
              dataKey="volume" 
              fill={strokeColor} 
              opacity={0.35} 
              radius={[2, 2, 0, 0]} 
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

