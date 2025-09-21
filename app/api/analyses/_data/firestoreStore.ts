import { generateVertexAnalysis } from './ai';
import {
  analysesCollection,
  bigQueryDataset,
  bigQueryTable,
  projectId,
  storageBucket,
} from './config';
import { ensureGoogleCredentials } from '@/lib/googleCredentials';
import type { Analysis, AnalysisContextSource } from '@/types/analysis';
import { BigQuery } from '@google-cloud/bigquery';
import { Firestore } from '@google-cloud/firestore';
import { Storage } from '@google-cloud/storage';
import path from 'node:path';

ensureGoogleCredentials();

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const normalizeAnalysis = (analysis: Analysis): Analysis => ({
  ...analysis,
  contextSources: analysis.contextSources ?? [],
  competitors: analysis.competitors ?? [],
  risks: analysis.risks ?? [],
});

const sanitizeFileName = (fileName: string) => fileName.replace(/[^a-zA-Z0-9._-]+/g, '-');

const formatFileSize = (bytes: number) => {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const size = bytes / 1024 ** index;
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

const firestoreClient = new Firestore({
  projectId,
  ignoreUndefinedProperties: true,
});
const storageClient = new Storage({ projectId });
const bigQueryClient = new BigQuery({ projectId });

const analysesRef = firestoreClient.collection(analysesCollection);

const getStorageBucket = async () => {
  const bucket = storageClient.bucket(storageBucket);
  const [exists] = await bucket.exists();
  if (!exists) {
    throw new Error(`Storage bucket ${storageBucket} not found`);
  }
  return bucket;
};

const getBigQueryTable = async () => {
  const dataset = bigQueryClient.dataset(bigQueryDataset);
  const [datasetExists] = await dataset.exists();
  if (!datasetExists) {
    throw new Error(`BigQuery dataset ${bigQueryDataset} not found`);
  }
  const table = dataset.table(bigQueryTable);
  const [tableExists] = await table.exists();
  if (!tableExists) {
    throw new Error(`BigQuery table ${bigQueryDataset}.${bigQueryTable} not found`);
  }
  return table;
};

const convertDocToAnalysis = (
  id: string,
  data?: FirebaseFirestore.DocumentData,
): Analysis | null => {
  if (!data) return null;
  return normalizeAnalysis({
    id,
    companyName: data.companyName,
    uploadDate: data.uploadDate,
    status: data.status,
    investmentScore: data.investmentScore,
    risks: data.risks ?? [],
    marketData: data.marketData,
    teamData: data.teamData,
    competitors: data.competitors ?? [],
    latestContext: data.latestContext,
    report: data.report,
    contextSources: data.contextSources ?? [],
    dealNote: data.dealNote,
    advancedBenchmarking: data.advancedBenchmarking,
  });
};

const recordRunInBigQuery = async (analysis: Analysis) => {
  try {
    const table = await getBigQueryTable();
    await table.insert({
      analysisId: analysis.id,
      runAt: new Date().toISOString(),
      investmentScore: analysis.investmentScore,
    });
  } catch (error) {
    console.error('Failed to insert analysis run in BigQuery', error);
  }
};

export const firestoreStore = {
  async listAnalyses(): Promise<Analysis[]> {
    const snapshot = await analysesRef.get();
    return snapshot.docs
      .map((doc) => convertDocToAnalysis(doc.id, doc.data()))
      .filter((analysis): analysis is Analysis => Boolean(analysis));
  },

  async getAnalysisById(id: string): Promise<Analysis | null> {
    const doc = await analysesRef.doc(id).get();
    return convertDocToAnalysis(id, doc.data());
  },

  async runAnalysis(id: string, context?: string): Promise<Analysis> {
    const updated = await firestoreClient.runTransaction(async (transaction) => {
      const ref = analysesRef.doc(id);
      const snap = await transaction.get(ref);
      const baseline = convertDocToAnalysis(id, snap.data());
      if (!baseline) {
        throw new Error('Analysis not found');
      }

      const trimmedInput = context?.trim();
      const baselineContext = baseline.latestContext?.trim();
      const manualContextToApply =
        trimmedInput !== undefined ? (trimmedInput ? trimmedInput : undefined) : baselineContext;

      let report = baseline.report;

      if (!report) {
        report = {
          headline: 'Baseline analysis generated',
          narrative: manualContextToApply
            ? 'Baseline analysis completed with operator-supplied context.'
            : 'Baseline analysis generated automatically using connected data sources.',
          sections: manualContextToApply
            ? [
                {
                  id: 'manual-context',
                  title: 'Manual context applied',
                  summary: 'Operator-provided notes were ingested for this run.',
                  insights: [manualContextToApply],
                },
              ]
            : [],
        };
      } else if (manualContextToApply) {
        report = {
          ...report,
          narrative:
            trimmedInput && trimmedInput.length > 0
              ? `${report.narrative} Operator insight captured: “${manualContextToApply}”.`
              : report.narrative,
          sections: [
            ...report.sections.filter((section) => section.id !== 'manual-context'),
            {
              id: 'manual-context',
              title: 'Manual context applied',
              summary:
                trimmedInput && trimmedInput.length > 0
                  ? 'Most recent operator insights influencing this analysis run.'
                  : 'Saved operator insights influencing this analysis run.',
              insights: [manualContextToApply],
            },
          ],
        };
      } else if (report) {
        report = {
          ...report,
          sections: report.sections.filter((section) => section.id !== 'manual-context'),
        };
      }

      const now = new Date().toISOString();

      const fallbackScore = clamp(
        baseline.investmentScore + Math.round((Math.random() - 0.5) * 8),
        0,
        100,
      );

      const aiResult = await generateVertexAnalysis(baseline, {
        manualContext: manualContextToApply,
        runContext: trimmedInput,
        enableWebSearch: true,
      });

      const investmentScore = clamp(
        typeof aiResult?.investmentScore === 'number'
          ? Math.round(aiResult.investmentScore)
          : fallbackScore,
        0,
        100,
      );

      const marketData = {
        ...baseline.marketData,
        ...(aiResult?.marketMetrics?.growthRate !== undefined
          ? {
              growthRate: clamp(Math.round(aiResult.marketMetrics.growthRate), 0, 100),
            }
          : {}),
        ...(aiResult?.marketMetrics?.marketPosition !== undefined
          ? {
              marketPosition: clamp(Math.round(aiResult.marketMetrics.marketPosition), 0, 100),
            }
          : {}),
        ...(aiResult?.marketMetrics?.tam !== undefined
          ? {
              tam: Math.max(0, Math.round(aiResult.marketMetrics.tam)),
            }
          : {}),
        ...(aiResult?.marketMetrics?.sam !== undefined
          ? {
              sam: Math.max(0, Math.round(aiResult.marketMetrics.sam)),
            }
          : {}),
        ...(aiResult?.marketMetrics?.som !== undefined
          ? {
              som: Math.max(0, Math.round(aiResult.marketMetrics.som)),
            }
          : {}),
      };

      const teamData = {
        ...baseline.teamData,
        ...(aiResult?.teamMetrics?.teamStrength !== undefined
          ? {
              teamStrength: Number(clamp(aiResult.teamMetrics.teamStrength, 0, 10).toFixed(1)),
            }
          : {}),
      };

      const updatedReport = aiResult?.report ?? report;
      const updatedRisks =
        aiResult?.risks && aiResult.risks.length > 0 ? aiResult.risks : baseline.risks;
      const updatedCompetitors =
        aiResult?.competitors && aiResult.competitors.length > 0
          ? aiResult.competitors
          : baseline.competitors;
      const dealNote = aiResult?.dealNote ?? baseline.dealNote;

      const existingAdvanced = baseline.advancedBenchmarking;
      const updatedFinancialMultiples = existingAdvanced?.financialMultiples.map((multiple) => {
        const jitterRange = multiple.unit === '%' ? 6 : 0.8;
        const rawValue = multiple.companyValue + (Math.random() - 0.5) * jitterRange;
        const companyValue =
          multiple.unit === '%'
            ? clamp(Math.round(rawValue), 0, 200)
            : Number(Math.max(0, rawValue).toFixed(1));

        return {
          ...multiple,
          companyValue,
        };
      });

      const updatedHiringVelocity = existingAdvanced?.hiringVelocity
        ? {
            ...existingAdvanced.hiringVelocity,
            trailingNinetyDayHires: Math.max(
              0,
              existingAdvanced.hiringVelocity.trailingNinetyDayHires +
                Math.round((Math.random() - 0.5) * 4),
            ),
            previousNinetyDayHires: Math.max(
              0,
              existingAdvanced.hiringVelocity.previousNinetyDayHires +
                Math.round((Math.random() - 0.5) * 3),
            ),
            averageTimeToFillDays: Math.max(
              14,
              Math.round(
                existingAdvanced.hiringVelocity.averageTimeToFillDays + (Math.random() - 0.5) * 6,
              ),
            ),
            openRoles: Math.max(
              0,
              existingAdvanced.hiringVelocity.openRoles + Math.round((Math.random() - 0.5) * 2),
            ),
          }
        : undefined;

      const updatedAnalysis: Analysis = {
        ...baseline,
        status: 'complete',
        uploadDate: now,
        investmentScore,
        marketData,
        teamData,
        competitors: updatedCompetitors,
        latestContext:
          trimmedInput !== undefined
            ? trimmedInput && trimmedInput.length > 0
              ? trimmedInput
              : undefined
            : baseline.latestContext,
        report: updatedReport,
        risks: updatedRisks,
        dealNote,
        advancedBenchmarking: existingAdvanced
          ? {
              ...existingAdvanced,
              financialMultiples: updatedFinancialMultiples ?? [],
              hiringVelocity: updatedHiringVelocity ?? existingAdvanced.hiringVelocity,
              tractionSignals: existingAdvanced.tractionSignals ?? [],
            }
          : undefined,
      };

      transaction.set(ref, updatedAnalysis, { merge: true });
      return updatedAnalysis;
    });

    void recordRunInBigQuery(updated);

    return updated;
  },

  async uploadContextFiles(id: string, files: File[]): Promise<AnalysisContextSource[]> {
    if (!files.length) {
      const analysis = await this.getAnalysisById(id);
      return analysis?.contextSources ?? [];
    }

    const bucket = await getStorageBucket();
    const timestamp = Date.now();

    return firestoreClient.runTransaction(async (transaction) => {
      const ref = analysesRef.doc(id);
      const snap = await transaction.get(ref);
      const baseline = convertDocToAnalysis(id, snap.data());
      if (!baseline) {
        throw new Error('Analysis not found');
      }

      const uploadedSources: AnalysisContextSource[] = [];

      await Promise.all(
        files.map(async (file, order) => {
          const buffer = Buffer.from(await file.arrayBuffer());
          const fileName = sanitizeFileName(file.name);
          const objectPath = path.posix.join('analyses', id, 'context', `${timestamp}-${fileName}`);
          const storageFile = bucket.file(objectPath);

          await storageFile.save(buffer, {
            contentType: file.type || 'application/octet-stream',
            resumable: false,
            metadata: {
              metadata: {
                analysisId: id,
                originalName: file.name,
              },
            },
          });

          const source: AnalysisContextSource = {
            id: `storage-${timestamp}-${order}-${fileName}`,
            label: file.name,
            type: 'custom',
            description: `Uploaded file (${formatFileSize(file.size)})`,
            owner: 'Workspace upload',
            addedAt: new Date(timestamp + order).toISOString(),
            storagePath: objectPath,
            sizeBytes: file.size,
            contentType: file.type || 'application/octet-stream',
          };

          uploadedSources.push(source);
        }),
      );

      const updated: Analysis = {
        ...baseline,
        contextSources: [...uploadedSources, ...baseline.contextSources],
      };

      transaction.set(ref, { contextSources: updated.contextSources }, { merge: true });

      return updated.contextSources;
    });
  },

  async removeContextSource(
    analysisId: string,
    sourceId: string,
  ): Promise<AnalysisContextSource[]> {
    const bucket = await getStorageBucket();

    return firestoreClient.runTransaction(async (transaction) => {
      const ref = analysesRef.doc(analysisId);
      const snap = await transaction.get(ref);
      const baseline = convertDocToAnalysis(analysisId, snap.data());
      if (!baseline) {
        throw new Error('Analysis not found');
      }

      const sourceToRemove = baseline.contextSources.find((source) => source.id === sourceId);
      const updatedSources = baseline.contextSources.filter((source) => source.id !== sourceId);

      transaction.set(ref, { contextSources: updatedSources }, { merge: true });

      if (sourceToRemove?.storagePath) {
        void bucket
          .file(sourceToRemove.storagePath)
          .delete()
          .catch((error) => console.error('Failed to delete context file', error));
      }

      return updatedSources;
    });
  },

  async saveManualContext(id: string, context: string): Promise<Analysis> {
    return firestoreClient.runTransaction(async (transaction) => {
      const ref = analysesRef.doc(id);
      const snap = await transaction.get(ref);
      const baseline = convertDocToAnalysis(id, snap.data());
      if (!baseline) {
        throw new Error('Analysis not found');
      }

      const trimmed = context.trim();
      const latestContext = trimmed.length > 0 ? trimmed : undefined;

      const updated: Analysis = {
        ...baseline,
        latestContext,
      };

      transaction.set(ref, { latestContext }, { merge: true });

      return updated;
    });
  },
};

export type FirestoreStore = typeof firestoreStore;
