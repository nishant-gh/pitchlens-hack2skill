export interface FileItem {
  id: string;
  name: string;
  size: string;
  type: string;
}

export interface RiskItem {
  level: 'high' | 'medium' | 'low';
  title: string;
  description: string;
}

export interface AnalysisInsight {
  title: string;
  description: string;
}

export interface AnalysisBenchmark {
  metric: string;
  value: number;
  benchmark: number;
  unit?: string;
}

export interface RecommendedTerm {
  label: string;
  value: string;
}

export interface AnalysisResult {
  overallScore: number;
  scores: Record<'market' | 'team' | 'product' | 'traction', number>;
  metrics: Record<'growth' | 'margin' | 'cac' | 'nrr' | 'burn', number>;
  risks: RiskItem[];
  insights: AnalysisInsight[];
  benchmarks: AnalysisBenchmark[];
  strengths: string[];
  considerations: string[];
  recommendedTerms: RecommendedTerm[];
}

export interface Weights {
  market: number;
  team: number;
  product: number;
  traction: number;
}
