import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  isR2Configured,
  uploadDataUrlToR2,
  verifyFirebaseAdminBearer,
} from '../lib/r2.js';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => void;
}

function sendJson(res: ApiResponse, code: number, payload: unknown) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function applyCorsHeaders(req: ApiRequest, res: ApiResponse) {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const allowed =
    origin === 'https://criarstudio3d.vercel.app' ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) ||
    /^chrome-extension:\/\/[a-z]{32}$/i.test(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1):3000$/i.test(origin);

  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf-8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  if (!isR2Configured()) {
    sendJson(res, 501, {
      configured: false,
      error: 'Cloudflare R2 ainda não configurado nas variáveis de ambiente.',
    });
    return;
  }

  const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
  if (!admin) {
    sendJson(res, 401, { error: 'Autenticação de administrador necessária.' });
    return;
  }

  const body = await readJsonBody(req);
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  if (!dataUrl) {
    sendJson(res, 400, { error: 'Imagem não enviada.' });
    return;
  }

  try {
    const uploaded = await uploadDataUrlToR2(dataUrl);
    sendJson(res, 200, { ok: true, ...uploaded });
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Erro ao enviar imagem para o R2.',
    });
  }
}
