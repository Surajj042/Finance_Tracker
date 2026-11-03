export type WidgetType = 
  | 'summary'
  | 'kpi-cards'
  | 'kpi-balance'
  | 'kpi-spending'
  | 'kpi-income'
  | 'single-kpi'
  | 'cash-flow'
  | 'recent-transactions'
  | 'category-spending'
  | 'active-goals'
  | 'goal-card'
  | 'net-worth'
  | 'savings-rate'
  | 'category-breakdown-bars'
  | 'income-vs-expenses'
  | 'insights'
  | 'bar-chart'
  | 'pie-chart'
  | 'donut-chart'
  | 'divider'
  | 'section-header'
  | 'quick-links'
  | 'milestone-countdown'
  | 'text'
  | 'nepse-ticker'
  | 'portfolio-top-holdings'
  | 'portfolio-holdings';

export type CardSize = 'small' | 'medium' | 'large' | 'full';

export interface WidgetConfig {
  id: string; // Unique ID for the placed widget instance
  type: WidgetType;
  size: CardSize;
  height?: number;
  title: string;
  // Specific config for different widget types
  settings?: {
    goalId?: string;
    metric?: string;
    chartType?: 'area' | 'bar' | 'line';
    dateRange?: '7D' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
    showLegend?: boolean;
    maxItems?: number;
    content?: string; // Text / note content for 'text' widget
    noteColor?: string;
    dividerStyle?: 'solid' | 'dashed' | 'gradient' | 'glow' | 'dots';
    dividerLabel?: string;
    subtitle?: string;
    targetDate?: string;
  };
}

export interface DashboardLayout {
  widgets: WidgetConfig[];
}

export const DEFAULT_LAYOUT: DashboardLayout = {
  widgets: [
    { id: 'kpi-balance-1', type: 'kpi-balance', size: 'small', title: 'Total Balance' },
    { id: 'kpi-spending-1', type: 'kpi-spending', size: 'small', title: 'Monthly Spending' },
    { id: 'kpi-income-1', type: 'kpi-income', size: 'small', title: 'Monthly Income' },
    { id: 'cash-flow-1', type: 'cash-flow', size: 'large', title: 'Cash Flow', settings: { dateRange: '6M', chartType: 'area' } },
    { id: 'recent-transactions-1', type: 'recent-transactions', size: 'small', title: 'Recent Activity', settings: { maxItems: 4 } },
    { id: 'category-spending-1', type: 'category-spending', size: 'medium', title: 'Category Breakdown' },
    { id: 'active-goals-1', type: 'active-goals', size: 'medium', title: 'Savings Goals' }
  ]
};

