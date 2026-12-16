export type ProductSection = string;

export type FilamentMaterial = 'PLA' | 'PETG';

export type NavSection = 'Destaques' | 'Ofertas' | 'MeusPedidos' | string;

export type DestaquesTab = 'clicados' | 'procurados';

export type AdminTab = 'catalogo' | 'anuncios' | 'novo' | 'precos' | 'secoes';

export type OrderStatus =
  | 'Enviado no WhatsApp'
  | 'Em produção'
  | 'Pronto'
  | 'Entregue'
  | 'Cancelado';

export interface CategoryItem {
  id: string;
  label: string;
  order: number;
  icon?: string;
}

export interface Product {
  id: string;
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
  clicks: number;
  searches: number;
  manualPrice?: boolean;
  colors?: string[];
  commissionRate?: number;
  ownerId?: string;
  contactKey?: 'johny' | 'karol';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  address: string;
  role: 'cliente' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerOrder {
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

export interface PricingSettings {
  plaPerKg: number;
  petgPerKg: number;
  cuiabaKwhRate: number;
  printerWatts: number;
  machinePerHour: number;
  errorRatePercent: number;
  marginPercent: number;
  packaging: number;
}

export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  plaPerKg: 120,
  petgPerKg: 145,
  cuiabaKwhRate: 1.05,
  printerWatts: 150,
  machinePerHour: 1.3,
  errorRatePercent: 10,
  marginPercent: 60,
  packaging: 2,
};

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'Natal', label: 'Natal', order: 0, icon: 'TreePine' },
  { id: 'Playstation', label: 'Acessórios Playstation', order: 1, icon: 'Gamepad2' },
  { id: 'Starlink', label: 'Acessórios Starlink', order: 2, icon: 'Satellite' },
  { id: 'DJI', label: 'Acessórios DJI', order: 3, icon: 'Plane' },
  { id: 'FIMI', label: 'Acessórios FIMI', order: 4, icon: 'Navigation' },
];

export function getCategoryLabel(
  sectionId: string,
  categories: CategoryItem[],
): string {
  return (
    categories.find((c) => c.id === sectionId)?.label ||
    DEFAULT_CATEGORIES.find((c) => c.id === sectionId)?.label ||
    sectionId
  );
}

export const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Enviado no WhatsApp',
  'Em produção',
  'Pronto',
  'Entregue',
  'Cancelado',
];
