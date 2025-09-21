import { removeContextSource } from '../../../_data/store';
import { NextRequest, NextResponse } from 'next/server';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; sourceId: string }> },
) {
  const { id, sourceId } = await params;

  try {
    const sources = await removeContextSource(id, sourceId);
    return NextResponse.json(sources);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to remove context source';
    const status = message === 'Analysis not found' ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
