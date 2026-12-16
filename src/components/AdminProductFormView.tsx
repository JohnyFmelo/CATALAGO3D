import {
  Camera,
  Check,
  ClipboardPaste,
  Lock,
  Palette,
  RefreshCw,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CategoryItem,
  FilamentMaterial,
  PricingSettings,
  Product,
  ProductSection,
  getCategoryLabel,
} from '../types/catalog';
import { resizeDataUrl, resizeImageFile } from '../utils/imageResize';
import { uploadPhotoToR2IfConfigured } from '../utils/r2Upload';
import {
  calculateProductProfitability,
  calculateSuggestedOldPrice,
  calculateSuggestedPrice,
  formatBRL,
  formatHoursToHHMM,
  getDiscountPercent,
  parseDurationToHours,
} from '../utils/pricing';
import {
  PRODUCT_COLOR_OPTIONS,
  getProductColorVisual,
  normalizeProductColors,
} from '../utils/productColors';
import { ProductVisual } from './ProductVisual';

interface AdminProductFormViewProps {
  editingProduct: Product | null;
  categories: CategoryItem[];
  pricingSettings: PricingSettings;
  onManageCategories?: () => void;
  onSave: (data: {
    id?: string;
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
    manualPrice: boolean;
    colors: string[];
    commissionRate?: number;
  }) => Promise<void>;
  onDelete: (productId: string) => Promise<void>;
  onClose: () => void;
}

