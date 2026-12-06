import { MessageCircle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Product, SECTION_MENU_LABELS, UserProfile } from '../types/catalog';
import { formatBRL, getDiscountPercent } from '../utils/pricing';
import { ProductVisual } from './ProductVisual';

const WHATSAPP_NUMBER = '556598817661';

interface ProductDetailModalProps {
  product: Product | null;
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSaveOrder: (orderData: {
    product: Product;
    quantity: number;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    colorPreference: string;
    notes: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function ProductDetailModal({
  product,
  userProfile,
  isSignedIn,
  onSaveOrder,
  onClose,
}: ProductDetailModalProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (product.photo) list.push(product.photo);
    if (Array.isArray(product.photos)) {
      for (const p of product.photos) {
        if (p && !list.includes(p)) list.push(p);
      }
    }
    return list;
  }, [product]);

  if (!product) return null;

  const discount = getDiscountPercent(product.price, product.oldPrice);
  const unitPriceFormatted = formatBRL(product.price);
  const currentPhoto = gallery[activePhotoIndex] || product.photo || '';

  const buildWhatsappUrl = () => {
    const message = `Olá! Tenho interesse em: ${product.name} (${unitPriceFormatted})`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  };

  const handleOrderClick = () => {
    if (isSignedIn) {
      void onSaveOrder({
        product,
        quantity: 1,
        customerName: userProfile?.displayName?.trim() || '',
        customerPhone: userProfile?.phone?.trim() || '',
        customerAddress: userProfile?.address?.trim() || '',
        colorPreference: '',
        notes: '',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        <div className="relative w-full aspect-[4/3] shrink-0">
          <ProductVisual
            photo={currentPhoto}
            emoji={product.emoji}
            name={product.name}
            size="detail"
            className="w-full h-full"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full bg-white/92 dark:bg-zinc-900/92 text-zinc-900 dark:text-zinc-50 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-800 transition-colors shadow-xs"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {gallery.length > 1 && (
          <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            {gallery.map((src, idx) => (
              <button
                key={`${idx}-${src.slice(0, 24)}`}
                type="button"
                onClick={() => setActivePhotoIndex(idx)}
                className={`w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 transition-colors ${
                  idx === activePhotoIndex
                    ? 'border-zinc-900 dark:border-zinc-100'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <img
                  src={src}
                  alt={`${product.name} ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {SECTION_MENU_LABELS[product.section]} · {product.material || 'PLA'}
            </p>
            <h2
              id="product-modal-title"
              className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50 leading-tight"
            >
              {product.name}
            </h2>
          </div>

          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50">
              {unitPriceFormatted}
            </span>
            {discount !== null && product.oldPrice > 0 && (
              <>
                <span className="font-mono-num text-sm text-zinc-400 dark:text-zinc-500 line-through">
                  {formatBRL(product.oldPrice)}
                </span>
                <span className="font-mono-num text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-600 text-white">
                  -{discount}%
                </span>
              </>
            )}
          </div>

          {product.description && (
            <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              {product.description}
            </p>
          )}
        </div>

        <div className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 shrink-0">
          <a
            href={buildWhatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOrderClick}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Pedir no WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
