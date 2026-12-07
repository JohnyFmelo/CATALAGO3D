import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_ADMIN_EMAILS = new Set([
  'johny.f.melo@gmail.com',
  'karoll06araujo@gmail.com',
]);

interface R2Config {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
}

function getFirebaseApiKey(): string {
  if (process.env.FIREBASE_API_KEY) {
    return process.env.FIREBASE_API_KEY.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

export function getR2Config(): R2Config {
  const accountId = (
    process.env.R2_ACCOUNT_ID || 'eb3a5985d2336af68ba330187804988b'
  ).trim();
  const bucketName = (process.env.R2_BUCKET_NAME || 'criarstudio3d').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '')
    .trim()
    .replace(/\/+$/, '');

  return {
    accountId,
    bucketName,
    accessKeyId,
    secretAccessKey,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  const cfg = getR2Config();
  return Boolean(
    cfg.accountId &&
      cfg.bucketName &&
      cfg.accessKeyId &&
      cfg.secretAccessKey &&
      cfg.publicUrl,
  );
}

export async function verifyFirebaseUserBearer(
  authHeader: string | undefined,
): Promise<{ uid: string; email: string; emailVerified: boolean; isAdmin: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  const apiKey = getFirebaseApiKey();
  if (!idToken || !apiKey) {
    return null;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = data.users?.[0];
    const email = (user?.email || '').trim().toLowerCase();
    if (!user?.localId) {
      return null;
    }
    const emailVerified = Boolean(user.emailVerified);
    return {
      uid: user.localId,
      email,
      emailVerified,
      isAdmin: emailVerified && ALLOWED_ADMIN_EMAILS.has(email),
    };
  } catch {
    return null;
  }
}

export async function verifyFirebaseAdminBearer(
  authHeader: string | undefined,
): Promise<{ uid: string; email: string } | null> {
  const user = await verifyFirebaseUserBearer(authHeader);
  if (!user || !user.isAdmin) {
    return null;
  }
  return { uid: user.uid, email: user.email };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeS3Path(objectKey: string): string {
  return objectKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function signedR2Fetch(
  method: 'GET' | 'PUT',
  objectKey: string,
  options?: {
    body?: Buffer;
    contentType?: string;
    cacheControl?: string;
  },
): Promise<Response> {
  const cfg = getR2Config();
  if (!cfg.accountId || !cfg.bucketName || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error('R2_NOT_CONFIGURED');
  }

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodeS3Path(objectKey)}`;
  const bodyBuffer = options?.body ?? Buffer.alloc(0);
  const payloadHash = sha256Hex(bodyBuffer);

  const headerLines: string[] = [];
  const signedNames: string[] = [];
  if (options?.contentType) {
    headerLines.push(`content-type:${options.contentType}`);
    signedNames.push('content-type');
  }
  headerLines.push(`host:${host}`);
  signedNames.push('host');
  headerLines.push(`x-amz-content-sha256:${payloadHash}`);
  signedNames.push('x-amz-content-sha256');
  headerLines.push(`x-amz-date:${amzDate}`);
  signedNames.push('x-amz-date');

  const canonicalHeaders = `${headerLines.join('\n')}\n`;
  const signedHeaders = signedNames.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const headers: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (options?.contentType) {
    headers['Content-Type'] = options.contentType;
  }
  if (options?.cacheControl) {
    headers['Cache-Control'] = options.cacheControl;
  }

  return fetch(`https://${host}${canonicalUri}`, {
    method,
    headers,
    body: method === 'PUT' ? new Uint8Array(bodyBuffer) : undefined,
  });
}

export async function getR2JsonObject<T>(objectKey: string): Promise<T | null> {
  const res = await signedR2Fetch('GET', objectKey);
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Falha ao ler ${objectKey} no R2 (${res.status}): ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function putR2JsonObject(objectKey: string, payload: unknown): Promise<void> {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8');
  const res = await signedR2Fetch('PUT', objectKey, {
    body,
    contentType: 'application/json; charset=utf-8',
    cacheControl: 'no-store',
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Falha ao gravar ${objectKey} no R2 (${res.status}): ${errText.slice(0, 200)}`);
  }
}

export async function uploadDataUrlToR2(
  dataUrl: string,
): Promise<{ url: string; key: string }> {
  const cfg = getR2Config();
  if (
    !cfg.accountId ||
    !cfg.bucketName ||
    !cfg.accessKeyId ||
    !cfg.secretAccessKey ||
    !cfg.publicUrl
  ) {
    throw new Error('R2_NOT_CONFIGURED');
  }

  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i,
  );
  if (!match) {
    throw new Error('Formato de imagem inválido para envio.');
  }

  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const ext =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const bodyBuffer = Buffer.from(match[2], 'base64');

  if (bodyBuffer.byteLength === 0 || bodyBuffer.byteLength > 4 * 1024 * 1024) {
    throw new Error('Imagem excede o limite de 4 MB.');
  }

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const randomId = crypto.randomBytes(6).toString('hex');
  const objectKey = `products/${dateStamp}/${Date.now()}-${randomId}.${ext}`;

  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodeS3Path(objectKey)}`;
  const payloadHash = sha256Hex(bodyBuffer);

  const canonicalHeaders =
    `content-type:${mimeType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const uploadUrl = `https://${host}${canonicalUri}`;
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: bodyBuffer,
  });

  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '');
    throw new Error(`Falha ao enviar para o R2 (${putRes.status}): ${errText.slice(0, 200)}`);
  }

  return {
    url: `${cfg.publicUrl}/${objectKey}`,
    key: objectKey,
  };
}
