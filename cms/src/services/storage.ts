import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type {AppConfig, StorageProviderType} from '../config.js';

export interface UploadedObject {
  filename: string;
  storageKey: string;
  url: string;
  provider: StorageProviderType;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'video/mp4',
]);

export function isAllowedMimeType(mime: string): boolean {
  return ALLOWED_MIME_TYPES.has(mime.toLowerCase());
}

function sanitizeFilename(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = path
    .basename(originalName, path.extname(originalName))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = crypto.randomBytes(4).toString('hex');
  return `${base || 'file'}-${rand}${ext || '.bin'}`;
}

export class StorageService {
  private readonly config: AppConfig;
  private s3Client: S3Client | null = null;
  private r2Client: S3Client | null = null;

  constructor(config: AppConfig) {
    this.config = config;
  }

  getActiveProvider(): StorageProviderType {
    return this.config.storageProvider;
  }

  getProviderSummary(): {
    active: StorageProviderType;
    configured: Record<StorageProviderType, boolean>;
  } {
    return {
      active: this.config.storageProvider,
      configured: {
        local: true,
        s3: Boolean(
          this.config.s3.bucket &&
            this.config.s3.accessKeyId &&
            this.config.s3.secretAccessKey,
        ),
        r2: Boolean(
          this.config.r2.bucket &&
            this.config.r2.endpoint &&
            this.config.r2.accessKeyId &&
            this.config.r2.secretAccessKey,
        ),
      },
    };
  }

  private getS3Client(): S3Client {
    if (!this.s3Client) {
      this.s3Client = new S3Client({
        region: this.config.s3.region,
        credentials: {
          accessKeyId: this.config.s3.accessKeyId,
          secretAccessKey: this.config.s3.secretAccessKey,
        },
      });
    }
    return this.s3Client;
  }

  private getR2Client(): S3Client {
    if (!this.r2Client) {
      this.r2Client = new S3Client({
        region: 'auto',
        endpoint: this.config.r2.endpoint,
        credentials: {
          accessKeyId: this.config.r2.accessKeyId,
          secretAccessKey: this.config.r2.secretAccessKey,
        },
      });
    }
    return this.r2Client;
  }

  async upload(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    providerOverride?: StorageProviderType,
  ): Promise<UploadedObject> {
    const provider = providerOverride || this.config.storageProvider;
    const filename = sanitizeFilename(originalName);
    const datePrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
    const storageKey = `${datePrefix}/${filename}`;

    if (provider === 's3') {
      if (!this.config.s3.bucket || !this.config.s3.accessKeyId) {
        throw new Error('AWS S3 is not configured. Check S3_* variables in .env.');
      }
      await this.getS3Client().send(
        new PutObjectCommand({
          Bucket: this.config.s3.bucket,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType,
        }),
      );
      const baseUrl =
        this.config.s3.publicUrl ||
        `https://${this.config.s3.bucket}.s3.${this.config.s3.region}.amazonaws.com`;
      return {
        filename,
        storageKey,
        url: `${baseUrl.replace(/\/$/, '')}/${storageKey}`,
        provider: 's3',
      };
    }

    if (provider === 'r2') {
      if (
        !this.config.r2.bucket ||
        !this.config.r2.endpoint ||
        !this.config.r2.accessKeyId
      ) {
        throw new Error(
          'Cloudflare R2 is not configured. Check R2_* variables in .env.',
        );
      }
      await this.getR2Client().send(
        new PutObjectCommand({
          Bucket: this.config.r2.bucket,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType,
        }),
      );
      const baseUrl = this.config.r2.publicUrl || this.config.r2.endpoint;
      return {
        filename,
        storageKey,
        url: `${baseUrl.replace(/\/$/, '')}/${storageKey}`,
        provider: 'r2',
      };
    }

    // Local self-hosted storage
    const targetPath = path.resolve(this.config.uploadsDir, storageKey);
    if (!targetPath.startsWith(path.resolve(this.config.uploadsDir))) {
      throw new Error('Invalid storage path.');
    }
    await fs.mkdir(path.dirname(targetPath), {recursive: true});
    await fs.writeFile(targetPath, buffer);

    return {
      filename,
      storageKey,
      url: `/uploads/${storageKey}`,
      provider: 'local',
    };
  }

  async delete(
    storageKey: string,
    provider: StorageProviderType,
  ): Promise<void> {
    if (provider === 's3' && this.config.s3.bucket) {
      await this.getS3Client().send(
        new DeleteObjectCommand({
          Bucket: this.config.s3.bucket,
          Key: storageKey,
        }),
      );
      return;
    }

    if (provider === 'r2' && this.config.r2.bucket) {
      await this.getR2Client().send(
        new DeleteObjectCommand({
          Bucket: this.config.r2.bucket,
          Key: storageKey,
        }),
      );
      return;
    }

    const targetPath = path.resolve(this.config.uploadsDir, storageKey);
    if (!targetPath.startsWith(path.resolve(this.config.uploadsDir))) {
      return;
    }
    try {
      await fs.unlink(targetPath);
    } catch {
      // Ignore if file already missing
    }
  }
}
