"use client";

import {
  CashFlowWidget,
  CategorySpendingWidget,
  GoalsWidget,
  RecentTransactionsWidget,
  SummaryWidget,
  BarChartWidget,
  PieChartWidget,
  DonutChartWidget,
  KpiCardsWidget,
  SingleKpiWidget,
  TextWidget,
  GoalCardWidget,
  NetWorthWidget,
  SavingsRateWidget,
  CategoryBreakdownBarsWidget,
  IncomeVsExpenseWidget,
  InsightsWidget,
  DividerWidget,
  SectionHeaderWidget,
  QuickLinksWidget,
  MilestoneCountdownWidget,
  NepseTickerWidget,
  PortfolioHoldingsWidget,
} from "@/components/dashboard/widgets";
import { CycleProgressCard } from "@/components/dashboard/CycleProgressCard";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";
import { PresetStrip } from "@/components/presets/preset-strip";
import type { WidgetConfig } from "@/components/dashboard/types";

interface DashboardWidgetContentProps {
  widget: WidgetConfig;
  isEditing: boolean;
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
  holdings: any[];
  nepseMarket: any;
  dismissedSuggestions: string[];
  onConfigure: (widget: WidgetConfig) => void;
}

export function DashboardWidgetContent({
  widget,
  isEditing,
  accounts,
  categories,
  transactions,
  filteredAccounts,
  filteredTransactions,
  accountScopedTransactions,
  scopedAggregates,
  aggregates,
  selectedPeriod,
  effectiveBudgetCycle,
  goals,
  budgets,
  holdings,
  nepseMarket,
  dismissedSuggestions,
  onConfigure,
}: DashboardWidgetContentProps) {
    switch (widget.type) {
      case 'kpi-cards': return <KpiCardsWidget widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-balance': return <SingleKpiWidget type="balance" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-spending': return <SingleKpiWidget type="spending" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-income': return <SingleKpiWidget type="income" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'single-kpi': return <SingleKpiWidget type={(widget.settings?.metric as any) || "balance"} widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'text': return <TextWidget widget={widget} isEditing={isEditing} onEdit={() => onConfigure(widget)} />;
      case 'summary': return <SummaryWidget widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} />;
      case 'cash-flow': return <CashFlowWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'category-spending': return <CategorySpendingWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'recent-transactions': return <RecentTransactionsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'active-goals': return <GoalsWidget widget={widget} goals={goals} />;
      case 'bar-chart': return <BarChartWidget widget={widget} transactions={filteredTransactions} />;
      case 'pie-chart': return <PieChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'donut-chart': return <DonutChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'goal-card': return <GoalCardWidget widget={widget} goals={goals} categories={categories} />;
      case 'net-worth': return <NetWorthWidget widget={widget} accounts={filteredAccounts} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'savings-rate': return <SavingsRateWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'category-breakdown-bars': return <CategoryBreakdownBarsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'income-vs-expenses': return <IncomeVsExpenseWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'insights': return <InsightsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'divider': return <DividerWidget widget={widget} isEditing={isEditing} />;
      case 'section-header': return <SectionHeaderWidget widget={widget} />;
      case 'quick-links': return <QuickLinksWidget />;
      case 'quick-add':
        return (
          <QuickAddBar
            accounts={accounts || []}
            categories={categories || []}
            transactions={transactions || []}
            className="mb-0"
          />
        );
      case 'one-tap-presets':
        return (
          <PresetStrip
            accounts={accounts || []}
            categories={categories || []}
            transactions={transactions || []}
            dismissedSuggestions={dismissedSuggestions}
            className="mb-0"
          />
        );
      case 'cycle-progress':
        return (
          <CycleProgressCard
            transactions={transactions || []}
            budgets={budgets || []}
            aggregates={aggregates}
            selectedPeriod={selectedPeriod}
            className="mb-0 sm:mb-0"
          />
        );
      case 'milestone-countdown': return <MilestoneCountdownWidget widget={widget} budgetCycle={effectiveBudgetCycle} />;
      case 'nepse-ticker': return <NepseTickerWidget widget={widget} marketData={nepseMarket} />;
      case 'portfolio-top-holdings':
      case 'portfolio-holdings': return <PortfolioHoldingsWidget widget={widget} holdings={holdings} marketData={nepseMarket} />;
      default: return null;
    }

  return null;
}
