import type {
  AdvancedBenchmarking,
  Analysis,
  AnalysisContextSource,
  FinancialMultipleBenchmark,
  HiringVelocityBenchmark,
  TractionSignal,
} from '@/types/analysis';

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const formatMagnitude = (value: number, precision = 1) => Number(value.toFixed(precision));

const deriveFinancialMultiples = (analysis: Analysis): FinancialMultipleBenchmark[] => {
  const { investmentScore, marketData } = analysis;
  const growth = marketData.growthRate;
  const positioning = marketData.marketPosition;

  const evRevenueCompany = formatMagnitude(Math.max(1.2, investmentScore / 12 + positioning / 40));
  const evRevenuePeer = formatMagnitude(Math.max(1, positioning / 14 + growth / 120));

  const grossMarginCompany = clamp(Math.round(55 + (investmentScore - 50) * 0.4), 30, 90);
  const grossMarginPeer = clamp(Math.round(52 + (positioning - 50) * 0.3), 25, 85);

  const ruleOf40Company = clamp(
    Math.round(growth + Math.max(0, investmentScore - 50) * 0.6),
    0,
    120,
  );
  const ruleOf40Peer = clamp(
    Math.round(growth * 0.9 + Math.max(0, positioning - 50) * 0.5),
    0,
    110,
  );

  return [
    {
      id: 'ev-revenue',
      label: 'EV/Revenue (NTM)',
      companyValue: evRevenueCompany,
      peerMedian: evRevenuePeer,
      unit: 'x',
      commentary:
        investmentScore > positioning
          ? 'Premium multiple supported by stronger execution signals vs. peer cohort.'
          : 'Revenue multiple converging toward peer medians as execution normalises.',
    },
    {
      id: 'gross-margin',
      label: 'Gross margin',
      companyValue: grossMarginCompany,
      peerMedian: grossMarginPeer,
      unit: '%',
      commentary:
        grossMarginCompany > grossMarginPeer
          ? 'Margin profile benefits from disciplined unit economics and mix shift.'
          : 'Margin trails peers; monitor cost structure improvements in upcoming quarters.',
    },
    {
      id: 'rule-of-40',
      label: 'Rule of 40 score',
      companyValue: ruleOf40Company,
      peerMedian: ruleOf40Peer,
      unit: '%',
    },
  ];
};

const deriveHiringVelocity = (analysis: Analysis): HiringVelocityBenchmark => {
  const { investmentScore, teamData, marketData } = analysis;
  const baseHires = Math.round(investmentScore / 15 + teamData.teamStrength * 1.6 || 0);
  const trailingNinetyDayHires = Math.max(2, baseHires);
  const previousNinetyDayHires = clamp(
    Math.round(trailingNinetyDayHires * 0.85 - (marketData.growthRate < 20 ? 1 : 0)),
    1,
    trailingNinetyDayHires,
  );
  const averageTimeToFillDays = clamp(Math.round(52 - teamData.teamStrength * 3), 18, 75);
  const openRoles = clamp(
    Math.round(marketData.growthRate / 12 + Math.max(0, 8 - teamData.teamStrength)),
    1,
    18,
  );

  const gapFocus = teamData.gaps?.[0];

  return {
    trailingNinetyDayHires,
    previousNinetyDayHires,
    averageTimeToFillDays,
    openRoles,
    note: gapFocus
      ? `Hiring plan prioritises closing the ${gapFocus.toLowerCase()} gap while scaling GTM capacity.`
      : 'Hiring remains calibrated to growth targets with disciplined time-to-fill.',
  };
};

