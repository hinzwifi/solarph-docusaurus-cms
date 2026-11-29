import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ENC_PREFIX = 'enc:v1:';

export class SecretBox {
  private readonly key: Buffer;

  constructor(dbPath: string, envKey = process.env.CMS_ENCRYPTION_KEY || '') {
    if (envKey.trim().length >= 16) {
      this.key = crypto.scryptSync(envKey.trim(), 'docusaurus-cms-v1', 32);
      return;
    }

    if (dbPath === ':memory:') {
      this.key = crypto.randomBytes(32);
      return;
    }

    const keyPath = path.join(path.dirname(dbPath), '.master.key');
    fs.mkdirSync(path.dirname(keyPath), {recursive: true});
    if (fs.existsSync(keyPath)) {
      const existing = fs.readFileSync(keyPath, 'utf-8').trim();
      const buf = Buffer.from(existing, 'hex');
      if (buf.length === 32) {
        this.key = buf;
        return;
      }
    }

    const fresh = crypto.randomBytes(32);
    fs.writeFileSync(keyPath, fresh.toString('hex'), {mode: 0o600});
    this.key = fresh;
  }

  encrypt(plaintext: string): string {
    if (!plaintext) return '';
    if (plaintext.startsWith(ENC_PREFIX)) return plaintext;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
  }

  decrypt(value: string): string {
    if (!value) return '';
    if (!value.startsWith(ENC_PREFIX)) return value;
    try {
      const parts = value.slice(ENC_PREFIX.length).split(':');
      if (parts.length !== 3) return '';
      const [ivB64, tagB64, dataB64] = parts;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.key,
        Buffer.from(ivB64, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64url')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      return '';
    }
  }
}

const BLOCKED_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
  'metadata.google.internal',
  'metadata.goog',
  '0.0.0.0',
  '[::]',
]);

export function assertSafeExternalUrl(rawUrl: string, label = 'Endpoint URL'): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} must be a valid http:// or https:// URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} only allows http:// or https:// protocols.`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTS.has(host) ||
    host.startsWith('169.254.') ||
    host.startsWith('fe80:')
  ) {
    throw new Error(`${label} points to a blocked metadata/link-local address.`);
  }
  return trimmed;
}
