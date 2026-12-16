import { auth } from '../lib/firebase';
import {
  CategoryItem,
  CustomerOrder,
  PricingSettings,
  Product,
  UserProfile,
} from '../types/catalog';

export interface CloudflareSnapshot {
  backend: 'd1' | 'r2';
  categories: CategoryItem[];
  products: Product[];
  orders?: CustomerOrder[];
  profile?: UserProfile | null;
  pricing?: PricingSettings;
  meta: {
    firestoreLegacyMerged: boolean;
    pricingCustomized: boolean;
  };
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function fetchCloudflareSnapshot(): Promise<CloudflareSnapshot> {
  const authHeaders = await getBearerHeader();
  const res = await fetch('/api/db', {
    method: 'GET',
    headers: {
      ...authHeaders,
    },
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => null)) as
    | (CloudflareSnapshot & { ok?: boolean; error?: string })
    | null;
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Erro ao carregar catálogo (${res.status}).`);
  }
  return data;
}

export async function fetchProductPhotos(productId: string): Promise<string[]> {
  try {
    const res = await fetch(
      `/api/db?productPhotos=${encodeURIComponent(productId)}`,
    );
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; photos?: string[] }
      | null;
    if (!res.ok || !data?.ok || !Array.isArray(data.photos)) return [];
    return data.photos.filter((p) => typeof p === 'string' && p.length > 0);
  } catch {
    return [];
  }
}

export async function postCloudflareDb<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const authHeaders = await getBearerHeader();
  if (!authHeaders.Authorization) {
    throw new Error('Faça login com sua conta Google para continuar.');
  }

  const res = await fetch('/api/db', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ action, ...payload }),
  });

  const data = (await res.json().catch(() => null)) as
    | (T & { ok?: boolean; error?: string })
    | null;

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Erro na operação (${res.status}).`);
  }
  return data;
}
