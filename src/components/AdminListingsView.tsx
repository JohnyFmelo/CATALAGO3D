import { ChevronRight, X } from 'lucide-react';
import { Product, SECTION_MENU_LABELS } from '../types/catalog';
import { formatBRL, getDiscountPercent } from '../utils/pricing';
import { ProductVisual } from './ProductVisual';

interface AdminListingsViewProps {
  products: Product[];
  onEdit: (product: Product) => void;
  onClose: () => void;
}

export function AdminListingsView({
  products,
  onEdit,
  onClose,
}: AdminListingsViewProps) {
  return (
    <section className="max-w-3xl mx-auto space-y-5 pb-24">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Anúncios ({products.length})
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="min-w-[44px] min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {products.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
            Nenhum anúncio ainda. Toque em Novo para começar.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          {products.map((product) => {
            const discount = getDiscountPercent(product.price, product.oldPrice);
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onEdit(product)}
                className="w-full min-h-[68px] px-4 py-3 flex items-center gap-3.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
              >
                <ProductVisual
                  photo={product.photo}
                  emoji={product.emoji}
                  name={product.name}
                  size="thumb"
                  className="w-12 h-12 rounded-xl shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <p className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                    {product.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {SECTION_MENU_LABELS[product.section]}
                    {discount !== null ? ` · -${discount}%` : ''}
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <div className="text-right">
                    <span className="block font-mono-num text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {formatBRL(product.price)}
                    </span>
                    {discount !== null && product.oldPrice > 0 && (
                      <span className="block font-mono-num text-[11px] text-zinc-400 dark:text-zinc-500 line-through">
                        {formatBRL(product.oldPrice)}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
