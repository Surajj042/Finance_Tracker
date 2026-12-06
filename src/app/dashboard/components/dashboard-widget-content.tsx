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
  scopedAggregates: any;
  aggregates: any;
  selectedPeriod: any;
  effectiveBudgetCycle: any;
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
          transactions={data.accountScopedTransactions}
          periodTransactions={data.filteredTransactions}
          aggregates={data.scopedAggregates}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "budget-progress":
      return (
        <BudgetProgressWidget
          budgets={data.budgets}
          categories={data.categories}
          transactions={data.accountScopedTransactions}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "category-spending":
      return (
        <CategorySpendingWidget
          transactions={data.filteredTransactions}
          categories={data.categories}
          settings={settings}
        />
      );
    case "spending-trend":
      return (
        <SpendingTrendWidget
          transactions={data.accountScopedTransactions}
          aggregates={data.scopedAggregates}
          selectedPeriod={data.selectedPeriod}
          budgetCycle={data.effectiveBudgetCycle}
        />
      );
    case "recent-transactions":
      return (
        <RecentTransactionsWidget
          transactions={data.filteredTransactions}
          categories={data.categories}
          settings={settings}
        />
      );
    case "upcoming-bills":
      return (
        <UpcomingBillsWidget
          recurring={data.recurring}
          categories={data.categories}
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
      return <AccountsOverviewWidget accounts={data.filteredAccounts} />;
    case "iou-summary":
      return <IouSummaryWidget ious={data.ious} />;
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
