import CompanyContextManager from '@/components/companies/company-context-manager';
import { Button } from '@/components/ui/button';
import { getAnalysisById } from '@/services/analysisService';
import { ArrowLeft, Layers } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

interface CompanyContextPageProps {
  params: Promise<{ id: string }>;
}

export default async function CompanyContextPage({ params }: CompanyContextPageProps) {
  const { id } = await params;
  const analysis = await getAnalysisById(id);

  if (!analysis) {
    notFound();
  }

  return (
    <main className="min-h-screen portfolio-gradient">
      <div className="container mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Button asChild variant="outline">
            <Link
              href={`/companies/${id}`}
              className="inline-flex items-center gap-2 text-sm font-medium text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to company overview
            </Link>
          </Button>
          <div className="inline-flex items-center gap-2 rounded-full border border-subtle bg-card px-4 py-2 text-sm text-subtle">
            <Layers className="h-4 w-4 text-primary" />
            <span>
              {analysis.contextSources.length} context source
              {analysis.contextSources.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <header className="mb-10 space-y-3">
          <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
            {analysis.companyName} — context workspace
          </h1>
          <p className="max-w-2xl text-sm text-subtle">
            Upload files and transcripts or capture manual notes that should inform PitchLens before
            the next analysis run. Everything you add appears instantly in the workspace below.
          </p>
        </header>

        <CompanyContextManager
          analysisId={analysis.id}
          initialSources={analysis.contextSources}
          initialManualContext={analysis.latestContext ?? ''}
        />
      </div>
    </main>
  );
}
