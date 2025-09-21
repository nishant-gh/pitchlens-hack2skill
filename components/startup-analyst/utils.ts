import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export type Tone = 'success' | 'info' | 'warning' | 'destructive' | 'muted';

export const toneClassMap: Record<Tone, string> = {
  success: 'text-success',
  info: 'text-info',
  warning: 'text-warning',
  destructive: 'text-destructive',
  muted: 'text-muted-foreground',
};

export const getScoreTone = (score: number): Tone => {
  if (score >= 80) return 'success';
  if (score >= 60) return 'info';
  if (score >= 40) return 'warning';
  return 'destructive';
};

export const getRiskBadgeVariant = (level: string) => {
  switch (level) {
    case 'high':
      return 'destructive';
    case 'medium':
      return 'secondary';
    case 'low':
    default:
      return 'outline';
  }
};

export const getMetricTrend = (value: number, benchmark: number) => {
  if (value > benchmark) {
    return { icon: ArrowUpRight, tone: 'success' as Tone };
  }
  if (value < benchmark) {
    return { icon: ArrowDownRight, tone: 'destructive' as Tone };
  }
  return { icon: Minus, tone: 'muted' as Tone };
};