const deriveTractionSignals = (analysis: Analysis): TractionSignal[] => {
  const { investmentScore, marketData, teamData } = analysis;

  const pipelineVelocity = clamp(Math.round(marketData.growthRate * 1.15), 5, 180);
  const pipelineTrendDelta = pipelineVelocity - marketData.growthRate;

  const expansionMix = clamp(Math.round(45 + (investmentScore - 60) * 0.7), 20, 90);
  const expansionTrendScore = expansionMix - 50;

  const engagementIndex = clamp(
    Math.round(teamData.teamStrength * 8 + marketData.marketPosition * 0.6),
    35,
    140,
  );

  const resolveTrend = (value: number): 'up' | 'flat' | 'down' => {
    if (value > 3) return 'up';
    if (value < -3) return 'down';
    return 'flat';
  };

  return [
    {
      id: 'pipeline-velocity',
      label: 'Pipeline velocity',
      trend: resolveTrend(pipelineTrendDelta),
      value: `${pipelineVelocity}% YoY`,
      commentary:
        pipelineTrendDelta > 3
          ? 'Demand shaping efforts are accelerating qualified pipeline against prior quarter.'
          : pipelineTrendDelta < -3
            ? 'Pipeline growth cooling; revisit top-of-funnel programs to unlock velocity.'
            : 'Pipeline growth remains consistent with baseline expectations.',
    },
    {
      id: 'expansion-revenue',
      label: 'Expansion revenue mix',
      trend: resolveTrend(expansionTrendScore),
      value: `${expansionMix}% of ARR`,
      commentary:
        expansionTrendScore > 3
          ? 'Account expansion is driving an increasing share of ARR, reinforcing retention strength.'
          : expansionTrendScore < -3
            ? 'Expansion contribution is softening; watch renewal workflows and upsell playbooks.'
            : 'Expansion ratio steady; focus on land motions to complement installed base gains.',
    },
    {
      id: 'product-engagement',
      label: 'Product engagement index',
      trend: resolveTrend(engagementIndex - 75),
      value: `${engagementIndex}`,
      commentary:
        engagementIndex - 75 > 3
          ? 'Usage depth is improving, supporting durable net retention.'
          : engagementIndex - 75 < -3
            ? 'Engagement trails plan; invest in onboarding and activation improvements.'
            : 'Engagement holding steady across active accounts.',
    },
  ];
};

const determineBenchmarkSummary = (
  companyName: string,
  financialMultiples: FinancialMultipleBenchmark[],
  hiringVelocity: HiringVelocityBenchmark,
  tractionSignals: TractionSignal[],
): string => {
  const leadMultiple = financialMultiples[0];
  const multipleDelta = leadMultiple.companyValue - leadMultiple.peerMedian;
  const multipleTrend =
    Math.abs(multipleDelta) < 0.2
      ? 'in-line valuation against sector medians'
      : multipleDelta > 0
        ? 'a premium valuation versus comparable peers'
        : 'a discount valuation relative to the peer set';

  const hiringTrend =
    hiringVelocity.trailingNinetyDayHires > hiringVelocity.previousNinetyDayHires
      ? 'accelerating headcount additions'
      : hiringVelocity.trailingNinetyDayHires < hiringVelocity.previousNinetyDayHires
        ? 'modestly tapering hiring momentum'
        : 'steady hiring velocity';

  const tractionHeadline = tractionSignals.some((signal) => signal.trend === 'down')
    ? 'traction headwinds flagged in core KPIs'
    : tractionSignals.some((signal) => signal.trend === 'flat')
      ? 'stable traction readings across tracked KPIs'
      : 'outperformance across tracked traction KPIs';

  return `${companyName} is posting ${multipleTrend} with ${hiringTrend} and ${tractionHeadline}.`;
};

const buildAdvancedBenchmarking = (analysis: Analysis): AdvancedBenchmarking => {
  const financialMultiples = deriveFinancialMultiples(analysis);
  const hiringVelocity = deriveHiringVelocity(analysis);
  const tractionSignals = deriveTractionSignals(analysis);

  return {
    summary: determineBenchmarkSummary(
      analysis.companyName,
      financialMultiples,
      hiringVelocity,
      tractionSignals,
    ),
    financialMultiples,
    hiringVelocity,
    tractionSignals,
  };
};

