import { Product } from '../types/catalog';
import { formatBRL, getDiscountPercent } from '../utils/pricing';
import {
  getProductColorVisual,
  normalizeProductColors,
} from '../utils/productColors';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  sectionLabel: string;
  rank?: number;
  commission?: number | null;
  onSelect: (product: Product) => void;
}

export function ProductCard({
  product,
  sectionLabel,
  rank,
  commission = null,
  onSelect,
}: ProductCardProps) {
  const discount = getDiscountPercent(product.price, product.oldPrice);
  const colors = normalizeProductColors(product.colors);
  const visibleColors = colors.slice(0, 5);
  const extraColorsCount = colors.length - visibleColors.length;
  // Percentual da comissão sobre o preço cheio do produto (ex.: 48,57 / 179,00 ≈ 27%).
  const commissionPercentOfPrice =
    commission !== null && commission > 0 && product.price > 0
      ? Math.round((commission / product.price) * 100)
      : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group text-left w-full flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
    >
      <div className="relative w-full aspect-[4/3] overflow-hidden">
        <ProductVisual
          photo={product.photo}
          emoji={product.emoji}
          name={product.name}
          size="card"
          className="w-full h-full"
        />

        {typeof rank === 'number' && (
          <span className="absolute top-2.5 left-2.5 font-mono-num text-xs font-semibold px-2 py-1 rounded-md bg-zinc-900/90 text-white dark:bg-zinc-100/92 dark:text-zinc-900 backdrop-blur-xs">
            #{rank}
          </span>
        )}

        {discount !== null && (
          <span className="absolute top-2.5 right-2.5 font-mono-num text-xs font-semibold px-2 py-1 rounded-md bg-rose-600 text-white">
            -{discount}%
          </span>
        )}
      </div>

      <div className="flex-1 p-4 flex flex-col justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {sectionLabel}
          </p>

          <h3 className="text-[15px] sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-snug line-clamp-2">
            {product.name}
          </h3>
        </div>

        <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-mono-num text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              {formatBRL(product.price)}
            </span>
            {discount !== null && product.oldPrice > 0 && (
              <span className="font-mono-num text-xs text-zinc-400 dark:text-zinc-500 line-through">
                {formatBRL(product.oldPrice)}
              </span>
            )}
          </div>

          {colors.length > 0 && (
            <div
              className="flex items-center gap-1 shrink-0"
              title={`Cores: ${colors.join(', ')}`}
            >
              {visibleColors.map((colorName) => {
                const visual = getProductColorVisual(colorName);
                return (
                  <span
                    key={colorName}
                    className={`w-2.5 h-2.5 rounded-full ${
                      visual.border
                        ? 'border border-zinc-300 dark:border-zinc-600'
                        : 'ring-1 ring-black/10 dark:ring-white/15'
                    }`}
                    style={{ backgroundColor: visual.hex }}
                  />
                );
              })}
              {extraColorsCount > 0 && (
                <span className="font-mono-num text-[10px] text-zinc-400 dark:text-zinc-500">
                  +{extraColorsCount}
                </span>
              )}
            </div>
          )}
        </div>

        {commission !== null && commission > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1.5">
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Comissão afiliado
            </span>
            <span className="font-mono-num text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              {formatBRL(commission)}
              {commissionPercentOfPrice !== null
                ? ` · ${commissionPercentOfPrice}%`
                : ''}
            </span>
          </div>
        )}
      </div>
    </button>
  );
}
