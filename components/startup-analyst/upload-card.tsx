'use client';

import type { FileItem } from './types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { FileText, Upload, XCircle } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

interface UploadCardProps {
  files: FileItem[];
  onAppendFiles: (fileList: FileList) => void;
  onRemoveFile: (id: string) => void;
}

const UploadCard = ({ files, onAppendFiles, onRemoveFile }: UploadCardProps) => {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleBrowse = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (event.target.files) {
        onAppendFiles(event.target.files);
        event.target.value = '';
      }
    },
    [onAppendFiles],
  );

  const toggleDragState = useCallback((dragging: boolean) => setIsDragActive(dragging), []);

  const handleDragEvents = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.type === 'dragenter' || event.type === 'dragover') {
        toggleDragState(true);
      }

      if (event.type === 'dragleave') {
        toggleDragState(false);
      }
    },
    [toggleDragState],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      toggleDragState(false);

      if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
        onAppendFiles(event.dataTransfer.files);
        event.dataTransfer.clearData();
      }
    },
    [onAppendFiles, toggleDragState],
  );

  const handleContainerClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="h-5 w-5" />
          Upload Materials
        </CardTitle>
        <CardDescription>Pitch decks, transcripts, financials, and updates</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          role="presentation"
          className={cn(
            'border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer drop-zone',
            { 'drop-zone--active': isDragActive },
          )}
          onDragEnter={handleDragEvents}
          onDragLeave={handleDragEvents}
          onDragOver={handleDragEvents}
          onDrop={handleDrop}
          onClick={handleContainerClick}
        >
          <input ref={inputRef} type="file" multiple className="hidden" onChange={handleBrowse} />
          <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-sm font-medium mb-1">Drop files here or click to browse</p>
          <p className="text-xs text-muted-foreground">PDF, DOC, PPT, TXT up to 50MB</p>
        </div>

        {files.length > 0 && (
          <div className="mt-4 space-y-2">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex items-center justify-between p-3 rounded-lg bg-muted"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{file.size}</p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onRemoveFile(file.id)}>
                  <XCircle className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default UploadCard;
