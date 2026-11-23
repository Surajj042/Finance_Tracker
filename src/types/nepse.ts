export interface MarketStatus {
  status: 'OPEN' | 'CLOSED';
  asOf: string;
  nepseIndex: number;
  pointChange: number;
  percentageChange: number;
}

export interface MarketSummary {
  turnover: number; // in NPR
  totalShares: number;
  totalTransactions: number;
  advancers: number;
  decliners: number;
  unchanged: number;
}

export interface SubIndex {
  id: string;
  name: string;
  current: number;
  pointChange: number;
  percentageChange: number;
  sparkline?: number[];
}

export interface StockPrice {
  symbol: string;
  companyName: string;
  ltp: number; // Last Traded Price (in Rupees)
  pointChange: number;
  percentageChange: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  volume: number;
  turnover: number;
  transactions: number;
  sector: string;
  logoUrl?: string;
}

export interface StockFundamentals {
  symbol: string;
  eps: number;
  pe: number;
  bookValue: number;
  pb: number;
  marketCap: number; // in NPR
  high52: number;
  low52: number;
  dividendYield: number; // percentage
  sharesOutstanding: number;
}

export interface DividendRecord {
  fiscalYear: string;
  bonusPercent: number;
  cashPercent: number;
  totalPercent: number;
  bookClosureDate: string;
}

export interface Announcement {
  id: string;
  title: string;
  publishedDate: string;
  category: string;
  symbol: string;
  url?: string;
}

export interface PublicOffering {
  id: string;
  company: string;
  symbol: string;
  type: 'IPO' | 'FPO' | 'Right Share' | 'Debenture' | 'Mutual Fund';
  units: number;
  price: number;
  openingDate: string;
  closingDate: string;
  status: 'Upcoming' | 'Open' | 'Closed' | 'Allotted';
  issueManager: string;
}

export interface OHLCVData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface NepseHomePageData {
  marketStatus: MarketStatus;
  summary: MarketSummary;
  subIndices: SubIndex[];
  gainers: StockPrice[];
  losers: StockPrice[];
  activeStocks: StockPrice[];
  allStocks: StockPrice[];
}

/** GET /api/v1/investments/stocks/{symbol} payload */
export interface StockDetailPayload {
  stock: StockPrice | null;
  fundamentals: StockFundamentals;
  dividends: DividendRecord[];
  announcements: Announcement[];
  chart: OHLCVData[];
  userPortfolios: { id: string; name: string }[];
  userWatchlists: { id: string; name: string }[];
  isBookmarked: boolean;
}

