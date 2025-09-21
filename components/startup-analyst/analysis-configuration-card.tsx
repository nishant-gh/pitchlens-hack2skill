'use client';

import type { Weights } from './types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import {
  Activity,
  Building2,
  Cpu,
  Globe,
  Loader2,
  Shield,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';

interface AnalysisConfigurationCardProps {
  weights: Weights;
  onUpdateWeights: (updatedWeights: Weights) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  canRunAnalysis: boolean;
}

const sliderConfig = [
  {
    key: 'market' as const,
    label: 'Market Opportunity',
    icon: Globe,
  },
  {
    key: 'team' as const,
    label: 'Team Strength',
    icon: Users,
  },
  {
    key: 'product' as const,
    label: 'Product/Technology',
    icon: Cpu,
  },
  {
    key: 'traction' as const,
    label: 'Traction & Metrics',
    icon: TrendingUp,
  },
];

const highlightConfig = [
  {
    icon: Target,
    label: 'Analysis Type',
    value: 'Series A Focus',
    surfaceClass: 'surface-info',
    iconClass: 'text-info',
  },
  {
    icon: Building2,
    label: 'Sector',
    value: 'B2B SaaS',
    surfaceClass: 'surface-accent',
    iconClass: 'text-primary',
  },
  {
    icon: Shield,
    label: 'Risk Tolerance',
    value: 'Moderate',
    surfaceClass: 'surface-success',
    iconClass: 'text-success',
  },
];

const AnalysisConfigurationCard = ({
  weights,
  onUpdateWeights,
  onRunAnalysis,
  isAnalyzing,
  canRunAnalysis,
}: AnalysisConfigurationCardProps) => {
  const handleSliderChange = (key: keyof Weights) => (value: number[]) => {
    onUpdateWeights({ ...weights, [key]: value[0] });
  };

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          Analysis Configuration
        </CardTitle>
        <CardDescription>Customize evaluation criteria and weightings</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {sliderConfig.map(({ key, label, icon: Icon }) => (
            <div key={key} className="space-y-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{label}</span>
                </div>
                <span className="text-sm font-semibold text-primary">{weights[key]}%</span>
              </div>
              <Slider
                value={[weights[key]]}
                onValueChange={handleSliderChange(key)}
                max={100}
                step={5}
              />
            </div>
          ))}
        </div>

        <Separator />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {highlightConfig.map(({ icon: Icon, label, value, surfaceClass, iconClass }) => (
            <div key={label} className={`flex items-center gap-3 p-3 rounded-lg ${surfaceClass}`}>
              <Icon className={`h-5 w-5 ${iconClass}`} />
              <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-sm font-semibold">{value}</p>
              </div>
            </div>
          ))}
        </div>

        <Button
          className="w-full"
          size="lg"
          onClick={onRunAnalysis}
          disabled={!canRunAnalysis || isAnalyzing}
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Analyzing startup data...
            </>
          ) : (
            <>
              <Activity className="mr-2 h-4 w-4" />
              Generate Investment Analysis
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
};

export default AnalysisConfigurationCard;
