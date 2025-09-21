export function getScoreColor(score: number) {
  if (score >= 70) return 'text-success';
  if (score >= 40) return 'text-warning';
  return 'text-destructive';
}

export function getScoreLabel(score: number) {
  if (score >= 70) return 'Strong';
  if (score >= 40) return 'Moderate';
  return 'Needs Work';
}
