import type { IncomingMessage, ServerResponse } from 'node:http';
import { getActiveDbBackend, isD1Configured } from '../lib/cloudflareDb.js';
import { isR2Configured } from '../lib/r2.js';

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      r2Configured: isR2Configured(),
      d1Configured: isD1Configured(),
      dbBackend: getActiveDbBackend(),
    }),
  );
}
