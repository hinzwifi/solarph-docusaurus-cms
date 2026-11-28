import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

dotenv.config({path: path.join(REPO_ROOT, '.env')});

export type StorageProviderType = 'local' | 's3' | 'r2';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  repoRoot: string;
  docsDir: string;
  docusaurusBuildDir: string;
  cmsWebDistDir: string;
  dbPath: string;
  uploadsDir: string;
  allowedOrigins: string[];
  sessionTtlHours: number;
  storageProvider: StorageProviderType;
  s3: {
    bucket: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicUrl: string;
  };
  r2: {
    bucket: string;
    endpoint: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicUrl: string;
  };
}

export function loadConfig(): AppConfig {
  const providerRaw = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  const storageProvider: StorageProviderType =
    providerRaw === 's3' || providerRaw === 'r2' ? providerRaw : 'local';

  const originsRaw =
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:3000,http://localhost:4000,http://localhost:5173';

  return {
    port: Number(process.env.CMS_PORT || process.env.PORT || 4000),
    nodeEnv: process.env.NODE_ENV || 'development',
    repoRoot: REPO_ROOT,
    docsDir: path.resolve(REPO_ROOT, process.env.DOCS_DIR || 'docs'),
    docusaurusBuildDir: path.resolve(
      REPO_ROOT,
      process.env.DOCUSAURUS_BUILD_DIR || 'build',
    ),
    cmsWebDistDir: path.resolve(__dirname, '..', 'web', 'dist'),
    dbPath: path.resolve(REPO_ROOT, process.env.SQLITE_PATH || 'data/cms.db'),
    uploadsDir: path.resolve(REPO_ROOT, process.env.UPLOADS_DIR || 'uploads'),
    allowedOrigins: originsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 72)),
    storageProvider,
    s3: {
      bucket: process.env.S3_BUCKET || '',
      region: process.env.S3_REGION || 'ap-southeast-1',
      accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
      publicUrl: process.env.S3_PUBLIC_URL || '',
    },
    r2: {
      bucket: process.env.R2_BUCKET || '',
      endpoint: process.env.R2_ENDPOINT || '',
      accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
      publicUrl: process.env.R2_PUBLIC_URL || '',
    },
  };
}
