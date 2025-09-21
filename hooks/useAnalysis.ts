'use client';

import { getAnalysisById } from '@/services/analysisService';
import type { Analysis } from '@/types/analysis';
import { useEffect, useState } from 'react';

export function useAnalysis(id: string | undefined) {
  const [data, setData] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function run() {
      if (!id) return;
      try {
        setLoading(true);
        const res = await getAnalysisById(id);
        if (!mounted) return;
        if (res) setData(res);
        else setError('Analysis not found');
      } catch {
        if (!mounted) return;
        setError('Failed to load analysis');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    run();
    return () => {
      mounted = false;
    };
  }, [id]);

  return { data, loading, error } as const;
}
