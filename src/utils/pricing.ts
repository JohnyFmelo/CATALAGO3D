import { FilamentMaterial, PricingSettings, Product } from '../types/catalog';

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getDiscountPercent(price: number, oldPrice?: number): number | null {
  if (!oldPrice || oldPrice <= price || price <= 0) {
    return null;
  }
  const pct = Math.round(((oldPrice - price) / oldPrice) * 100);
  return pct > 0 ? pct : 1;
}

export function formatHoursToHHMM(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '';
  const totalMinutes = Math.round(hours * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseDurationToHours(val: string): number {
  const trimmed = val.trim();
  if (!trimmed) return 0;

  if (trimmed.includes(':')) {
    const [rawH = '0', rawM = '0'] = trimmed.split(':');
    const hh = Number(rawH.replace(/\D/g, '')) || 0;
    const mm = Math.min(59, Number(rawM.replace(/\D/g, '').slice(0, 2)) || 0);
    return Math.round((hh + mm / 60) * 1000) / 1000;
  }

  const normalized = trimmed.replace(',', '.');
  if (normalized.includes('.')) {
    const dec = Number(normalized);
    return Number.isFinite(dec) && dec > 0 ? dec : 0;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return 0;
  if (digits.length <= 2) {
    return Number(digits) || 0;
  }
  const hh = Number(digits.slice(0, -2)) || 0;
  const mm = Math.min(59, Number(digits.slice(-2)) || 0);
  return Math.round((hh + mm / 60) * 1000) / 1000;
}

export interface SuggestedPriceResult {
  material: FilamentMaterial;
  materialCost: number;
  energyCost: number;
  machineCost: number;
  errorCost: number;
  packagingCost: number;
  cost: number;
  suggestedPrice: number;
  suggestedOldPrice: number;
  suggestedDiscountPercent: number | null;
  usedWeightGrams: number;
  estimatedByTime: boolean;
}

export function calculateSuggestedOldPrice(currentPrice: number): number {
  const safePrice = Math.max(0, Number.isFinite(currentPrice) ? currentPrice : 0);
  if (safePrice <= 0) return 0;
  // ~25% acima do preço atual (~20% de desconto na oferta), arredondando para terminar em ,90
  const rawOld = safePrice * 1.25;
  let oldRounded = Math.ceil(rawOld - 0.9 - 1e-9) + 0.9;
  if (oldRounded <= safePrice + 0.5) {
    oldRounded = Math.ceil(safePrice + 2 - 0.9 - 1e-9) + 0.9;
  }
  return Math.round(oldRounded * 100) / 100;
}

export function calculateSuggestedPrice(
  hours: number,
  grams: number,
  material: FilamentMaterial,
  settings: PricingSettings,
): SuggestedPriceResult {
  const safeHours = Math.max(0, Number.isFinite(hours) ? hours : 0);
  const safeGrams = Math.max(0, Number.isFinite(grams) ? grams : 0);

  const estimatedByTime = safeGrams <= 0;
  const usedWeightGrams = estimatedByTime ? safeHours * 12 : safeGrams;
  const weightKg = usedWeightGrams / 1000;

  const kgPrice = material === 'PETG' ? settings.petgPerKg : settings.plaPerKg;
  const materialCost = weightKg * kgPrice;

  // Energia em Cuiaba: (Watts / 1000) * horas * tarifa R$/kWh
  const energyCost = safeHours * (settings.printerWatts / 1000) * settings.cuiabaKwhRate;
  const machineCost = safeHours * settings.machinePerHour;
  const packagingCost = settings.packaging;

  const subtotal = materialCost + energyCost + machineCost + packagingCost;
  const errorCost = subtotal * (settings.errorRatePercent / 100);
  const cost = subtotal + errorCost;

  const rawSuggested = cost * (1 + settings.marginPercent / 100);
  // Arredonda para terminar em ,90
  const suggestedPrice = Math.max(1.9, Math.ceil(rawSuggested - 0.9 - 1e-9) + 0.9);
  const roundedSuggestedPrice = Math.round(suggestedPrice * 100) / 100;
  const suggestedOldPrice = calculateSuggestedOldPrice(roundedSuggestedPrice);
  const suggestedDiscountPercent = getDiscountPercent(
    roundedSuggestedPrice,
    suggestedOldPrice,
  );

  return {
    material,
    materialCost: Math.round(materialCost * 100) / 100,
    energyCost: Math.round(energyCost * 100) / 100,
    machineCost: Math.round(machineCost * 100) / 100,
    errorCost: Math.round(errorCost * 100) / 100,
    packagingCost: Math.round(packagingCost * 100) / 100,
    cost: Math.round(cost * 100) / 100,
    suggestedPrice: roundedSuggestedPrice,
    suggestedOldPrice,
    suggestedDiscountPercent,
    usedWeightGrams: Math.round(usedWeightGrams * 10) / 10,
    estimatedByTime,
  };
}

export const AFFILIATE_COMMISSION_RATE = 0.5;

export interface ProductProfitability {
  cost: number;
  profit: number;
  marginPercent: number;
  markupPercent: number;
}

export function calculateProductProfitability(
  params: {
    hours: number;
    grams: number;
    material: FilamentMaterial;
    price: number;
  },
  settings: PricingSettings,
): ProductProfitability | null {
  if ((params.hours <= 0 && params.grams <= 0) || params.price <= 0) {
    return null;
  }
  const calc = calculateSuggestedPrice(
    params.hours,
    params.grams,
    params.material,
    settings,
  );
  const profit = Math.round((params.price - calc.cost) * 100) / 100;
  const marginPercent = Math.round((profit / params.price) * 1000) / 10;
  const markupPercent =
    calc.cost > 0 ? Math.round((profit / calc.cost) * 1000) / 10 : 0;
  return {
    cost: calc.cost,
    profit,
    marginPercent,
    markupPercent,
  };
}

export function calculateAffiliateCommission(
  product: Pick<Product, 'hours' | 'grams' | 'material' | 'price' | 'commissionRate'>,
  settings: PricingSettings,
  rate?: number,
): number | null {
  const profitability = calculateProductProfitability(
    {
      hours: product.hours,
      grams: product.grams,
      material: product.material,
      price: product.price,
    },
    settings,
  );
  if (!profitability || profitability.profit <= 0) return null;
  // Taxa por produto quando configurada pelo admin; senão a taxa padrão (50%).
  const effectiveRate =
    Number.isFinite(rate) && Number(rate) > 0
      ? Number(rate)
      : product.commissionRate && product.commissionRate > 0
        ? product.commissionRate
        : AFFILIATE_COMMISSION_RATE;
  return Math.round(profitability.profit * effectiveRate * 100) / 100;
}

export function calculateAdjustedProductPrices(
  product: Pick<Product, 'hours' | 'grams' | 'material' | 'price' | 'oldPrice'>,
  nextSettings: PricingSettings,
): { price: number; oldPrice: number } {
  const { suggestedPrice } = calculateSuggestedPrice(
    product.hours,
    product.grams,
    product.material,
    nextSettings,
  );
  let nextOldPrice = 0;
  if (
    product.oldPrice > 0 &&
    product.price > 0 &&
    product.oldPrice > product.price
  ) {
    const ratio = product.oldPrice / product.price;
    const rawOld = suggestedPrice * ratio;
    const roundedOld = Math.ceil(rawOld - 0.9 - 1e-9) + 0.9;
    nextOldPrice = Math.max(
      calculateSuggestedOldPrice(suggestedPrice),
      Math.round(roundedOld * 100) / 100,
    );
  }
  return { price: suggestedPrice, oldPrice: nextOldPrice };
}
