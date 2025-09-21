import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let resolvedCredentialsPath: string | undefined;

const normalizePath = (inputPath: string) =>
  path.isAbsolute(inputPath) ? inputPath : path.join(process.cwd(), inputPath);

const decodeBase64Credentials = (encoded: string) => {
  const sanitized = encoded.replace(/\s+/g, '');
  const targetPath = path.join(os.tmpdir(), 'pitchlens-gcp-credentials.json');

  if (!fs.existsSync(targetPath)) {
    const buffer = Buffer.from(sanitized, 'base64');
    fs.writeFileSync(targetPath, buffer, { mode: 0o600 });
  }

  return targetPath;
};

export const ensureGoogleCredentials = (): string | undefined => {
  if (resolvedCredentialsPath) {
    return resolvedCredentialsPath;
  }

  const filePath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (filePath) {
    const normalized = normalizePath(filePath);
    if (fs.existsSync(normalized)) {
      resolvedCredentialsPath = normalized;
      process.env.GOOGLE_APPLICATION_CREDENTIALS = normalized;
      return resolvedCredentialsPath;
    }
  }

  const encoded = process.env.GOOGLE_APPLICATION_CREDENTIALS_BASE64;
  if (encoded) {
    try {
      resolvedCredentialsPath = decodeBase64Credentials(encoded);
      process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedCredentialsPath;
      return resolvedCredentialsPath;
    } catch (error) {
      console.error('Failed to decode GOOGLE_APPLICATION_CREDENTIALS_BASE64', error);
      resolvedCredentialsPath = undefined;
    }
  }

  return undefined;
};
