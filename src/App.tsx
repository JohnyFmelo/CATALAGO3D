import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
} from 'firebase/firestore';
import { MapPin, RefreshCw, Search, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import firebaseConfig from '../firebase-applet-config.json';
import { AdminCategoriesView } from './components/AdminCategoriesView';
import { AdminListingsView } from './components/AdminListingsView';
import { AdminPricingView } from './components/AdminPricingView';
import { AdminProductFormView } from './components/AdminProductFormView';
import { BrandLogo } from './components/BrandLogo';
import { ExtensionAuthScreen } from './components/ExtensionAuthScreen';
import { MyOrdersView } from './components/MyOrdersView';
import { OwnerBottomBar } from './components/OwnerBottomBar';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SidebarNav } from './components/SidebarNav';
import {
  auth,
  db,
  googleProvider,
  isAuthorizedOwnerEmail,
  isFirestoreQuotaError,
} from './lib/firebase';
import {
  AdminTab,
  CategoryItem,
  CustomerOrder,
  DEFAULT_CATEGORIES,
  DEFAULT_PRICING_SETTINGS,
  FilamentMaterial,
  NavSection,
  OrderStatus,
  PricingSettings,
  Product,
  ProductSection,
  UserProfile,
  getCategoryLabel,
} from './types/catalog';
import {
  BrowserStatsMap,
  loadBrowserStats,
  saveBrowserStats,
} from './utils/localStats';
import {
  AFFILIATE_COMMISSION_RATE,
  calculateAdjustedProductPrices,
  calculateAffiliateCommission,
  getDiscountPercent,
} from './utils/pricing';
import { normalizeProductColors } from './utils/productColors';
import {
  fetchCloudflareSnapshot,
  fetchProductPhotos,
  postCloudflareDb,
} from './utils/cloudflareClient';
import {
  isR2DisabledForSession,
  uploadPhotoToR2IfConfigured,
} from './utils/r2Upload';

const LEGACY_SAMPLE_IDS = new Set([
  'natal-arvore-low-poly',
  'natal-bola-personalizada',
  'natal-kit-renas',
  'natal-papai-noel-mesa',
  'ps-suporte-controle-parede',
  'ps-base-vertical-slim',
  'ps-porta-jogos',
  'starlink-suporte-parede-mini',
  'starlink-base-chao-standard',
  'starlink-clip-cabo',
  'dji-protetor-helices-mini',
  'dji-suporte-pouso',
  'dji-porta-baterias',
  'fimi-suporte-gimbal-palm',
  'fimi-tampa-lente',
  'fimi-adaptador-tripe',
]);

const RESERVED_SECTION_NAMES = new Set([
  'destaques',
  'ofertas',
  'meus pedidos',
  'pedidos recebidos',
]);

function normalizeSectionName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