export function AdminProductFormView({
  editingProduct,
  categories,
  pricingSettings,
  onManageCategories,
  onSave,
  onDelete,
  onClose,
}: AdminProductFormViewProps) {
  const isEditing = Boolean(editingProduct);
  const defaultSectionId = categories[0]?.id || 'Natal';

  const [makerWorldUrl, setMakerWorldUrl] = useState('');

  const [name, setName] = useState('');
  const [section, setSection] = useState<ProductSection>(defaultSectionId);
  const [material, setMaterial] = useState<FilamentMaterial>('PLA');
  const [hoursStr, setHoursStr] = useState('');
  const [gramsStr, setGramsStr] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [oldPriceStr, setOldPriceStr] = useState('');
  const [manualPrice, setManualPrice] = useState(false);
  const [commissionRateStr, setCommissionRateStr] = useState('');
  const [emoji, setEmoji] = useState('📦');
  const [description, setDescription] = useState('');
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [coverIndex, setCoverIndex] = useState(0);
  const [photoStatus, setPhotoStatus] = useState('Nenhuma foto selecionada');
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setSaveStatus('');
    setConfirmDelete(false);

    if (editingProduct) {
      setMakerWorldUrl(editingProduct.makerWorldUrl || '');
      setName(editingProduct.name || '');
      setSection(editingProduct.section || defaultSectionId);
      setMaterial(editingProduct.material === 'PETG' ? 'PETG' : 'PLA');
      setHoursStr(formatHoursToHHMM(editingProduct.hours));
      setGramsStr(editingProduct.grams > 0 ? String(editingProduct.grams) : '');
      setPriceStr(editingProduct.price > 0 ? String(editingProduct.price) : '');
      setOldPriceStr(
        editingProduct.oldPrice > 0 ? String(editingProduct.oldPrice) : '',
      );
      setManualPrice(Boolean(editingProduct.manualPrice));
      setCommissionRateStr(
        editingProduct.commissionRate && editingProduct.commissionRate > 0
          ? String(Math.round(editingProduct.commissionRate * 1000) / 10)
          : '',
      );
      setEmoji(editingProduct.emoji || '📦');
      setDescription(editingProduct.description || '');
      setSelectedColors(normalizeProductColors(editingProduct.colors));

      const merged: string[] = [];
      if (editingProduct.photo) merged.push(editingProduct.photo);
      if (Array.isArray(editingProduct.photos)) {
        for (const p of editingProduct.photos) {
          if (p && !merged.includes(p) && merged.length < 10) merged.push(p);
        }
      }
      setPhotos(merged);
      setCoverIndex(0);
      setPhotoStatus(
        merged.length > 0
          ? `${merged.length}/10 ${merged.length === 1 ? 'foto carregada' : 'fotos carregadas'}`
          : 'Nenhuma foto selecionada',
      );
    } else {
      setMakerWorldUrl('');
      setName('');
      setSection(defaultSectionId);
      setMaterial('PLA');
      setHoursStr('');
      setGramsStr('');
      setPriceStr('');
      setOldPriceStr('');
      setManualPrice(false);
      setCommissionRateStr('');
      setEmoji('📦');
      setDescription('');
      setSelectedColors([]);
      setPhotos([]);
      setCoverIndex(0);
      setPhotoStatus('Nenhuma foto selecionada');
    }
  }, [editingProduct, defaultSectionId]);

  const processIncomingFiles = useCallback(async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setPhotoStatus('Processando e reduzindo fotos...');
    try {
      const resizedList: { dataUrl: string; sizeKb: number }[] = [];
      for (const file of imageFiles) {
        const resized = await resizeImageFile(file);
        resizedList.push(resized);
      }

      setPhotos((prev) => {
        if (prev.length >= 10) {
          setPhotoStatus('Limite de 10 fotos atingido. Remova uma para adicionar outra.');
          return prev;
        }
        const next = [...prev];
        for (const item of resizedList) {
          if (next.length >= 10) break;
          if (!next.includes(item.dataUrl)) {
            next.push(item.dataUrl);
          }
        }
        const lastKb = resizedList[resizedList.length - 1]?.sizeKb || 0;
        setPhotoStatus(
          `${next.length}/10 ${next.length === 1 ? 'foto pronta' : 'fotos prontas'}${lastKb ? ` (${lastKb} KB)` : ''}`,
        );
        return next;
      });
    } catch (err) {
      setPhotoStatus(
        err instanceof Error ? err.message : 'Erro ao processar a foto.',
      );
    }
  }, []);

  // Suporta Ctrl+V / Cmd+V em qualquer lugar da tela para colar imagens da área de transferência
  useEffect(() => {
    const handleWindowPaste = async (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items || []);
      const pastedFiles: File[] = [];

      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }

      if (pastedFiles.length === 0 && e.clipboardData?.files?.length) {
        for (const file of Array.from(e.clipboardData.files)) {
          if (file.type.startsWith('image/')) pastedFiles.push(file);
        }
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        await processIncomingFiles(pastedFiles);
        return;
      }

      const target = e.target as HTMLElement | null;
      const inPasteZone = Boolean(target?.closest('[data-photo-paste-zone="true"]'));
      if (inPasteZone) {
        const text = (e.clipboardData?.getData('text/plain') || '').trim();
        if (
          text.startsWith('data:image/') ||
          /^https?:\/\/.+\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(text)
        ) {
          e.preventDefault();
          setPhotoStatus('Carregando foto colada...');
          try {
            const resized = await resizeDataUrl(text);
            setPhotos((prev) => {
              if (prev.length >= 10 || prev.includes(resized.dataUrl)) return prev;
              const next = [...prev, resized.dataUrl];
              setPhotoStatus(
                `${next.length}/10 ${next.length === 1 ? 'foto pronta' : 'fotos prontas'} (${resized.sizeKb} KB)`,
              );
              return next;
            });
          } catch {
            setPhotoStatus(
              'Não foi possível carregar este link de imagem. Tente copiar a imagem em si e apertar Ctrl+V.',
            );
          }
        }
      }
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [processIncomingFiles]);

  const parseNum = useCallback((val: string): number => {
    const normalized = val.replace(',', '.').trim();
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }, []);

  const liveSuggestion = useMemo(() => {
    const hours = parseDurationToHours(hoursStr);
    const grams = parseNum(gramsStr);
    if (hours <= 0 && grams <= 0) return null;
    return calculateSuggestedPrice(hours, grams, material, pricingSettings);
  }, [hoursStr, gramsStr, material, pricingSettings, parseNum]);

  const liveProfitability = useMemo(() => {
    const hours = parseDurationToHours(hoursStr);
    const grams = parseNum(gramsStr);
    const price = parseNum(priceStr);
    return calculateProductProfitability(
      { hours, grams, material, price },
      pricingSettings,
    );
  }, [hoursStr, gramsStr, material, priceStr, pricingSettings, parseNum]);

  // Taxa de comissão do afiliado (% do lucro). Vazio = taxa padrão (50%).
  const commissionPercent = useMemo(() => {
    const parsed = parseNum(commissionRateStr);
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(100, parsed) : 50;
  }, [commissionRateStr, parseNum]);

  const liveCommission = useMemo(() => {
    if (!liveProfitability || liveProfitability.profit <= 0) return null;
    return Math.round(liveProfitability.profit * (commissionPercent / 100) * 100) / 100;
  }, [liveProfitability, commissionPercent]);

  const adjustPrice = (
    currentValue: string,
    setValue: (value: string) => void,
    direction: 1 | -1,
    minimum: number,
  ) => {
    const current = parseNum(currentValue);
    const next = Math.max(
      minimum,
      Math.round((current + direction * 0.1) * 100) / 100,
    );
    setValue(next.toFixed(2));
  };

  const handlePriceArrowKey = (
    event: React.KeyboardEvent<HTMLInputElement>,
    currentValue: string,
    setValue: (value: string) => void,
    minimum: number,
  ) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    adjustPrice(
      currentValue,
      setValue,
      event.key === 'ArrowUp' ? 1 : -1,
      minimum,
    );
  };

  const handlePriceSpinnerPointer = (
    event: React.PointerEvent<HTMLInputElement>,
    currentValue: string,
    setValue: (value: string) => void,
    minimum: number,
  ) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const isSpinnerArea = event.clientX >= bounds.right - 20;
    if (!isSpinnerArea) return;

    event.preventDefault();
    adjustPrice(
      currentValue,
      setValue,
      event.clientY < bounds.top + bounds.height / 2 ? 1 : -1,
      minimum,
    );
  };

  const handleDurationChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d:]/g, '');
    const firstColon = cleaned.indexOf(':');
    let next = cleaned;

    if (firstColon !== -1) {
      const hh = cleaned.slice(0, firstColon).slice(0, 3);
      const mm = cleaned
        .slice(firstColon + 1)
        .replace(/:/g, '')
        .slice(0, 2);
      next = `${hh}:${mm}`;
    } else if (cleaned.length > hoursStr.length && cleaned.length >= 3) {
      next = `${cleaned.slice(0, 2)}:${cleaned.slice(2, 4)}`;
    } else {
      next = cleaned.slice(0, 4);
    }

    setHoursStr(next);
  };

  const handleDurationBlur = () => {
    const parsed = parseDurationToHours(hoursStr);
    setHoursStr(parsed > 0 ? formatHoursToHHMM(parsed) : '');
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      await processIncomingFiles(files);
    }
    e.target.value = '';
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await processIncomingFiles(files);
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setPhotos((prev) => {
      const updated = prev.filter((_, i) => i !== idx);
      if (updated.length === 0) {
        setCoverIndex(0);
        setPhotoStatus('Fotos removidas (usará emoji)');
      } else {
        setCoverIndex((curr) =>
          curr === idx ? 0 : curr > idx ? curr - 1 : curr,
        );
        setPhotoStatus(`${updated.length}/10 fotos selecionadas`);
      }
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const price = parseNum(priceStr);
    const oldPrice = parseNum(oldPriceStr);
    const hours = Math.max(0, parseDurationToHours(hoursStr));
    const grams = Math.max(0, parseNum(gramsStr));
    const commissionInput = parseNum(commissionRateStr);
    const commissionRate =
      Number.isFinite(commissionInput) && commissionInput > 0
        ? Math.min(100, commissionInput) / 100
        : undefined;

    if (!trimmedName) {
      setSaveStatus('Digite o nome do produto.');
      return;
    }
    if (price <= 0) {
      setSaveStatus('Digite um preço válido maior que zero.');
      return;
    }
    if (oldPrice > 0 && oldPrice <= price) {
      setSaveStatus(
        'O preço antigo deve ser maior que o preço atual para ser oferta.',
      );
      return;
    }

    const orderedPhotos =
      photos.length > 0 && coverIndex > 0 && coverIndex < photos.length
        ? [
            photos[coverIndex],
            ...photos.filter((_, idx) => idx !== coverIndex),
          ]
        : photos;

    setIsSaving(true);
    setSaveStatus('Enviando fotos...');
    try {
      const uploadedPhotos = await Promise.all(
        orderedPhotos.slice(0, 10).map((item) => uploadPhotoToR2IfConfigured(item)),
      );
      setSaveStatus('Salvando...');
      await onSave({
        id: editingProduct?.id,
        name: trimmedName.slice(0, 120),
        section,
        material,
        price: Math.round(price * 100) / 100,
        oldPrice: oldPrice > 0 ? Math.round(oldPrice * 100) / 100 : 0,
        emoji: (emoji.trim() || '📦').slice(0, 16),
        description: description.trim().slice(0, 1200),
        photo: uploadedPhotos[0] || '',
        photos: uploadedPhotos,
        makerWorldUrl: makerWorldUrl.trim().slice(0, 500),
        hours: Math.min(1000, hours),
        grams: Math.min(50000, grams),
        manualPrice,
        colors: normalizeProductColors(selectedColors),
        commissionRate,
      });
      setSaveStatus('Salvo!');
    } catch (err) {
      setSaveStatus(
        err instanceof Error ? err.message : 'Erro ao salvar anúncio.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!editingProduct) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsSaving(true);
    setSaveStatus('Excluindo...');
    try {
      await onDelete(editingProduct.id);
    } catch (err) {
      setSaveStatus(
        err instanceof Error ? err.message : 'Erro ao excluir anúncio.',
      );
      setIsSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100';

  return (
    <section className="max-w-2xl mx-auto space-y-5 pb-24">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          {isEditing ? 'Editar anúncio' : 'Novo anúncio'}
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

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-2 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
          <label
            htmlFor="field-makerworld"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Link do produto (MakerWorld)
          </label>
          <input
            id="field-makerworld"
            type="url"
            maxLength={500}
            value={makerWorldUrl}
            onChange={(e) => setMakerWorldUrl(e.target.value)}
            placeholder="https://makerworld.com/..."
            className={`${inputClass} bg-white dark:bg-zinc-900`}
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            O link fica salvo no anúncio e será incluído na mensagem do pedido.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="field-name"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Nome do produto
            </label>
            <input
              id="field-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Suporte de Controle PS5"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="field-section"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                Seção
              </label>
              {onManageCategories && (
                <button
                  type="button"
                  onClick={onManageCategories}
                  className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 underline underline-offset-2"
                >
                  Editar seções
                </button>
              )}
            </div>
            <select
              id="field-section"
              value={section}
              onChange={(e) => setSection(e.target.value as ProductSection)}
              className={inputClass}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
              {section &&
                !categories.some((cat) => cat.id === section) && (
                  <option value={section}>
                    {getCategoryLabel(section, categories)}
                  </option>
                )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="field-material"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Material do filamento
            </label>
            <select
              id="field-material"
              value={material}
              onChange={(e) =>
                setMaterial(e.target.value as FilamentMaterial)
              }
              className={inputClass}
            >
              <option value="PLA">
                PLA ({formatBRL(pricingSettings.plaPerKg)}/kg)
              </option>
              <option value="PETG">
                PETG ({formatBRL(pricingSettings.petgPerKg)}/kg)
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="field-hours"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Tempo de produção (00:00)
            </label>
            <input
              id="field-hours"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={hoursStr}
              onChange={(e) => handleDurationChange(e.target.value)}
              onBlur={handleDurationBlur}
              placeholder="00:00"
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="field-grams"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Peso do produto (gramas)
            </label>
            <input
              id="field-grams"
              type="number"
              step="1"
              min="0"
              value={gramsStr}
              onChange={(e) => setGramsStr(e.target.value)}
              placeholder="Ex.: 85"
              className={`${inputClass} font-mono-num`}
            />
          </div>
        </div>

        {/* Custo e lucratividade em tempo real */}
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
          {!liveSuggestion ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Informe o tempo de produção (00:00) ou o peso (g) para ver custo, preço sugerido e lucratividade em tempo real.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Cálculo em tempo real
                  </p>
                  <p className="font-mono-num text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    Custo: {formatBRL(liveSuggestion.cost)} · Sugerido:{' '}
                    {formatBRL(liveSuggestion.suggestedPrice)}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setPriceStr(liveSuggestion.suggestedPrice.toFixed(2));
                      setManualPrice(false);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Aplicar {formatBRL(liveSuggestion.suggestedPrice)}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!priceStr.trim()) {
                        setPriceStr(liveSuggestion.suggestedPrice.toFixed(2));
                        setManualPrice(false);
                      }
                      setOldPriceStr(
                        liveSuggestion.suggestedOldPrice.toFixed(2),
                      );
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Aplicar antigo {formatBRL(liveSuggestion.suggestedOldPrice)}
                  </button>
                </div>
              </div>

              {liveProfitability && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${
                    liveProfitability.profit > 0
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                      : liveProfitability.profit < 0
                        ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                        : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {liveProfitability.profit >= 0 ? (
                      <TrendingUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <TrendingDown className="w-4 h-4 shrink-0" />
                    )}
                    <div>
                      <p className="text-[11px] font-medium opacity-80">
                        Lucratividade da venda
                      </p>
                      <p className="font-mono-num text-sm sm:text-base font-bold">
                        {liveProfitability.profit >= 0 ? '+' : ''}
                        {formatBRL(liveProfitability.profit)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 font-mono-num text-xs">
                    <div>
                      <span className="block opacity-75">Margem venda</span>
                      <span className="font-semibold">
                        {liveProfitability.marginPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div>
                      <span className="block opacity-75">Sobre custo</span>
                      <span className="font-semibold">
                        {liveProfitability.markupPercent.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="text-[11px] space-y-0.5 text-zinc-500 dark:text-zinc-400 font-mono-num">
                <p>
                  {liveSuggestion.material} ({liveSuggestion.usedWeightGrams} g):{' '}
                  {formatBRL(liveSuggestion.materialCost)} · Energia Cuiabá:{' '}
                  {formatBRL(liveSuggestion.energyCost)} · Máquina:{' '}
                  {formatBRL(liveSuggestion.machineCost)}
                </p>
                <p>
                  Taxa de erros ({pricingSettings.errorRatePercent}%):{' '}
                  {formatBRL(liveSuggestion.errorCost)} · Embalagem:{' '}
                  {formatBRL(liveSuggestion.packagingCost)}
                  {liveSuggestion.estimatedByTime
                    ? ' · peso estimado pelo tempo'
                    : ''}
                </p>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="field-price"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Preço (R$)
            </label>
            <input
              id="field-price"
              type="number"
              step="any"
              min="0.01"
              required
              value={priceStr}
              onKeyDown={(e) => {
                handlePriceArrowKey(e, priceStr, setPriceStr, 0.01);
                if (
                  (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
                  isEditing
                ) {
                  setManualPrice(true);
                }
              }}
              onPointerDown={(e) => {
                const spinnerArea = e.clientX >= e.currentTarget.getBoundingClientRect().right - 20;
                handlePriceSpinnerPointer(e, priceStr, setPriceStr, 0.01);
                if (spinnerArea && isEditing) {
                  setManualPrice(true);
                }
              }}
              onChange={(e) => {
                setPriceStr(e.target.value);
                if (isEditing) {
                  setManualPrice(true);
                }
              }}
              placeholder="49.90"
              className={`${inputClass} font-mono-num`}
            />
            <button
              type="button"
              onClick={() => setManualPrice((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 pt-0.5 text-left"
            >
              {manualPrice ? (
                <>
                  <Lock className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>Preço fixo (editado)</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Ajusta com novos custos</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="field-old-price"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Preço antigo (R$)
            </label>
            <input
              id="field-old-price"
              type="number"
              step="any"
              min="0"
              value={oldPriceStr}
              onKeyDown={(e) =>
                handlePriceArrowKey(e, oldPriceStr, setOldPriceStr, 0)
              }
              onPointerDown={(e) =>
                handlePriceSpinnerPointer(e, oldPriceStr, setOldPriceStr, 0)
              }
              onChange={(e) => setOldPriceStr(e.target.value)}
              placeholder="Opcional"
              className={`${inputClass} font-mono-num`}
            />
            {(() => {
              const basePrice =
                parseNum(priceStr) ||
                (liveSuggestion ? liveSuggestion.suggestedPrice : 0);
              if (basePrice <= 0) return null;
              const suggestedOld = calculateSuggestedOldPrice(basePrice);
              const suggestedPct = getDiscountPercent(basePrice, suggestedOld);
              const currentOld = parseNum(oldPriceStr);
              const activePct =
                currentOld > basePrice
                  ? getDiscountPercent(basePrice, currentOld)
                  : null;

              return (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!priceStr.trim() && basePrice > 0) {
                        setPriceStr(basePrice.toFixed(2));
                      }
                      setOldPriceStr(suggestedOld.toFixed(2));
                    }}
                    className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 underline underline-offset-2"
                  >
                    Sugerir {formatBRL(suggestedOld)}
                    {suggestedPct ? ` (-${suggestedPct}%)` : ''}
                  </button>
                  {activePct !== null && (
                    <span className="text-[11px] font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                      -{activePct}%
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="field-emoji"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Emoji (sem foto)
            </label>
            <input
              id="field-emoji"
              type="text"
              maxLength={16}
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
              placeholder="📦"
              className={inputClass}
            />
          </div>
        </div>

        {/* Taxa de comissão do afiliado */}
        <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label
              htmlFor="field-commission"
              className="block text-xs font-medium text-emerald-800 dark:text-emerald-300"
            >
              Taxa de comissão do afiliado (%)
            </label>
            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
              Padrão: 50% do lucro
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              id="field-commission"
              type="number"
              step="any"
              min="0"
              max="100"
              value={commissionRateStr}
              onChange={(e) => setCommissionRateStr(e.target.value)}
              placeholder="50"
              className={`${inputClass} font-mono-num max-w-[120px]`}
            />
            <span className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
              % do lucro
            </span>
            {liveCommission !== null && (
              <span className="font-mono-num text-sm font-semibold text-emerald-700 dark:text-emerald-300 ml-auto">
                {formatBRL(liveCommission)} por venda
              </span>
            )}
          </div>
          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
            Deixe em branco para usar a taxa padrão (50%). O percentual incide sobre a
            lucratividade (preço − custo) de cada venda pelo link do afiliado.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="field-description"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Descrição
          </label>
          <textarea
            id="field-description"
            rows={3}
            maxLength={1200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Material, dimensões, detalhes de fixação ou uso..."
            className={`${inputClass} min-h-[92px] resize-y`}
          />
        </div>

        {/* Cores disponíveis */}
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Cores disponíveis
                {selectedColors.length > 0 ? ` (${selectedColors.length})` : ''}
              </span>
            </div>

            {selectedColors.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedColors([])}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 underline underline-offset-2"
              >
                Limpar cores
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {PRODUCT_COLOR_OPTIONS.map((color) => {
              const active = selectedColors.some(
                (c) => c.toLowerCase() === color.name.toLowerCase(),
              );
              return (
                <button
                  key={color.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedColors((prev) => {
                      const exists = prev.some(
                        (c) => c.toLowerCase() === color.name.toLowerCase(),
                      );
                      if (exists) {
                        return prev.filter(
                          (c) => c.toLowerCase() !== color.name.toLowerCase(),
                        );
                      }
                      if (prev.length >= 20) return prev;
                      return [...prev, color.name];
                    });
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-600'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                      color.border
                        ? 'border border-zinc-300 dark:border-zinc-600'
                        : 'ring-1 ring-black/10 dark:ring-white/15'
                    }`}
                    style={{ backgroundColor: color.hex }}
                  />
                  <span>{color.name}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}

            {selectedColors
              .filter(
                (c) =>
                  !PRODUCT_COLOR_OPTIONS.some(
                    (opt) => opt.name.toLowerCase() === c.toLowerCase(),
                  ),
              )
              .map((customColor) => {
                const visual = getProductColorVisual(customColor);
                return (
                  <button
                    key={customColor}
                    type="button"
                    aria-pressed="true"
                    onClick={() =>
                      setSelectedColors((prev) =>
                        prev.filter((c) => c !== customColor),
                      )
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-zinc-300 dark:border-zinc-600"
                      style={{ backgroundColor: visual.hex }}
                    />
                    <span>{customColor}</span>
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  </button>
                );
              })}
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {selectedColors.length === 0
              ? 'Opcional: selecione as cores disponíveis para este produto.'
              : selectedColors.length === 1
                ? `Cor única (${selectedColors[0]}): enviada automaticamente no pedido sem exigir seleção.`
                : `${selectedColors.length} cores selecionadas: o cliente precisará escolher uma cor antes de enviar no WhatsApp.`}
          </p>
        </div>

        {/* Fotos integradas na mesma coluna de informações com suporte a Ctrl+V */}
        <div
          data-photo-paste-zone="true"
          tabIndex={0}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(true);
          }}
          onDragLeave={() => setIsDraggingPhoto(false)}
          onDrop={handlePhotoDrop}
          className={`p-4 rounded-xl border transition-colors space-y-4 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 ${
            isDraggingPhoto
              ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-900 dark:border-zinc-100'
              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Fotos do produto ({photos.length}/10)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>{photoStatus} · Aperte Ctrl+V para colar</span>
              </p>
            </div>

            {photos.length < 10 && (
              <label className="min-h-[42px] px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium flex items-center gap-2 cursor-pointer hover:opacity-90 transition-opacity shrink-0">
                <Camera className="w-4 h-4" />
                <span>Adicionar fotos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {photos.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center gap-4">
              <ProductVisual
                photo=""
                emoji={emoji}
                name={name || 'Prévia'}
                size="thumb"
                className="w-16 h-14 rounded-xl shrink-0"
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Aperte <strong className="text-zinc-700 dark:text-zinc-200">Ctrl+V</strong> para colar uma imagem copiada, arraste fotos para cá ou toque em <strong className="text-zinc-700 dark:text-zinc-200">Adicionar fotos</strong>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {photos.map((src, idx) => {
                const isCover = idx === coverIndex;
                return (
                  <div
                    key={`${idx}-${src.slice(0, 20)}`}
                    className={`rounded-xl border overflow-hidden bg-white dark:bg-zinc-900 ${
                      isCover
                        ? 'border-zinc-900 dark:border-zinc-100 ring-1 ring-zinc-900/15 dark:ring-zinc-100/15'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <img
                        src={src}
                        alt={`Foto ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-1.5 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setCoverIndex(idx)}
                        title={isCover ? 'Capa principal' : 'Definir capa'}
                        className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 flex-1 justify-center ${
                          isCover
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Star className="w-3 h-3 shrink-0" />
                        <span className="truncate">{isCover ? 'Capa' : 'Usar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        aria-label={`Remover foto ${idx + 1}`}
                        className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {saveStatus && (
          <p
            className={`text-sm font-medium ${
              saveStatus === 'Salvo!'
                ? 'text-emerald-600 dark:text-emerald-400'
                : saveStatus.includes('Erro') ||
                    saveStatus.includes('Digite') ||
                    saveStatus.includes('deve ser')
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {saveStatus}
          </p>
        )}

        <div className="pt-2 flex items-center justify-between gap-3 flex-wrap border-t border-zinc-200 dark:border-zinc-800">
          {isEditing ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleDeleteClick}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors ${
                confirmDelete
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {confirmDelete ? 'Confirmar exclusão' : 'Excluir'}
              </span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-60 text-white text-sm font-semibold transition-colors ml-auto"
          >
            Salvar
          </button>
        </div>
      </form>
    </section>
  );
}
