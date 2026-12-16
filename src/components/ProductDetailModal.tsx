import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  Share2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import whatsappIcon from '../../whatsapp-svgrepo-com.svg';
import {
  CategoryItem,
  Product,
  UserProfile,
  getCategoryLabel,
} from '../types/catalog';
import { formatBRL, getDiscountPercent } from '../utils/pricing';
import {
  getProductColorVisual,
  normalizeProductColors,
} from '../utils/productColors';
import { ProductVisual } from './ProductVisual';

const WHATSAPP_NUMBERS_BY_CONTACT: Record<'johny' | 'karol', string> = {
  johny: '5565981147661',
  karol: '556599031043',
};
const DEFAULT_WHATSAPP_NUMBER = WHATSAPP_NUMBERS_BY_CONTACT.johny;

interface ProductDetailModalProps {
  product: Product | null;
  categories: CategoryItem[];
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  isAffiliate?: boolean;
  commission?: number | null;
  commissionRate?: number;
  affiliateRef?: string | null;
  isOwner?: boolean;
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
  categories,
  userProfile,
  isSignedIn,
  isAffiliate = false,
  commission = null,
  commissionRate = 0.5,
  affiliateRef = null,
  isOwner = false,
  onSaveOrder,
  onClose,
}: ProductDetailModalProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [colorError, setColorError] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const colorSectionRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const availableColors = useMemo(
    () => normalizeProductColors(product?.colors),
    [product],
  );

  useEffect(() => {
    setActivePhotoIndex(0);
    setColorError(false);
    setShareNotice('');
    setLightboxOpen(false);
    setSelectedColor(availableColors.length === 1 ? availableColors[0] : '');
  }, [product, availableColors]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      // Com a foto ampliada, o ESC fecha só a ampliação.
      if (e.key === 'Escape' && !lightboxOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose, lightboxOpen]);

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

  // Atalhos de teclado da foto ampliada (setas navegam, ESC fecha)
  const lightboxCount = gallery.length;
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        return;
      }
      if (lightboxCount < 2) return;
      if (e.key === 'ArrowRight') {
        setActivePhotoIndex((i) => (i + 1) % lightboxCount);
      } else if (e.key === 'ArrowLeft') {
        setActivePhotoIndex((i) => (i - 1 + lightboxCount) % lightboxCount);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen, lightboxCount]);

  if (!product) return null;

  const discount = getDiscountPercent(product.price, product.oldPrice);
  const unitPriceFormatted = formatBRL(product.price);
  const currentPhoto = gallery[activePhotoIndex] || product.photo || '';

  const showPrevPhoto = () => {
    if (gallery.length < 2) return;
    setActivePhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
  };

  const showNextPhoto = () => {
    if (gallery.length < 2) return;
    setActivePhotoIndex((i) => (i + 1) % gallery.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartXRef.current;
    touchStartXRef.current = null;
    if (start === null) return;
    const end = e.changedTouches[0]?.clientX ?? start;
    const delta = end - start;
    if (Math.abs(delta) < 50) return;
    if (delta < 0) showNextPhoto();
    else showPrevPhoto();
  };

  const productUrl = (() => {
    const raw = product.makerWorldUrl?.trim() || '';
    if (!raw) return '';
    try {
      const url = new URL(raw);
      return url.protocol === 'http:' || url.protocol === 'https:'
        ? url.href
        : '';
    } catch {
      return '';
    }
  })();

  const handleShareProductLink = async () => {
    if (!productUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: product.name, url: productUrl });
        return;
      } catch {
        // Compartilhamento cancelado ou indisponível: tenta copiar o link.
      }
    }
    try {
      await navigator.clipboard.writeText(productUrl);
      setShareNotice('Link do produto copiado.');
    } catch {
      setShareNotice('Não foi possível copiar o link.');
    }
  };

  const needsColorSelection = availableColors.length > 1;
  const effectiveColor =
    availableColors.length === 1
      ? availableColors[0]
      : availableColors.length > 1
        ? selectedColor
        : '';

  const buildWhatsappMessage = () => {
    const colorSuffix = effectiveColor ? ` - Cor: ${effectiveColor}` : '';
    const lines = [
      `Olá! Tenho interesse em: ${product.name} (${unitPriceFormatted})${colorSuffix}`,
    ];
    if (product.makerWorldUrl) {
      lines.push(`Link do produto: ${product.makerWorldUrl}`);
    }
    if (isAffiliate && commission !== null && commission > 0) {
      lines.push(
        `Sou afiliado. Minha comissão neste pedido: ${formatBRL(commission)} (${Math.round(
          commissionRate * 100,
        )}% da lucratividade).`,
      );
    }
    if (affiliateRef) {
      lines.push('Pedido recebido pelo seu link de afiliado.');
    }
    return lines.join('\n');
  };

  const buildWhatsappUrl = () => {
    // Quando o visitante chega por um link de afiliado (?ref=), o pedido é
    // enviado para o WhatsApp do afiliado; caso contrário, para o contato do anúncio.
    const whatsappNumber =
      (affiliateRef && affiliateRef.length >= 10 ? affiliateRef : '') ||
      (product.contactKey && WHATSAPP_NUMBERS_BY_CONTACT[product.contactKey]) ||
      DEFAULT_WHATSAPP_NUMBER;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(buildWhatsappMessage())}`;
  };

  // Link de venda do afiliado (ele compartilha para um cliente comprar)
  const affiliateShareUrl = (() => {
    const digits = (userProfile?.phone || '').replace(/\D/g, '');
    if (!isAffiliate || digits.length < 10) return '';
    return `${window.location.origin}/?ref=${digits}&produto=${product.id}`;
  })();

  const handleShareAffiliateProduct = async () => {
    if (!affiliateShareUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: `${product.name} - ${unitPriceFormatted}`,
          url: affiliateShareUrl,
        });
        return;
      } catch {
        // Compartilhamento cancelado ou indisponível: tenta copiar o link.
      }
    }
    try {
      await navigator.clipboard.writeText(affiliateShareUrl);
      setShareNotice('Link de venda copiado.');
    } catch {
      setShareNotice('Não foi possível copiar o link.');
    }
  };

  const downloadMainPhoto = () => {
    const downloadLink = document.createElement('a');
    downloadLink.href = product.photo;
    downloadLink.download = `${product.name || 'produto'}-foto-principal.jpg`;
    downloadLink.click();
  };

  const handleOrderClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (needsColorSelection && !effectiveColor) {
      e.preventDefault();
      setColorError(true);
      colorSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
      return;
    }

    if (product.photo) {
      setShareNotice(
        'A conversa será aberta no WhatsApp deste anúncio. A foto foi baixada; anexe-a manualmente na conversa.',
      );
      downloadMainPhoto();
    }

    if (isSignedIn) {
      void onSaveOrder({
        product,
        quantity: 1,
        customerName: userProfile?.displayName?.trim() || '',
        customerPhone: userProfile?.phone?.trim() || '',
        customerAddress: userProfile?.address?.trim() || '',
        colorPreference: effectiveColor,
        notes: '',
      });
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute top-4 right-3 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/92 dark:bg-zinc-900/92 text-zinc-900 dark:text-zinc-50 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-800 transition-colors shadow-xs"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Ampliar foto do produto"
            className="relative block w-full h-56 sm:h-64 bg-zinc-100 dark:bg-zinc-800 cursor-zoom-in"
          >
            <ProductVisual
              photo={currentPhoto}
              emoji={product.emoji}
              name={product.name}
              size="detail"
              className="w-full h-full"
            />
            {currentPhoto && (
              <span className="absolute bottom-3 right-3 z-10 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center">
                <Maximize2 className="w-4 h-4" />
              </span>
            )}
          </button>

          {gallery.length > 1 && (
            <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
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

          <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {getCategoryLabel(product.section, categories)} · {product.material || 'PLA'}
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

          {availableColors.length > 0 && (
            <div
              ref={colorSectionRef}
              className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                colorError
                  ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
                  : 'bg-zinc-50 dark:bg-zinc-950/70 border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  {availableColors.length === 1
                    ? 'Cor disponível'
                    : 'Escolha a cor'}
                </span>
                {availableColors.length > 1 && (
                  <span
                    className={`text-[11px] font-medium ${
                      colorError
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : selectedColor
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {colorError
                      ? 'Selecione uma cor para continuar'
                      : selectedColor
                        ? `Selecionada: ${selectedColor}`
                        : 'Obrigatório'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {availableColors.map((colorName) => {
                  const visual = getProductColorVisual(colorName);
                  const isSelected = effectiveColor === colorName;
                  const isSingleColor = availableColors.length === 1;

                  if (isSingleColor) {
                    return (
                      <div
                        key={colorName}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-2"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                            visual.border
                              ? 'border border-zinc-300 dark:border-zinc-600'
                              : 'ring-1 ring-black/15 dark:ring-white/20'
                          }`}
                          style={{ backgroundColor: visual.hex }}
                        />
                        <span>{colorName}</span>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      </div>
                    );
                  }

                  return (
                    <button
                      key={colorName}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedColor(colorName);
                        setColorError(false);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                        isSelected
                          ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                          visual.border
                            ? 'border border-zinc-300 dark:border-zinc-600'
                            : 'ring-1 ring-black/10 dark:ring-white/15'
                        }`}
                        style={{ backgroundColor: visual.hex }}
                      />
                      <span>{colorName}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.description && (
            <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              {product.description}
            </p>
          )}

          {isOwner && productUrl && (
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 space-y-2">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Link do produto (salvo no cadastro)
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={productUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-0 inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline truncate"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{productUrl}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleShareProductLink()}
                  className="shrink-0 min-h-[34px] px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Compartilhar</span>
                </button>
              </div>
            </div>
          )}
          </div>
        </div>

        <div className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 shrink-0">
          {isAffiliate && commission !== null && commission > 0 && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 px-3.5 py-2.5">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Sua comissão de afiliado
              </span>
              <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {formatBRL(commission)}
                {product.price > 0
                  ? ` · ${Math.round((commission / product.price) * 100)}%`
                  : ''}
              </span>
            </div>
          )}
          {affiliateShareUrl && (
            <button
              type="button"
              onClick={() => void handleShareAffiliateProduct()}
              className="mb-3 w-full min-h-[44px] rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-zinc-900 text-sm font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>Compartilhar para vender</span>
            </button>
          )}
          <a
            href={buildWhatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOrderClick}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <img
              src={whatsappIcon}
              alt=""
              aria-hidden="true"
              className="w-4 h-4 shrink-0 brightness-0 invert"
            />
            <span>Solicitar pelo WhatsApp</span>
          </a>
          {shareNotice && (
            <p
              role="status"
              className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400"
            >
              {shareNotice}
            </p>
          )}
        </div>
      </div>
    </div>

    {lightboxOpen && currentPhoto && (
      <div
        className="fixed inset-0 z-[80] bg-black/95 flex items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label="Foto ampliada"
        onClick={() => setLightboxOpen(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(false);
          }}
          aria-label="Fechar foto ampliada"
          className="absolute top-4 right-4 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
        >
          <X className="w-6 h-6" />
        </button>

        {gallery.length > 1 && (
          <span className="absolute top-5 left-1/2 -translate-x-1/2 text-white/85 text-sm font-medium">
            {activePhotoIndex + 1} / {gallery.length}
          </span>
        )}

        {gallery.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showPrevPhoto();
            }}
            aria-label="Foto anterior"
            className="absolute left-2 sm:left-5 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
        )}

        <img
          src={currentPhoto}
          alt={product.name}
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          className="max-w-none w-auto max-h-[88vh] sm:max-h-[92vh] object-contain select-none"
          style={{ width: 'min(140vw, 1400px)', maxWidth: 'none' }}
        />

        {gallery.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showNextPhoto();
            }}
            aria-label="Próxima foto"
            className="absolute right-2 sm:right-5 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        )}

        {gallery.length > 1 && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2">
            {gallery.map((src, idx) => (
              <button
                key={`lb-${idx}-${src.slice(0, 16)}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePhotoIndex(idx);
                }}
                aria-label={`Ver foto ${idx + 1}`}
                className={`w-2 h-2 rounded-full transition-colors ${
                  idx === activePhotoIndex ? 'bg-white' : 'bg-white/40'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    )}
    </>
  );
}