// Slug usado na URL de cada seção (ex.: "Natal" -> "natal"; "Todos" -> raiz).
function sectionToSlug(section: NavSection): string {
  if (section === 'Destaques') return '';
  if (section === 'MeusPedidos') return 'meus-pedidos';
  return normalizeSectionName(section)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Lê o slug da seção a partir do caminho da URL (ex.: "/Natal" -> "natal").
function readSectionSlugFromPath(): string {
  try {
    return normalizeSectionName(decodeURIComponent(window.location.pathname))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  } catch {
    return '';
  }
}

function sanitizeIdSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || 'peca'}-${suffix}`;
}

type ProductContactKey = 'johny' | 'karol';

function getProductContactKey(email?: string | null): ProductContactKey | null {
  const normalizedEmail = email?.trim().toLowerCase();
  if (normalizedEmail === 'johny.f.melo@gmail.com') return 'johny';
  if (normalizedEmail === 'karoll06araujo@gmail.com') return 'karol';
  return null;
}

const CATALOG_LOAD_ERROR_FALLBACK = 'Não foi possível carregar o catálogo agora.';

function mapCategoryDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>,
): CategoryItem[] {
  const items: CategoryItem[] = docs
    .map((d) => {
      const data = d.data();
      const fallbackIcon =
        DEFAULT_CATEGORIES.find((def) => def.id === d.id)?.icon || '';
      return {
        id: d.id,
        label: String(data.label || d.id),
        order: typeof data.order === 'number' ? data.order : 0,
        icon: typeof data.icon === 'string' ? data.icon : fallbackIcon,
      };
    })
    .filter((cat) => !RESERVED_SECTION_NAMES.has(normalizeSectionName(cat.label)));
  items.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'));
  return items;
}

function mapProductDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>,
): Product[] {
  const items: Product[] = docs.map((d) => {
    const data = d.data();
    const cover = String(data.photo || '');
    const photos = Array.isArray(data.photos)
      ? data.photos.map((p: unknown) => String(p || '')).filter(Boolean)
      : cover
        ? [cover]
        : [];
    return {
      id: d.id,
      name: String(data.name || ''),
      section: String(data.section || 'Natal') as ProductSection,
      material: (data.material === 'PETG' ? 'PETG' : 'PLA') as FilamentMaterial,
      price: Number(data.price) || 0,
      oldPrice: Number(data.oldPrice) || 0,
      emoji: String(data.emoji || '📦'),
      description: String(data.description || ''),
      photo: cover || photos[0] || '',
      photos,
      makerWorldUrl: String(data.makerWorldUrl || ''),
      hours: Number(data.hours) || 0,
      grams: Number(data.grams) || 0,
      clicks: Number(data.clicks) || 0,
      searches: Number(data.searches) || 0,
      manualPrice: Boolean(data.manualPrice),
      colors: normalizeProductColors(data.colors),
      commissionRate:
        Number(data.commissionRate) > 0 ? Math.min(1, Number(data.commissionRate)) : undefined,
      ownerId: data.ownerId ? String(data.ownerId) : undefined,
      contactKey:
        data.contactKey === 'johny' || data.contactKey === 'karol'
          ? data.contactKey
          : undefined,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  });
  items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return items;
}

function getProductCreatedAtMs(product: Product): number {
  const value = product.createdAt as
    | number
    | { toMillis?: () => number }
    | undefined;
  if (typeof value === 'number') return value;
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  return 0;
}

function mapOrderDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>,
): CustomerOrder[] {
  const items: CustomerOrder[] = docs.map((d) => {
    const data = d.data();
    const ts = data.createdAt as { toMillis?: () => number } | undefined;
    return {
      id: d.id,
      customerId: String(data.customerId || ''),
      customerEmail: String(data.customerEmail || ''),
      customerName: String(data.customerName || ''),
      customerPhone: String(data.customerPhone || ''),
      customerAddress: String(data.customerAddress || ''),
      productId: String(data.productId || ''),
      productName: String(data.productName || ''),
      productPhoto: String(data.productPhoto || ''),
      productEmoji: String(data.productEmoji || '📦'),
      material: (data.material === 'PETG' ? 'PETG' : 'PLA') as FilamentMaterial,
      quantity: Number(data.quantity) || 1,
      unitPrice: Number(data.unitPrice) || 0,
      totalPrice: Number(data.totalPrice) || 0,
      colorPreference: String(data.colorPreference || ''),
      notes: String(data.notes || ''),
      status: (data.status || 'Enviado no WhatsApp') as OrderStatus,
      createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
    };
  });
  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items;
}

function parsePricingDoc(d: Record<string, unknown>): PricingSettings {
  return {
    plaPerKg: Number(d.plaPerKg ?? d.filamentPerKg ?? DEFAULT_PRICING_SETTINGS.plaPerKg),
    petgPerKg: Number(d.petgPerKg ?? DEFAULT_PRICING_SETTINGS.petgPerKg),
    cuiabaKwhRate: Number(d.cuiabaKwhRate ?? DEFAULT_PRICING_SETTINGS.cuiabaKwhRate),
    printerWatts: Number(d.printerWatts ?? DEFAULT_PRICING_SETTINGS.printerWatts),
    machinePerHour: Number(d.machinePerHour ?? DEFAULT_PRICING_SETTINGS.machinePerHour),
    errorRatePercent: Number(d.errorRatePercent ?? DEFAULT_PRICING_SETTINGS.errorRatePercent),
    marginPercent: Number(d.marginPercent ?? DEFAULT_PRICING_SETTINGS.marginPercent),
    packaging: Number(d.packaging ?? DEFAULT_PRICING_SETTINGS.packaging),
  };
}

const AFFILIATE_PHONE_KEY_PREFIX = 'criar-studio-affiliate-phone:';

// Guarda o WhatsApp do afiliado no navegador para cadastrar apenas uma vez.
function loadStoredAffiliatePhone(uid: string): string {
  if (!uid) return '';
  try {
    return (window.localStorage.getItem(AFFILIATE_PHONE_KEY_PREFIX + uid) || '').replace(
      /\D/g,
      '',
    );
  } catch {
    return '';
  }
}

function saveStoredAffiliatePhone(uid: string, digits: string): void {
  if (!uid || digits.length < 10) return;
  try {
    window.localStorage.setItem(AFFILIATE_PHONE_KEY_PREFIX + uid, digits);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const isExtAuthMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('ext-auth') === '1';
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accountType, setAccountType] = useState<'cliente' | 'afiliado'>(() => {
    try {
      return window.localStorage.getItem('criar-studio-account-type') === 'afiliado'
        ? 'afiliado'
        : 'cliente';
    } catch {
      return 'cliente';
    }
  });

  // Parâmetros de link compartilhado pelo afiliado: ?ref=<whatsapp> e ?produto=<id>
  const [affiliateRef] = useState(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('ref') || '').replace(/\D/g, '');
  });
  const [deepLinkProductId] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('produto') || '';
  });

  // Cadastro do WhatsApp do afiliado (único, lembrado no navegador)
  const [affiliateGateDismissed, setAffiliateGateDismissed] = useState(false);
  const [affiliateGateForceOpen, setAffiliateGateForceOpen] = useState(false);
  const [affiliatePhoneDraft, setAffiliatePhoneDraft] = useState('');
  const [affiliatePhoneSaving, setAffiliatePhoneSaving] = useState(false);
  const [affiliatePhoneError, setAffiliatePhoneError] = useState<string | null>(null);

  // Catalog, categories, orders & Cloudflare DB state
  const [firestoreCategories, setFirestoreCategories] = useState<CategoryItem[]>([]);
  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(
    () => Boolean(deepLinkProductId || affiliateRef),
  );
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(null);
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [firestoreLegacyMerged, setFirestoreLegacyMerged] = useState(true);
  const [legacySyncMessage, setLegacySyncMessage] = useState<string | null>(null);
  const [legacySyncBusy, setLegacySyncBusy] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [pricingSettings, setPricingSettings] = useState<PricingSettings>(
    DEFAULT_PRICING_SETTINGS,
  );
  const catalogFetchInFlightRef = useRef(false);
  const legacyMergeAttemptedRef = useRef(false);

  // Storefront navigation & search
  const [activeSection, setActiveSection] = useState<NavSection>('Destaques');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Owner navigation
  const [adminTab, setAdminTab] = useState<AdminTab>('catalogo');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Theme (defaults to light version as requested)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('criar-studio-theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('criar-studio-theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem('criar-studio-account-type', accountType);
    } catch {
      // Ignore storage errors
    }
  }, [accountType]);

  // Per-browser click & search rankings
  const [browserStats, setBrowserStats] = useState<BrowserStatsMap>(() =>
    loadBrowserStats(),
  );
  const lastTrackedQueryRef = useRef('');

  const isOwner = Boolean(
    user &&
      user.emailVerified &&
      (isAuthorizedOwnerEmail(user.email) || isAdminDoc),
  );

  const isAffiliate = accountType === 'afiliado' && Boolean(user) && !isOwner;

  // WhatsApp do afiliado: usa o do perfil e, na ausência, o guardado no navegador.
  // Cadastra-se uma única vez por conta — não é pedido novamente.
  const profileAffiliatePhone = (userProfile?.phone || '').replace(/\D/g, '');
  const affiliateWhatsApp =
    profileAffiliatePhone.length >= 10
      ? profileAffiliatePhone
      : loadStoredAffiliatePhone(user?.uid || '');
  const showAffiliateGate =
    isAffiliate &&
    Boolean(userProfile) &&
    (affiliateGateForceOpen ||
      (affiliateWhatsApp.length < 10 && !affiliateGateDismissed));

  // Persiste o WhatsApp do perfil localmente (resiliente a falhas de carregamento).
  useEffect(() => {
    if (!user || profileAffiliatePhone.length < 10) return;
    saveStoredAffiliatePhone(user.uid, profileAffiliatePhone);
  }, [user, profileAffiliatePhone]);

  // Abre o produto do anúncio quando o visitante chega por um link compartilhado (?produto=)
  useEffect(() => {
    if (!deepLinkProductId || selectedProduct) return;
    const found = firestoreProducts.find((p) => p.id === deepLinkProductId);
    if (found) setSelectedProduct(found);
  }, [deepLinkProductId, firestoreProducts, selectedProduct]);

  // Auth listener (uses Firebase Auth only — zero Firestore reads on sign-in)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (nextUser && nextUser.emailVerified) {
        const adminRole = isAuthorizedOwnerEmail(nextUser.email);
        setIsAdminDoc(adminRole);
        setUserProfile({
          uid: nextUser.uid,
          email: nextUser.email || '',
          displayName: nextUser.displayName || '',
          phone: '',
          address: '',
          role: adminRole ? 'admin' : 'cliente',
        });
      } else {
        setIsAdminDoc(false);
        setUserProfile(null);
        setOrders([]);
        setAdminTab('catalogo');
        setActiveSection((prev) => (prev === 'MeusPedidos' ? 'Destaques' : prev));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Surfaces errors from the redirect fallback flow (popup blocked in embeds)
  useEffect(() => {
    void getRedirectResult(auth).catch(() => {
      setAuthError('Não foi possível concluir o login Google. Tente novamente.');
    });
  }, []);

  // Automatically syncs logged-in owner credentials with the Chrome Side Panel extension
  useEffect(() => {
    if (!authReady || !user || !isOwner) return;

    const pushAuthToExtension = async () => {
      try {
        const idToken = await user.getIdToken();
        window.postMessage(
          {
            type: 'CRIAR_STUDIO_EXT_AUTH',
            closeTab: false,
            payload: {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || '',
              photoURL: user.photoURL || '',
              idToken,
              refreshToken: user.refreshToken || '',
              apiKey: firebaseConfig.apiKey,
              projectId: firebaseConfig.projectId,
              databaseId: firebaseConfig.firestoreDatabaseId,
              appUrl: window.location.origin,
              obtainedAt: Date.now(),
            },
          },
          window.location.origin,
        );
      } catch {
        // Ignore silent sync failures
      }
    };

    void pushAuthToExtension();

    const handleSyncRequest = (event: MessageEvent) => {
      if (
        event.source === window &&
        event.data &&
        typeof event.data === 'object' &&
        event.data.type === 'CRIAR_STUDIO_EXT_REQUEST_SYNC'
      ) {
        void pushAuthToExtension();
      }
    };

    window.addEventListener('message', handleSyncRequest);
    return () => window.removeEventListener('message', handleSyncRequest);
  }, [authReady, user, isOwner]);

  // Primary Cloudflare D1/R2 data loader
  const loadCloudflareCatalog = useCallback(async () => {
    if (isExtAuthMode || catalogFetchInFlightRef.current) return;
    catalogFetchInFlightRef.current = true;
    setCatalogSyncing(true);
    try {
      const snap = await fetchCloudflareSnapshot();
      setFirestoreCategories(snap.categories || []);
      setFirestoreProducts(snap.products || []);
      setFirestoreLegacyMerged(Boolean(snap.meta?.firestoreLegacyMerged));
      if (Array.isArray(snap.orders)) {
        setOrders(snap.orders);
      }
      if (snap.profile) {
        setUserProfile(snap.profile);
      }
      if (snap.pricing) {
        setPricingSettings(snap.pricing);
      }
      setCatalogLoadError(null);
    } catch (err) {
      setCatalogLoadError(
        err instanceof Error ? err.message : CATALOG_LOAD_ERROR_FALLBACK,
      );
    } finally {
      setProductsLoaded(true);
      setCatalogSyncing(false);
      catalogFetchInFlightRef.current = false;
    }
  }, [isExtAuthMode]);

  useEffect(() => {
    if (!authReady || isExtAuthMode) return;
    void loadCloudflareCatalog();
  }, [authReady, user?.uid, isExtAuthMode, loadCloudflareCatalog]);

  useEffect(() => {
    if (isExtAuthMode) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadCloudflareCatalog();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isExtAuthMode, loadCloudflareCatalog]);

  // One-time additive merge of legacy Firestore items into Cloudflare D1/R2 once quota allows
  const attemptLegacyFirestoreMerge = useCallback(
    async (manual = false) => {
      if (!isOwner || !user || isExtAuthMode || legacySyncBusy) return;
      if (!manual && (firestoreLegacyMerged || legacyMergeAttemptedRef.current)) {
        return;
      }
      legacyMergeAttemptedRef.current = true;
      setLegacySyncBusy(true);
      if (manual) {
        setLegacySyncMessage('Verificando produtos antigos no Firestore...');
      }

      try {
        const [catSnap, prodSnap] = await Promise.all([
          getDocs(query(collection(db, 'categories'), limit(100))),
          getDocs(query(collection(db, 'products'), limit(150))),
        ]);
        const [orderSnap, pricingSnap] = await Promise.all([
          getDocs(query(collection(db, 'orders'), limit(100))).catch(() => null),
          getDoc(doc(db, 'settings', 'pricing')).catch(() => null),
        ]);

        const legacyCategories = mapCategoryDocs(catSnap.docs);
        const existingIds = new Set(firestoreProducts.map((p) => p.id));
        const rawProducts = mapProductDocs(prodSnap.docs).filter(
          (p) => !LEGACY_SAMPLE_IDS.has(p.id) && !existingIds.has(p.id),
        );
        const legacyOrders = (orderSnap ? mapOrderDocs(orderSnap.docs) : []).map((o) => ({
          ...o,
          productPhoto: o.productPhoto.startsWith('data:')
            ? ''
            : o.productPhoto.slice(0, 500),
        }));
        const legacyPricing =
          pricingSnap && pricingSnap.exists()
            ? parsePricingDoc(pricingSnap.data())
            : undefined;

        // Upload any old Base64 photos to Cloudflare R2 (bounded concurrency, stops if R2 returns 501)
        const uploadedUrlCache = new Map<string, string>();
        const uploadDedup = async (src: string): Promise<string> => {
          if (!src || !src.startsWith('data:image/') || isR2DisabledForSession()) {
            return src;
          }
          const cached = uploadedUrlCache.get(src);
          if (cached) return cached;
          const uploaded = await uploadPhotoToR2IfConfigured(src);
          uploadedUrlCache.set(src, uploaded);
          return uploaded;
        };

        const migratedProducts: Product[] = [];
        for (let idx = 0; idx < rawProducts.length; idx += 1) {
          const prod = rawProducts[idx];
          if (isR2DisabledForSession()) {
            migratedProducts.push(prod);
            continue;
          }
          setLegacySyncMessage(
            `Preparando fotos do Firestore (${idx + 1}/${rawProducts.length})...`,
          );
          const candidatePhotos = prod.photos.slice(0, 10);
          const nextPhotos: string[] = [];
          for (let j = 0; j < candidatePhotos.length; j += 4) {
            const chunk = candidatePhotos.slice(j, j + 4);
            const urls = await Promise.all(chunk.map((ph) => uploadDedup(ph)));
            for (const url of urls) {
              if (url && !nextPhotos.includes(url)) nextPhotos.push(url);
            }
          }
          const nextCover = prod.photo
            ? await uploadDedup(prod.photo)
            : nextPhotos[0] || '';
          migratedProducts.push({
            ...prod,
            photo: nextCover || nextPhotos[0] || '',
            photos: nextPhotos.length > 0 ? nextPhotos : nextCover ? [nextCover] : [],
          });
        }

        // Split migratedProducts into byte-safe and count-safe batches (<800 KB and <=4 items)
        const productBatches: Product[][] = [];
        let currentBatch: Product[] = [];
        let currentBytes = 0;
        for (const prod of migratedProducts) {
          const prodBytes = JSON.stringify(prod).length;
          if (
            currentBatch.length >= 4 ||
            (currentBatch.length > 0 && currentBytes + prodBytes > 800_000)
          ) {
            productBatches.push(currentBatch);
            currentBatch = [];
            currentBytes = 0;
          }
          currentBatch.push(prod);
          currentBytes += prodBytes;
        }
        if (currentBatch.length > 0) {
          productBatches.push(currentBatch);
        }
        if (productBatches.length === 0) {
          productBatches.push([]);
        }

        type MergeBatchResponse = {
          mergedProducts: number;
          mergedCategories: number;
          mergedOrders: number;
          categories?: CategoryItem[];
          products?: Product[];
          orders?: CustomerOrder[];
          pricing?: PricingSettings;
        };

        let totalMergedProducts = 0;
        let totalMergedCategories = 0;
        let sentCount = 0;
        let finalRes: MergeBatchResponse | null = null;

        try {
          for (let bIdx = 0; bIdx < productBatches.length; bIdx += 1) {
            const batch = productBatches[bIdx];
            const isFirst = bIdx === 0;
            const isLast = bIdx === productBatches.length - 1;
            sentCount += batch.length;

            if (migratedProducts.length > 0) {
              setLegacySyncMessage(
                `Importando do Firestore (${sentCount}/${migratedProducts.length} produtos)...`,
              );
            }

            const batchRes = await postCloudflareDb<MergeBatchResponse>('merge-legacy', {
              categories: isFirst ? legacyCategories : [],
              products: batch,
              orders: isFirst ? legacyOrders : [],
              ...(isFirst
                ? {
                    pricing: legacyPricing,
                    pricingCustomized: Boolean(pricingSnap?.exists()),
                  }
                : {}),
              markFirestoreMerged: isLast,
              skipSnapshot: !isLast,
            });

            totalMergedProducts += batchRes.mergedProducts || 0;
            totalMergedCategories += batchRes.mergedCategories || 0;
            if (isLast) {
              finalRes = batchRes;
            }
          }
        } catch (batchErr) {
          void loadCloudflareCatalog();
          throw batchErr;
        }

        if (finalRes?.categories) setFirestoreCategories(finalRes.categories);
        if (finalRes?.products) setFirestoreProducts(finalRes.products);
        if (Array.isArray(finalRes?.orders)) setOrders(finalRes.orders);
        if (finalRes?.pricing) setPricingSettings(finalRes.pricing);
        setFirestoreLegacyMerged(true);
        setLegacySyncMessage(
          totalMergedProducts > 0 || totalMergedCategories > 0
            ? `Migração concluída: ${totalMergedProducts} produto(s) e ${totalMergedCategories} seção(ões) do Firestore somados ao Cloudflare!`
            : 'Catálogo já sincronizado com o Firestore.',
        );
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          if (manual) {
            setLegacySyncMessage(
              'A cota gratuita de leitura do Firestore ainda não reiniciou (reinicia às 05h00 de Brasília). Novos produtos já estão sendo salvos normalmente no Cloudflare.',
            );
          }
        } else {
          setLegacySyncMessage(
            err instanceof Error
              ? err.message
              : 'Não foi possível concluir a importação do Firestore agora.',
          );
        }
      } finally {
        setLegacySyncBusy(false);
      }
    },
    [
      isOwner,
      user,
      isExtAuthMode,
      legacySyncBusy,
      firestoreLegacyMerged,
      firestoreProducts,
      loadCloudflareCatalog,
    ],
  );

  useEffect(() => {
    if (!authReady || !isOwner || !user || !productsLoaded || firestoreLegacyMerged || isExtAuthMode) {
      return;
    }
    void attemptLegacyFirestoreMerge(false);
  }, [
    authReady,
    isOwner,
    user,
    productsLoaded,
    firestoreLegacyMerged,
    isExtAuthMode,
    attemptLegacyFirestoreMerge,
  ]);

  // Visible products
  const products: Product[] = useMemo(() => {
    return firestoreProducts
      .filter((p) => !LEGACY_SAMPLE_IDS.has(p.id))
      .map((p) => ({
        ...p,
        clicks: p.clicks + (browserStats.clicks[p.id] || 0),
        searches: p.searches + (browserStats.searches[p.id] || 0),
      }));
  }, [firestoreProducts, browserStats]);

  // Active categories (defaults until owner customizes them in Firestore)
  const categories: CategoryItem[] = useMemo(() => {
    if (firestoreCategories.length === 0) {
      return DEFAULT_CATEGORIES;
    }
    return [...firestoreCategories].sort(
      (a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'),
    );
  }, [firestoreCategories]);

  // Section counts
  const offerCount = useMemo(
    () => products.filter((p) => getDiscountPercent(p.price, p.oldPrice) !== null).length,
    [products],
  );

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of categories) {
      counts[cat.id] = 0;
    }
    for (const p of products) {
      counts[p.section] = (counts[p.section] || 0) + 1;
    }
    return counts;
  }, [products, categories]);

  // Link direto por seção: /natal abre Natal, /ofertas abre Ofertas, raiz abre "Todos".
  const initialSectionSlugRef = useRef<string>(readSectionSlugFromPath());
  const urlSectionResolvedRef = useRef(false);

  useEffect(() => {
    if (urlSectionResolvedRef.current) return;
    const slug = initialSectionSlugRef.current;

    if (!slug) {
      urlSectionResolvedRef.current = true;
      return;
    }
    if (slug === 'ofertas') {
      urlSectionResolvedRef.current = true;
      setActiveSection('Ofertas');
      return;
    }
    if (slug === 'meus-pedidos') {
      urlSectionResolvedRef.current = true;
      setActiveSection('MeusPedidos');
      return;
    }
    // As categorias só são conhecidas depois que o catálogo carrega
    if (!productsLoaded) return;

    urlSectionResolvedRef.current = true;
    const match = categories.find(
      (cat) => sectionToSlug(cat.id) === slug || sectionToSlug(cat.label) === slug,
    );
    if (match) setActiveSection(match.id);
  }, [categories, productsLoaded]);

  // Mantém a URL apontando para a seção aberta (link compartilhável).
  useEffect(() => {
    if (!urlSectionResolvedRef.current) return;
    const slug = sectionToSlug(activeSection);
    const target = slug ? `/${slug}` : '/';
    if (window.location.pathname !== target) {
      window.history.replaceState(null, '', target);
    }
  }, [activeSection]);

  // Matching helper for search
  const matchesQuery = useCallback(
    (product: Product, term: string) => {
      const q = term.trim().toLowerCase();
      if (!q) return true;
      const sectionLabel = getCategoryLabel(product.section, categories).toLowerCase();
      return (
        product.name.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q) ||
        product.section.toLowerCase().includes(q) ||
        sectionLabel.includes(q)
      );
    },
    [categories],
  );

  // Debounced per-browser search score tracking
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      if (trimmed.length === 0) {
        lastTrackedQueryRef.current = '';
      }
      return;
    }
    const timer = window.setTimeout(() => {
      const normalized = trimmed.toLowerCase();
      if (lastTrackedQueryRef.current === normalized) return;
      const matched = products.filter((p) => matchesQuery(p, normalized));
      if (matched.length === 0) return;

      lastTrackedQueryRef.current = normalized;
      setBrowserStats((prev) => {
        const nextSearches = { ...prev.searches };
        for (const item of matched) {
          nextSearches[item.id] = (nextSearches[item.id] || 0) + 1;
        }
        const next = { ...prev, searches: nextSearches };
        saveBrowserStats(next);
        return next;
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [searchQuery, products, matchesQuery]);

  // Filtered & ranked product list for current view
  const isSearching = searchQuery.trim().length > 0;

  const displayedProducts = useMemo(() => {
    if (isSearching) {
      return products.filter((p) => matchesQuery(p, searchQuery));
    }

    if (activeSection === 'Destaques') {
      // "Todos": lançamentos mais recentes no topo.
      return [...products].sort(
        (a, b) => getProductCreatedAtMs(b) - getProductCreatedAtMs(a),
      );
    }

    if (activeSection === 'Ofertas') {
      return [...products]
        .filter((p) => p.oldPrice > p.price && p.price > 0)
        .sort((a, b) => {
          const da = getDiscountPercent(a.price, a.oldPrice) || 0;
          const dbPct = getDiscountPercent(b.price, b.oldPrice) || 0;
          return dbPct - da;
        });
    }

    if (activeSection === 'MeusPedidos') {
      return [];
    }

    return products.filter((p) => p.section === activeSection);
  }, [
    isSearching,
    products,
    matchesQuery,
    searchQuery,
    activeSection,
  ]);

  // Affiliate commission for the currently opened product
  const selectedProductCommission = useMemo(() => {
    if (!isAffiliate || !selectedProduct) return null;
    return calculateAffiliateCommission(selectedProduct, pricingSettings);
  }, [isAffiliate, selectedProduct, pricingSettings]);

  // Handlers
  const handleSelectProduct = (product: Product) => {
    setBrowserStats((prev) => {
      const nextClicks = {
        ...prev.clicks,
        [product.id]: (prev.clicks[product.id] || 0) + 1,
      };
      const next = { ...prev, clicks: nextClicks };
      saveBrowserStats(next);
      return next;
    });
    setSelectedProduct(product);
  };

  const photosFetchedRef = useRef<Set<string>>(new Set());

  // A galeria pesada não vem no catálogo; é buscada só quando o cliente abre o detalhe.
  useEffect(() => {
    const id = selectedProduct?.id;
    if (!id) return;
    if ((selectedProduct?.photos?.length ?? 0) > 1) return;
    if (photosFetchedRef.current.has(id)) return;
    photosFetchedRef.current.add(id);
    let cancelled = false;
    fetchProductPhotos(id)
      .then((photos) => {
        if (cancelled || photos.length === 0) return;
        setSelectedProduct((prev) =>
          prev && prev.id === id ? { ...prev, photos } : prev,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedProduct]);

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    setAdminTab('catalogo');
    setSearchQuery('');
  };

  const handleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      // Popups são bloqueados em preview/iframe: recorre ao redirecionamento
      const needsRedirect =
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported';
      if (needsRedirect) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          // segue para exibir a mensagem de erro abaixo
        }
      }
      setAuthError('Não foi possível entrar com a conta Google.');
    }
  };

  const handleClientLogin = async () => {
    setAccountType('cliente');
    await handleLogin();
  };

  const handleAffiliateClick = async () => {
    setAccountType('afiliado');
    await handleLogin();
  };

  const handleLogout = async () => {
    await signOut(auth);
    setAdminTab('catalogo');
    if (activeSection === 'MeusPedidos') {
      setActiveSection('Destaques');
    }
  };

  const handleSaveProfile = async (data: {
    displayName: string;
    phone: string;
    address: string;
  }) => {
    if (!user) throw new Error('Faça login para salvar seus dados.');
    const res = await postCloudflareDb<{ profile: UserProfile }>('save-profile', {
      displayName: data.displayName,
      phone: data.phone,
      address: data.address,
    });
    setUserProfile(res.profile);
  };

  const handleSaveAffiliatePhone = async () => {
    const digits = affiliatePhoneDraft.replace(/\D/g, '');
    if (digits.length < 10) {
      setAffiliatePhoneError('Informe um WhatsApp válido com DDD.');
      return;
    }
    if (user) {
      // Guarda localmente: o cadastro é único e não deve ser pedido novamente.
      saveStoredAffiliatePhone(user.uid, digits);
    }
    setAffiliatePhoneSaving(true);
    setAffiliatePhoneError(null);
    try {
      await handleSaveProfile({
        displayName: userProfile?.displayName || user?.displayName || '',
        phone: digits,
        address: userProfile?.address || '',
      });
    } catch (err) {
      // Mesmo com falha no servidor, mantém o cadastro local e não pede de novo.
      console.warn('Falha ao sincronizar o WhatsApp do afiliado.', err);
    } finally {
      setAffiliateGateForceOpen(false);
      setAffiliateGateDismissed(true);
      setAffiliatePhoneDraft('');
      setAffiliatePhoneSaving(false);
    }
  };

  const handleSaveOrder = async (orderData: {
    product: Product;
    quantity: number;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    colorPreference: string;
    notes: string;
  }) => {
    if (!user) return;
    const affiliateCommission = isAffiliate
      ? calculateAffiliateCommission(orderData.product, pricingSettings)
      : null;
    const effectiveCommissionRate =
      orderData.product.commissionRate && orderData.product.commissionRate > 0
        ? orderData.product.commissionRate
        : AFFILIATE_COMMISSION_RATE;
    const res = await postCloudflareDb<{ order: CustomerOrder }>('create-order', {
      customerName: orderData.customerName || user.displayName || '',
      customerPhone: orderData.customerPhone,
      customerAddress: orderData.customerAddress,
      productId: orderData.product.id,
      productName: orderData.product.name,
      productPhoto: orderData.product.photo || '',
      productEmoji: orderData.product.emoji || '📦',
      material: orderData.product.material || 'PLA',
      quantity: orderData.quantity,
      unitPrice: orderData.product.price,
      colorPreference: orderData.colorPreference,
      notes: orderData.notes,
      affiliateCommission: affiliateCommission ?? 0,
      affiliateCommissionRate: isAffiliate ? effectiveCommissionRate : 0,
    });
    setOrders((prev) => [res.order, ...prev]);
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!user || !isOwner) return;
    await postCloudflareDb('update-order-status', { id: orderId, status });
    setOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status } : order)),
    );
  };

  const handleSaveProduct = async (payload: {
    id?: string;
    name: string;
    section: ProductSection;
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
    manualPrice: boolean;
    colors: string[];
    commissionRate?: number;
  }) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para salvar.');
    }

    const existingProduct = payload.id
      ? firestoreProducts.find((product) => product.id === payload.id)
      : undefined;
    const cleanColors = normalizeProductColors(payload.colors);
    const contactKey =
      existingProduct?.contactKey || getProductContactKey(user.email) || 'johny';

    const res = await postCloudflareDb<{ product: Product }>('save-product', {
      id: payload.id,
      name: payload.name,
      section: payload.section,
      material: payload.material,
      price: payload.price,
      oldPrice: payload.oldPrice,
      emoji: payload.emoji,
      description: payload.description,
      photo: payload.photo,
      photos: payload.photos,
      makerWorldUrl: payload.makerWorldUrl,
      hours: payload.hours,
      grams: payload.grams,
      manualPrice: Boolean(payload.manualPrice),
      colors: cleanColors,
      commissionRate: payload.commissionRate,
      contactKey,
    });

    const saved = res.product;
    setFirestoreProducts((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      const next = exists
        ? prev.map((p) => (p.id === saved.id ? saved : p))
        : [...prev, saved];
      return [...next].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    });

    setTimeout(() => {
      setEditingProduct(null);
      setAdminTab('anuncios');
    }, 450);
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!user || !isOwner) return;
    await postCloudflareDb('delete-product', { id: productId });
    setFirestoreProducts((prev) => prev.filter((p) => p.id !== productId));
    setEditingProduct(null);
    setAdminTab('anuncios');
  };

  const handleSavePricingSettings = async (
    next: PricingSettings,
  ): Promise<number> => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para salvar.');
    }

    const candidates = firestoreProducts.filter(
      (p) => !p.manualPrice && (p.hours > 0 || p.grams > 0),
    );
    const updates: { id: string; price: number; oldPrice: number }[] = [];

    for (const p of candidates) {
      const adjusted = calculateAdjustedProductPrices(p, next);
      if (
        Math.abs(adjusted.price - p.price) >= 0.01 ||
        Math.abs(adjusted.oldPrice - p.oldPrice) >= 0.01
      ) {
        updates.push({
          id: p.id,
          price: adjusted.price,
          oldPrice: adjusted.oldPrice,
        });
      }
    }

    const res = await postCloudflareDb<{
      pricing: PricingSettings;
      updatedCount: number;
    }>('save-pricing', {
      settings: next,
      updates,
    });

    setPricingSettings(res.pricing || next);
    if (updates.length > 0) {
      const updateMap = new Map(updates.map((u) => [u.id, u]));
      setFirestoreProducts((prev) =>
        prev.map((p) => {
          const u = updateMap.get(p.id);
          return u ? { ...p, price: u.price, oldPrice: u.oldPrice } : p;
        }),
      );
    }

    return res.updatedCount ?? updates.length;
  };

  const handleDeleteAllProducts = async () => {
    if (!user || !isOwner) return;
    await postCloudflareDb('delete-all-products');
    setFirestoreProducts([]);
    setEditingProduct(null);
  };

  const handleCreateCategory = async (label: string, icon: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para editar seções.');
    }
    const res = await postCloudflareDb<{ categories: CategoryItem[] }>(
      'create-category',
      { label, icon },
    );
    setFirestoreCategories(res.categories || []);
  };

  const handleUpdateCategory = async (id: string, label: string, icon: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para editar seções.');
    }
    const res = await postCloudflareDb<{ categories: CategoryItem[] }>(
      'update-category',
      { id, label, icon },
    );
    setFirestoreCategories(res.categories || []);
  };

  const handleMoveCategory = async (id: string, direction: 'up' | 'down') => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para reordenar seções.');
    }
    const res = await postCloudflareDb<{ categories: CategoryItem[] }>(
      'move-category',
      { id, direction },
    );
    setFirestoreCategories(res.categories || []);
  };

  const handleDeleteCategory = async (id: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para remover seções.');
    }
    const res = await postCloudflareDb<{ categories: CategoryItem[] }>(
      'delete-category',
      { id },
    );
    setFirestoreCategories(res.categories || []);
    if (activeSection === id) {
      setActiveSection('Destaques');
    }
  };

  const handleOwnerTabSelect = (tab: AdminTab) => {
    if (tab === 'novo') {
      setEditingProduct(null);
    }
    setAdminTab(tab);
  };

  const mainTitle = isSearching
    ? `Resultados para “${searchQuery.trim()}”`
    : activeSection === 'Destaques'
      ? 'Todos'
      : activeSection === 'Ofertas'
        ? 'Ofertas'
        : activeSection === 'MeusPedidos'
          ? isOwner
            ? 'Pedidos recebidos'
            : 'Meus pedidos'
          : getCategoryLabel(activeSection, categories);

  const isOfertasEmptyContext =
    !isSearching && activeSection === 'Ofertas';

  if (isExtAuthMode) {
    return (
      <ExtensionAuthScreen
        user={user}
        authReady={authReady}
        isOwner={isOwner}
        authError={authError}
        onLoginClick={handleLogin}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <SidebarNav
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        categories={categories}
        offerCount={offerCount}
        sectionCounts={sectionCounts}
        ordersCount={orders.length}
        isOwner={isOwner}
        isAffiliate={isAffiliate}
        affiliateWhatsApp={affiliateWhatsApp || null}
        onRegisterAffiliatePhone={() => {
          setAffiliatePhoneDraft(affiliateWhatsApp);
          setAffiliatePhoneError(null);
          setAffiliateGateForceOpen(true);
          setAffiliateGateDismissed(false);
        }}
        isManagingCategories={isOwner && adminTab === 'secoes'}
        userEmail={user?.email || null}
        userName={userProfile?.displayName || user?.displayName || null}
        userPhotoUrl={user?.photoURL || null}
        authError={authError}
        onLoginClick={handleClientLogin}
        onAffiliateClick={handleAffiliateClick}
        onLogoutClick={handleLogout}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim().length > 0 && adminTab !== 'catalogo') {
            setAdminTab('catalogo');
          }
        }}
      />

      <main
        className={`flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-4 sm:py-6 lg:py-8 ${
          isOwner ? 'pb-24' : 'pb-12'
        }`}
      >
        <div className="max-w-5xl mx-auto">
          {isOwner && adminTab === 'anuncios' ? (
            <AdminListingsView
              products={products}
              categories={categories}
              pricingSettings={pricingSettings}
              onEdit={(prod) => {
                setEditingProduct(prod);
                setAdminTab('novo');
              }}
              onManageCategories={() => setAdminTab('secoes')}
              onClose={() => setAdminTab('catalogo')}
            />
          ) : isOwner && adminTab === 'novo' ? (
            <AdminProductFormView
              editingProduct={editingProduct}
              categories={categories}
              pricingSettings={pricingSettings}
              onManageCategories={() => setAdminTab('secoes')}
              onSave={handleSaveProduct}
              onDelete={handleDeleteProduct}
              onClose={() => {
                setEditingProduct(null);
                setAdminTab('catalogo');
              }}
            />
          ) : isOwner && adminTab === 'precos' ? (
            <AdminPricingView
              settings={pricingSettings}
              productCount={products.length}
              autoAdjustedCount={
                products.filter(
                  (p) => !p.manualPrice && (p.hours > 0 || p.grams > 0),
                ).length
              }
              manualCount={products.filter((p) => Boolean(p.manualPrice)).length}
              onSaveSettings={handleSavePricingSettings}
              onDeleteAllProducts={handleDeleteAllProducts}
              onClose={() => setAdminTab('catalogo')}
            />
          ) : isOwner && adminTab === 'secoes' ? (
            <AdminCategoriesView
              categories={categories}
              sectionCounts={sectionCounts}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onMoveCategory={handleMoveCategory}
              onDeleteCategory={handleDeleteCategory}
              onClose={() => setAdminTab('catalogo')}
            />
          ) : activeSection === 'MeusPedidos' && user && !isSearching ? (
            <MyOrdersView
              isOwner={isOwner}
              userProfile={userProfile}
              orders={orders}
              onSaveProfile={handleSaveProfile}
              onUpdateOrderStatus={isOwner ? handleUpdateOrderStatus : undefined}
              onGoToCatalog={() => setActiveSection('Destaques')}
            />
          ) : (
            <div className="space-y-4 sm:space-y-6">
              {/* Storefront Header + Desktop Search */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
                    {mainTitle}
                  </h2>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>Atendemos em Cuiabá e Várzea Grande</span>
                  </p>
                </div>

                <div className="hidden lg:block relative w-72 shrink-0">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Buscar produto"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar produto"
                    className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpar busca"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {isOwner && (!firestoreLegacyMerged || legacySyncMessage) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                  <span>
                    {legacySyncMessage ||
                      'Produtos antigos do Firestore serão somados automaticamente ao catálogo assim que a cota liberar.'}
                  </span>
                  {!firestoreLegacyMerged && (
                    <button
                      type="button"
                      onClick={() => void attemptLegacyFirestoreMerge(true)}
                      disabled={legacySyncBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${legacySyncBusy ? 'animate-spin' : ''}`} />
                      {legacySyncBusy ? 'Sincronizando...' : 'Importar do Firestore'}
                    </button>
                  )}
                </div>
              )}

              {/* Product Grid or Empty State */}
              {!productsLoaded ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-center gap-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Carregando catálogo...</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5">
                    {Array.from({ length: 8 }).map((_, index) => (
                      <div
                        key={index}
                        className="animate-pulse bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
                      >
                        <div className="w-full aspect-[4/3] bg-zinc-100 dark:bg-zinc-800" />
                        <div className="p-4 space-y-2.5">
                          <div className="h-3 w-1/3 rounded-full bg-zinc-100 dark:bg-zinc-800" />
                          <div className="h-4 w-4/5 rounded-full bg-zinc-100 dark:bg-zinc-800" />
                          <div className="h-5 w-1/2 rounded-full bg-zinc-100 dark:bg-zinc-800" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : catalogLoadError && displayedProducts.length === 0 ? (
                <div className="bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-8 sm:p-10 text-center space-y-4">
                  <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 max-w-md mx-auto">
                    {catalogLoadError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadCloudflareCatalog()}
                    disabled={catalogSyncing}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${catalogSyncing ? 'animate-spin' : ''}`} />
                    {catalogSyncing ? 'Tentando carregar...' : 'Tentar novamente'}
                  </button>
                </div>
              ) : displayedProducts.length === 0 ? (
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 sm:p-12 text-center">
                  <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                    {isOfertasEmptyContext
                      ? 'Nenhuma oferta no momento. Volte em breve.'
                      : 'Nenhum produto encontrado. Tente outra palavra ou escolha uma seção ao lado.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5">
                  {displayedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      sectionLabel={getCategoryLabel(product.section, categories)}
                      commission={
                        isAffiliate
                          ? calculateAffiliateCommission(product, pricingSettings)
                          : null
                      }
                      onSelect={handleSelectProduct}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {isOwner && (
        <OwnerBottomBar
          activeTab={adminTab}
          onSelectTab={handleOwnerTabSelect}
        />
      )}

      <ProductDetailModal
        product={selectedProduct}
        categories={categories}
        userProfile={userProfile}
        isSignedIn={Boolean(user)}
        isAffiliate={isAffiliate}
        commission={selectedProductCommission}
        commissionRate={
          selectedProduct?.commissionRate && selectedProduct.commissionRate > 0
            ? selectedProduct.commissionRate
            : AFFILIATE_COMMISSION_RATE
        }
        affiliateRef={affiliateRef || null}
        isOwner={isOwner}
        onSaveOrder={handleSaveOrder}
        onClose={() => setSelectedProduct(null)}
      />

      {/* Cadastro obrigatório do WhatsApp do afiliado */}
      {showAffiliateGate && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-50/95 dark:bg-zinc-950/95 backdrop-blur-sm px-6">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl px-6 py-8 text-center space-y-5">
            <div className="space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center">
                <Users className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                Cadastre seu WhatsApp
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                É por ele que você recebe os pedidos dos clientes que usarem os
                seus links. Depois é só encaminhar para a produção.
              </p>
            </div>

            <div className="space-y-2 text-left">
              <label
                htmlFor="affiliate-phone"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                WhatsApp (com DDD)
              </label>
              <input
                id="affiliate-phone"
                type="tel"
                inputMode="tel"
                placeholder="65 99999-9999"
                value={affiliatePhoneDraft}
                onChange={(e) => {
                  setAffiliatePhoneDraft(e.target.value);
                  setAffiliatePhoneError(null);
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
              />
              {affiliatePhoneError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {affiliatePhoneError}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleSaveAffiliatePhone()}
                disabled={affiliatePhoneSaving}
                className="w-full min-h-[48px] rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2"
              >
                {affiliatePhoneSaving ? 'Salvando...' : 'Salvar WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAffiliateGateForceOpen(false);
                  setAffiliateGateDismissed(true);
                }}
                className="w-full min-h-[40px] rounded-xl text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Janela de boas-vindas: informa a região e espera o cliente clicar em "Ver catálogo" */}
      {!welcomeDismissed && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-50/95 dark:bg-zinc-950/95 backdrop-blur-sm px-6">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl px-6 py-9 text-center space-y-5">
            <BrandLogo className="mx-auto" />

            <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Olá, seja bem-vindo!
            </h2>

            {productsLoaded ? (
              <button
                type="button"
                onClick={() => setWelcomeDismissed(true)}
                className="w-full min-h-[48px] rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2"
              >
                Ver catálogo completo
              </button>
            ) : (
              <div className="w-full min-h-[48px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-sm font-medium inline-flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" />
                Estamos preparando seu catálogo...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
