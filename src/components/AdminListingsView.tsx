import {
  ChevronRight,
  Clock,
  ExternalLink,
  Link2Off,
  Lock,
  PanelRight,
  Pencil,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ChromeExtensionModal } from './ChromeExtensionModal';
import {
  CategoryItem,
  PricingSettings,
  Product,
  getCategoryLabel,
} from '../types/catalog';
import {
  calculateProductProfitability,
  formatBRL,
  formatHoursToHHMM,
  getDiscountPercent,
} from '../utils/pricing';
import {
  getProductColorVisual,
  normalizeProductColors,
} from '../utils/productColors';
import { ProductVisual } from './ProductVisual';

interface AdminListingsViewProps {
  products: Product[];
  categories: CategoryItem[];
  pricingSettings: PricingSettings;
  onEdit: (product: Product) => void;
  onManageCategories?: () => void;
  onClose: () => void;
}

// Normaliza texto para busca (ignora acentos e maiúsculas).
function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function AdminListingsView({
  products,
  categories,
  pricingSettings,
  onEdit,
  onManageCategories,
  onClose,
}: AdminListingsViewProps) {
  const [extensionModalOpen, setExtensionModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('todas');

  const sectionOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) map.set(cat.id, cat.label);
    for (const product of products) {
      if (product.section && !map.has(product.section)) {
        map.set(product.section, product.section);
      }
    }
    return Array.from(map, ([id, label]) => ({ id, label }));
  }, [categories, products]);

  const filteredProducts = useMemo(() => {
    const term = normalizeSearch(searchQuery);
    return products.filter((product) => {
      if (sectionFilter !== 'todas' && product.section !== sectionFilter) {
        return false;
      }
      if (!term) return true;
      return (
        normalizeSearch(product.name).includes(term) ||
        normalizeSearch(product.description || '').includes(term)
      );
    });
  }, [products, searchQuery, sectionFilter]);

  const isFiltering = searchQuery.trim().length > 0 || sectionFilter !== 'todas';

  return (
    <section className="max-w-3xl mx-auto space-y-5 pb-24">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Anúncios ({filteredProducts.length}
          {isFiltering ? ` de ${products.length}` : ''})
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExtensionModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Extensão Chrome</span>
            <span className="sm:hidden">Extensão</span>
          </button>
          {onManageCategories && (
            <button
              type="button"
              onClick={onManageCategories}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Seções</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Pesquisar anúncio"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar anúncio"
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

        <select
          aria-label="Filtrar por seção"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="min-h-[44px] sm:w-56 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
        >
          <option value="todas">Todas as seções</option>
          {sectionOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {products.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
            Nenhum anúncio ainda. Toque em Novo para começar.
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-1">
          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
            Nenhum anúncio encontrado para esse filtro.
          </p>
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            Ajuste a busca ou troque a seção selecionada.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          {filteredProducts.map((product) => {
            const discount = getDiscountPercent(product.price, product.oldPrice);
            const profitInfo = calculateProductProfitability(
              product,
              pricingSettings,
            );
            const timeFormatted = formatHoursToHHMM(product.hours);
            const productColors = normalizeProductColors(product.colors);
            let productUrl = '';
            try {
              const url = new URL(product.makerWorldUrl);
              if (url.protocol === 'http:' || url.protocol === 'https:') {
                productUrl = url.href;
              }
            } catch {
              productUrl = '';
            }

            return (
              <div
                key={product.id}
                className="w-full min-h-[76px] px-4 py-3 flex items-center gap-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onEdit(product)}
                  className="flex-1 min-w-0 flex items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
                >
                  <ProductVisual
                    photo={product.photo}
                    emoji={product.emoji}
                    name={product.name}
                    size="thumb"
                    className="w-12 h-12 rounded-xl shrink-0"
                  />

                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                      {product.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {getCategoryLabel(product.section, categories)} ·{' '}
                      {product.material || 'PLA'}
                      {discount !== null ? ` · -${discount}%` : ''}
                    </p>

                    <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px] font-mono-num text-zinc-600 dark:text-zinc-300 pt-0.5">
                      <span
                        title="Lucratividade"
                        className={`inline-flex items-center gap-1 font-semibold ${
                          !profitInfo
                            ? 'text-zinc-400 dark:text-zinc-500 font-normal'
                            : profitInfo.profit > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : profitInfo.profit < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {profitInfo && profitInfo.profit < 0 ? (
                          <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {profitInfo
                            ? `${profitInfo.profit >= 0 ? '+' : ''}${formatBRL(profitInfo.profit)} (${profitInfo.marginPercent.toFixed(0)}%)`
                            : '—'}
                        </span>
                      </span>

                      <span
                        title="Peso"
                        className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400"
                      >
                        <Scale className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {product.grams > 0 ? `${product.grams} g` : '—'}
                        </span>
                      </span>

                      <span
                        title="Tempo de produção"
                        className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400"
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{timeFormatted || '—'}</span>
                      </span>

                      {product.manualPrice && (
                        <span
                          title="Preço fixo editado manualmente"
                          className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"
                        >
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>Fixo</span>
                        </span>
                      )}

                      {productColors.length > 0 && (
                        <span
                          title={`Cores: ${productColors.join(', ')}`}
                          className="inline-flex items-center gap-1"
                        >
                          {productColors.slice(0, 4).map((colorName) => {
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
                          {productColors.length > 4 && (
                            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                              +{productColors.length - 4}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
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
                {productUrl ? (
                  <a
                    href={productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir link de ${product.name}`}
                    title="Abrir link do produto"
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors focus-visible:outline-2 focus-visible:outline-sky-600"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Abrir link</span>
                  </a>
                ) : (
                  <span
                    title="Este anúncio não tem link"
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sem link</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ChromeExtensionModal
        open={extensionModalOpen}
        onClose={() => setExtensionModalOpen(false)}
      />
    </section>
  );
}
