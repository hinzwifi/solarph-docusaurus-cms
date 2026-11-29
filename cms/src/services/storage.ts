import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import type {AppConfig, StorageProviderType} from '../config.js';

export interface UploadedObject {
  filename: string;
  storageKey: string;
  url: string;
  thumbUrl: string;
  provider: StorageProviderType;
  mimeType: string;
  sizeBytes: number;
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

/**
 * #12 Magic-byte file signature check to block spoofed MIME headers.
 */
export function verifyFileSignature(buffer: Buffer, mime: string): boolean {
  const m = mime.toLowerCase();
  if (buffer.length < 4) {
    return m === 'text/plain' || m === 'text/markdown';
  }
  if (m === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (m === 'image/jpeg' || m === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (m === 'image/gif') {
    const hdr = buffer.subarray(0, 6).toString('ascii');
    return hdr === 'GIF87a' || hdr === 'GIF89a';
  }
  if (m === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (m === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (m === 'video/mp4') {
    return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (m === 'image/svg+xml') {
    const head = buffer.subarray(0, 512).toString('utf8').trimStart();
    return head.includes('<svg') || head.startsWith('<?xml');
  }
  if (m === 'text/plain' || m === 'text/markdown') {
    // Reject binary NUL bytes in text files
    return !buffer.subarray(0, Math.min(buffer.length, 4096)).includes(0x00);
  }
  return false;
}

/**
 * #12 Strip active scripts, foreignObject, inline event handlers, and javascript: URIs from SVG uploads.
 */
export function sanitizeSvgBuffer(buffer: Buffer): Buffer {
  let svg = buffer.toString('utf8');
  svg = svg.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  svg = svg.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '');
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  svg = svg.replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
  return Buffer.from(svg, 'utf8');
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

  applyRuntimeOverrides(overrides: {
    storageProvider?: StorageProviderType;
    s3?: Partial<AppConfig['s3']>;
    r2?: Partial<AppConfig['r2']>;
  }): void {
    if (overrides.storageProvider) {
      this.config.storageProvider = overrides.storageProvider;
    }
    if (overrides.s3) {
      this.config.s3 = {...this.config.s3, ...overrides.s3};
      this.s3Client = null;
    }
    if (overrides.r2) {
      this.config.r2 = {...this.config.r2, ...overrides.r2};
      this.r2Client = null;
    }
  }

  getSafeConfig(): {
    storageProvider: StorageProviderType;
    s3: {
      bucket: string;
      region: string;
      endpoint: string;
      forcePathStyle: boolean;
      publicUrl: string;
      hasCredentials: boolean;
    };
    r2: {
      bucket: string;
      endpoint: string;
      publicUrl: string;
      hasCredentials: boolean;
    };
  } {
    return {
      storageProvider: this.config.storageProvider,
      s3: {
        bucket: this.config.s3.bucket,
        region: this.config.s3.region,
        endpoint: this.config.s3.endpoint,
        forcePathStyle: this.config.s3.forcePathStyle,
        publicUrl: this.config.s3.publicUrl,
        hasCredentials: Boolean(
          this.config.s3.accessKeyId && this.config.s3.secretAccessKey,
        ),
      },
      r2: {
        bucket: this.config.r2.bucket,
        endpoint: this.config.r2.endpoint,
        publicUrl: this.config.r2.publicUrl,
        hasCredentials: Boolean(
          this.config.r2.accessKeyId && this.config.r2.secretAccessKey,
        ),
      },
    };
  }

  async testConnection(
    provider: 's3' | 'r2',
  ): Promise<{ok: boolean; detail: string}> {
    try {
      if (provider === 's3') {
        if (!this.config.s3.bucket || !this.config.s3.accessKeyId) {
          return {ok: false, detail: 'S3 bucket and credentials are required.'};
        }
        await this.getS3Client().send(
          new HeadBucketCommand({Bucket: this.config.s3.bucket}),
        );
        return {
          ok: true,
          detail: `Connected to S3 bucket "${this.config.s3.bucket}"${this.config.s3.endpoint ? ` (${this.config.s3.endpoint})` : ''}.`,
        };
      }
      if (!this.config.r2.bucket || !this.config.r2.endpoint || !this.config.r2.accessKeyId) {
        return {ok: false, detail: 'R2 bucket, endpoint, and credentials are required.'};
      }
      await this.getR2Client().send(
        new HeadBucketCommand({Bucket: this.config.r2.bucket}),
      );
      return {ok: true, detail: `Connected to R2 bucket "${this.config.r2.bucket}".`};
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : 'S3 connection test failed.',
      };
    }
  }

  async uploadBackupArchive(
    filePath: string,
    filename: string,
    provider: 's3' | 'r2' = this.config.storageProvider === 'r2' ? 'r2' : 's3',
  ): Promise<{ok: boolean; key: string; detail: string}> {
    const body = await fs.readFile(filePath);
    const key = `backups/${filename}`;
    if (provider === 'r2') {
      if (!this.config.r2.bucket || !this.config.r2.endpoint || !this.config.r2.accessKeyId) {
        throw new Error('Cloudflare R2 is not configured.');
      }
      await this.getR2Client().send(
        new PutObjectCommand({
          Bucket: this.config.r2.bucket,
          Key: key,
          Body: body,
          ContentType: 'application/gzip',
        }),
      );
      return {ok: true, key, detail: `Uploaded ${filename} to R2 (${key}).`};
    }
    if (!this.config.s3.bucket || !this.config.s3.accessKeyId) {
      throw new Error('S3 storage is not configured.');
    }
    await this.getS3Client().send(
      new PutObjectCommand({
        Bucket: this.config.s3.bucket,
        Key: key,
        Body: body,
        ContentType: 'application/gzip',
      }),
    );
    return {ok: true, key, detail: `Uploaded ${filename} to S3 (${key}).`};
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
        region: this.config.s3.region || 'us-east-1',
        ...(this.config.s3.endpoint
          ? {
              endpoint: this.config.s3.endpoint,
              forcePathStyle: this.config.s3.forcePathStyle,
            }
          : {}),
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
    if (!verifyFileSignature(buffer, mimeType)) {
      throw new Error(`File signature does not match declared type (${mimeType}).`);
    }

    const provider = providerOverride || this.config.storageProvider;
    let finalBuffer =
      mimeType.toLowerCase() === 'image/svg+xml' ? sanitizeSvgBuffer(buffer) : buffer;
    let finalMime = mimeType;
    let finalName = originalName;

    // Auto-optimize raster PNG/JPEG/WebP uploads: strip EXIF via rotate() and convert to WebP (max 1600px wide) + 400px mobile thumb
    let thumbBuffer: Buffer | null = null;
    if (
      mimeType === 'image/png' ||
      mimeType === 'image/jpeg' ||
      mimeType === 'image/jpg' ||
      mimeType === 'image/webp'
    ) {
      try {
        finalBuffer = await sharp(buffer)
          .rotate()
          .resize({width: 1600, withoutEnlargement: true})
          .webp({quality: 82})
          .toBuffer();
        thumbBuffer = await sharp(buffer)
          .rotate()
          .resize({width: 400, withoutEnlargement: true})
          .webp({quality: 75})
          .toBuffer();
        finalMime = 'image/webp';
        finalName = originalName.replace(/\.(png|jpe?g|webp)$/i, '.webp');
      } catch {
        // Fallback to original buffer if image cannot be decoded
        finalBuffer = buffer;
        thumbBuffer = null;
        finalMime = mimeType;
        finalName = originalName;
      }
    }

    const filename = sanitizeFilename(finalName);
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
          Body: finalBuffer,
          ContentType: finalMime,
        }),
      );
      const baseUrl =
        this.config.s3.publicUrl ||
        (this.config.s3.endpoint
          ? `${this.config.s3.endpoint.replace(/\/$/, '')}/${this.config.s3.bucket}`
          : `https://${this.config.s3.bucket}.s3.${this.config.s3.region}.amazonaws.com`);
      const fullUrl = `${baseUrl.replace(/\/$/, '')}/${storageKey}`;
      return {
        filename,
        storageKey,
        url: fullUrl,
        thumbUrl: fullUrl,
        provider: 's3',
        mimeType: finalMime,
        sizeBytes: finalBuffer.length,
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
          Body: finalBuffer,
          ContentType: finalMime,
        }),
      );
      const baseUrl = this.config.r2.publicUrl || this.config.r2.endpoint;
      const fullUrl = `${baseUrl.replace(/\/$/, '')}/${storageKey}`;
      return {
        filename,
        storageKey,
        url: fullUrl,
        thumbUrl: fullUrl,
        provider: 'r2',
        mimeType: finalMime,
        sizeBytes: finalBuffer.length,
      };
    }

    // Local self-hosted storage
    const targetPath = path.resolve(this.config.uploadsDir, storageKey);
    if (!targetPath.startsWith(path.resolve(this.config.uploadsDir))) {
      throw new Error('Invalid storage path.');
    }
    await fs.mkdir(path.dirname(targetPath), {recursive: true});
    await fs.writeFile(targetPath, finalBuffer);

    let thumbUrl = `/uploads/${storageKey}`;
    if (thumbBuffer) {
      const thumbKey = `${datePrefix}/thumb-${filename}`;
      const thumbPath = path.resolve(this.config.uploadsDir, thumbKey);
      if (thumbPath.startsWith(path.resolve(this.config.uploadsDir))) {
        await fs.writeFile(thumbPath, thumbBuffer);
        thumbUrl = `/uploads/${thumbKey}`;
      }
    }

    return {
      filename,
      storageKey,
      url: `/uploads/${storageKey}`,
      thumbUrl,
      provider: 'local',
      mimeType: finalMime,
      sizeBytes: finalBuffer.length,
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
    // Also remove local thumbnail if present
    const dir = path.dirname(storageKey);
    const base = path.basename(storageKey);
    const thumbPath = path.resolve(this.config.uploadsDir, dir, `thumb-${base}`);
    if (thumbPath.startsWith(path.resolve(this.config.uploadsDir))) {
      try {
        await fs.unlink(thumbPath);
      } catch {
        // Ignore if thumb missing
      }
    }
  }
}
