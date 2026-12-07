"use client";

import React from "react";
import {
  AccountsOverviewWidget,
  BudgetProgressWidget,
  CashFlowWidget,
  CategorySpendingWidget,
  InsightsWidget,
  IouSummaryWidget,
  MonthlyRecapWidget,
  NetWorthWidget,
  PortfolioHoldingsWidget,
  QuickAddWidget,
  RecentTransactionsWidget,
  SafeToSpendWidget,
  SavingsGoalsWidget,
  SpendingTrendWidget,
  UpcomingBillsWidget,
} from "@/components/dashboard/widgets";
import type { WidgetType } from "@/lib/dashboard/widget-registry";

export interface DashboardWidgetDataProps {
  accounts: any[];
  categories: any[];
  transactions: any[];
  filteredAccounts: any[];
  filteredTransactions: any[];
  accountScopedTransactions: any[];
  categoryFilteredTransactions?: any[];
  categoryScopedTransactions?: any[];
  scopedAggregates: any;
  categoryScopedAggregates?: any;
  aggregates: any;
  selectedPeriod: any;
  effectiveBudgetCycle: any;
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
  selectedAccountId?: string | null;
  onSelectAccount?: (accountId: string) => void;
  onSelectTransaction?: (tx: any) => void;
  onLogBill?: (bill: any) => void;
  onSelectPeriod?: (period: any) => void;
  goals: any[];
  budgets: any[];
  recurring: any[];
  ious: any[];
  anomalies: any[];
  holdings: any[];
  nepseMarket: any;
  dismissedSuggestions: string[];
}

export function DashboardWidgetContent({
  type,
  data,
  settings,
}: {
  type: WidgetType;
  data: DashboardWidgetDataProps;
  settings?: Record<string, unknown>;
}) {
  const activeScopedTx = data.categoryScopedTransactions ?? data.accountScopedTransactions;
  const activeFilteredTx = data.categoryFilteredTransactions ?? data.filteredTransactions;
  const activeAggregates =
    data.categoryScopedAggregates !== undefined
      ? data.categoryScopedAggregates
      : data.scopedAggregates;

  switch (type) {
    case "net-worth":
      return (
        <NetWorthWidget
          accounts={data.filteredAccounts}
          transactions={data.filteredTransactions}
          allTransactions={data.accountScopedTransactions}
          selectedPeriod={data.selectedPeriod}
          aggregates={data.scopedAggregates}
          budgetCycle={data.effectiveBudgetCycle}
          settings={settings}
          selectedAccountId={data.selectedAccountId}
          onSelectAccount={data.onSelectAccount}
        />
      );
    case "safe-to-spend":
      return (
        <SafeToSpendWidget
          accounts={data.filteredAccounts}
          transactions={data.accountScopedTransactions}
          budgets={data.budgets}
          goals={data.goals}
          recurring={data.recurring}
          aggregates={data.scopedAggregates}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "cash-flow":
      return (
        <CashFlowWidget
          transactions={activeScopedTx}
          periodTransactions={activeFilteredTx}
          aggregates={activeAggregates}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "budget-progress":
      return (
        <BudgetProgressWidget
          budgets={data.budgets}
          categories={data.categories}
          transactions={data.accountScopedTransactions}
          aggregates={data.scopedAggregates}
          isAccountFiltered={data.filteredAccounts.length !== data.accounts.length}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
          selectedCategoryId={data.selectedCategoryId}
          onSelectCategory={data.onSelectCategory}
        />
      );
    case "category-spending":
      return (
        <CategorySpendingWidget
          transactions={data.filteredTransactions}
          categories={data.categories}
          aggregates={data.scopedAggregates}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
          settings={settings}
          selectedCategoryId={data.selectedCategoryId}
          onSelectCategory={data.onSelectCategory}
        />
      );
    case "spending-trend":
      return (
        <SpendingTrendWidget
          transactions={activeScopedTx}
          aggregates={activeAggregates}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "recent-transactions":
      return (
        <RecentTransactionsWidget
          transactions={activeFilteredTx}
          categories={data.categories}
          settings={settings}
          onSelectTransaction={data.onSelectTransaction}
        />
      );
    case "upcoming-bills":
      return (
        <UpcomingBillsWidget
          recurring={data.recurring}
          categories={data.categories}
          onLogBill={data.onLogBill}
        />
      );
    case "savings-goals":
      return (
        <SavingsGoalsWidget
          goals={data.goals}
          transactions={data.accountScopedTransactions}
          aggregates={data.scopedAggregates}
          budgetCycle={data.effectiveBudgetCycle}
          settings={settings}
        />
      );
    case "accounts-overview":
      return (
        <AccountsOverviewWidget
          accounts={data.accounts}
          aggregates={data.scopedAggregates}
          selectedAccountId={data.selectedAccountId}
          onSelectAccount={data.onSelectAccount}
        />
      );
    case "iou-summary":
      return <IouSummaryWidget ious={data.ious} accounts={data.accounts} />;
    case "insights":
      return (
        <InsightsWidget
          transactions={data.filteredTransactions}
          allTransactions={data.accountScopedTransactions}
          categories={data.categories}
          recurring={data.recurring}
          anomalies={data.anomalies}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "quick-add":
      return (
        <QuickAddWidget
          accounts={data.accounts}
          categories={data.categories}
          transactions={data.transactions}
          dismissedSuggestions={data.dismissedSuggestions}
        />
      );
    case "monthly-recap":
      return (
        <MonthlyRecapWidget
          transactions={data.accountScopedTransactions}
          categories={data.categories}
          aggregates={data.scopedAggregates}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
          onSelectPeriod={data.onSelectPeriod}
          onSelectCategory={data.onSelectCategory}
        />
      );
    case "portfolio-holdings":
      return (
        <PortfolioHoldingsWidget
          holdings={data.holdings}
          marketData={data.nepseMarket}
        />
      );
    default:
      return null;
  }
}
