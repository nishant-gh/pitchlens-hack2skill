'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import {
  uploadContextFiles,
  removeContextSource,
  saveManualContext,
} from '@/services/analysisService';
import type { AnalysisContextSource } from '@/types/analysis';
import { formatDistanceToNow } from 'date-fns';
import { UploadCloud, FileText, Trash2, Loader2 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, MutableRefObject } from 'react';
import { toast } from 'sonner';

const contextTypeLabels: Record<AnalysisContextSource['type'], string> = {
  pitch_deck: 'Pitch deck',
  transcript: 'Transcript',
  financials: 'Financials',
  product_demo: 'Product demo',
  custom: 'Custom',
};

const sortSources = (sources: AnalysisContextSource[]) =>
  [...sources].sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());

interface CompanyContextManagerProps {
  analysisId: string;
  initialSources: AnalysisContextSource[];
  initialManualContext?: string;
}

const dragClasses = 'border-primary/60 bg-primary/5';

export const CompanyContextManager = ({
  analysisId,
  initialSources,
  initialManualContext,
}: CompanyContextManagerProps) => {
  const [sources, setSources] = useState(() => sortSources(initialSources));
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [manualContext, setManualContext] = useState(initialManualContext ?? '');
  const [lastSavedContext, setLastSavedContext] = useState(initialManualContext ?? '');
  const [isSavingContext, setIsSavingContext] = useState(false);

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) {
        return;
      }

      const files = Array.from(fileList);
      setIsUploading(true);
      try {
        const updated = await uploadContextFiles(analysisId, files);
        setSources(sortSources(updated));
        toast.success('Context uploaded', {
          description: `${files.length} file${files.length > 1 ? 's' : ''} added to the workspace context.`,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to upload context files';
        toast.error('Upload failed', { description: message });
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [analysisId],
  );

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragging(false);
      await handleFiles(event.dataTransfer?.files ?? null);
    },
    [handleFiles],
  );

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  }, []);

  const handleSelectFiles = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      handleFiles(event.target.files);
    },
    [handleFiles],
  );

  const handleRemove = useCallback(
    async (sourceId: string) => {
      setRemovingId(sourceId);
      try {
        const updated = await removeContextSource(analysisId, sourceId);
        setSources(sortSources(updated));
        toast.success('Context removed', {
          description: 'The file will be excluded from future analysis runs.',
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to remove the selected context';
        toast.error('Remove failed', { description: message });
      } finally {
        setRemovingId(null);
      }
    },
    [analysisId],
  );

  const hasSources = sources.length > 0;
  const trimmedManualContext = manualContext.trim();
  const trimmedSavedContext = lastSavedContext.trim();
  const isSaveDisabled = isSavingContext || trimmedManualContext === trimmedSavedContext;

  const handleSaveManualContext = useCallback(async () => {
    if (isSavingContext) {
      return;
    }

    setIsSavingContext(true);
    try {
      const updated = await saveManualContext(analysisId, manualContext);
      const nextContext = updated.latestContext ?? '';
      setManualContext(nextContext);
      setLastSavedContext(nextContext);
      toast.success('Manual context saved', {
        description: 'Notes will inform the next analysis run.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save manual context';
      toast.error('Save failed', { description: message });
    } finally {
      setIsSavingContext(false);
    }
  }, [analysisId, isSavingContext, manualContext]);

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="space-y-6">
        <ContextUploadCard
          fileInputRef={fileInputRef}
          isDragging={isDragging}
          isUploading={isUploading}
          onDrop={handleDrop}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onSelectFiles={handleSelectFiles}
        />
        <ContextSourcesCard
          hasSources={hasSources}
          removingId={removingId}
          sources={sources}
          onRemove={handleRemove}
        />
      </div>

      <div className="space-y-6">
        <ManualContextCard
          isSaveDisabled={isSaveDisabled}
          isSavingContext={isSavingContext}
          lastSavedContext={lastSavedContext}
          manualContext={manualContext}
          onChange={setManualContext}
          onSave={handleSaveManualContext}
        />
        <ContextGuidelinesCard sourcesCount={sources.length} />
      </div>
    </div>
  );
};

export default CompanyContextManager;

interface ContextUploadCardProps {
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  isDragging: boolean;
  isUploading: boolean;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onSelectFiles: (event: ChangeEvent<HTMLInputElement>) => void;
}

const ContextUploadCard = ({
  fileInputRef,
  isDragging,
  isUploading,
  onDragLeave,
  onDragOver,
  onDrop,
  onSelectFiles,
}: ContextUploadCardProps) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Upload context</CardTitle>
      <CardDescription>
        Drop files that should influence future analysis runs or click to select them from your
        device.
      </CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <UploadDropzone
        fileInputRef={fileInputRef}
        isDragging={isDragging}
        isUploading={isUploading}
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
      />
      <HiddenFileInput
        fileInputRef={fileInputRef}
        isUploading={isUploading}
        onChange={onSelectFiles}
      />
      <p className="text-xs text-subtle">
        Files appear at the top of the list once uploaded. Each file is timestamped so you know
        which run ingested it.
      </p>
    </CardContent>
  </Card>
);

const UploadDropzone = ({
  fileInputRef,
  isDragging,
  isUploading,
  onDragLeave,
  onDragOver,
  onDrop,
}: {
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  isDragging: boolean;
  isUploading: boolean;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}) => (
  <div
    onDrop={onDrop}
    onDragOver={onDragOver}
    onDragLeave={onDragLeave}
    onClick={() => fileInputRef.current?.click()}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        fileInputRef.current?.click();
      }
    }}
    className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-subtle surface-card-strong p-10 text-center transition-colors ${
      isDragging ? dragClasses : ''
    }`}
  >
    <UploadCloud className="h-8 w-8 text-primary" />
    <div>
      <p className="font-medium text-foreground">Drag files here</p>
      <p className="text-sm text-subtle">
        PDFs, decks, transcripts and data exports are all supported.
      </p>
    </div>
    <Button type="button" variant="secondary" disabled={isUploading}>
      {isUploading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Uploading…
        </>
      ) : (
        'Choose files'
      )}
    </Button>
  </div>
);

const HiddenFileInput = ({
  fileInputRef,
  isUploading,
  onChange,
}: {
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  isUploading: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) => (
  <input
    ref={fileInputRef}
    type="file"
    className="hidden"
    multiple
    onChange={onChange}
    disabled={isUploading}
  />
);

interface ContextSourcesCardProps {
  hasSources: boolean;
  removingId: string | null;
  sources: AnalysisContextSource[];
  onRemove: (sourceId: string) => void;
}

const ContextSourcesCard = ({
  hasSources,
  removingId,
  sources,
  onRemove,
}: ContextSourcesCardProps) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Context sources</CardTitle>
      <CardDescription>Everything currently informing automated analysis runs.</CardDescription>
    </CardHeader>
    <CardContent>
      {hasSources ? (
        <ul className="space-y-3">
          {sources.map((source) => (
            <li key={source.id} className="rounded-lg border border-subtle surface-card-strong p-4">
              <ContextSourceRow removingId={removingId} source={source} onRemove={onRemove} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyContextSourcesState />
      )}
    </CardContent>
  </Card>
);

const ContextSourceRow = ({
  removingId,
  source,
  onRemove,
}: {
  removingId: string | null;
  source: AnalysisContextSource;
  onRemove: (sourceId: string) => void;
}) => (
  <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{source.label}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-subtle">
          <Badge variant="outline" className="capitalize">
            {contextTypeLabels[source.type]}
          </Badge>
          <span>Added {formatDistanceToNow(new Date(source.addedAt), { addSuffix: true })}</span>
          {source.owner ? <span>By {source.owner}</span> : null}
        </div>
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => onRemove(source.id)}
        disabled={removingId === source.id}
        className="shrink-0 text-destructive hover:text-destructive"
      >
        {removingId === source.id ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Removing
          </>
        ) : (
          <>
            <Trash2 className="mr-2 h-4 w-4" />
            Remove
          </>
        )}
      </Button>
    </div>
    {source.description ? <p className="text-sm text-subtle">{source.description}</p> : null}
  </div>
);

const EmptyContextSourcesState = () => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-subtle surface-card-strong p-6 text-center">
    <FileText className="h-5 w-5 text-subtle" />
    <p className="text-sm text-subtle">
      No manual context uploaded yet. Start by dragging files above—each upload appears here
      instantly.
    </p>
  </div>
);

interface ManualContextCardProps {
  isSaveDisabled: boolean;
  isSavingContext: boolean;
  lastSavedContext: string;
  manualContext: string;
  onChange: (value: string) => void;
  onSave: () => Promise<void> | void;
}

const ManualContextCard = ({
  isSaveDisabled,
  isSavingContext,
  lastSavedContext,
  manualContext,
  onChange,
  onSave,
}: ManualContextCardProps) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Manual context</CardTitle>
      <CardDescription>
        Summarise the latest operator insights to ground upcoming analysis runs.
      </CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <Textarea
        value={manualContext}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Capture qualitative observations, strategic updates, or areas to emphasise during the next run."
        className="min-h-[180px] resize-none border border-subtle-strong surface-card-strong text-foreground placeholder:text-subtle"
      />
      <div className="flex flex-col gap-2 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between">
        <span>
          {lastSavedContext
            ? 'Saved notes are automatically applied to the next refresh.'
            : 'Add notes and save them so the analyst considers them next run.'}
        </span>
        <Button
          type="button"
          size="sm"
          className="sm:w-auto"
          disabled={isSaveDisabled}
          onClick={() => {
            void onSave();
          }}
        >
          {isSavingContext ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            'Save context'
          )}
        </Button>
      </div>
    </CardContent>
  </Card>
);

const ContextGuidelinesCard = ({ sourcesCount }: { sourcesCount: number }) => (
  <Card className="surface-card text-foreground">
    <CardHeader>
      <CardTitle>Guidelines</CardTitle>
      <CardDescription>
        Keep uploads actionable so the model can ground its insights.
      </CardDescription>
    </CardHeader>
    <CardContent className="space-y-4 text-sm text-subtle">
      <ul className="space-y-2">
        <li>• Prioritise investor updates, product briefs, transcripts and KPI extracts.</li>
        <li>• Remove outdated files to prevent stale signals from influencing scoring.</li>
        <li>
          • Sensitive data is shared only within this workspace and never leaves your tenancy.
        </li>
      </ul>
      <div className="min-h-[80px] rounded-lg border border-dashed border-subtle surface-card-strong p-4 text-sm text-subtle">
        {sourcesCount
          ? `${sourcesCount} context source${sourcesCount > 1 ? 's' : ''} currently active. Remove older files if they no longer reflect the company narrative.`
          : 'No context files yet. Upload to tailor the next run.'}
      </div>
    </CardContent>
  </Card>
);
