const getEnv = (key: string) => process.env[key]?.trim() || undefined;

export const projectId =
  getEnv('PITCHLENS_GCP_PROJECT') ||
  getEnv('GCP_PROJECT') ||
  getEnv('GOOGLE_CLOUD_PROJECT') ||
  getEnv('FIREBASE_CONFIG')?.match(/"projectId"\s*:\s*"([^"]+)"/i)?.[1] ||
  'pitchlens-hackathon-2025';

export const analysesCollection = getEnv('PITCHLENS_ANALYSES_COLLECTION') || 'analyses';

export const storageBucket = getEnv('PITCHLENS_STORAGE_BUCKET') || `${projectId}-context`; // matches bucket we provisioned

export const bigQueryDataset = getEnv('PITCHLENS_BIGQUERY_DATASET') || 'analysis_workspace';

export const bigQueryTable = getEnv('PITCHLENS_BIGQUERY_TABLE') || 'analysis_runs';

export const vertexLocation = getEnv('PITCHLENS_VERTEX_LOCATION') || 'us-central1';

export const vertexModel = getEnv('PITCHLENS_VERTEX_MODEL') || 'gemini-2.5-flash';
