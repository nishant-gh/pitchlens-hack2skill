'use client';

import type { AnalysisResult } from './types';
import { getMetricTrend, getRiskBadgeVariant, getScoreTone, toneClassMap } from './utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  DollarSign,
  Download,
  FileText,
  PieChart,
  Target,
  Users,
} from 'lucide-react';

interface AnalysisResultsViewProps {
  result: AnalysisResult;
  onReset: () => void;
  onExport: () => void;
}

const breakdownConfig = [
  { key: 'market', label: 'Market', icon: Target },
  { key: 'team', label: 'Team', icon: Users },
  { key: 'product', label: 'Product', icon: FileText },
  { key: 'traction', label: 'Traction', icon: Activity },
] as const;

const formatWithUnit = (value: number, unit?: string) => {
  if (!unit) return value.toString();
  if (unit === '%' || unit === 'x') {
    return `${value}${unit}`;
  }
  return `${value} ${unit}`;
};

const ScoreOverview = ({ result }: { result: AnalysisResult }) => (
  <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
    <Card>
      <CardContent className="p-6">
        <div className="text-center">
          <p className="text-sm text-muted-foreground mb-2">Overall Score</p>
          <p className={cn('text-4xl font-bold', toneClassMap[getScoreTone(result.overallScore)])}>
            {result.overallScore}
          </p>
          <Badge className="mt-2">Strong Potential</Badge>
        </div>
      </CardContent>
    </Card>

    {breakdownConfig.map(({ key, label, icon: Icon }) => {
      const score = result.scores[key];
      const tone = getScoreTone(score);

      return (
        <Card key={key}>
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className={cn('text-3xl font-bold', toneClassMap[tone])}>{score}</p>
              </div>
              <div className="p-2 rounded-md bg-muted">
                <Icon className="h-5 w-5 text-muted-foreground" />
              </div>
            </div>
            <Progress value={score} className="mt-4" />
          </CardContent>
        </Card>
      );
    })}
  </div>
);

const DetailedAnalysisTabs = ({ result }: { result: AnalysisResult }) => (
  <Card>
    <CardHeader>
      <CardTitle>Detailed Analysis Report</CardTitle>
      <CardDescription>Comprehensive evaluation based on uploaded materials</CardDescription>
    </CardHeader>
    <CardContent>
      <Tabs defaultValue="insights" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="insights">Key Insights</TabsTrigger>
          <TabsTrigger value="risks">Risk Analysis</TabsTrigger>
          <TabsTrigger value="benchmarks">Benchmarks</TabsTrigger>
          <TabsTrigger value="recommendation">Recommendation</TabsTrigger>
        </TabsList>

        <TabsContent value="insights" className="space-y-4 mt-6">
          {result.insights.map((insight) => (
            <Alert key={insight.title}>
              <CheckCircle2 className="h-4 w-4 text-success" />
              <AlertDescription>
                <strong>{insight.title}:</strong> {insight.description}
              </AlertDescription>
            </Alert>
          ))}
        </TabsContent>

        <TabsContent value="risks" className="space-y-4 mt-6">
          {result.risks.map((risk) => (
            <div
              key={risk.title}
              className="flex items-start justify-between p-4 rounded-lg border"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
                <div>
                  <p className="font-medium">{risk.title}</p>
                  <p className="text-sm text-muted-foreground mt-1">{risk.description}</p>
                </div>
              </div>
              <Badge variant={getRiskBadgeVariant(risk.level)}>{risk.level.toUpperCase()}</Badge>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="benchmarks" className="space-y-4 mt-6">
          {result.benchmarks.map((item) => {
            const trend = getMetricTrend(item.value, item.benchmark);
            const TrendIcon = trend.icon;
            const trendClass = toneClassMap[trend.tone];

            return (
              <div
                key={item.metric}
                className="flex items-center justify-between p-4 rounded-lg border"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2 rounded-md bg-muted">
                    <PieChart className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-medium">{item.metric}</p>
                    <p className="text-sm text-muted-foreground">
                      Industry avg: {formatWithUnit(item.benchmark, item.unit)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold">{formatWithUnit(item.value, item.unit)}</span>
                  <TrendIcon className={cn('h-5 w-5', trendClass)} />
                </div>
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="recommendation" className="mt-6">
          <Alert className="mb-6">
            <Briefcase className="h-4 w-4 text-info" />
            <AlertDescription>
              <strong className="text-lg">
                Investment Recommendation: PROCEED WITH CONDITIONS
              </strong>
            </AlertDescription>
          </Alert>

          <div className="space-y-6">
            <div>
              <h4 className="font-semibold mb-3 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-success" />
                Key Strengths
              </h4>
              <ul className="space-y-2 ml-7">
                {result.strengths.map((item) => (
                  <li key={item} className="text-sm">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <Separator />

            <div>
              <h4 className="font-semibold mb-3 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-warning" />
                Key Considerations
              </h4>
              <ul className="space-y-2 ml-7">
                {result.considerations.map((item) => (
                  <li key={item} className="text-sm">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <Separator />

            <div>
              <h4 className="font-semibold mb-3 flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-info" />
                Recommended Terms
              </h4>
              <div className="grid grid-cols-2 gap-4 ml-7">
                {result.recommendedTerms.map((term) => (
                  <div key={term.label}>
                    <p className="text-sm text-muted-foreground">{term.label}</p>
                    <p className="font-semibold">{term.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </CardContent>
  </Card>
);

const ResultsActions = ({ onReset, onExport }: { onReset: () => void; onExport: () => void }) => (
  <div className="flex gap-4 justify-center">
    <Button variant="outline" onClick={onReset}>
      <ChevronRight className="mr-2 h-4 w-4 rotate-180" />
      New Analysis
    </Button>
    <Button onClick={onExport}>
      <Download className="mr-2 h-4 w-4" />
      Export Report
    </Button>
  </div>
);

const AnalysisResultsView = ({ result, onReset, onExport }: AnalysisResultsViewProps) => (
  <div className="space-y-6">
    <ScoreOverview result={result} />
    <DetailedAnalysisTabs result={result} />
    <ResultsActions onReset={onReset} onExport={onExport} />
  </div>
);

export default AnalysisResultsView;
