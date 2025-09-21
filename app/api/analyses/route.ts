import { listAnalyses } from './_data/store';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const analyses = await listAnalyses();
    return NextResponse.json(analyses);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch analyses';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
