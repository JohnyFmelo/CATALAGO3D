import { Check, X } from 'lucide-react';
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

const WHATSAPP_NUMBER = '556598817661';

function createPhotoFile(photoDataUrl: string, productName: string): File | null {
  const match = photoDataUrl.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if (!match) return null;

  const mimeType = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  const extension = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const safeName =
    productName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'produto';

  return new File([bytes], `${safeName}.${extension}`, { type: mimeType });
}

interface ProductDetailModalProps {
  product: Product | null;
  categories: CategoryItem[];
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
  categories,
  userProfile,
  isSignedIn,
  onSaveOrder,
  onClose,
}: ProductDetailModalProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [colorError, setColorError] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const colorSectionRef = useRef<HTMLDivElement | null>(null);

  const availableColors = useMemo(
    () => normalizeProductColors(product?.colors),
    [product],
  );

  useEffect(() => {
    setActivePhotoIndex(0);
    setColorError(false);
    setShareNotice('');
    setSelectedColor(availableColors.length === 1 ? availableColors[0] : '');
  }, [product, availableColors]);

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
    return lines.join('\n');
  };

  const buildWhatsappUrl = () =>
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildWhatsappMessage())}`;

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
      const photoFile = createPhotoFile(product.photo, product.name);
      if (
        photoFile &&
        navigator.share &&
        navigator.canShare?.({ files: [photoFile] })
      ) {
        e.preventDefault();
        setShareNotice('');
        void navigator
          .share({
            files: [photoFile],
            title: `Pedido: ${product.name}`,
            text: buildWhatsappMessage(),
          })
          .catch((error: unknown) => {
            if (error instanceof DOMException && error.name === 'AbortError') {
              return;
            }
            setShareNotice(
              'Não foi possível abrir o compartilhamento. Tente novamente ou use outro navegador.',
            );
          });
      } else {
        setShareNotice(
          'A conversa foi aberta e a foto principal foi baixada. Anexe a foto manualmente no WhatsApp.',
        );
        downloadMainPhoto();
      }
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
        </div>

        <div className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 shrink-0">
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
  );
}
