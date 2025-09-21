import { runAnalysis } from '../../_data/store';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const payload = await request.json().catch(() => ({}));
    const contextInput = typeof payload?.context === 'string' ? payload.context : undefined;
    const analysis = await runAnalysis(id, contextInput);
    return NextResponse.json(analysis);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to run analysis';
    const status = message === 'Analysis not found' ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
