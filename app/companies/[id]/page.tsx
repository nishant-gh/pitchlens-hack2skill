import CompanyDetailView from '@/components/companies/company-detail-view';
import { getAnalysisById } from '@/services/analysisService';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

interface CompanyPageProps {
  params: Promise<{ id: string }>;
}

export default async function CompanyPage({ params }: CompanyPageProps) {
  const { id } = await params;
  const analysis = await getAnalysisById(id);

  if (!analysis) {
    notFound();
  }

  return (
    <main className="min-h-screen portfolio-gradient">
      <div className="container mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 inline-flex">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-subtle bg-card px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 hover:text-primary/80"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to companies
          </Link>
        </div>

        <CompanyDetailView initialAnalysis={analysis} />
      </div>
    </main>
  );
}
