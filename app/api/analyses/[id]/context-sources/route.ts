import { uploadContextFiles } from '../../_data/store';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const formData = await request.formData();
    const files = formData
      .getAll('files')
      .filter((value): value is File => value instanceof File && value.size > 0);

    const sources = await uploadContextFiles(id, files);
    return NextResponse.json(sources);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to upload context files';
    const status = message === 'Analysis not found' ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
