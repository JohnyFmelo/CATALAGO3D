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
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Instagram, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminCategoriesView } from './components/AdminCategoriesView';
import { AdminListingsView } from './components/AdminListingsView';
import { AdminPricingView } from './components/AdminPricingView';
import { AdminProductFormView } from './components/AdminProductFormView';
import { MyOrdersView } from './components/MyOrdersView';
import { OwnerBottomBar } from './components/OwnerBottomBar';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SidebarNav } from './components/SidebarNav';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAuthorizedOwnerEmail,
} from './lib/firebase';
import {
  AdminTab,
  CategoryItem,
  CustomerOrder,
  DEFAULT_CATEGORIES,
  DEFAULT_PRICING_SETTINGS,
  DestaquesTab,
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
  calculateAdjustedProductPrices,
  getDiscountPercent,
} from './utils/pricing';
import { normalizeProductColors } from './utils/productColors';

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

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Catalog, categories, orders & Firestore state
  const [firestoreCategories, setFirestoreCategories] = useState<CategoryItem[]>([]);
  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [pricingSettings, setPricingSettings] = useState<PricingSettings>(
    DEFAULT_PRICING_SETTINGS,
  );
  const cleanedSamplesRef = useRef(false);
  const migratedProductContactsRef = useRef(new Set<string>());

  // Storefront navigation & search
  const [activeSection, setActiveSection] = useState<NavSection>('Destaques');
  const [destaquesTab, setDestaquesTab] = useState<DestaquesTab>('clicados');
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

  // Auth listener (non-admins sign in cleanly as 'cliente')
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (nextUser && nextUser.emailVerified) {
        let adminRole = false;
        if (isAuthorizedOwnerEmail(nextUser.email)) {
          adminRole = true;
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
            adminRole = adminSnap.exists();
          } catch {
            adminRole = false;
          }
        }
        setIsAdminDoc(adminRole);

        // Load or create user profile in /users/{uid}
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const d = userSnap.data();
            setUserProfile({
              uid: nextUser.uid,
              email: String(d.email || nextUser.email || ''),
              displayName: String(d.displayName || nextUser.displayName || ''),
              phone: String(d.phone || ''),
              address: String(d.address || ''),
              role: adminRole ? 'admin' : 'cliente',
            });
          } else {
            const initialProfile: UserProfile = {
              uid: nextUser.uid,
              email: nextUser.email || '',
              displayName: nextUser.displayName || '',
              phone: '',
              address: '',
              role: adminRole ? 'admin' : 'cliente',
            };
            await setDoc(userRef, {
              ...initialProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setUserProfile(initialProfile);
          }
        } catch {
          setUserProfile({
            uid: nextUser.uid,
            email: nextUser.email || '',
            displayName: nextUser.displayName || '',
            phone: '',
            address: '',
            role: adminRole ? 'admin' : 'cliente',
          });
        }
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

  // Public real-time categories listener
  useEffect(() => {
    const q = query(collection(db, 'categories'), limit(100));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items: CategoryItem[] = snapshot.docs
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
        setFirestoreCategories(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'categories');
      },
    );
    return unsub;
  }, []);

  // Public real-time products listener
  useEffect(() => {
    const q = query(collection(db, 'products'), limit(150));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items: Product[] = snapshot.docs.map((d) => {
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
        setFirestoreProducts(items);
        setProductsLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'products');
      },
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOwner || !user || !productsLoaded) return;
    const productsNeedingContact = firestoreProducts.filter(
      (product) =>
        !product.contactKey &&
        product.ownerId === user.uid &&
        !migratedProductContactsRef.current.has(product.id),
    );
    if (productsNeedingContact.length === 0) return;

    productsNeedingContact.forEach((product) =>
      migratedProductContactsRef.current.add(product.id),
    );
    const ownerIds = [
      ...new Set(
        productsNeedingContact
          .map((product) => product.ownerId)
          .filter((ownerId): ownerId is string => Boolean(ownerId)),
      ),
    ];

    void Promise.all(
      ownerIds.map(async (ownerId) => {
        const profile = await getDoc(doc(db, 'users', ownerId));
        return [
          ownerId,
          String(profile.data()?.email || '').trim().toLowerCase(),
        ] as const;
      }),
    )
      .then(async (profiles) => {
        const emailByOwnerId = new Map(profiles);
        await Promise.all(
          productsNeedingContact.map(async (product) => {
            const contactKey = product.ownerId
              ? getProductContactKey(emailByOwnerId.get(product.ownerId))
              : '';
            if (!contactKey) return;
            await updateDoc(doc(db, 'products', product.id), {
              contactKey,
              updatedAt: serverTimestamp(),
            });
          }),
        );
      })
      .catch(() => {
        // Legacy contact migration can be retried when an admin reloads.
      });
  }, [firestoreProducts, isOwner, productsLoaded, user]);

  // Customer / Admin orders listener
  useEffect(() => {
    if (!authReady || !user) {
      return;
    }
    const ordersQuery = isOwner
      ? query(collection(db, 'orders'), limit(100))
      : query(
          collection(db, 'orders'),
          where('customerId', '==', user.uid),
          limit(50),
        );

    const unsub = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const items: CustomerOrder[] = snapshot.docs.map((d) => {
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
        setOrders(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );
    return unsub;
  }, [authReady, user, isOwner]);

  // Remove any previously seeded legacy sample products when an admin is signed in
  useEffect(() => {
    if (!authReady || !isOwner || !user || !productsLoaded || cleanedSamplesRef.current) {
      return;
    }
    const legacyDocs = firestoreProducts.filter((p) => LEGACY_SAMPLE_IDS.has(p.id));
    if (legacyDocs.length === 0) {
      cleanedSamplesRef.current = true;
      return;
    }
    cleanedSamplesRef.current = true;
    const removeLegacy = async () => {
      try {
        const batch = writeBatch(db);
        for (const item of legacyDocs) {
          batch.delete(doc(db, 'products', item.id));
        }
        batch.set(doc(db, 'settings', 'store'), {
          clearedByOwner: true,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'products');
      }
    };
    void removeLegacy();
  }, [authReady, isOwner, user, productsLoaded, firestoreProducts]);

  // Owner-only pricing settings listener
  useEffect(() => {
    if (!authReady || !isOwner) {
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'settings', 'pricing'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setPricingSettings({
            plaPerKg: Number(d.plaPerKg ?? d.filamentPerKg ?? DEFAULT_PRICING_SETTINGS.plaPerKg),
            petgPerKg: Number(d.petgPerKg ?? DEFAULT_PRICING_SETTINGS.petgPerKg),
            cuiabaKwhRate: Number(d.cuiabaKwhRate ?? DEFAULT_PRICING_SETTINGS.cuiabaKwhRate),
            printerWatts: Number(d.printerWatts ?? DEFAULT_PRICING_SETTINGS.printerWatts),
            machinePerHour: Number(d.machinePerHour ?? DEFAULT_PRICING_SETTINGS.machinePerHour),
            errorRatePercent: Number(d.errorRatePercent ?? DEFAULT_PRICING_SETTINGS.errorRatePercent),
            marginPercent: Number(d.marginPercent ?? DEFAULT_PRICING_SETTINGS.marginPercent),
            packaging: Number(d.packaging ?? DEFAULT_PRICING_SETTINGS.packaging),
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/pricing');
      },
    );
    return unsub;
  }, [authReady, isOwner]);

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
      if (destaquesTab === 'procurados') {
        return [...products]
          .sort((a, b) => b.searches - a.searches || b.clicks - a.clicks)
          .slice(0, 8);
      }
      return [...products]
        .sort((a, b) => b.clicks - a.clicks || b.searches - a.searches)
        .slice(0, 8);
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
    destaquesTab,
  ]);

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
    try {
      const userRef = doc(db, 'users', user.uid);
      const existing = await getDoc(userRef);
      if (existing.exists()) {
        await updateDoc(userRef, {
          displayName: data.displayName,
          phone: data.phone,
          address: data.address,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: user.uid,
          email: user.email || '',
          displayName: data.displayName,
          phone: data.phone,
          address: data.address,
          role: isOwner ? 'admin' : 'cliente',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setUserProfile((prev) =>
        prev
          ? { ...prev, ...data }
          : {
              uid: user.uid,
              email: user.email || '',
              role: isOwner ? 'admin' : 'cliente',
              ...data,
            },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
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
    const orderId = sanitizeIdSlug(orderData.product.name);
    const totalPrice =
      Math.round(orderData.product.price * orderData.quantity * 100) / 100;
    try {
      await setDoc(doc(db, 'orders', orderId), {
        customerId: user.uid,
        customerEmail: user.email || '',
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
        totalPrice,
        colorPreference: orderData.colorPreference,
        notes: orderData.notes,
        status: 'Enviado no WhatsApp',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!user || !isOwner) return;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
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
  }) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para salvar.');
    }

    const docId = payload.id || sanitizeIdSlug(payload.name);
    const productRef = doc(db, 'products', docId);
    const existsInFirestore = payload.id
      ? firestoreProducts.some((p) => p.id === payload.id)
      : false;
    const existingProduct = payload.id
      ? firestoreProducts.find((product) => product.id === payload.id)
      : undefined;
    const cleanColors = normalizeProductColors(payload.colors);
    let contactKey = existingProduct?.contactKey || null;

    if (!contactKey && existingProduct?.ownerId) {
      try {
        const ownerProfile = await getDoc(
          doc(db, 'users', existingProduct.ownerId),
        );
        const ownerEmail = String(ownerProfile.data()?.email || '')
          .trim()
          .toLowerCase();
        contactKey = getProductContactKey(ownerEmail);
      } catch {
        // Fall back to the profile that is editing the legacy announcement.
      }
    }

    if (!contactKey) {
      contactKey = getProductContactKey(user.email);
    }
    if (!contactKey) {
      throw new Error('Não foi possível identificar o contato deste anúncio.');
    }

    try {
      if (payload.id && existsInFirestore) {
        await updateDoc(productRef, {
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
          contactKey,
          ownerId: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(productRef, {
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
          clicks: 0,
          searches: 0,
          manualPrice: Boolean(payload.manualPrice),
          colors: cleanColors,
          contactKey,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(doc(db, 'settings', 'store'), {
        clearedByOwner: false,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      setTimeout(() => {
        setEditingProduct(null);
        setAdminTab('anuncios');
      }, 450);
    } catch (error) {
      handleFirestoreError(
        error,
        existsInFirestore ? OperationType.UPDATE : OperationType.CREATE,
        `products/${docId}`,
      );
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!user || !isOwner) return;
    try {
      await deleteDoc(doc(db, 'products', productId));
      setEditingProduct(null);
      setAdminTab('anuncios');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `products/${productId}`,
      );
    }
  };

  const handleSavePricingSettings = async (
    next: PricingSettings,
  ): Promise<number> => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para salvar.');
    }
    try {
      await setDoc(doc(db, 'settings', 'pricing'), {
        plaPerKg: next.plaPerKg,
        petgPerKg: next.petgPerKg,
        cuiabaKwhRate: next.cuiabaKwhRate,
        printerWatts: next.printerWatts,
        machinePerHour: next.machinePerHour,
        errorRatePercent: next.errorRatePercent,
        marginPercent: next.marginPercent,
        packaging: next.packaging,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/pricing');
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

    if (updates.length > 0) {
      try {
        for (let i = 0; i < updates.length; i += 400) {
          const chunk = updates.slice(i, i + 400);
          const batch = writeBatch(db);
          for (const item of chunk) {
            batch.update(doc(db, 'products', item.id), {
              price: item.price,
              oldPrice: item.oldPrice,
              ownerId: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'products');
      }
    }

    return updates.length;
  };

  const handleDeleteAllProducts = async () => {
    if (!user || !isOwner) return;
    try {
      const batch = writeBatch(db);
      for (const item of firestoreProducts) {
        batch.delete(doc(db, 'products', item.id));
      }
      batch.set(doc(db, 'settings', 'store'), {
        clearedByOwner: true,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setEditingProduct(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'products');
    }
  };

  // Category CRUD (persisted in Firestore /categories/{categoryId})
  const ensureCategoriesMaterialized = async (): Promise<CategoryItem[]> => {
    if (firestoreCategories.length > 0) {
      return categories;
    }
    const batch = writeBatch(db);
    for (const def of DEFAULT_CATEGORIES) {
      batch.set(doc(db, 'categories', def.id), {
        label: def.label,
        order: def.order,
        icon: def.icon || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return DEFAULT_CATEGORIES;
  };

  const handleCreateCategory = async (label: string, icon: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para editar seções.');
    }
    const trimmed = label.trim().slice(0, 60);
    if (!trimmed) {
      throw new Error('Digite o nome da nova seção.');
    }
    if (RESERVED_SECTION_NAMES.has(normalizeSectionName(trimmed))) {
      throw new Error('Destaques e Ofertas são automáticos e fixos no menu.');
    }
    const cleanIcon = icon.trim().slice(0, 40);
    const categoryId = sanitizeIdSlug(trimmed);
    try {
      const current = await ensureCategoriesMaterialized();
      const maxOrder = current.reduce((max, c) => Math.max(max, c.order), -1);
      await setDoc(doc(db, 'categories', categoryId), {
        label: trimmed,
        order: maxOrder + 1,
        icon: cleanIcon,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${categoryId}`);
    }
  };

  const handleUpdateCategory = async (id: string, label: string, icon: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para editar seções.');
    }
    const trimmed = label.trim().slice(0, 60);
    if (!trimmed) {
      throw new Error('O nome da seção não pode ficar vazio.');
    }
    if (RESERVED_SECTION_NAMES.has(normalizeSectionName(trimmed))) {
      throw new Error('Destaques e Ofertas são automáticos e fixos no menu.');
    }
    const cleanIcon = icon.trim().slice(0, 40);
    try {
      await ensureCategoriesMaterialized();
      await updateDoc(doc(db, 'categories', id), {
        label: trimmed,
        icon: cleanIcon,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `categories/${id}`);
    }
  };

  const handleMoveCategory = async (id: string, direction: 'up' | 'down') => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para reordenar seções.');
    }
    try {
      const current = [...(await ensureCategoriesMaterialized())].sort(
        (a, b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'),
      );
      const index = current.findIndex((c) => c.id === id);
      const swapIndex = direction === 'up' ? index - 1 : index + 1;
      if (index === -1 || swapIndex < 0 || swapIndex >= current.length) return;

      const reordered = [...current];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(swapIndex, 0, moved);

      const batch = writeBatch(db);
      reordered.forEach((cat, idx) => {
        batch.update(doc(db, 'categories', cat.id), {
          order: idx,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'categories');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!user || !isOwner) {
      throw new Error('Faça login como administrador para remover seções.');
    }
    try {
      await ensureCategoriesMaterialized();
      await deleteDoc(doc(db, 'categories', id));
      if (activeSection === id) {
        setActiveSection('Destaques');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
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
      ? 'Destaques'
      : activeSection === 'Ofertas'
        ? 'Ofertas'
        : activeSection === 'MeusPedidos'
          ? isOwner
            ? 'Pedidos recebidos'
            : 'Meus pedidos'
          : getCategoryLabel(activeSection, categories);

  const isOfertasEmptyContext =
    !isSearching && activeSection === 'Ofertas';

  const showRank =
    !isSearching && activeSection === 'Destaques';

  const counterType: 'clicks' | 'searches' =
    !isSearching &&
    activeSection === 'Destaques' &&
    destaquesTab === 'procurados'
      ? 'searches'
      : 'clicks';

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
        isManagingCategories={isOwner && adminTab === 'secoes'}
        onManageCategoriesClick={() => setAdminTab('secoes')}
        userEmail={user?.email || null}
        userName={userProfile?.displayName || user?.displayName || null}
        authError={authError}
        onLoginClick={handleLogin}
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
              {/* Storefront Header / Tabs + Desktop Search */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {activeSection === 'Destaques' && !isSearching ? (
                  <div
                    role="tablist"
                    aria-label="Filtros de destaques"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-200/75 dark:bg-zinc-800/80 max-w-full overflow-x-auto no-scrollbar self-start"
                  >
                    {(
                      [
                        { id: 'clicados', label: 'Mais clicados' },
                        { id: 'procurados', label: 'Mais procurados' },
                      ] as { id: DestaquesTab; label: string }[]
                    ).map((tab) => {
                      const active = destaquesTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setDestaquesTab(tab.id)}
                          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-50'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
                    {mainTitle}
                  </h2>
                )}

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

              {/* Product Grid or Empty State */}
              {!productsLoaded ? (
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 sm:p-12 text-center">
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Carregando catálogo...
                  </p>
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
                  {displayedProducts.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      sectionLabel={getCategoryLabel(product.section, categories)}
                      rank={showRank ? index + 1 : undefined}
                      counterType={counterType}
                      counterValue={
                        counterType === 'searches'
                          ? product.searches
                          : product.clicks
                      }
                      onSelect={handleSelectProduct}
                    />
                  ))}
                </div>
              )}

              <footer className="border-t border-zinc-200 dark:border-zinc-800 pt-5 flex justify-center">
                <a
                  href="https://www.instagram.com/johny.f.melo?utm_source=qr&gwpx=MWQzZWNyanZ6Ymhzbw=="
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
                >
                  <Instagram className="w-4 h-4" />
                  <span>Acompanhe no Instagram</span>
                </a>
              </footer>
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
        onSaveOrder={handleSaveOrder}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
