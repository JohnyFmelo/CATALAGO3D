import { Product, SECTION_MENU_LABELS } from '../types/catalog';
import { formatBRL, getDiscountPercent } from '../utils/pricing';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  rank?: number;
  counterType: 'clicks' | 'searches';
  counterValue: number;
  onSelect: (product: Product) => void;
}

export function ProductCard({
  product,
  rank,
  counterType,
  counterValue,
  onSelect,
}: ProductCardProps) {
  const discount = getDiscountPercent(product.price, product.oldPrice);
  const counterLabel =
    counterType === 'searches'
      ? `${counterValue} ${counterValue === 1 ? 'busca' : 'buscas'}`
      : `${counterValue} ${counterValue === 1 ? 'clique' : 'cliques'}`;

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
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="truncate">{SECTION_MENU_LABELS[product.section]}</span>
            <span className="font-mono-num shrink-0">{counterLabel}</span>
          </div>

          <h3 className="text-[15px] sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-snug line-clamp-2">
            {product.name}
          </h3>
        </div>

        <div className="pt-1 flex items-baseline gap-2 flex-wrap">
          <span className="font-mono-num text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {formatBRL(product.price)}
          </span>
          {discount !== null && product.oldPrice > 0 && (
            <span className="font-mono-num text-xs text-zinc-400 dark:text-zinc-500 line-through">
              {formatBRL(product.oldPrice)}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
