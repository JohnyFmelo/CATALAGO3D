import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createCategoryInDb,
  createOrderInDb,
  deleteAllProductsInDb,
  deleteCategoryInDb,
  deleteProductInDb,
  getActiveDbBackend,
  getProductPhotosFromDb,
  getPublicCatalogData,
  getUserSnapshotData,
  isCloudflareDbConfigured,
  mergeLegacyCatalogInDb,
  moveCategoryInDb,
  savePricingSettingsInDb,
  saveProductInDb,
  saveUserProfileInDb,
  updateCategoryInDb,
  updateOrderStatusInDb,
} from '../lib/cloudflareDb.js';
import {
  verifyFirebaseAdminBearer,
  verifyFirebaseUserBearer,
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
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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

  if (!isCloudflareDbConfigured()) {
    sendJson(res, 501, {
      configured: false,
      error: 'Banco de dados Cloudflare ainda não configurado nas variáveis de ambiente.',
    });
    return;
  }

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url || '/', 'http://localhost');

      // Galeria de um único produto, buscada sob demanda ao abrir o detalhe.
      const photosFor = url.searchParams.get('productPhotos');
      if (photosFor) {
        const photos = await getProductPhotosFromDb(photosFor);
        if (photos === null) {
          sendJson(res, 404, { error: 'Produto não encontrado.' });
          return;
        }
        sendJson(res, 200, { ok: true, photos });
        return;
      }

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const user = await verifyFirebaseUserBearer(authHeader);
        if (user) {
          const snapshot = await getUserSnapshotData(user);
          // Para não-admin, omite a galeria do catálogo (busca sob demanda).
          const products = user.isAdmin
            ? snapshot.products
            : snapshot.products.map((p) => ({ ...p, photos: [] }));
          sendJson(res, 200, { ok: true, ...snapshot, products });
          return;
        }
      }
      const catalog = await getPublicCatalogData();
      sendJson(res, 200, {
        ok: true,
        ...catalog,
        products: catalog.products.map((p) => ({ ...p, photos: [] })),
      });
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Método não permitido.' });
      return;
    }

    const body = await readJsonBody(req);
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!action) {
      sendJson(res, 400, { error: 'Ação não informada.' });
      return;
    }

    // Customer-authenticated actions
    if (action === 'save-profile' || action === 'create-order') {
      const user = await verifyFirebaseUserBearer(req.headers.authorization);
      if (!user || !user.emailVerified) {
        sendJson(res, 401, { error: 'Faça login com Google para continuar.' });
        return;
      }

      if (action === 'save-profile') {
        const profile = await saveUserProfileInDb(user, body);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), profile });
        return;
      }

      const order = await createOrderInDb(user, body);
      sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), order });
      return;
    }

    // Admin-authenticated actions
    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      sendJson(res, 401, { error: 'Autenticação de administrador necessária.' });
      return;
    }

    switch (action) {
      case 'save-product': {
        const product = await saveProductInDb(body, admin);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), product });
        return;
      }
      case 'delete-product': {
        await deleteProductInDb(body.id);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend() });
        return;
      }
      case 'delete-all-products': {
        await deleteAllProductsInDb();
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend() });
        return;
      }
      case 'save-pricing': {
        const result = await savePricingSettingsInDb(body.settings, body.updates, admin);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), ...result });
        return;
      }
      case 'create-category': {
        const categories = await createCategoryInDb(body.label, body.icon);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), categories });
        return;
      }
      case 'update-category': {
        const categories = await updateCategoryInDb(body.id, body.label, body.icon);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), categories });
        return;
      }
      case 'move-category': {
        const dir = body.direction === 'up' ? 'up' : 'down';
        const categories = await moveCategoryInDb(body.id, dir);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), categories });
        return;
      }
      case 'delete-category': {
        const categories = await deleteCategoryInDb(body.id);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend(), categories });
        return;
      }
      case 'update-order-status': {
        await updateOrderStatusInDb(body.id, body.status);
        sendJson(res, 200, { ok: true, backend: getActiveDbBackend() });
        return;
      }
      case 'merge-legacy': {
        const merged = await mergeLegacyCatalogInDb({
          categories: Array.isArray(body.categories) ? body.categories : [],
          products: Array.isArray(body.products) ? body.products : [],
          orders: Array.isArray(body.orders) ? body.orders : [],
          pricing: body.pricing,
          pricingCustomized: Boolean(body.pricingCustomized),
          markFirestoreMerged: body.markFirestoreMerged !== false,
        });
        if (body.skipSnapshot === true) {
          sendJson(res, 200, {
            ok: true,
            backend: getActiveDbBackend(),
            ...merged,
          });
          return;
        }
        const snapshot = await getUserSnapshotData({
          uid: admin.uid,
          email: admin.email,
          isAdmin: true,
        });
        sendJson(res, 200, { ok: true, ...merged, ...snapshot });
        return;
      }
      default: {
        sendJson(res, 400, { error: 'Ação inválida.' });
        return;
      }
    }
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Erro ao acessar banco de dados Cloudflare.',
    });
  }
}
