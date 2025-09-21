export type AnalysisStatus = 'processing' | 'complete' | 'failed';

export type RiskCategory = 'financial' | 'market' | 'team' | 'product';

export type ContextSourceType =
  | 'pitch_deck'
  | 'transcript'
  | 'financials'
  | 'product_demo'
  | 'custom';

export interface AnalysisReportSection {
  id: string;
  title: string;
  summary: string;
  insights: string[];
}

export interface AnalysisReport {
  headline: string;
  narrative: string;
  sections: AnalysisReportSection[];
}

export interface AnalysisContextSource {
  id: string;
  label: string;
  type: ContextSourceType;
  description?: string;
  addedAt: string; // ISO string for display
  owner?: string;
  storagePath?: string;
  sizeBytes?: number;
  contentType?: string;
}

export interface Risk {
  id: string;
  title: string;
  category: RiskCategory;
  severity: 'critical' | 'high' | 'medium' | 'low';
  impact: number; // 0-10
  probability: number; // 0-10
  mitigation: string;
}

export interface MarketData {
  tam: number;
  sam: number;
  som: number;
  growthRate: number; // percentage
  marketPosition: number; // 0-100
}

export interface TeamData {
  teamStrength: number; // 0-10
  experienceYearsAvg: number;
  foundersCount: number;
  gaps: string[];
}

export interface Competitor {
  id: string;
  name: string;
  description?: string;
  fundingStage?: string;
  fundingAmount?: string;
  keyDifferentiators?: string[];
  competitiveAdvantages?: string[];
  weaknesses?: string[];
  recentDevelopments?: string;
  metrics: {
    marketSize: number;
    growthRate: number;
    teamStrength: number;
    productMaturity: number;
    funding: number;
    traction: number;
  };
}

export type BenchmarkUnit = 'x' | '%';

export interface FinancialMultipleBenchmark {
  id: string;
  label: string;
  companyValue: number;
  peerMedian: number;
  unit: BenchmarkUnit;
  commentary?: string;
}

export interface HiringVelocityBenchmark {
  trailingNinetyDayHires: number;
  previousNinetyDayHires: number;
  averageTimeToFillDays: number;
  openRoles: number;
  note?: string;
}

export interface TractionSignal {
  id: string;
  label: string;
  trend: 'up' | 'flat' | 'down';
  value: string;
  commentary?: string;
}

export interface AdvancedBenchmarking {
  summary?: string;
  financialMultiples: FinancialMultipleBenchmark[];
  hiringVelocity: HiringVelocityBenchmark;
  tractionSignals: TractionSignal[];
}

export interface Analysis {
  id: string;
  companyName: string;
  uploadDate: string; // ISO string to avoid SSR/CSR locale drift
  status: AnalysisStatus;
  investmentScore: number; // 0-100
  risks: Risk[];
  marketData: MarketData;
  teamData: TeamData;
  competitors: Competitor[];
  latestContext?: string;
  report?: AnalysisReport;
  contextSources: AnalysisContextSource[];
  dealNote?: string;
  advancedBenchmarking?: AdvancedBenchmarking;
}
