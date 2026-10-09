export type WidgetType = 
  | 'summary'
  | 'cash-flow'
  | 'recent-transactions'
  | 'category-spending'
  | 'active-goals'
  | 'bar-chart'
  | 'pie-chart'
  | 'donut-chart';

export type CardSize = 'small' | 'medium' | 'large' | 'full';

export interface WidgetConfig {
  id: string; // Unique ID for the placed widget instance
  type: WidgetType;
  size: CardSize;
  title: string;
  // Specific config for different widget types
  settings?: {
    metric?: string;
    chartType?: 'area' | 'bar' | 'line';
    dateRange?: '7D' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
    showLegend?: boolean;
    maxItems?: number;
  };
}

export interface DashboardLayout {
  widgets: WidgetConfig[];
}

export const DEFAULT_LAYOUT: DashboardLayout = {
  widgets: [
    { id: 'summary-1', type: 'summary', size: 'full', title: 'Total Balance' },
    { id: 'cash-flow-1', type: 'cash-flow', size: 'large', title: 'Cash Flow', settings: { dateRange: '1M', chartType: 'area' } },
    { id: 'recent-tx-1', type: 'recent-transactions', size: 'large', title: 'Recent Transactions', settings: { maxItems: 5 } },
    { id: 'cat-spend-1', type: 'category-spending', size: 'medium', title: 'Spending by Category', settings: { dateRange: '1M' } },
    { id: 'goals-1', type: 'active-goals', size: 'medium', title: 'Active Goals', settings: { maxItems: 3 } }
  ]
};
