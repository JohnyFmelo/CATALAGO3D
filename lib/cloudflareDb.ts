import crypto from 'node:crypto';
import {
  getR2JsonObject,
  isR2Configured,
  putR2JsonObject,
} from './r2.js';

export type FilamentMaterial = 'PLA' | 'PETG';
export type OrderStatus =
  | 'Enviado no WhatsApp'
  | 'Em produção'
  | 'Pronto'
  | 'Entregue'
  | 'Cancelado';

export interface DbCategory {
  id: string;
  label: string;
  order: number;
  icon: string;
}

export interface DbProduct {
  id: string;
  name: string;
  section: string;
  material: FilamentMaterial;
  price: number;
  oldPrice: number;
  emoji: string;
  description: string;
  photo: string;
  photos: string[];
  makerWorldUrl: string;
  hours: number;
  grams: number;
  clicks: number;
  searches: number;
  manualPrice: boolean;
  colors: string[];
  commissionRate?: number;
  ownerId?: string;
  contactKey?: 'johny' | 'karol';
  createdAt?: number;
  updatedAt?: number;
}

export interface DbOrder {
  id: string;
  customerId: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productId: string;
  productName: string;
  productPhoto: string;
  productEmoji: string;
  material: FilamentMaterial;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  colorPreference: string;
  notes: string;
  status: OrderStatus;
  createdAtMs: number;
  affiliateCommission?: number;
  affiliateCommissionRate?: number;
}

export interface DbUserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  address: string;
  role: 'cliente' | 'admin';
}

export interface DbPricingSettings {
  plaPerKg: number;
  petgPerKg: number;
  cuiabaKwhRate: number;
  printerWatts: number;
  machinePerHour: number;
  errorRatePercent: number;
  marginPercent: number;
  packaging: number;
}

export interface DbMeta {
  firestoreLegacyMerged: boolean;
  pricingCustomized: boolean;
}

export const DEFAULT_PRICING_SETTINGS: DbPricingSettings = {
  plaPerKg: 120,
  petgPerKg: 145,
  cuiabaKwhRate: 1.05,
  printerWatts: 150,
  machinePerHour: 1.3,
  errorRatePercent: 10,
  marginPercent: 60,
  packaging: 2,
};

export const DEFAULT_CATEGORIES: DbCategory[] = [
  { id: 'Natal', label: 'Natal', order: 0, icon: 'TreePine' },
  { id: 'Playstation', label: 'Acessórios Playstation', order: 1, icon: 'Gamepad2' },
  { id: 'Starlink', label: 'Acessórios Starlink', order: 2, icon: 'Satellite' },
  { id: 'DJI', label: 'Acessórios DJI', order: 3, icon: 'Plane' },
  { id: 'FIMI', label: 'Acessórios FIMI', order: 4, icon: 'Navigation' },
];

const RESERVED_SECTION_NAMES = new Set([
  'destaques',
  'ofertas',
  'meus pedidos',
  'pedidos recebidos',
]);

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'Enviado no WhatsApp',
  'Em produção',
  'Pronto',
  'Entregue',
  'Cancelado',
]);

const R2_STATE_KEY = 'db/catalog-state.json';

interface R2StateDocument {
  categories: DbCategory[];
  products: DbProduct[];
  orders: DbOrder[];
  users: Record<string, DbUserProfile>;
  pricing: DbPricingSettings;
  meta: DbMeta;
}

