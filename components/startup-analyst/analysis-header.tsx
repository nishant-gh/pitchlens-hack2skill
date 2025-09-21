'use client';

import { ThemeToggle } from '@/components/theme-toggle';
import { BarChart3 } from 'lucide-react';

const AnalysisHeader = () => (
  <header className="mb-8 space-y-4">
    <div className="flex justify-end">
      <ThemeToggle />
    </div>
    <div className="text-center">
      <div className="flex items-center justify-center gap-2 mb-4">
        <div className="p-2 rounded-lg surface-primary-soft">
          <BarChart3 className="h-8 w-8 text-primary" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight">AI Startup Analyst</h1>
      </div>
      <p className="text-lg text-muted-foreground">
        Intelligent investment evaluation powered by advanced AI
      </p>
    </div>
  </header>
);

export default AnalysisHeader;
