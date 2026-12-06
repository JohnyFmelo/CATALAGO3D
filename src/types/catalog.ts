export type ProductSection = 'Natal' | 'Playstation' | 'Starlink' | 'DJI' | 'FIMI';

export type FilamentMaterial = 'PLA' | 'PETG';

export type NavSection = 'Destaques' | 'Ofertas' | 'MeusPedidos' | ProductSection;

export type DestaquesTab = 'clicados' | 'procurados' | 'ofertas';

export type AdminTab = 'catalogo' | 'anuncios' | 'novo' | 'precos';

export type OrderStatus =
  | 'Enviado no WhatsApp'
  | 'Em produção'
  | 'Pronto'
  | 'Entregue'
  | 'Cancelado';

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
  ownerId?: string;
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
  machinePerHour: 3,
  errorRatePercent: 10,
  marginPercent: 60,
  packaging: 2,
};

export const PRODUCT_SECTIONS: ProductSection[] = [
  'Natal',
  'Playstation',
  'Starlink',
  'DJI',
  'FIMI',
];

export const SECTION_MENU_LABELS: Record<ProductSection, string> = {
  Natal: 'Natal',
  Playstation: 'Acessórios Playstation',
  Starlink: 'Acessórios Starlink',
  DJI: 'Acessórios DJI',
  FIMI: 'Acessórios FIMI',
};

export const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Enviado no WhatsApp',
  'Em produção',
  'Pronto',
  'Entregue',
  'Cancelado',
];