function normalizeSectionName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function sanitizeIdSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'peca'}-${suffix}`;
}

function sanitizeSafeId(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s || s.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(s)) return '';
  return s;
}

function getContactKeyFromEmail(email?: string | null): 'johny' | 'karol' | undefined {
  const normalized = (email || '').trim().toLowerCase();
  if (normalized === 'johny.f.melo@gmail.com') return 'johny';
  if (normalized === 'karoll06araujo@gmail.com') return 'karol';
  return undefined;
}

function normalizeColors(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const clean = String(item || '').trim().slice(0, 40);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 20) break;
    }
  }
  return out;
}

function normalizePhotos(photoInput: unknown, photosInput: unknown): { photo: string; photos: string[] } {
  const out: string[] = [];
  const push = (val: unknown) => {
    const s = String(val || '').trim();
    if (!s || out.includes(s) || out.length >= 10) return;
    out.push(s);
  };
  if (Array.isArray(photosInput)) {
    for (const p of photosInput) push(p);
  }
  push(photoInput);
  const cover = String(photoInput || '').trim() || out[0] || '';
  if (cover && out[0] !== cover) {
    const filtered = out.filter((p) => p !== cover);
    filtered.unshift(cover);
    return { photo: cover, photos: filtered.slice(0, 10) };
  }
  return { photo: cover, photos: out.slice(0, 10) };
}

function normalizePricing(raw: unknown): DbPricingSettings {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (val: unknown, fb: number) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : fb;
  };
  return {
    plaPerKg: num(d.plaPerKg, DEFAULT_PRICING_SETTINGS.plaPerKg),
    petgPerKg: num(d.petgPerKg, DEFAULT_PRICING_SETTINGS.petgPerKg),
    cuiabaKwhRate: num(d.cuiabaKwhRate, DEFAULT_PRICING_SETTINGS.cuiabaKwhRate),
    printerWatts: num(d.printerWatts, DEFAULT_PRICING_SETTINGS.printerWatts),
    machinePerHour: num(d.machinePerHour, DEFAULT_PRICING_SETTINGS.machinePerHour),
    errorRatePercent: num(d.errorRatePercent, DEFAULT_PRICING_SETTINGS.errorRatePercent),
    marginPercent: num(d.marginPercent, DEFAULT_PRICING_SETTINGS.marginPercent),
    packaging: num(d.packaging, DEFAULT_PRICING_SETTINGS.packaging),
  };
}

function sortCategories(items: DbCategory[]): DbCategory[] {
  return [...items]
    .filter((cat) => !RESERVED_SECTION_NAMES.has(normalizeSectionName(cat.label)))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'));
}

function sortProducts(items: DbProduct[]): DbProduct[] {
  // Lançamentos recentes primeiro; empate mantém ordem alfabética (sort estável).
  return [...items].sort((a, b) => {
    const ta = a.createdAt || 0;
    const tb = b.createdAt || 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

function sortOrders(items: DbOrder[]): DbOrder[] {
  return [...items].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

// ==========================================
// Cloudflare D1 REST Client
// ==========================================

function getD1Config() {
  const accountId = (
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    process.env.R2_ACCOUNT_ID ||
    'eb3a5985d2336af68ba330187804988b'
  ).trim();
  const databaseId = (process.env.CLOUDFLARE_D1_DATABASE_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  return { accountId, databaseId, apiToken };
}

export function isD1Configured(): boolean {
  const cfg = getD1Config();
  return Boolean(cfg.accountId && cfg.databaseId && cfg.apiToken);
}

export function getActiveDbBackend(): 'd1' | 'r2' | 'none' {
  if (isD1Configured()) return 'd1';
  if (isR2Configured()) return 'r2';
  return 'none';
}

export function isCloudflareDbConfigured(): boolean {
  return getActiveDbBackend() !== 'none';
}

let schemaReadyForDbId = '';

async function executeD1Raw<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const cfg = getD1Config();
  if (!cfg.accountId || !cfg.databaseId || !cfg.apiToken) {
    throw new Error('CLOUDFLARE_D1_NOT_CONFIGURED');
  }

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/d1/database/${encodeURIComponent(cfg.databaseId)}/query`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiToken}`,
      },
      body: JSON.stringify(params.length > 0 ? { sql, params } : { sql }),
    },
  );

  const payload = (await res.json().catch(() => null)) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: Array<{ success?: boolean; results?: T[] }>;
  } | null;

  if (!res.ok || !payload?.success) {
    const rawMsg =
      payload?.errors?.[0]?.message || `Erro no Cloudflare D1 (${res.status}).`;
    if (
      res.status === 401 ||
      res.status === 403 ||
      /authentication error|invalid api token/i.test(rawMsg)
    ) {
      throw new Error(
        'Token do Cloudflare D1 (CLOUDFLARE_API_TOKEN) inválido ou sem permissão neste servidor.',
      );
    }
    throw new Error(rawMsg);
  }

  return payload.result?.[0]?.results || [];
}

async function ensureD1Schema(): Promise<void> {
  const cfg = getD1Config();
  if (!cfg.databaseId || schemaReadyForDbId === cfg.databaseId) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      icon TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      section TEXT NOT NULL,
      material TEXT NOT NULL DEFAULT 'PLA',
      price REAL NOT NULL DEFAULT 0,
      old_price REAL NOT NULL DEFAULT 0,
      emoji TEXT NOT NULL DEFAULT '📦',
      description TEXT NOT NULL DEFAULT '',
      photo TEXT NOT NULL DEFAULT '',
      photos_json TEXT NOT NULL DEFAULT '[]',
      maker_world_url TEXT NOT NULL DEFAULT '',
      hours REAL NOT NULL DEFAULT 0,
      grams REAL NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      searches INTEGER NOT NULL DEFAULT 0,
      manual_price INTEGER NOT NULL DEFAULT 0,
      colors_json TEXT NOT NULL DEFAULT '[]',
      commission_rate REAL NOT NULL DEFAULT 0,
      owner_id TEXT NOT NULL DEFAULT '',
      contact_key TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      customer_address TEXT NOT NULL DEFAULT '',
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      product_photo TEXT NOT NULL DEFAULT '',
      product_emoji TEXT NOT NULL DEFAULT '📦',
      material TEXT NOT NULL DEFAULT 'PLA',
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0,
      color_preference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Enviado no WhatsApp',
      affiliate_commission REAL NOT NULL DEFAULT 0,
      affiliate_commission_rate REAL NOT NULL DEFAULT 0,
      created_at_ms INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      email TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'cliente',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    )`,
  ];

  await executeD1Raw(statements.join('; '));
  schemaReadyForDbId = cfg.databaseId;

  // Additive column migrations for databases created before these fields existed
  for (const alter of [
    `ALTER TABLE orders ADD COLUMN affiliate_commission REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE orders ADD COLUMN affiliate_commission_rate REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN commission_rate REAL NOT NULL DEFAULT 0`,
  ]) {
    try {
      await executeD1Raw(alter);
    } catch {
      // Column already exists — ignore
    }
  }

  // One-time additive import of any items saved in R2 before D1 was connected
  try {
    const flagRows = await executeD1Raw<{ value_json?: string }>(
      `SELECT value_json FROM settings WHERE key = ? LIMIT 1`,
      ['d1_absorbed_r2'],
    );
    if (flagRows.length === 0 && isR2Configured()) {
      const r2State = await getR2JsonObject<R2StateDocument>(R2_STATE_KEY);
      if (r2State) {
        await mergeLegacyIntoD1({
          categories: r2State.categories || [],
          products: r2State.products || [],
          orders: r2State.orders || [],
          pricing: r2State.pricing,
          pricingCustomized: Boolean(r2State.meta?.pricingCustomized),
          markFirestoreMerged: Boolean(r2State.meta?.firestoreLegacyMerged),
        });
      }
      await executeD1Raw(
        `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
        ['d1_absorbed_r2', 'true', 'system', Date.now()],
      );
    }
  } catch {
    // Non-fatal if R2 had no prior state
  }
}

async function d1Query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureD1Schema();
  return executeD1Raw<T>(sql, params);
}

// ==========================================
// R2 JSON Store Fallback (used while D1 keys aren't set yet)
// ==========================================

function emptyR2State(): R2StateDocument {
  return {
    categories: [],
    products: [],
    orders: [],
    users: {},
    pricing: { ...DEFAULT_PRICING_SETTINGS },
    meta: {
      firestoreLegacyMerged: false,
      pricingCustomized: false,
    },
  };
}

async function readR2State(): Promise<R2StateDocument> {
  const existing = await getR2JsonObject<Partial<R2StateDocument>>(R2_STATE_KEY);
  if (!existing) return emptyR2State();
  return {
    categories: Array.isArray(existing.categories) ? existing.categories : [],
    products: Array.isArray(existing.products) ? existing.products : [],
    orders: Array.isArray(existing.orders) ? existing.orders : [],
    users: existing.users && typeof existing.users === 'object' ? existing.users : {},
    pricing: normalizePricing(existing.pricing),
    meta: {
      firestoreLegacyMerged: Boolean(existing.meta?.firestoreLegacyMerged),
      pricingCustomized: Boolean(existing.meta?.pricingCustomized),
    },
  };
}

async function writeR2State(state: R2StateDocument): Promise<void> {
  await putR2JsonObject(R2_STATE_KEY, state);
}

// ==========================================
// D1 Row Parsers
// ==========================================

function parseD1ProductRow(row: Record<string, unknown>): DbProduct {
  let photos: string[] = [];
  try {
    const parsed = JSON.parse(String(row.photos_json || '[]'));
    if (Array.isArray(parsed)) {
      photos = parsed.map((p) => String(p || '').trim()).filter(Boolean);
    }
  } catch {
    photos = [];
  }
  let colors: string[] = [];
  try {
    colors = normalizeColors(JSON.parse(String(row.colors_json || '[]')));
  } catch {
    colors = [];
  }
  const cover = String(row.photo || '').trim();
  const normalized = normalizePhotos(cover, photos);
  const ck = String(row.contact_key || '');

  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    section: String(row.section || 'Natal'),
    material: row.material === 'PETG' ? 'PETG' : 'PLA',
    price: Number(row.price) || 0,
    oldPrice: Number(row.old_price) || 0,
    emoji: String(row.emoji || '📦'),
    description: String(row.description || ''),
    photo: normalized.photo,
    photos: normalized.photos,
    makerWorldUrl: String(row.maker_world_url || ''),
    hours: Number(row.hours) || 0,
    grams: Number(row.grams) || 0,
    clicks: Number(row.clicks) || 0,
    searches: Number(row.searches) || 0,
    manualPrice: Boolean(Number(row.manual_price)),
    colors,
    commissionRate:
      Number.isFinite(Number(row.commission_rate)) && Number(row.commission_rate) > 0
        ? Math.min(1, Number(row.commission_rate))
        : undefined,
    ownerId: row.owner_id ? String(row.owner_id) : undefined,
    contactKey: ck === 'johny' || ck === 'karol' ? ck : undefined,
    createdAt: Number(row.created_at) || undefined,
    updatedAt: Number(row.updated_at) || undefined,
  };
}

function parseD1OrderRow(row: Record<string, unknown>): DbOrder {
  const statusRaw = String(row.status || 'Enviado no WhatsApp') as OrderStatus;
  return {
    id: String(row.id || ''),
    customerId: String(row.customer_id || ''),
    customerEmail: String(row.customer_email || ''),
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    customerAddress: String(row.customer_address || ''),
    productId: String(row.product_id || ''),
    productName: String(row.product_name || ''),
    productPhoto: String(row.product_photo || ''),
    productEmoji: String(row.product_emoji || '📦'),
    material: row.material === 'PETG' ? 'PETG' : 'PLA',
    quantity: Math.max(1, Number(row.quantity) || 1),
    unitPrice: Number(row.unit_price) || 0,
    totalPrice: Number(row.total_price) || 0,
    colorPreference: String(row.color_preference || ''),
    notes: String(row.notes || ''),
    status: VALID_ORDER_STATUSES.has(statusRaw) ? statusRaw : 'Enviado no WhatsApp',
    createdAtMs: Number(row.created_at_ms) || Date.now(),
    affiliateCommission: Number(row.affiliate_commission) || 0,
    affiliateCommissionRate: Number(row.affiliate_commission_rate) || 0,
  };
}

// ==========================================
// Public & Authenticated Data Operations
// ==========================================

// Colunas leves: tudo do produto EXCETO photos_json (a galeria pesa ~75% do payload).
const PRODUCT_LIST_COLUMNS =
  'id, name, section, material, price, old_price, emoji, description, photo, ' +
  'maker_world_url, hours, grams, clicks, searches, manual_price, colors_json, ' +
  'commission_rate, owner_id, contact_key, created_at, updated_at';

export async function getPublicCatalogData(
  options: { includePhotos?: boolean } = {},
): Promise<{
  backend: 'd1' | 'r2';
  categories: DbCategory[];
  products: DbProduct[];
  meta: DbMeta;
}> {
  const backend = getActiveDbBackend();
  if (backend === 'd1') {
    const productColumns = options.includePhotos ? '*' : PRODUCT_LIST_COLUMNS;
    const [catRows, prodRows, metaRows] = await Promise.all([
      d1Query<Record<string, unknown>>(`SELECT id, label, sort_order, icon FROM categories`),
      d1Query<Record<string, unknown>>(`SELECT ${productColumns} FROM products`),
      d1Query<{ key: string; value_json: string }>(
        `SELECT key, value_json FROM settings WHERE key IN ('firestore_legacy_merged', 'pricing_customized')`,
      ),
    ]);
    const metaMap = new Map(metaRows.map((r) => [r.key, r.value_json]));
    return {
      backend: 'd1',
      categories: sortCategories(
        catRows.map((r) => ({
          id: String(r.id || ''),
          label: String(r.label || r.id || ''),
          order: Number(r.sort_order) || 0,
          icon: String(r.icon || ''),
        })),
      ),
      products: sortProducts(prodRows.map(parseD1ProductRow)),
      meta: {
        firestoreLegacyMerged: metaMap.get('firestore_legacy_merged') === 'true',
        pricingCustomized: metaMap.get('pricing_customized') === 'true',
      },
    };
  }

  const state = await readR2State();
  return {
    backend: 'r2',
    categories: sortCategories(state.categories),
    products: sortProducts(state.products),
    meta: state.meta,
  };
}

// Busca só a galeria de um produto (usada quando o cliente abre o detalhe).
// Evita carregar todas as fotos de todos os produtos no catálogo.
export async function getProductPhotosFromDb(
  productId: string,
): Promise<string[] | null> {
  const id = sanitizeSafeId(productId);
  if (!id) return null;
  const backend = getActiveDbBackend();

  if (backend === 'd1') {
    const rows = await d1Query<{ photo?: string; photos_json?: string }>(
      `SELECT photo, photos_json FROM products WHERE id = ? LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    let extra: string[] = [];
    try {
      const parsed = JSON.parse(String(rows[0].photos_json || '[]'));
      if (Array.isArray(parsed)) {
        extra = parsed.map((p) => String(p || '').trim()).filter(Boolean);
      }
    } catch {
      extra = [];
    }
    return normalizePhotos(String(rows[0].photo || ''), extra).photos;
  }

  const state = await readR2State();
  const found = state.products.find((p) => p.id === id);
  if (!found) return null;
  return normalizePhotos(found.photo, found.photos).photos;
}

export async function getUserSnapshotData(user: {
  uid: string;
  email: string;
  isAdmin: boolean;
}): Promise<{
  backend: 'd1' | 'r2';
  categories: DbCategory[];
  products: DbProduct[];
  orders: DbOrder[];
  profile: DbUserProfile | null;
  pricing?: DbPricingSettings;
  meta: DbMeta;
}> {
  // Admin recebe a galeria completa (precisa para editar sem perder fotos);
  // demais usuários recebem só a capa e buscam o resto sob demanda.
  const pub = await getPublicCatalogData({ includePhotos: user.isAdmin });

  if (pub.backend === 'd1') {
    const orderRows = user.isAdmin
      ? await d1Query<Record<string, unknown>>(`SELECT * FROM orders ORDER BY created_at_ms DESC LIMIT 200`)
      : await d1Query<Record<string, unknown>>(
          `SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at_ms DESC LIMIT 100`,
          [user.uid],
        );

    const profileRows = await d1Query<Record<string, unknown>>(
      `SELECT * FROM users WHERE uid = ? LIMIT 1`,
      [user.uid],
    );
    const pRow = profileRows[0];
    const profile: DbUserProfile | null = pRow
      ? {
          uid: String(pRow.uid || user.uid),
          email: String(pRow.email || user.email),
          displayName: String(pRow.display_name || ''),
          phone: String(pRow.phone || ''),
          address: String(pRow.address || ''),
          role: user.isAdmin ? 'admin' : 'cliente',
        }
      : null;

    // Pricing is returned to every authenticated user so affiliate commission
    // (50% of profitability) can be computed accurately on the client.
    let pricing: DbPricingSettings = { ...DEFAULT_PRICING_SETTINGS };
    const pricingRows = await d1Query<{ value_json?: string }>(
      `SELECT value_json FROM settings WHERE key = ? LIMIT 1`,
      ['pricing'],
    );
    if (pricingRows[0]?.value_json) {
      try {
        pricing = normalizePricing(JSON.parse(pricingRows[0].value_json));
      } catch {
        pricing = { ...DEFAULT_PRICING_SETTINGS };
      }
    }

    return {
      ...pub,
      orders: sortOrders(orderRows.map(parseD1OrderRow)),
      profile,
      pricing,
    };
  }

  const state = await readR2State();
  const orders = user.isAdmin
    ? sortOrders(state.orders)
    : sortOrders(state.orders.filter((o) => o.customerId === user.uid));
  const profile = state.users[user.uid] || null;
  return {
    ...pub,
    orders,
    profile: profile ? { ...profile, role: user.isAdmin ? 'admin' : 'cliente' } : null,
    pricing: state.pricing,
  };
}

export async function saveProductInDb(
  payload: Record<string, unknown>,
  admin: { uid: string; email: string },
): Promise<DbProduct> {
  const name = String(payload.name || '').trim().slice(0, 120);
  if (!name) throw new Error('Informe o nome do produto.');

  const price = Math.round(Number(payload.price) * 100) / 100;
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    throw new Error('Informe um preço válido maior que zero.');
  }

  const oldPriceRaw = Number(payload.oldPrice);
  const oldPrice =
    Number.isFinite(oldPriceRaw) && oldPriceRaw > 0 && oldPriceRaw <= 100000
      ? Math.round(oldPriceRaw * 100) / 100
      : 0;

  const section = sanitizeSafeId(payload.section) || 'Natal';
  const material: FilamentMaterial = payload.material === 'PETG' ? 'PETG' : 'PLA';
  const emoji = String(payload.emoji || '📦').trim().slice(0, 16) || '📦';
  const description = String(payload.description || '').trim().slice(0, 1200);
  const makerWorldUrl = String(payload.makerWorldUrl || '').trim().slice(0, 500);
  const hours = Math.min(1000, Math.max(0, Number(payload.hours) || 0));
  const grams = Math.min(50000, Math.max(0, Number(payload.grams) || 0));
  const manualPrice = Boolean(payload.manualPrice);
  const colors = normalizeColors(payload.colors);
  const commissionRateRaw = Number(payload.commissionRate);
  const commissionRate =
    Number.isFinite(commissionRateRaw) && commissionRateRaw > 0
      ? Math.min(1, Math.round(commissionRateRaw * 10000) / 10000)
      : 0;
  const { photo, photos } = normalizePhotos(payload.photo, payload.photos);

  const requestedId = sanitizeSafeId(payload.id);
  const docId = requestedId || sanitizeIdSlug(name);
  const now = Date.now();
  const fallbackContact = getContactKeyFromEmail(admin.email) || 'johny';

  const backend = getActiveDbBackend();
  if (backend === 'd1') {
    const photoPayloadBytes = photo.length + JSON.stringify(photos).length;
    if (photoPayloadBytes > 900_000) {
      throw new Error(
        'As fotos ultrapassam o limite do banco D1 sem R2 ativo. Configure o R2 no servidor ou reduza a quantidade de fotos.',
      );
    }
    const existingRows = await d1Query<Record<string, unknown>>(
      `SELECT id, clicks, searches, contact_key, created_at FROM products WHERE id = ? LIMIT 1`,
      [docId],
    );
    const existing = existingRows[0];
    const existingCk = String(existing?.contact_key || '');
    const contactKey: 'johny' | 'karol' =
      existingCk === 'johny' || existingCk === 'karol' ? existingCk : fallbackContact;
    const clicks = Number(existing?.clicks) || 0;
    const searches = Number(existing?.searches) || 0;
    const createdAt = Number(existing?.created_at) || now;

    await d1Query(
      `INSERT INTO products (
        id, name, section, material, price, old_price, emoji, description,
        photo, photos_json, maker_world_url, hours, grams, clicks, searches,
        manual_price, colors_json, commission_rate, owner_id, contact_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        section = excluded.section,
        material = excluded.material,
        price = excluded.price,
        old_price = excluded.old_price,
        emoji = excluded.emoji,
        description = excluded.description,
        photo = excluded.photo,
        photos_json = excluded.photos_json,
        maker_world_url = excluded.maker_world_url,
        hours = excluded.hours,
        grams = excluded.grams,
        manual_price = excluded.manual_price,
        colors_json = excluded.colors_json,
        commission_rate = excluded.commission_rate,
        owner_id = excluded.owner_id,
        contact_key = excluded.contact_key,
        updated_at = excluded.updated_at`,
      [
        docId,
        name,
        section,
        material,
        price,
        oldPrice,
        emoji,
        description,
        photo,
        JSON.stringify(photos),
        makerWorldUrl,
        hours,
        grams,
        clicks,
        searches,
        manualPrice ? 1 : 0,
        JSON.stringify(colors),
        commissionRate,
        admin.uid,
        contactKey,
        createdAt,
        now,
      ],
    );

    return {
      id: docId,
      name,
      section,
      material,
      price,
      oldPrice,
      emoji,
      description,
      photo,
      photos,
      makerWorldUrl,
      hours,
      grams,
      clicks,
      searches,
      manualPrice,
      colors,
      commissionRate: commissionRate > 0 ? commissionRate : undefined,
      ownerId: admin.uid,
      contactKey,
      createdAt,
      updatedAt: now,
    };
  }

  const state = await readR2State();
  const existing = state.products.find((p) => p.id === docId);
  const contactKey: 'johny' | 'karol' = existing?.contactKey || fallbackContact;
  const record: DbProduct = {
    id: docId,
    name,
    section,
    material,
    price,
    oldPrice,
    emoji,
    description,
    photo,
    photos,
    makerWorldUrl,
    hours,
    grams,
    clicks: existing?.clicks || 0,
    searches: existing?.searches || 0,
    manualPrice,
    colors,
    commissionRate: commissionRate > 0 ? commissionRate : undefined,
    ownerId: admin.uid,
    contactKey,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  state.products = existing
    ? state.products.map((p) => (p.id === docId ? record : p))
    : [...state.products, record];
  await writeR2State(state);
  return record;
}

export async function deleteProductInDb(productIdRaw: unknown): Promise<void> {
  const id = sanitizeSafeId(productIdRaw);
  if (!id) throw new Error('ID de produto inválido.');

  if (getActiveDbBackend() === 'd1') {
    await d1Query(`DELETE FROM products WHERE id = ?`, [id]);
    return;
  }

  const state = await readR2State();
  state.products = state.products.filter((p) => p.id !== id);
  await writeR2State(state);
}

export async function deleteAllProductsInDb(): Promise<void> {
  if (getActiveDbBackend() === 'd1') {
    await d1Query(`DELETE FROM products`);
    return;
  }

  const state = await readR2State();
  state.products = [];
  await writeR2State(state);
}

export async function savePricingSettingsInDb(
  rawSettings: unknown,
  updatesRaw: unknown,
  admin: { uid: string },
): Promise<{ pricing: DbPricingSettings; updatedCount: number }> {
  const pricing = normalizePricing(rawSettings);
  const updates = Array.isArray(updatesRaw)
    ? updatesRaw
        .map((u) => {
          const item = (u && typeof u === 'object' ? u : {}) as Record<string, unknown>;
          return {
            id: sanitizeSafeId(item.id),
            price: Math.round(Number(item.price) * 100) / 100,
            oldPrice: Math.round((Number(item.oldPrice) || 0) * 100) / 100,
          };
        })
        .filter((u) => u.id && Number.isFinite(u.price) && u.price > 0)
    : [];

  const now = Date.now();
  if (getActiveDbBackend() === 'd1') {
    await d1Query(
      `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
      ['pricing', JSON.stringify(pricing), admin.uid, now],
    );
    await d1Query(
      `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
      ['pricing_customized', 'true', admin.uid, now],
    );
    for (const u of updates) {
      await d1Query(
        `UPDATE products SET price = ?, old_price = ?, updated_at = ? WHERE id = ?`,
        [u.price, u.oldPrice, now, u.id],
      );
    }
    return { pricing, updatedCount: updates.length };
  }

  const state = await readR2State();
  state.pricing = pricing;
  state.meta.pricingCustomized = true;
  if (updates.length > 0) {
    const updateMap = new Map(updates.map((u) => [u.id, u]));
    state.products = state.products.map((p) => {
      const u = updateMap.get(p.id);
      return u ? { ...p, price: u.price, oldPrice: u.oldPrice, updatedAt: now } : p;
    });
  }
  await writeR2State(state);
  return { pricing, updatedCount: updates.length };
}

async function ensureMaterializedCategories(): Promise<DbCategory[]> {
  if (getActiveDbBackend() === 'd1') {
    const rows = await d1Query<Record<string, unknown>>(`SELECT id, label, sort_order, icon FROM categories`);
    if (rows.length > 0) {
      return sortCategories(
        rows.map((r) => ({
          id: String(r.id || ''),
          label: String(r.label || ''),
          order: Number(r.sort_order) || 0,
          icon: String(r.icon || ''),
        })),
      );
    }
    const now = Date.now();
    for (const def of DEFAULT_CATEGORIES) {
      await d1Query(
        `INSERT OR IGNORE INTO categories (id, label, sort_order, icon, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
        [def.id, def.label, def.order, def.icon, now, now],
      );
    }
    return [...DEFAULT_CATEGORIES];
  }

  const state = await readR2State();
  if (state.categories.length > 0) {
    return sortCategories(state.categories);
  }
  state.categories = [...DEFAULT_CATEGORIES];
  await writeR2State(state);
  return [...DEFAULT_CATEGORIES];
}

export async function createCategoryInDb(
  labelRaw: unknown,
  iconRaw: unknown,
): Promise<DbCategory[]> {
  const label = String(labelRaw || '').trim().slice(0, 60);
  if (!label) throw new Error('Digite o nome da nova seção.');
  if (RESERVED_SECTION_NAMES.has(normalizeSectionName(label))) {
    throw new Error('Todos e Ofertas são automáticos e fixos no menu.');
  }
  const icon = String(iconRaw || '').trim().slice(0, 40);
  const id = sanitizeIdSlug(label);
  const current = await ensureMaterializedCategories();
  const maxOrder = current.reduce((max, c) => Math.max(max, c.order), -1);
  const nextOrder = maxOrder + 1;
  const now = Date.now();

  if (getActiveDbBackend() === 'd1') {
    await d1Query(
      `INSERT INTO categories (id, label, sort_order, icon, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, label, nextOrder, icon, now, now],
    );
    return sortCategories([...current, { id, label, order: nextOrder, icon }]);
  }

  const state = await readR2State();
  const base = state.categories.length > 0 ? state.categories : current;
  state.categories = sortCategories([...base, { id, label, order: nextOrder, icon }]);
  await writeR2State(state);
  return state.categories;
}

export async function updateCategoryInDb(
  idRaw: unknown,
  labelRaw: unknown,
  iconRaw: unknown,
): Promise<DbCategory[]> {
  const id = sanitizeSafeId(idRaw);
  const label = String(labelRaw || '').trim().slice(0, 60);
  if (!id || !label) throw new Error('O nome da seção não pode ficar vazio.');
  if (RESERVED_SECTION_NAMES.has(normalizeSectionName(label))) {
    throw new Error('Todos e Ofertas são automáticos e fixos no menu.');
  }
  const icon = String(iconRaw || '').trim().slice(0, 40);
  const current = await ensureMaterializedCategories();

  if (getActiveDbBackend() === 'd1') {
    await d1Query(
      `UPDATE categories SET label = ?, icon = ?, updated_at = ? WHERE id = ?`,
      [label, icon, Date.now(), id],
    );
    return sortCategories(current.map((c) => (c.id === id ? { ...c, label, icon } : c)));
  }

  const state = await readR2State();
  const base = state.categories.length > 0 ? state.categories : current;
  state.categories = sortCategories(base.map((c) => (c.id === id ? { ...c, label, icon } : c)));
  await writeR2State(state);
  return state.categories;
}

export async function moveCategoryInDb(
  idRaw: unknown,
  direction: 'up' | 'down',
): Promise<DbCategory[]> {
  const id = sanitizeSafeId(idRaw);
  const current = sortCategories(await ensureMaterializedCategories());
  const index = current.findIndex((c) => c.id === id);
  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (index === -1 || swapIndex < 0 || swapIndex >= current.length) {
    return current;
  }

  const reordered = [...current];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(swapIndex, 0, moved);
  const updated = reordered.map((cat, idx) => ({ ...cat, order: idx }));
  const now = Date.now();

  if (getActiveDbBackend() === 'd1') {
    for (const cat of updated) {
      await d1Query(
        `UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?`,
        [cat.order, now, cat.id],
      );
    }
    return updated;
  }

  const state = await readR2State();
  state.categories = updated;
  await writeR2State(state);
  return updated;
}

export async function deleteCategoryInDb(idRaw: unknown): Promise<DbCategory[]> {
  const id = sanitizeSafeId(idRaw);
  if (!id) throw new Error('ID de seção inválido.');
  const current = await ensureMaterializedCategories();

  if (getActiveDbBackend() === 'd1') {
    await d1Query(`DELETE FROM categories WHERE id = ?`, [id]);
    return current.filter((c) => c.id !== id);
  }

  const state = await readR2State();
  const base = state.categories.length > 0 ? state.categories : current;
  state.categories = sortCategories(base.filter((c) => c.id !== id));
  await writeR2State(state);
  return state.categories;
}

export async function saveUserProfileInDb(
  user: { uid: string; email: string; isAdmin: boolean },
  data: Record<string, unknown>,
): Promise<DbUserProfile> {
  const profile: DbUserProfile = {
    uid: user.uid,
    email: user.email,
    displayName: String(data.displayName || '').trim().slice(0, 120),
    phone: String(data.phone || '').trim().slice(0, 30),
    address: String(data.address || '').trim().slice(0, 300),
    role: user.isAdmin ? 'admin' : 'cliente',
  };
  const now = Date.now();

  if (getActiveDbBackend() === 'd1') {
    await d1Query(
      `INSERT INTO users (uid, email, display_name, phone, address, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET
         email = excluded.email,
         display_name = excluded.display_name,
         phone = excluded.phone,
         address = excluded.address,
         role = excluded.role,
         updated_at = excluded.updated_at`,
      [
        profile.uid,
        profile.email,
        profile.displayName,
        profile.phone,
        profile.address,
        profile.role,
        now,
        now,
      ],
    );
    return profile;
  }

  const state = await readR2State();
  state.users[user.uid] = profile;
  await writeR2State(state);
  return profile;
}

export async function createOrderInDb(
  user: { uid: string; email: string },
  data: Record<string, unknown>,
): Promise<DbOrder> {
  const productId = sanitizeSafeId(data.productId) || 'item';
  const productName = String(data.productName || '').trim().slice(0, 120) || 'Peça 3D';
  const quantity = Math.min(99, Math.max(1, Math.round(Number(data.quantity) || 1)));
  const unitPrice = Math.max(0.01, Math.round((Number(data.unitPrice) || 0) * 100) / 100);
  const totalPrice = Math.round(unitPrice * quantity * 100) / 100;
  const affiliateCommission =
    Math.round(Math.max(0, Number(data.affiliateCommission) || 0) * 100) / 100;
  const affiliateCommissionRate = Math.max(
    0,
    Math.min(1, Number(data.affiliateCommissionRate) || 0),
  );
  const now = Date.now();

  const order: DbOrder = {
    id: sanitizeIdSlug(productName),
    customerId: user.uid,
    customerEmail: user.email,
    customerName: String(data.customerName || '').trim().slice(0, 120),
    customerPhone: String(data.customerPhone || '').trim().slice(0, 30),
    customerAddress: String(data.customerAddress || '').trim().slice(0, 300),
    productId,
    productName,
    productPhoto: String(data.productPhoto || '').trim().slice(0, 500),
    productEmoji: String(data.productEmoji || '📦').trim().slice(0, 16) || '📦',
    material: data.material === 'PETG' ? 'PETG' : 'PLA',
    quantity,
    unitPrice,
    totalPrice,
    colorPreference: String(data.colorPreference || '').trim().slice(0, 120),
    notes: String(data.notes || '').trim().slice(0, 500),
    status: 'Enviado no WhatsApp',
    createdAtMs: now,
    affiliateCommission,
    affiliateCommissionRate,
  };

  if (getActiveDbBackend() === 'd1') {
    await d1Query(
      `INSERT INTO orders (
        id, customer_id, customer_email, customer_name, customer_phone, customer_address,
        product_id, product_name, product_photo, product_emoji, material,
        quantity, unit_price, total_price, color_preference, notes, status,
        affiliate_commission, affiliate_commission_rate, created_at_ms, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        order.customerId,
        order.customerEmail,
        order.customerName,
        order.customerPhone,
        order.customerAddress,
        order.productId,
        order.productName,
        order.productPhoto,
        order.productEmoji,
        order.material,
        order.quantity,
        order.unitPrice,
        order.totalPrice,
        order.colorPreference,
        order.notes,
        order.status,
        affiliateCommission,
        affiliateCommissionRate,
        order.createdAtMs,
        now,
      ],
    );
    return order;
  }

  const state = await readR2State();
  state.orders = sortOrders([order, ...state.orders]);
  await writeR2State(state);
  return order;
}

export async function updateOrderStatusInDb(
  orderIdRaw: unknown,
  statusRaw: unknown,
): Promise<void> {
  const id = sanitizeSafeId(orderIdRaw);
  const status = String(statusRaw || '') as OrderStatus;
  if (!id || !VALID_ORDER_STATUSES.has(status)) {
    throw new Error('Dados do pedido inválidos.');
  }

  if (getActiveDbBackend() === 'd1') {
    await d1Query(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`, [
      status,
      Date.now(),
      id,
    ]);
    return;
  }

  const state = await readR2State();
  state.orders = state.orders.map((o) => (o.id === id ? { ...o, status } : o));
  await writeR2State(state);
}

// ==========================================
// Additive Legacy Merge (Firestore -> D1 / R2)
// ==========================================

async function runInParallelChunks<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  for (let i = 0; i < items.length; i += concurrency) {
    await Promise.all(items.slice(i, i + concurrency).map((item) => fn(item)));
  }
}

function clampPhotosForD1Row(photoInput: string, photosInput: string[]): { photo: string; photos: string[] } {
  const photos = [...photosInput];
  let photo = photoInput;
  while (photos.length > 1 && photo.length + JSON.stringify(photos).length > 850_000) {
    photos.pop();
  }
  if (!photo || (photos.length > 0 && !photos.includes(photo))) {
    photo = photos[0] || '';
  }
  return { photo, photos };
}

async function mergeLegacyIntoD1(input: {
  categories: DbCategory[];
  products: DbProduct[];
  orders: DbOrder[];
  pricing?: DbPricingSettings;
  pricingCustomized?: boolean;
  markFirestoreMerged?: boolean;
}): Promise<{ mergedProducts: number; mergedCategories: number; mergedOrders: number }> {
  const now = Date.now();
  const [catRows, prodRows, orderRows] = await Promise.all([
    executeD1Raw<{ id: string }>(`SELECT id FROM categories`),
    executeD1Raw<{ id: string }>(`SELECT id FROM products`),
    executeD1Raw<{ id: string }>(`SELECT id FROM orders`),
  ]);
  const existingCats = new Set(catRows.map((r) => r.id));
  const existingProds = new Set(prodRows.map((r) => r.id));
  const existingOrders = new Set(orderRows.map((r) => r.id));

  const catsToInsert: DbCategory[] = [];
  for (const c of input.categories) {
    const id = sanitizeSafeId(c.id);
    if (!id || existingCats.has(id) || RESERVED_SECTION_NAMES.has(normalizeSectionName(c.label))) {
      continue;
    }
    existingCats.add(id);
    catsToInsert.push({ ...c, id });
  }

  await runInParallelChunks(catsToInsert, 5, async (c) => {
    await executeD1Raw(
      `INSERT OR IGNORE INTO categories (id, label, sort_order, icon, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [c.id, String(c.label || c.id).slice(0, 60), Number(c.order) || 0, String(c.icon || '').slice(0, 40), now, now],
    );
  });

  const prodsToInsert: DbProduct[] = [];
  for (const p of input.products) {
    const id = sanitizeSafeId(p.id);
    if (!id || existingProds.has(id)) continue;
    existingProds.add(id);
    prodsToInsert.push({ ...p, id });
  }

  await runInParallelChunks(prodsToInsert, 5, async (p) => {
    const normalized = normalizePhotos(p.photo, p.photos);
    const { photo, photos } = clampPhotosForD1Row(normalized.photo, normalized.photos);
    const ck = p.contactKey === 'johny' || p.contactKey === 'karol' ? p.contactKey : 'johny';
    await executeD1Raw(
      `INSERT OR IGNORE INTO products (
        id, name, section, material, price, old_price, emoji, description,
        photo, photos_json, maker_world_url, hours, grams, clicks, searches,
        manual_price, colors_json, commission_rate, owner_id, contact_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        String(p.name || 'Peça 3D').slice(0, 120),
        sanitizeSafeId(p.section) || 'Natal',
        p.material === 'PETG' ? 'PETG' : 'PLA',
        Math.max(0.01, Number(p.price) || 0.01),
        Math.max(0, Number(p.oldPrice) || 0),
        String(p.emoji || '📦').slice(0, 16),
        String(p.description || '').slice(0, 1200),
        photo,
        JSON.stringify(photos),
        String(p.makerWorldUrl || '').slice(0, 500),
        Math.max(0, Number(p.hours) || 0),
        Math.max(0, Number(p.grams) || 0),
        Math.max(0, Number(p.clicks) || 0),
        Math.max(0, Number(p.searches) || 0),
        p.manualPrice ? 1 : 0,
        JSON.stringify(normalizeColors(p.colors)),
        Number(p.commissionRate) > 0 ? Math.min(1, Number(p.commissionRate)) : 0,
        String(p.ownerId || ''),
        ck,
        Number(p.createdAt) || now,
        now,
      ],
    );
  });

  const ordersToInsert: DbOrder[] = [];
  for (const o of input.orders) {
    const id = sanitizeSafeId(o.id);
    if (!id || existingOrders.has(id)) continue;
    existingOrders.add(id);
    ordersToInsert.push({ ...o, id });
  }

  await runInParallelChunks(ordersToInsert, 5, async (o) => {
    await executeD1Raw(
      `INSERT OR IGNORE INTO orders (
        id, customer_id, customer_email, customer_name, customer_phone, customer_address,
        product_id, product_name, product_photo, product_emoji, material,
        quantity, unit_price, total_price, color_preference, notes, status,
        affiliate_commission, affiliate_commission_rate, created_at_ms, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        o.id,
        String(o.customerId || ''),
        String(o.customerEmail || ''),
        String(o.customerName || '').slice(0, 120),
        String(o.customerPhone || '').slice(0, 30),
        String(o.customerAddress || '').slice(0, 300),
        String(o.productId || ''),
        String(o.productName || '').slice(0, 120),
        String(o.productPhoto || '').slice(0, 500),
        String(o.productEmoji || '📦').slice(0, 16),
        o.material === 'PETG' ? 'PETG' : 'PLA',
        Math.max(1, Number(o.quantity) || 1),
        Math.max(0, Number(o.unitPrice) || 0),
        Math.max(0, Number(o.totalPrice) || 0),
        String(o.colorPreference || '').slice(0, 120),
        String(o.notes || '').slice(0, 500),
        VALID_ORDER_STATUSES.has(o.status) ? o.status : 'Enviado no WhatsApp',
        Math.max(0, Number(o.affiliateCommission) || 0),
        Math.max(0, Number(o.affiliateCommissionRate) || 0),
        Number(o.createdAtMs) || now,
        now,
      ],
    );
  });

  if (input.pricing && input.pricingCustomized) {
    const custRows = await executeD1Raw<{ value_json?: string }>(
      `SELECT value_json FROM settings WHERE key = ? LIMIT 1`,
      ['pricing_customized'],
    );
    if (custRows[0]?.value_json !== 'true') {
      await Promise.all([
        executeD1Raw(
          `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
          ['pricing', JSON.stringify(normalizePricing(input.pricing)), 'migration', now],
        ),
        executeD1Raw(
          `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
          ['pricing_customized', 'true', 'migration', now],
        ),
      ]);
    }
  }

  if (input.markFirestoreMerged !== false) {
    await executeD1Raw(
      `INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)`,
      ['firestore_legacy_merged', 'true', 'migration', now],
    );
  }

  return {
    mergedProducts: prodsToInsert.length,
    mergedCategories: catsToInsert.length,
    mergedOrders: ordersToInsert.length,
  };
}

export async function mergeLegacyCatalogInDb(input: {
  categories?: unknown[];
  products?: unknown[];
  orders?: unknown[];
  pricing?: unknown;
  pricingCustomized?: boolean;
  markFirestoreMerged?: boolean;
}): Promise<{
  mergedProducts: number;
  mergedCategories: number;
  mergedOrders: number;
}> {
  const categories: DbCategory[] = Array.isArray(input.categories)
    ? input.categories.map((raw) => {
        const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        return {
          id: sanitizeSafeId(c.id),
          label: String(c.label || c.id || '').trim().slice(0, 60),
          order: Number(c.order) || 0,
          icon: String(c.icon || '').trim().slice(0, 40),
        };
      })
    : [];

  const products: DbProduct[] = Array.isArray(input.products)
    ? input.products.map((raw) => {
        const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const { photo, photos } = normalizePhotos(p.photo, p.photos);
        const ck = p.contactKey === 'karol' ? 'karol' : p.contactKey === 'johny' ? 'johny' : undefined;
        return {
          id: sanitizeSafeId(p.id),
          name: String(p.name || 'Peça 3D').trim().slice(0, 120),
          section: sanitizeSafeId(p.section) || 'Natal',
          material: p.material === 'PETG' ? 'PETG' : 'PLA',
          price: Math.max(0.01, Number(p.price) || 0.01),
          oldPrice: Math.max(0, Number(p.oldPrice) || 0),
          emoji: String(p.emoji || '📦').slice(0, 16),
          description: String(p.description || '').slice(0, 1200),
          photo,
          photos,
          makerWorldUrl: String(p.makerWorldUrl || '').slice(0, 500),
          hours: Math.max(0, Number(p.hours) || 0),
          grams: Math.max(0, Number(p.grams) || 0),
          clicks: Math.max(0, Number(p.clicks) || 0),
          searches: Math.max(0, Number(p.searches) || 0),
          manualPrice: Boolean(p.manualPrice),
          colors: normalizeColors(p.colors),
          commissionRate: Number(p.commissionRate) > 0 ? Math.min(1, Number(p.commissionRate)) : undefined,
          ownerId: p.ownerId ? String(p.ownerId) : undefined,
          contactKey: ck,
        };
      })
    : [];

  const orders: DbOrder[] = Array.isArray(input.orders)
    ? input.orders.map((raw) => {
        const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const st = String(o.status || 'Enviado no WhatsApp') as OrderStatus;
        return {
          id: sanitizeSafeId(o.id),
          customerId: String(o.customerId || ''),
          customerEmail: String(o.customerEmail || ''),
          customerName: String(o.customerName || '').slice(0, 120),
          customerPhone: String(o.customerPhone || '').slice(0, 30),
          customerAddress: String(o.customerAddress || '').slice(0, 300),
          productId: String(o.productId || ''),
          productName: String(o.productName || '').slice(0, 120),
          productPhoto: String(o.productPhoto || '').slice(0, 500),
          productEmoji: String(o.productEmoji || '📦').slice(0, 16),
          material: o.material === 'PETG' ? 'PETG' : 'PLA',
          quantity: Math.max(1, Number(o.quantity) || 1),
          unitPrice: Math.max(0, Number(o.unitPrice) || 0),
          totalPrice: Math.max(0, Number(o.totalPrice) || 0),
          colorPreference: String(o.colorPreference || '').slice(0, 120),
          notes: String(o.notes || '').slice(0, 500),
          status: VALID_ORDER_STATUSES.has(st) ? st : 'Enviado no WhatsApp',
          createdAtMs: Number(o.createdAtMs) || Date.now(),
          affiliateCommission: Math.max(0, Number(o.affiliateCommission) || 0),
          affiliateCommissionRate: Math.max(0, Number(o.affiliateCommissionRate) || 0),
        };
      })
    : [];

  const pricing = input.pricing ? normalizePricing(input.pricing) : undefined;
  const shouldMarkMerged = input.markFirestoreMerged !== false;

  if (getActiveDbBackend() === 'd1') {
    await ensureD1Schema();
    return mergeLegacyIntoD1({
      categories,
      products,
      orders,
      pricing,
      pricingCustomized: input.pricingCustomized,
      markFirestoreMerged: shouldMarkMerged,
    });
  }

  const state = await readR2State();
  const catIds = new Set(state.categories.map((c) => c.id));
  const prodIds = new Set(state.products.map((p) => p.id));
  const orderIds = new Set(state.orders.map((o) => o.id));

  let mergedCategories = 0;
  for (const c of categories) {
    if (!c.id || catIds.has(c.id) || RESERVED_SECTION_NAMES.has(normalizeSectionName(c.label))) {
      continue;
    }
    state.categories.push(c);
    catIds.add(c.id);
    mergedCategories += 1;
  }

  let mergedProducts = 0;
  for (const p of products) {
    if (!p.id || prodIds.has(p.id)) continue;
    state.products.push(p);
    prodIds.add(p.id);
    mergedProducts += 1;
  }

  let mergedOrders = 0;
  for (const o of orders) {
    if (!o.id || orderIds.has(o.id)) continue;
    state.orders.push(o);
    orderIds.add(o.id);
    mergedOrders += 1;
  }

  if (pricing && input.pricingCustomized && !state.meta.pricingCustomized) {
    state.pricing = pricing;
    state.meta.pricingCustomized = true;
  }

  state.categories = sortCategories(state.categories);
  state.products = sortProducts(state.products);
  state.orders = sortOrders(state.orders);
  if (shouldMarkMerged) {
    state.meta.firestoreLegacyMerged = true;
  }
  await writeR2State(state);

  return { mergedProducts, mergedCategories, mergedOrders };
}
