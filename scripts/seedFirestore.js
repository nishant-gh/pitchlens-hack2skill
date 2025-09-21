#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
const { Firestore } = require('@google-cloud/firestore');
const { Storage } = require('@google-cloud/storage');
const { BigQuery } = require('@google-cloud/bigquery');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const ensureGoogleCredentials = () => {
  const directPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (directPath) {
    const absolute = path.isAbsolute(directPath)
      ? directPath
      : path.join(process.cwd(), directPath);
    if (fsSync.existsSync(absolute)) {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = absolute;
      return absolute;
    }
  }

  const encoded = process.env.GOOGLE_APPLICATION_CREDENTIALS_BASE64;
  if (encoded) {
    const sanitized = encoded.replace(/\s+/g, '');
    const target = path.join(os.tmpdir(), 'pitchlens-gcp-credentials.json');
    if (!fsSync.existsSync(target)) {
      fsSync.writeFileSync(target, Buffer.from(sanitized, 'base64'), { mode: 0o600 });
    }
    process.env.GOOGLE_APPLICATION_CREDENTIALS = target;
    return target;
  }

  return undefined;
};

ensureGoogleCredentials();

const getEnv = (key) => {
  const value = process.env[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
};

const projectId =
  getEnv('PITCHLENS_GCP_PROJECT') ||
  getEnv('GCP_PROJECT') ||
  getEnv('GOOGLE_CLOUD_PROJECT') ||
  'pitchlens-hackathon-2025';

const companyDataDir =
  getEnv('PITCHLENS_COMPANY_DATA_DIR') || path.resolve(process.cwd(), 'company_data');
const analysesCollection = getEnv('PITCHLENS_ANALYSES_COLLECTION') || 'analyses';
const storageBucketName = getEnv('PITCHLENS_STORAGE_BUCKET') || `${projectId}-context`;
const bigQueryDataset = getEnv('PITCHLENS_BIGQUERY_DATASET') || 'analysis_workspace';
const bigQueryTableName = getEnv('PITCHLENS_BIGQUERY_TABLE') || 'analysis_runs';
const dryRun = (getEnv('PITCHLENS_SEED_DRY_RUN') || '').toLowerCase() === 'true';

const firestore = new Firestore({
  projectId,
  ignoreUndefinedProperties: true,
});
const storage = new Storage({ projectId });
const bigQuery = new BigQuery({ projectId });

const analysesRef = firestore.collection(analysesCollection);

const slugify = (value) =>
  value
    .toString()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

const readCompanyFolders = async () => {
  const dirEntries = await fs.readdir(companyDataDir, { withFileTypes: true });
  return dirEntries.filter((entry) => entry.isDirectory());
};

const parseCompanyName = (rawName) => {
  const parts = rawName.split('.');
  if (parts.length > 1) {
    return parts.slice(1).join('.').trim();
  }
  return rawName.trim();
};

const generateBaselineReport = (companyName) => ({
  headline: `${companyName} baseline analysis`,
  narrative:
    'Seeded portfolio entry generated from available founder materials. Refresh the analysis to incorporate up-to-date signals.',
  sections: [
    {
      id: 'growth-outlook',
      title: 'Growth outlook',
      summary:
        'Initial qualitative review of uploaded pitch materials. Update this section after running a full AI analysis.',
      insights: ['Pipeline seeded automatically', 'Awaiting first operator-led analysis run'],
    },
  ],
});

const defaultRisk = {
  id: 'seed-risk',
  title: 'Pending AI assessment',
  category: 'market',
  severity: 'medium',
  impact: 5,
  probability: 5,
  mitigation: 'Run an AI analysis to replace seeded placeholder risk.',
};

const defaultMarketData = {
  tam: 5_000_000_000,
  sam: 1_000_000_000,
  som: 150_000_000,
  growthRate: 25,
  marketPosition: 50,
};

const defaultTeamData = {
  teamStrength: 6.5,
  experienceYearsAvg: 5,
  foundersCount: 2,
  gaps: ['Seeded data: validate executive depth'],
};

const formatFileSize = (bytes) => {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

const sanitizeFileName = (fileName) => fileName.replace(/[^a-zA-Z0-9._-]+/g, '-');

const uploadContextFiles = async ({ companyId, companyName, folderPath }) => {
  const bucket = storage.bucket(storageBucketName);
  const [bucketExists] = await bucket.exists();
  if (!bucketExists) {
    throw new Error(`Storage bucket ${storageBucketName} not found`);
  }

  const files = await fs.readdir(folderPath, { withFileTypes: true });
  const uploads = files.filter((entry) => entry.isFile());

  const timestamp = Date.now();
  const contextSources = [];

  for (const [index, entry] of uploads.entries()) {
    const filePath = path.join(folderPath, entry.name);
    const fileStat = await fs.stat(filePath);
    const fileName = sanitizeFileName(entry.name);
    const destination = path.posix.join(
      'analyses',
      companyId,
      'context',
      `${timestamp}-${fileName}`,
    );

    if (!dryRun) {
      await bucket.upload(filePath, {
        destination,
        resumable: false,
        metadata: {
          contentType: undefined,
          metadata: {
            analysisId: companyId,
            originalName: entry.name,
            source: 'seed-script',
          },
        },
      });
    }

    contextSources.push({
      id: `seed-${timestamp}-${index}-${fileName}`,
      label: entry.name,
      type: 'custom',
      description: `Seeded upload (${formatFileSize(fileStat.size)})`,
      owner: 'Seed script',
      addedAt: new Date(timestamp + index).toISOString(),
      storagePath: destination,
      sizeBytes: fileStat.size,
    });
  }

  console.log(`→ Uploaded ${contextSources.length} context file(s) for ${companyName}`);
  return contextSources;
};

const seedAnalysis = async ({ companyId, companyName, index, contextSources }) => {
  const uploadDate = new Date(Date.now() - index * 86_400_000).toISOString();
  const investmentScore = 60 + Math.round(Math.random() * 20);

  const analysis = {
    id: companyId,
    companyName,
    uploadDate,
    status: 'complete',
    investmentScore,
    risks: [defaultRisk],
    marketData: defaultMarketData,
    teamData: defaultTeamData,
    competitors: [],
    report: generateBaselineReport(companyName),
    contextSources,
    dealNote: 'Seeded portfolio entry awaiting first AI analysis run.',
  };

  if (dryRun) {
    console.log(`[dry-run] Would write Firestore doc ${companyId}`);
    return analysis;
  }

  await analysesRef.doc(companyId).set(analysis, { merge: true });
  console.log(`✓ Seeded Firestore doc: ${companyId}`);
  return analysis;
};

const seedBigQuery = async (analysis) => {
  try {
    const dataset = bigQuery.dataset(bigQueryDataset);
    const table = dataset.table(bigQueryTableName);
    const rows = [
      {
        analysisId: analysis.id,
        runAt: new Date().toISOString(),
        investmentScore: analysis.investmentScore,
      },
    ];
    if (dryRun) {
      console.log(`[dry-run] Would insert BigQuery row for ${analysis.id}`);
      return;
    }
    await table.insert(rows);
    console.log(`✓ Recorded seed run in BigQuery for ${analysis.id}`);
  } catch (error) {
    console.warn(
      `⚠️  Failed to insert BigQuery row for ${analysis.id}:`,
      error instanceof Error ? error.message : error,
    );
  }
};

const main = async () => {
  try {
    await fs.access(companyDataDir);
  } catch (error) {
    console.error(
      `company_data directory not found at ${companyDataDir}`,
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
    return;
  }

  const folders = await readCompanyFolders();
  if (!folders.length) {
    console.log('No company folders found to seed.');
    return;
  }

  console.log(`Seeding ${folders.length} companies into Firestore project ${projectId}`);

  for (const [index, folder] of folders.entries()) {
    const folderPath = path.join(companyDataDir, folder.name);
    const companyName = parseCompanyName(folder.name);
    const seedId = slugify(companyName) || `company-${crypto.randomUUID()}`;

    const contextSources = await uploadContextFiles({
      companyId: seedId,
      companyName,
      folderPath,
    });

    const seededAnalysis = await seedAnalysis({
      companyId: seedId,
      companyName,
      index,
      contextSources,
    });

    await seedBigQuery(seededAnalysis);
  }

  console.log('Seeding complete.');
};

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exitCode = 1;
});
