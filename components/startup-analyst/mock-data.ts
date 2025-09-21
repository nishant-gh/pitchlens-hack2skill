import type { AnalysisResult, Weights } from './types';

export const DEFAULT_WEIGHTS: Weights = {
  market: 25,
  team: 30,
  product: 20,
  traction: 25,
};

export const MOCK_ANALYSIS_RESULT: AnalysisResult = {
  overallScore: 82,
  scores: {
    market: 78,
    team: 92,
    product: 75,
    traction: 83,
  },
  metrics: {
    growth: 156,
    margin: 82,
    cac: 8,
    nrr: 115,
    burn: 2.1,
  },
  risks: [
    {
      level: 'high',
      title: 'Competitive Landscape',
      description: 'Three well-funded competitors with similar offerings.',
    },
    {
      level: 'medium',
      title: 'Burn Rate',
      description: 'Current runway of 8 months requires immediate funding.',
    },
    {
      level: 'medium',
      title: 'Customer Concentration',
      description: 'Top three customers represent 60% of revenue.',
    },
    {
      level: 'low',
      title: 'Regulatory Compliance',
      description: 'GDPR and SOC2 compliance in progress.',
    },
  ],
  insights: [
    {
      title: 'Strong Product-Market Fit',
      description: 'Addresses a $2.3B TAM with unique positioning in enterprise automation.',
    },
    {
      title: 'Exceptional Founding Team',
      description: 'Combined 15+ years at FAANG companies with two successful exits.',
    },
    {
      title: 'Impressive Traction',
      description: '150% MoM growth with 25 enterprise customers and 4.2x LTV:CAC ratio.',
    },
    {
      title: 'Defensible Technology',
      description: 'Proprietary AI with three pending patents delivering 10x performance gains.',
    },
  ],
  benchmarks: [
    { metric: 'Monthly Growth Rate', value: 15, benchmark: 8, unit: '%' },
    { metric: 'Gross Margin', value: 82, benchmark: 70, unit: '%' },
    { metric: 'CAC Payback', value: 8, benchmark: 14, unit: 'months' },
    { metric: 'Net Revenue Retention', value: 115, benchmark: 110, unit: '%' },
    { metric: 'Burn Multiple', value: 2.1, benchmark: 1.8, unit: 'x' },
  ],
  strengths: [
    'Exceptional founding team with proven execution capability',
    'Strong early traction with healthy unit economics',
    'Large addressable market with clear customer pain points',
    'Defensible technology position with IP protection',
  ],
  considerations: [
    'Requires immediate Series A completion (8-month runway)',
    'Customer concentration risk needs diversification strategy',
    'Competitive landscape requires accelerated go-to-market',
  ],
  recommendedTerms: [
    { label: 'Valuation', value: '$15-18M pre-money' },
    { label: 'Investment', value: '$2-3M (lead/co-lead)' },
    { label: 'Board Representation', value: '1 seat required' },
    { label: 'Reporting', value: 'Monthly KPIs' },
  ],
};

console.log(JSON.stringify(MOCK_ANALYSIS_RESULT, null, 2));
