import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCompactUsd } from '@/lib/formatters';
import { listAnalyses } from '@/services/analysisService';
import { format, formatDistanceToNow } from 'date-fns';
import { ArrowRight, Building2, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';
import Link from 'next/link';

const statusVariants: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'outline' }
> = {
  complete: { label: 'Complete', variant: 'default' },
  processing: { label: 'Processing', variant: 'secondary' },
  failed: { label: 'Failed', variant: 'outline' },
};

export default async function HomePage() {
  const portfolio = await listAnalyses();

  const totalCompanies = portfolio.length;
  const completedAnalyses = portfolio.filter((item) => item.status === 'complete').length;
  const activeRisks = portfolio.reduce((count, item) => count + item.risks.length, 0);
  const averageScore = totalCompanies
    ? Math.round(portfolio.reduce((sum, item) => sum + item.investmentScore, 0) / totalCompanies)
    : 0;
  const latestUpload = portfolio.reduce<{ label: string; date: Date | null }>(
    (acc, item) => {
      const currentDate = new Date(item.uploadDate);
      if (!acc.date || currentDate > acc.date) {
        return { label: item.companyName, date: currentDate };
      }
      return acc;
    },
    { label: '', date: null },
  );

  return (
    <main className="min-h-screen portfolio-gradient">
      <div className="container mx-auto max-w-6xl px-6 py-12">
        <section className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary/80">
            Portfolio Overview
          </p>
          <h1 className="text-3xl font-bold text-foreground sm:text-4xl">
            Your companies at a glance
          </h1>
          <p className="max-w-2xl text-base text-subtle">
            Track every company in your pipeline, surface the critical metrics, and jump into the
            latest analysis the moment you need it.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="surface-card text-foreground">
            <CardHeader className="pb-4">
              <CardDescription className="text-subtle">Portfolio companies</CardDescription>
              <CardTitle className="text-3xl font-semibold text-foreground">
                {totalCompanies}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 text-sm text-subtle">
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-primary" />
                <span>Active companies being monitored</span>
              </div>
            </CardContent>
          </Card>

          <Card className="surface-card text-foreground">
            <CardHeader className="pb-4">
              <CardDescription className="text-subtle">Average investment score</CardDescription>
              <CardTitle className="text-3xl font-semibold text-foreground">
                {averageScore}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 text-sm text-subtle">
              <div className="flex items-center gap-3">
                <TrendingUp className="h-5 w-5 text-success" />
                <span>Based on the latest analysis run</span>
              </div>
            </CardContent>
          </Card>

          <Card className="surface-card text-foreground">
            <CardHeader className="pb-4">
              <CardDescription className="text-subtle">Completed analyses</CardDescription>
              <CardTitle className="text-3xl font-semibold text-foreground">
                {completedAnalyses}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 text-sm text-subtle">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-success" />
                <span>Ready to review with stakeholders</span>
              </div>
            </CardContent>
          </Card>

          <Card className="surface-card text-foreground">
            <CardHeader className="pb-4">
              <CardDescription className="text-subtle">Active risks flagged</CardDescription>
              <CardTitle className="text-3xl font-semibold text-foreground">
                {activeRisks}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-6 text-sm text-subtle">
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-5 w-5 text-warning" />
                <span>Across your current portfolio</span>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mt-12">
          <Card className="surface-card text-foreground">
            <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-2xl font-semibold text-foreground">Companies</CardTitle>
                <CardDescription className="text-subtle">
                  Dive into any company to refresh the analysis or add new context.
                </CardDescription>
              </div>
              {latestUpload.date ? (
                <CardDescription className="flex items-center gap-2 text-sm text-subtle">
                  <span className="hidden sm:inline">Latest update:</span>
                  <span className="font-medium text-foreground">
                    {latestUpload.label} •{' '}
                    {formatDistanceToNow(latestUpload.date, { addSuffix: true })}
                  </span>
                </CardDescription>
              ) : null}
            </CardHeader>

            <Separator className="bg-border/40" />

            <CardContent className="p-0">
              <div className="px-4 pb-4 sm:px-6 sm:pb-6">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-card/40">
                      <TableHead className="py-3 pl-0 pr-4 text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Company
                      </TableHead>
                      <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Status
                      </TableHead>
                      <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Last run
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Investment score
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Opportunity (SAM)
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Growth
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Risks
                      </TableHead>
                      <TableHead className="py-3 pl-3 pr-0 text-right text-xs font-semibold uppercase tracking-wide text-subtle-strong">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {portfolio.map((analysis) => {
                      const status = statusVariants[analysis.status] ?? statusVariants.processing;
                      const lastRun = format(new Date(analysis.uploadDate), 'PP');
                      const lastRunRelative = formatDistanceToNow(new Date(analysis.uploadDate), {
                        addSuffix: true,
                      });
                      const primaryMarketSize = formatCompactUsd(analysis.marketData.sam);

                      return (
                        <TableRow key={analysis.id} className="group company-row border-border/60">
                          <TableCell className="py-4 pl-0 pr-4 transition-colors">
                            <div className="flex flex-col gap-1">
                              <Link
                                href={`/companies/${analysis.id}`}
                                className="text-foreground font-semibold transition-colors hover:text-primary"
                              >
                                {analysis.companyName}
                              </Link>
                              <span className="text-xs text-subtle">
                                {analysis.status === 'processing'
                                  ? 'Analysis in progress'
                                  : `Updated ${lastRunRelative}`}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-4 transition-colors">
                            <Badge
                              variant={status.variant}
                              className="company-status transition-colors"
                            >
                              {status.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-3 py-4 text-subtle transition-colors">
                            {analysis.status === 'processing' ? 'Processing…' : lastRun}
                          </TableCell>
                          <TableCell className="px-3 py-4 text-right text-foreground transition-colors">
                            {analysis.investmentScore}
                          </TableCell>
                          <TableCell className="px-3 py-4 text-right text-foreground transition-colors">
                            {primaryMarketSize}
                          </TableCell>
                          <TableCell className="px-3 py-4 text-right text-subtle transition-colors">
                            {analysis.marketData.growthRate}%
                          </TableCell>
                          <TableCell className="px-3 py-4 text-right text-subtle transition-colors">
                            {analysis.risks.length}
                          </TableCell>
                          <TableCell className="py-4 pl-3 pr-0 text-right transition-colors">
                            <Button variant="ghost" size="sm" asChild>
                              <Link
                                href={`/companies/${analysis.id}`}
                                className="inline-flex items-center gap-1"
                              >
                                View
                                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}