const ensureAdvancedBenchmarking = (analysis: Analysis): Analysis => {
  if (analysis.advancedBenchmarking) {
    const { advancedBenchmarking } = analysis;

    if (advancedBenchmarking.tractionSignals && advancedBenchmarking.tractionSignals.length > 0) {
      return analysis;
    }

    const tractionSignals = deriveTractionSignals(analysis);
    const summary =
      advancedBenchmarking.summary ??
      determineBenchmarkSummary(
        analysis.companyName,
        advancedBenchmarking.financialMultiples ?? deriveFinancialMultiples(analysis),
        advancedBenchmarking.hiringVelocity ?? deriveHiringVelocity(analysis),
        tractionSignals,
      );

    return {
      ...analysis,
      advancedBenchmarking: {
        ...advancedBenchmarking,
        summary,
        tractionSignals,
      },
    };
  }

  return {
    ...analysis,
    advancedBenchmarking: buildAdvancedBenchmarking(analysis),
  };
};

const mapAnalysisResponse = (analysis: Analysis): Analysis => ensureAdvancedBenchmarking(analysis);

const mapAnalysisCollection = (analyses: Analysis[]): Analysis[] =>
  analyses.map((analysis) => ensureAdvancedBenchmarking(analysis));

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const resolveDefaultBaseUrl = () => {
  const port = process.env.PORT ?? '3000';
  return `http://127.0.0.1:${port}`;
};

const resolveBaseUrl = () => {
  if (typeof window !== 'undefined') {
    return '';
  }

  const explicit = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.NEXTAUTH_URL;
  if (explicit) {
    return explicit.replace(/\/$/, '');
  }

  const vercelUrl = process.env.NEXT_PUBLIC_VERCEL_URL ?? process.env.VERCEL_URL;
  if (vercelUrl) {
    const prefix = vercelUrl.startsWith('http') ? '' : 'https://';
    return `${prefix}${vercelUrl}`.replace(/\/$/, '');
  }

  return resolveDefaultBaseUrl();
};

const buildUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = resolveBaseUrl();
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
};

const extractErrorMessage = async (response: Response) => {
  try {
    const payload = await response.json();
    if (payload && typeof payload.error === 'string' && payload.error.trim().length > 0) {
      return payload.error;
    }
  } catch {
    // Ignore JSON parsing failures - fall back to generic message
  }
  return `Request failed with status ${response.status}`;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(buildUrl(path), {
    credentials: init.credentials ?? 'include',
    ...init,
  });

  if (!response.ok) {
    const message = await extractErrorMessage(response);
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function listAnalyses(): Promise<Analysis[]> {
  const analyses = await request<Analysis[]>('/api/analyses', { cache: 'no-store' });
  return mapAnalysisCollection(analyses);
}

export async function getAnalysisById(id: string): Promise<Analysis | null> {
  try {
    const analysis = await request<Analysis>(`/api/analyses/${id}`, { cache: 'no-store' });
    return mapAnalysisResponse(analysis);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function runAnalysis(id: string, context?: string): Promise<Analysis> {
  const body = context !== undefined ? JSON.stringify({ context }) : JSON.stringify({});
  const analysis = await request<Analysis>(`/api/analyses/${id}/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body,
  });
  return mapAnalysisResponse(analysis);
}

export async function uploadContextFiles(
  id: string,
  files: File[],
): Promise<AnalysisContextSource[]> {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('files', file);
  });

  return request<AnalysisContextSource[]>(`/api/analyses/${id}/context-sources`, {
    method: 'POST',
    body: formData,
  });
}

export async function removeContextSource(
  analysisId: string,
  sourceId: string,
): Promise<AnalysisContextSource[]> {
  return request<AnalysisContextSource[]>(
    `/api/analyses/${analysisId}/context-sources/${sourceId}`,
    {
      method: 'DELETE',
    },
  );
}

export async function saveManualContext(id: string, context: string): Promise<Analysis> {
  const analysis = await request<Analysis>(`/api/analyses/${id}/manual-context`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ context }),
  });
  return mapAnalysisResponse(analysis);
}
