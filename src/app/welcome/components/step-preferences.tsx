"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  Globe,
  Tag,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ICON_COMPONENTS, POPULAR_CURRENCIES } from "../constants";

interface StepPreferencesProps {
  selectedCurrency: string;
  onCurrencySelect: (curr: string) => void;
  categoriesList: any[];
  onAddCategory: (e: React.FormEvent) => Promise<void>;
  newCatName: string;
  setNewCatName: (name: string) => void;
  newCatType: "expense" | "income" | "transfer";
  setNewCatType: (type: "expense" | "income" | "transfer") => void;
  isAddingCat: boolean;
  onBack: () => void;
  onNext: () => void;
}

export function StepPreferences({
  selectedCurrency,
  onCurrencySelect,
  categoriesList,
  onAddCategory,
  newCatName,
  setNewCatName,
  newCatType,
  setNewCatType,
  isAddingCat,
  onBack,
  onNext,
}: StepPreferencesProps) {
  const [activeCategoryTab, setActiveCategoryTab] = useState<"all" | "expense" | "income" | "transfer">("all");

  return (
    <motion.div
      key="step-4"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3 }}
      className="space-y-6 max-w-4xl mx-auto w-full"
    >
      <div className="text-center space-y-2">
        <div className="text-xs font-semibold tracking-wider uppercase text-primary">
          Step 4 of 5 • Tailor Preferences
        </div>
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
          Default Categories & Currency
        </h2>
        <p className="text-xs md:text-sm text-muted-foreground max-w-lg mx-auto">
          We&apos;ve automatically provisioned default smart categories for your account. You can inspect them, pick your preferred currency, or add custom tags below.
        </p>
      </div>

      {/* Currency Picker */}
      <div className="p-5 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" />
            <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Select Base Display Currency
            </span>
          </div>
          <span className="text-xs font-semibold text-primary">
            Current: {selectedCurrency}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          {POPULAR_CURRENCIES.map((curr) => (
            <button
              key={curr.code}
              type="button"
              onClick={() => onCurrencySelect(curr.code)}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                selectedCurrency === curr.code
                  ? "border-primary bg-primary/10 text-primary shadow-xs"
                  : "border-border/60 bg-background/50 hover:border-primary/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-base">{curr.flag}</span>
                <div>
                  <div className="text-xs font-semibold leading-tight">{curr.code}</div>
                  <div className="text-[10px] opacity-75">{curr.label}</div>
                </div>
              </div>
              <span className="text-xs font-semibold opacity-75">{curr.symbol}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ready-to-Use Categories Section */}
      <div className="p-5 md:p-6 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              <span>Your Pre-Loaded Categories ({categoriesList.length})</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Ready immediately for transactions, budgets, and spending charts.
            </p>
          </div>

          {/* Filter pill */}
          <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-xl text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveCategoryTab("all")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeCategoryTab === "all" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setActiveCategoryTab("expense")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeCategoryTab === "expense" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              Expenses
            </button>
            <button
              type="button"
              onClick={() => setActiveCategoryTab("income")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeCategoryTab === "income" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              Income
            </button>
            <button
              type="button"
              onClick={() => setActiveCategoryTab("transfer")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeCategoryTab === "transfer" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              Transfers
            </button>
          </div>
        </div>

        {/* Categories Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[260px] overflow-y-auto pr-1">
          {categoriesList
            .filter((cat) => {
              if (activeCategoryTab === "all") return true;
              return cat.type === activeCategoryTab;
            })
            .map((cat, idx) => {
              const IconComponent = ICON_COMPONENTS[cat.icon] || Tag;
              const isIncome = cat.type === "income";

              return (
                <div
                  key={cat.id || idx}
                  className="p-3 rounded-xl border border-border/60 bg-background/60 flex items-center justify-between hover:border-border transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${cat.color || (isIncome ? "#10B981" : "#2563FF")}15`,
                        color: cat.color || (isIncome ? "#10B981" : "#2563FF"),
                      }}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="text-xs font-medium text-foreground truncate">{cat.name}</div>
                      <div className="text-[10px] text-muted-foreground capitalize">{cat.type}</div>
                    </div>
                  </div>
                  <span
                    className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${cat.color || (isIncome ? "#10B981" : "#2563FF")}15`,
                      color: cat.color || (isIncome ? "#10B981" : "#2563FF"),
                    }}
                  >
                    Ready
                  </span>
                </div>
              );
            })}
        </div>

        {/* Inline Add Custom Category */}
        <form
          onSubmit={onAddCategory}
          className="pt-3 border-t border-border/50 flex flex-col sm:flex-row items-center gap-2.5"
        >
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Add a custom category (e.g. Pet Care, Gaming)..."
            className="flex-1 h-10 rounded-xl border border-border/80 bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary w-full"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as "expense" | "income" | "transfer")}
              className="h-10 rounded-xl border border-border/80 bg-background px-3 text-xs text-foreground focus:outline-none"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="transfer">Transfer</option>
            </select>
            <Button
              type="submit"
              disabled={isAddingCat || !newCatName.trim()}
              size="sm"
              className="h-10 rounded-xl text-xs gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Tag
            </Button>
          </div>
        </form>
      </div>

      {/* Bottom Nav */}
      <div className="flex items-center justify-between pt-2">
        <Button variant="outline" size="sm" onClick={onBack} className="rounded-xl text-xs gap-1.5 cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </Button>
        <Button onClick={onNext} size="default" className="rounded-xl text-xs gap-1.5 cursor-pointer">
          <span>Continue to Final Step</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </motion.div>
  );
}
