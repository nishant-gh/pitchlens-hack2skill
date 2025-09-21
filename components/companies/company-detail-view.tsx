'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { formatCompactUsd } from '@/lib/formatters';
import { runAnalysis } from '@/services/analysisService';
import type {
  AdvancedBenchmarking,
  Analysis,
  BenchmarkUnit,
  FinancialMultipleBenchmark,
  Risk,
  TractionSignal,
} from '@/types/analysis';
import { format, formatDistanceToNow } from 'date-fns';
import {
  AlertCircle,
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  FileText,
  Loader2,
  Minus,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';

interface CompanyDetailViewProps {
  initialAnalysis: Analysis;
}

const riskBadgeVariant: Record<Risk['severity'], 'outline' | 'secondary' | 'destructive'> = {
  critical: 'destructive',
  high: 'destructive',
  medium: 'secondary',
  low: 'outline',
};

const statusBadge: Record<
  Analysis['status'],
  { label: string; variant: 'default' | 'secondary' | 'destructive' }
> = {
  complete: { label: 'Complete analysis', variant: 'default' },
  processing: { label: 'In progress', variant: 'secondary' },
  failed: { label: 'Attention required', variant: 'destructive' },
};

const scoreTone = (score: number) => {
  if (score >= 80) return 'tone-positive';
  if (score >= 65) return 'tone-progress';
  if (score >= 50) return 'tone-caution';
  return 'tone-negative';
};

const metricContainer = 'rounded-xl border border-subtle surface-card p-4 shadow-sm';

const analysisProgressSteps = [
  {
    id: 'context',
    label: 'Synthesizing context',
    description: 'Reviewing uploaded decks, transcripts, and workspace notes.',
    icon: FileText,
  },
  {
    id: 'benchmarking',
    label: 'Benchmarking metrics',
    description: 'Comparing traction and financials against sector peers.',
    icon: Building2,
  },
  {
    id: 'risks',
    label: 'Updating risk register',
    description: 'Re-scoring outstanding risks and mitigation plans.',
    icon: ShieldAlert,
  },
] as const;

const benchmarkDeltaThreshold: Record<BenchmarkUnit, number> = {
  '%': 0.5,
  x: 0.05,
};

const formatBenchmarkValue = (value: number, unit: BenchmarkUnit) => {
  if (unit === '%') {
    return `${value}%`;
  }
  return `${value.toFixed(1)}x`;
};

const formatBenchmarkDelta = (value: number, unit: BenchmarkUnit) => {
  if (unit === '%') {
    return `${Math.round(value)}%`;
  }
  return `${value.toFixed(1)}x`;
};

const resolveFinancialDelta = (multiple: FinancialMultipleBenchmark) => {
  const delta = multiple.companyValue - multiple.peerMedian;
  const threshold = benchmarkDeltaThreshold[multiple.unit];

  if (Math.abs(delta) < threshold) {
    return {
      label: 'In line with peers',
      toneClass: 'text-subtle',
      Icon: Minus,
    } as const;
  }

  const isPositive = delta > 0;
  const IconComponent = isPositive ? ArrowUpRight : ArrowDownRight;
  const toneClass = isPositive ? 'text-success' : 'text-destructive';
  const formattedMagnitude = formatBenchmarkDelta(Math.abs(delta), multiple.unit);
  const signedMagnitude = `${isPositive ? '+' : '-'}${formattedMagnitude}`;

  return {
    label: `${signedMagnitude} vs peers`,
    toneClass,
    Icon: IconComponent,
  } as const;
};

const resolveHiringDelta = (current: number, previous: number) => {
  const delta = current - previous;

  if (delta === 0) {
    return {
      label: 'No change vs prior period',
      toneClass: 'text-subtle',
      Icon: Minus,
    } as const;
  }

  const isPositive = delta > 0;
  const IconComponent = isPositive ? ArrowUpRight : ArrowDownRight;
  const toneClass = isPositive ? 'text-success' : 'text-destructive';

  if (previous === 0) {
    return {
      label: `${isPositive ? '+' : ''}${delta} hires vs prior period`,
      toneClass,
      Icon: IconComponent,
    } as const;
  }

  const percentChange = Math.round((Math.abs(delta) / previous) * 100);

  return {
    label: `${isPositive ? '+' : '-'}${percentChange}% vs prior period`,
    toneClass,
    Icon: IconComponent,
  } as const;
};

const resolveTractionTrend = (signal: TractionSignal) => {
  if (signal.trend === 'up') {
    return {
      Icon: ArrowUpRight,
      toneClass: 'text-success',
      label: 'Improving trend',
    } as const;
  }

  if (signal.trend === 'down') {
    return {
      Icon: ArrowDownRight,
      toneClass: 'text-destructive',
      label: 'Softening trend',
    } as const;
  }

  return {
    Icon: Minus,
    toneClass: 'text-subtle',
    label: 'Holding steady',
  } as const;
};

const AnalysisProgressView = ({ analysis }: { analysis: Analysis }) => (
  <div className="space-y-6">
    <Card className="surface-card text-foreground">
      <CardHeader>
        <CardTitle>Analysis run in progress</CardTitle>
        <CardDescription>
          We are refreshing the investment model with the latest signals for this company.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="surface-card-strong flex h-12 w-12 items-center justify-center rounded-full border border-subtle">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
          <p className="text-sm text-subtle">
            Sit tight—this only takes a few moments. We will notify you as soon as the refreshed
            insights are ready.
          </p>
          <p className="text-xs text-subtle">
            Last published investment score:{' '}
            <span className="font-semibold text-foreground">{analysis.investmentScore}</span>
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-subtle">
            <span>Analysis progress</span>
            <span>Estimating…</span>
          </div>
          <Progress value={65} className="h-2" />
        </div>
      </CardContent>
    </Card>
    <div className="grid gap-4 md:grid-cols-3">
      {analysisProgressSteps.map(({ id, icon: Icon, label, description }) => (
        <div key={id} className="rounded-lg border border-subtle surface-card-strong p-4">
          <div className="flex items-center gap-3">
            <div className="surface-card flex h-10 w-10 items-center justify-center rounded-full border border-subtle">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">{label}</h3>
          </div>
          <p className="mt-3 text-sm text-subtle">{description}</p>
        </div>
      ))}
    </div>
  </div>
);

type LastUpdatedLabel = { exact: string; relative: string };

export const CompanyDetailView = ({ initialAnalysis }: CompanyDetailViewProps) => {
  const [analysis, setAnalysis] = useState(initialAnalysis);
  const [isRunning, setIsRunning] = useState(false);

  const lastUpdatedLabel = useMemo<LastUpdatedLabel>(
    () => ({
      exact: format(new Date(analysis.uploadDate), 'PPpp'),
      relative: formatDistanceToNow(new Date(analysis.uploadDate), { addSuffix: true }),
    }),
    [analysis.uploadDate],
  );

  const hasReport = analysis.status === 'complete' && Boolean(analysis.report);

  const handleRunAnalysis = useCallback(async () => {
    if (isRunning) return false;

    setIsRunning(true);
    try {
      const updated = await runAnalysis(analysis.id);
      setAnalysis((previous) => ({
        ...updated,
        contextSources: previous.contextSources,
      }));

      toast.success('Analysis refreshed', {
        description: `New investment score: ${updated.investmentScore}`,
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong';
      toast.error('Unable to refresh analysis', { description: message });
      return false;
    } finally {
      setIsRunning(false);
    }
  }, [analysis.id, isRunning]);

  return (
    <div className="space-y-10">
      <CompanyHeader
        analysis={analysis}
        isRunning={isRunning}
        lastUpdatedLabel={lastUpdatedLabel}
        onRunAnalysis={handleRunAnalysis}
      />

      {isRunning ? (
        <AnalysisProgressView analysis={analysis} />
      ) : (
        <>
          <MetricsOverview analysis={analysis} />

          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div className="space-y-6">
              {analysis.advancedBenchmarking ? (
                <AdvancedBenchmarkingCard benchmarking={analysis.advancedBenchmarking} />
              ) : null}
              <DealNoteCard dealNote={analysis.dealNote} status={analysis.status} />
              <AnalysisNarrativeCard analysis={analysis} hasReport={hasReport} />
              <RiskRegisterCard risks={analysis.risks} />
            </div>

            <div className="space-y-6">
              <TeamSnapshotCard teamData={analysis.teamData} />
              <MarketSnapshotCard marketData={analysis.marketData} />
              <CompetitiveLandscapeCard competitors={analysis.competitors} />
              <OperationalSummaryCard
                lastUpdatedLabel={lastUpdatedLabel}
                riskCount={analysis.risks.length}
                sam={analysis.marketData.sam}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CompanyDetailView;

const CompanyHeader = ({
  analysis,
  isRunning,
  lastUpdatedLabel,
  onRunAnalysis,
}: {
  analysis: Analysis;
  isRunning: boolean;
  lastUpdatedLabel: LastUpdatedLabel;
  onRunAnalysis: () => Promise<boolean>;
}) => (
  <header className="space-y-4">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-sm text-subtle">
          <Badge variant={statusBadge[analysis.status].variant} className="uppercase tracking-wide">
            {statusBadge[analysis.status].label}
          </Badge>
          <span>Last updated {lastUpdatedLabel.relative}</span>
          <Separator orientation="vertical" className="hidden h-4 bg-border/40 sm:inline-block" />
          <span className="hidden text-sm text-subtle sm:inline">{lastUpdatedLabel.exact}</span>
        </div>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          {analysis.companyName}
        </h1>
        {analysis.latestContext ? (
          <p className="max-w-2xl text-sm text-subtle">
            Latest manual context captured:
            <span className="ml-2 italic text-foreground">“{analysis.latestContext}”</span>
          </p>
        ) : (
          <p className="max-w-2xl text-sm text-subtle">
            Add manual notes from the context workspace to tailor upcoming analysis runs.
          </p>
        )}
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href={`/companies/${analysis.id}/context`} className="inline-flex items-center">
            <FileText className="mr-2 h-4 w-4" />
            Manage context
          </Link>
        </Button>
        <Button
          disabled={isRunning}
          className="w-full sm:w-auto"
          onClick={() => {
            void onRunAnalysis();
          }}
        >
          {isRunning ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Re-running analysis
            </>
          ) : (
            <>
              <RefreshCw className="mr-2 h-4 w-4" />
              Run analysis
            </>
          )}
        </Button>
      </div>
    </div>
  </header>
);

const MetricsOverview = ({ analysis }: { analysis: Analysis }) => (
  <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
    <div className={metricContainer}>
      <span className="text-sm text-subtle">Investment score</span>
      <p className={`text-4xl font-semibold ${scoreTone(analysis.investmentScore)}`}>
        {analysis.investmentScore}
      </p>
      <p className="mt-2 text-xs text-subtle">
        Reflects traction, market, team, and product signals in the latest run.
      </p>
    </div>
    <div className={metricContainer}>
      <span className="text-sm text-subtle">Market growth</span>
      <p className="text-4xl font-semibold text-foreground">{analysis.marketData.growthRate}%</p>
      <p className="mt-2 text-xs text-subtle">Projected YoY growth rate in the primary market.</p>
    </div>
    <div className={metricContainer}>
      <span className="text-sm text-subtle">Market position</span>
      <p className="text-4xl font-semibold text-foreground">{analysis.marketData.marketPosition}</p>
      <p className="mt-2 text-xs text-subtle">Composite benchmark score vs. tracked competitors.</p>
    </div>
    <div className={metricContainer}>
      <span className="text-sm text-subtle">Risk items</span>
      <p className="text-4xl font-semibold text-foreground">{analysis.risks.length}</p>
      <p className="mt-2 text-xs text-subtle">Active risks that still require mitigation.</p>
    </div>
  </section>
);

const AnalysisNarrativeCard = ({
  analysis,
  hasReport,
}: {
  analysis: Analysis;
  hasReport: boolean;
}) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>AI analysis narrative</CardTitle>
      <CardDescription>Generated insights from the most recent completed run.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-5">
      {hasReport && analysis.report ? (
        <div className="space-y-5">
          <div className="rounded-lg border border-subtle surface-card-strong p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Headline</p>
            <p className="mt-2 text-xl font-semibold text-foreground">{analysis.report.headline}</p>
            <p className="mt-3 text-sm leading-relaxed text-subtle">{analysis.report.narrative}</p>
          </div>
          {analysis.report.sections.map((section) => (
            <div
              key={section.id}
              className="rounded-lg border border-subtle surface-card-strong p-4"
            >
              <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
              <p className="mt-2 text-sm text-subtle">{section.summary}</p>
              {section.insights.length ? (
                <ul className="mt-3 space-y-2 text-sm text-foreground">
                  {section.insights.map((insight) => (
                    <li key={insight} className="flex gap-2">
                      <span className="mt-1 text-primary">•</span>
                      <span className="flex-1 text-subtle">{insight}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-subtle surface-card-strong p-6 text-center">
          <FileText className="h-5 w-5 text-subtle" />
          <p className="text-sm text-subtle">
            {analysis.status === 'processing'
              ? 'Analysis results are still being generated. You will see the narrative here once the run completes.'
              : 'No analysis narrative is available yet. Refresh the analysis to populate these insights.'}
          </p>
        </div>
      )}
    </CardContent>
  </Card>
);

const DealNoteCard = ({ dealNote, status }: { dealNote?: string; status: Analysis['status'] }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Deal note</CardTitle>
      <CardDescription>Partner takeaway to guide the next investment discussion.</CardDescription>
    </CardHeader>
    <CardContent>
      {dealNote ? (
        <div className="sd-prose rounded-lg border border-subtle surface-card-strong p-4 text-sm">
          <Streamdown>{dealNote}</Streamdown>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-subtle surface-card-strong p-4 text-sm text-subtle">
          <AlertCircle className="h-4 w-4 text-subtle" />
          <span>
            {status === 'processing'
              ? 'Deal note will populate once the current analysis run finishes.'
              : 'No deal note captured yet. Add commentary before the next review.'}
          </span>
        </div>
      )}
    </CardContent>
  </Card>
);

const MarketSnapshotCard = ({ marketData }: { marketData: Analysis['marketData'] }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Market snapshot</CardTitle>
      <CardDescription>
        Total addressable, serviceable and obtainable market sizing pulled from the latest analysis.
      </CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <MarketSizingStat label="TAM" description="Total addressable market" value={marketData.tam} />
      <MarketSizingStat
        label="SAM"
        description="Serviceable available market"
        value={marketData.sam}
      />
      <MarketSizingStat
        label="SOM"
        description="Serviceable obtainable market"
        value={marketData.som}
      />
    </CardContent>
  </Card>
);

const MarketSizingStat = ({
  description,
  label,
  value,
}: {
  description: string;
  label: string;
  value: number;
}) => (
  <div className="rounded-lg border border-subtle surface-card-strong p-4">
    <p className="text-xs uppercase text-subtle">{label}</p>
    <p className="mt-2 text-2xl font-semibold text-foreground">{formatCompactUsd(value)}</p>
    <p className="mt-1 text-xs text-subtle">{description}</p>
  </div>
);

const RiskRegisterCard = ({ risks }: { risks: Risk[] }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Risk register</CardTitle>
      <CardDescription>Outstanding risks with impact and mitigation guidance.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {risks.map((risk) => (
        <div key={risk.id} className="rounded-lg border border-subtle surface-card-strong p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">{risk.title}</p>
              <p className="mt-1 text-sm text-subtle">{risk.mitigation}</p>
            </div>
            <Badge variant={riskBadgeVariant[risk.severity]}>{risk.severity.toUpperCase()}</Badge>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-subtle">
            <span>Category: {risk.category}</span>
            <span>Impact: {risk.impact}/10</span>
            <span>Probability: {risk.probability}/10</span>
          </div>
        </div>
      ))}
      {risks.length === 0 ? (
        <div className="surface-success flex items-center gap-3 rounded-lg border border-success/40 p-4 text-sm">
          <ShieldAlert className="h-4 w-4 text-success" />
          <span>No open risks detected in the latest run.</span>
        </div>
      ) : null}
    </CardContent>
  </Card>
);

const CompetitiveLandscapeCard = ({ competitors }: { competitors: Analysis['competitors'] }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Competitive landscape</CardTitle>
      <CardDescription>Direct competitors identified through market intelligence.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {competitors.length ? (
        competitors.map((competitor) => {
          const values = Object.values(competitor.metrics);
          const average = Math.round(
            (values.reduce((sum, value) => sum + value, 0) / values.length) * 10,
          );
          return (
            <div
              key={competitor.id}
              className="rounded-lg border border-subtle surface-card-strong p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">{competitor.name}</p>
                  {competitor.fundingStage && (
                    <p className="text-sm text-subtle">
                      {competitor.fundingStage}
                      {competitor.fundingAmount && ` • ${competitor.fundingAmount}`}
                    </p>
                  )}
                </div>
                <span className="text-xl font-semibold text-foreground">{average}</span>
              </div>

              {competitor.description && (
                <p className="text-sm text-subtle">{competitor.description}</p>
              )}

              {competitor.competitiveAdvantages && competitor.competitiveAdvantages.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-foreground mb-1">Strengths:</p>
                  <ul className="text-xs text-subtle space-y-1">
                    {competitor.competitiveAdvantages.slice(0, 2).map((advantage) => (
                      <li key={advantage} className="flex gap-2">
                        <span className="text-success">+</span>
                        <span>{advantage}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {competitor.weaknesses && competitor.weaknesses.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-foreground mb-1">Weaknesses:</p>
                  <ul className="text-xs text-subtle space-y-1">
                    {competitor.weaknesses.slice(0, 2).map((weakness) => (
                      <li key={weakness} className="flex gap-2">
                        <span className="text-warning">-</span>
                        <span>{weakness}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-subtle surface-card-strong p-4 text-sm text-subtle">
          <AlertCircle className="h-4 w-4 text-subtle" />
          <span>No competitive benchmarks available yet.</span>
        </div>
      )}
      <p className="text-xs text-subtle">Competitive intelligence from latest analysis run</p>
    </CardContent>
  </Card>
);

const AdvancedBenchmarkingCard = ({ benchmarking }: { benchmarking: AdvancedBenchmarking }) => {
  const { financialMultiples, hiringVelocity, summary, tractionSignals } = benchmarking;
  const hiringDelta = resolveHiringDelta(
    hiringVelocity.trailingNinetyDayHires,
    hiringVelocity.previousNinetyDayHires,
  );
  const HiringDeltaIcon = hiringDelta.Icon;

  return (
    <Card className="surface-card text-foreground">
      <CardHeader>
        <CardTitle>Advanced benchmarking</CardTitle>
        <CardDescription>Financial multiples and talent pacing vs. tracked peers.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {summary ? <p className="text-sm text-subtle">{summary}</p> : null}

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Financial multiples</h3>
          </div>
          <div className="space-y-3">
            {financialMultiples.map((multiple) => {
              const delta = resolveFinancialDelta(multiple);
              const DeltaIcon = delta.Icon;

              return (
                <div
                  key={multiple.id}
                  className="rounded-lg border border-subtle surface-card-strong p-4"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-foreground">{multiple.label}</p>
                      <p className="text-xs text-subtle">
                        Peer median: {formatBenchmarkValue(multiple.peerMedian, multiple.unit)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-foreground">
                        {formatBenchmarkValue(multiple.companyValue, multiple.unit)}
                      </p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-xs ${delta.toneClass}`}
                      >
                        <DeltaIcon className="h-3.5 w-3.5" />
                        <span>{delta.label}</span>
                      </div>
                    </div>
                  </div>
                  {multiple.commentary ? (
                    <p className="mt-3 text-xs text-subtle">{multiple.commentary}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <Separator />

        {tractionSignals.length ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Traction signals</h3>
            </div>
            <div className="space-y-3">
              {tractionSignals.map((signal) => {
                const trend = resolveTractionTrend(signal);
                const TrendIcon = trend.Icon;

                return (
                  <div
                    key={signal.id}
                    className="rounded-lg border border-subtle surface-card-strong p-4"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-foreground">{signal.label}</p>
                        <p className="text-xs text-subtle">{trend.label}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-semibold text-foreground">{signal.value}</p>
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-xs ${trend.toneClass}`}
                        >
                          <TrendIcon className="h-3.5 w-3.5" />
                          <span>
                            {signal.trend === 'flat'
                              ? 'Holding steady'
                              : signal.trend === 'up'
                                ? 'Trending up'
                                : 'Trending down'}
                          </span>
                        </div>
                      </div>
                    </div>
                    {signal.commentary ? (
                      <p className="mt-3 text-xs text-subtle">{signal.commentary}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {tractionSignals.length ? <Separator /> : null}

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Hiring velocity</h3>
          </div>
          <div className="space-y-4 rounded-lg border border-subtle surface-card-strong p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-subtle">Last 90 days</span>
              <span className="text-lg font-semibold text-foreground">
                {hiringVelocity.trailingNinetyDayHires} hires
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-subtle">Change vs prior quarter</span>
              <div className={`flex items-center gap-1 text-sm ${hiringDelta.toneClass}`}>
                <HiringDeltaIcon className="h-4 w-4" />
                <span>{hiringDelta.label}</span>
              </div>
            </div>
            <p className="text-xs text-subtle text-right">
              Prior period: {hiringVelocity.previousNinetyDayHires} hires
            </p>
            <div className="grid grid-cols-2 gap-3 text-sm text-subtle">
              <div className="rounded-md border border-subtle surface-card p-3 text-center">
                <p className="text-xs uppercase tracking-wide text-subtle">Avg. time to fill</p>
                <p className="mt-1 text-base font-semibold text-foreground">
                  {hiringVelocity.averageTimeToFillDays} days
                </p>
              </div>
              <div className="rounded-md border border-subtle surface-card p-3 text-center">
                <p className="text-xs uppercase tracking-wide text-subtle">Open roles</p>
                <p className="mt-1 text-base font-semibold text-foreground">
                  {hiringVelocity.openRoles}
                </p>
              </div>
            </div>
            {hiringVelocity.note ? (
              <p className="text-xs text-subtle">{hiringVelocity.note}</p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const TeamSnapshotCard = ({ teamData }: { teamData: Analysis['teamData'] }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Team snapshot</CardTitle>
      <CardDescription>Highlights from the most recent team assessment.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="flex items-center gap-3 rounded-lg border border-subtle surface-card-strong p-4">
        <Users className="h-5 w-5 text-primary" />
        <div>
          <p className="text-sm text-subtle">Team strength</p>
          <p className="text-lg font-semibold text-foreground">{teamData.teamStrength}/10</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm text-subtle">
        <div className="rounded-lg border border-subtle surface-card-strong p-3">
          <p className="text-xs uppercase text-subtle">Avg. experience</p>
          <p className="mt-1 text-base font-semibold text-foreground">
            {teamData.experienceYearsAvg} years
          </p>
        </div>
        <div className="rounded-lg border border-subtle surface-card-strong p-3">
          <p className="text-xs uppercase text-subtle">Founders</p>
          <p className="mt-1 text-base font-semibold text-foreground">{teamData.foundersCount}</p>
        </div>
      </div>
      <div className="rounded-lg border border-subtle surface-card-strong p-3">
        <p className="text-xs uppercase text-subtle">Key gaps</p>
        {teamData.gaps.length ? (
          <ul className="mt-2 space-y-1 text-sm text-subtle">
            {teamData.gaps.map((gap) => (
              <li key={gap}>• {gap}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-success">No major gaps identified.</p>
        )}
      </div>
    </CardContent>
  </Card>
);

const OperationalSummaryCard = ({
  lastUpdatedLabel,
  riskCount,
  sam,
}: {
  lastUpdatedLabel: LastUpdatedLabel;
  riskCount: number;
  sam: number;
}) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Operational summary</CardTitle>
      <CardDescription>Quick reference points for operating cadence.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3 text-sm text-subtle">
      <div className="flex items-center gap-3">
        <Building2 className="h-4 w-4 text-primary" />
        <span>
          Serviceable market exposure:{' '}
          <strong className="text-foreground">{formatCompactUsd(sam)}</strong>
        </span>
      </div>
      <div className="flex items-center gap-3">
        <ShieldAlert className="h-4 w-4 text-warning" />
        <span>{riskCount} active risk items tracked in the workspace</span>
      </div>
      <div className="flex items-center gap-3">
        <RefreshCw className="h-4 w-4 text-subtle" />
        <span>Last refreshed {lastUpdatedLabel.relative}</span>
      </div>
    </CardContent>
  </Card>
);
