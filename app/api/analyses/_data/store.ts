import { firestoreStore } from './firestoreStore';
import type { Analysis, AnalysisContextSource } from '@/types/analysis';

const selectStore = async () => firestoreStore;

export const listAnalyses = async (): Promise<Analysis[]> => {
  const store = await selectStore();
  return store.listAnalyses();
};

export const getAnalysisById = async (id: string): Promise<Analysis | null> => {
  const store = await selectStore();
  return store.getAnalysisById(id);
};

export const runAnalysis = async (id: string, context?: string): Promise<Analysis> => {
  const store = await selectStore();
  return store.runAnalysis(id, context);
};

export const uploadContextFiles = async (
  id: string,
  files: File[],
): Promise<AnalysisContextSource[]> => {
  const store = await selectStore();
  return store.uploadContextFiles(id, files);
};

export const removeContextSource = async (
  analysisId: string,
  sourceId: string,
): Promise<AnalysisContextSource[]> => {
  const store = await selectStore();
  return store.removeContextSource(analysisId, sourceId);
};

export const saveManualContext = async (id: string, context: string): Promise<Analysis> => {
  const store = await selectStore();
  return store.saveManualContext(id, context);
};
