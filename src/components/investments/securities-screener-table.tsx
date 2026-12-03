"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { 
  ArrowUp, 
  ArrowDown, 
  ArrowUpDown, 
  ArrowUpRight, 
  ArrowRight, 
  ChevronDown, 
  ChevronUp, 
  Search, 
  X, 
  RotateCcw,
  TrendingUp,
  TrendingDown,
  Layers
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompanyLogo } from "@/components/investments/company-logo";
import { StockPrice } from "@/types/nepse";
import { Money } from "@/components/ui/money";

type SortField = "symbol" | "sector" | "ltp" | "pointChange" | "percentageChange" | "volume" | null;
type SortDirection = "asc" | "desc";

interface SecuritiesScreenerTableProps {
  stocks: StockPrice[];
}

const INITIAL_LIMIT = 20;

export function SecuritiesScreenerTable({ stocks = [] }: SecuritiesScreenerTableProps) {
  const [showAll, setShowAll] = useState(false);
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSector, setSelectedSector] = useState<string>("all");
  const [gainFilter, setGainFilter] = useState<"all" | "gainers" | "losers">("all");
  const cardTopRef = useRef<HTMLDivElement>(null);

  // Extract unique sectors
  const sectors = useMemo(() => {
    const set = new Set<string>();
    stocks.forEach((s) => {
      if (s.sector) set.add(s.sector);
    });
    return Array.from(set).sort();
  }, [stocks]);

  // Handle column header clicks to toggle sort/filter
  const handleSort = (field: NonNullable<SortField>) => {
    if (sortField !== field) {
      setSortField(field);
      // For string columns, default to asc; for numbers, default to desc
      if (field === "symbol" || field === "sector") {
        setSortDirection("asc");
      } else {
        setSortDirection("desc");
      }
    } else {
      // Toggle
      if (field === "symbol" || field === "sector") {
        if (sortDirection === "asc") {
          setSortDirection("desc");
        } else {
          setSortField(null);
          setSortDirection("asc");
        }
      } else {
        if (sortDirection === "desc") {
          setSortDirection("asc");
        } else {
          setSortField(null);
          setSortDirection("desc");
        }
      }
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedSector("all");
    setGainFilter("all");
    setSortField(null);
    setSortDirection("desc");
    setShowAll(false);
  };

  const isFiltered =
    searchQuery !== "" ||
    selectedSector !== "all" ||
    gainFilter !== "all" ||
    sortField !== null;

  // Filter and sort stocks
  const processedStocks = useMemo(() => {
    let result = [...stocks];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.companyName.toLowerCase().includes(q)
      );
    }

    // Sector filter
    if (selectedSector !== "all") {
      result = result.filter((s) => s.sector === selectedSector);
    }

    // Gain/Loss filter
    if (gainFilter === "gainers") {
      result = result.filter((s) => s.percentageChange > 0);
    } else if (gainFilter === "losers") {
      result = result.filter((s) => s.percentageChange < 0);
    }

    // Sorting
    if (sortField) {
      result.sort((a, b) => {
        let valA: any;
        let valB: any;

        switch (sortField) {
          case "symbol":
            valA = a.symbol;
            valB = b.symbol;
            return sortDirection === "asc"
              ? valA.localeCompare(valB)
              : valB.localeCompare(valA);
          case "sector":
            valA = a.sector || "";
            valB = b.sector || "";
            return sortDirection === "asc"
              ? valA.localeCompare(valB)
              : valB.localeCompare(valA);
          case "ltp":
            valA = a.ltp;
            valB = b.ltp;
            break;
          case "pointChange":
            valA = a.pointChange;
            valB = b.pointChange;
            break;
          case "percentageChange":
            valA = a.percentageChange;
            valB = b.percentageChange;
            break;
          case "volume":
            valA = a.volume;
            valB = b.volume;
            break;
          default:
            return 0;
        }

        return sortDirection === "asc" ? valA - valB : valB - valA;
      });
    }

    return result;
  }, [stocks, searchQuery, selectedSector, gainFilter, sortField, sortDirection]);

  // Sliced items for view
  const visibleStocks = showAll
    ? processedStocks
    : processedStocks.slice(0, INITIAL_LIMIT);

  const getSortName = (field: SortField) => {
    switch (field) {
      case "symbol":
        return "Symbol";
      case "sector":
        return "Sector";
      case "ltp":
        return "LTP";
      case "pointChange":
        return "Point Change";
      case "percentageChange":
        return "% Change";
      case "volume":
        return "Volume";
      default:
        return "";
    }
  };

  const renderSortIndicator = (field: NonNullable<SortField>) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown
          size={12}
          className="opacity-25 group-hover/th:opacity-80 transition-opacity text-muted-foreground shrink-0"
        />
      );
    }
    return sortDirection === "asc" ? (
      <ArrowUp size={12} className="text-primary font-bold animate-in fade-in shrink-0" />
    ) : (
      <ArrowDown size={12} className="text-primary font-bold animate-in fade-in shrink-0" />
    );
  };

  return (
    <Card ref={cardTopRef} className="scroll-mt-6">
      <CardHeader className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-medium">NEPSE Listed Securities Screener</CardTitle>
              <Badge variant="outline" className="text-[10px] font-normal border-border/70 text-muted-foreground">
                {stocks.length} Total
              </Badge>
            </div>
            <CardDescription className="text-xs mt-0.5">
              Live traded instruments on the exchange with interactive column sorting and filtering
            </CardDescription>
          </div>
          <Link
            href="/dashboard/investments/portfolios"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
          >
            Manage Portfolios <ArrowRight size={14} />
          </Link>
        </div>

        {/* Filters and search row */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search symbol or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-8 h-8 text-base lg:text-xs bg-background/50 border-border"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Sector select */}
            <select
              aria-label="Filter by sector"
              value={selectedSector}
              onChange={(e) => setSelectedSector(e.target.value)}
              className="h-8 px-2.5 text-base lg:text-xs rounded-lg border border-border bg-background/50 text-foreground cursor-pointer outline-none focus:border-ring transition-colors"
            >
              <option value="all">All Sectors ({stocks.length})</option>
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            {/* Quick Gainers/Losers filter */}
            <div className="inline-flex rounded-lg border border-border/70 bg-accent/20 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGainFilter("all")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  gainFilter === "all" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setGainFilter("gainers")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  gainFilter === "gainers" ? "bg-background text-emerald-500 shadow-xs" : "text-muted-foreground hover:text-emerald-500"
                }`}
              >
                <TrendingUp size={11} /> Gainers
              </button>
              <button
                type="button"
                onClick={() => setGainFilter("losers")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  gainFilter === "losers" ? "bg-background text-rose-500 shadow-xs" : "text-muted-foreground hover:text-rose-500"
                }`}
              >
                <TrendingDown size={11} /> Losers
              </button>
            </div>

            {/* Reset button */}
            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2 cursor-pointer"
              >
                <RotateCcw size={12} /> Reset
              </Button>
            )}
          </div>

          <div className="text-xs text-muted-foreground shrink-0 self-center">
            Found <span className="font-semibold text-foreground font-numbers">{processedStocks.length}</span> results
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-accent/40 text-muted-foreground font-medium text-[11px] uppercase tracking-wider border-b border-border">
              <tr>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort("symbol")}
                    title={`Click to sort by Symbol (${sortField === "symbol" ? (sortDirection === "asc" ? "Z to A next" : "reset next") : "A to Z"})`}
                    className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                      sortField === "symbol" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>Symbol / Company</span>
                    {renderSortIndicator("symbol")}
                  </button>
                </th>

                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort("sector")}
                    title={`Click to sort by Sector (${sortField === "sector" ? (sortDirection === "asc" ? "Z to A next" : "reset next") : "A to Z"})`}
                    className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                      sortField === "sector" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>Sector</span>
                    {renderSortIndicator("sector")}
                  </button>
                </th>

                <th className="py-3 px-4 text-right">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("ltp")}
                      title={`Click to sort by LTP (${sortField === "ltp" ? (sortDirection === "desc" ? "Lowest first next" : "reset next") : "Highest first"})`}
                      className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                        sortField === "ltp" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>LTP (NPR)</span>
                      {renderSortIndicator("ltp")}
                    </button>
                  </div>
                </th>

                <th className="py-3 px-4 text-right">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("pointChange")}
                      title={`Click to sort by Point Change (${sortField === "pointChange" ? (sortDirection === "desc" ? "Lowest first next" : "reset next") : "Highest gain first"})`}
                      className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                        sortField === "pointChange" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>Point Change</span>
                      {renderSortIndicator("pointChange")}
                    </button>
                  </div>
                </th>

                <th className="py-3 px-4 text-right">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("percentageChange")}
                      title={`Click to sort by % Change (${sortField === "percentageChange" ? (sortDirection === "desc" ? "Lowest first next" : "reset next") : "Highest % first"})`}
                      className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                        sortField === "percentageChange" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>% Change</span>
                      {renderSortIndicator("percentageChange")}
                    </button>
                  </div>
                </th>

                <th className="py-3 px-4 text-right">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("volume")}
                      title={`Click to sort by Volume (${sortField === "volume" ? (sortDirection === "desc" ? "Lowest volume next" : "reset next") : "Highest volume first"})`}
                      className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-wider text-[11px] group/th cursor-pointer select-none transition-colors ${
                        sortField === "volume" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>Volume</span>
                      {renderSortIndicator("volume")}
                    </button>
                  </div>
                </th>

                <th className="py-3 px-4 text-right font-medium uppercase tracking-wider text-[11px]">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-numbers">
              {visibleStocks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground font-sans">
                    <p className="font-medium text-sm text-foreground">No securities match your filter</p>
                    <p className="text-xs mt-1">Try resetting search, sector, or gain/loss filters</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={resetFilters}
                      className="mt-3 cursor-pointer text-xs"
                    >
                      <RotateCcw size={12} className="mr-1.5" /> Reset Filters
                    </Button>
                  </td>
                </tr>
              ) : (
                visibleStocks.map((stock) => {
                  const isPositive = stock.percentageChange >= 0;
                  const isSectorSelected = selectedSector === stock.sector;

                  return (
                    <tr key={stock.symbol} className="hover:bg-accent/20 transition-colors group">
                      <td className="py-3 px-4">
                        <Link 
                          href={`/dashboard/investments/stocks/${stock.symbol}`}
                          className="flex items-center gap-3 group-hover:text-primary transition-colors"
                        >
                          <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={28} />
                          <div>
                            <span className="font-semibold text-sm text-foreground tracking-tight block">
                              {stock.symbol}
                            </span>
                            <span className="text-[11px] text-muted-foreground truncate max-w-[200px] block font-sans">
                              {stock.companyName}
                            </span>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-sans text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => setSelectedSector(isSectorSelected ? "all" : stock.sector)}
                          title={`Click to filter by ${stock.sector}`}
                          className="cursor-pointer group/sec text-left"
                        >
                          <Badge 
                            variant="outline" 
                            className={`text-[10px] font-normal transition-colors ${
                              isSectorSelected 
                                ? "border-primary bg-primary/10 text-primary font-medium" 
                                : "border-border group-hover/sec:border-primary/50 group-hover/sec:text-foreground"
                            }`}
                          >
                            {stock.sector}
                          </Badge>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-foreground">
                        <Money major={stock.ltp} currency="NPR" numberFormatting="indian" />
                      </td>
                      <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isPositive ? '+' : ''}{stock.pointChange.toFixed(2)}
                      </td>
                      <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isPositive ? '+' : ''}{stock.percentageChange.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 text-right text-muted-foreground">
                        {stock.volume.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-sans">
                        <Link
                          href={`/dashboard/investments/stocks/${stock.symbol}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Details <ArrowUpRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer with Load All / Show Top 20 pagination toggle */}
        {processedStocks.length > INITIAL_LIMIT && (
          <div className="p-4 border-t border-border/60 bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-muted-foreground flex flex-wrap items-center gap-2">
              <span>
                Showing <strong className="text-foreground font-numbers font-semibold">{visibleStocks.length}</strong> of{" "}
                <strong className="text-foreground font-numbers font-semibold">{processedStocks.length}</strong> securities
              </span>
              {sortField && (
                <Badge variant="outline" className="text-[10px] py-0 px-2 gap-1 border-primary/30 text-primary bg-primary/5 font-sans font-medium">
                  Sorted by {getSortName(sortField)} ({sortDirection === "asc" ? "Ascending" : "Descending"})
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!showAll ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAll(true)}
                  className="cursor-pointer gap-2 border-border/80 bg-background/60 hover:bg-accent hover:border-primary/40 text-foreground font-medium shadow-xs transition-all"
                >
                  <Layers size={14} className="text-primary" />
                  <span>Load All {processedStocks.length} Securities</span>
                  <ChevronDown size={14} className="text-muted-foreground" />
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowAll(false);
                    cardTopRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
                  }}
                  className="cursor-pointer gap-2 border-border/80 bg-background/60 hover:bg-accent text-muted-foreground hover:text-foreground font-medium shadow-xs transition-all"
                >
                  <ChevronUp size={14} />
                  <span>Show Top {INITIAL_LIMIT} Only</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
