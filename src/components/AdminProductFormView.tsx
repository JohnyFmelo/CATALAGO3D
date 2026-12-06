import {
  Calculator,
  Camera,
  ClipboardPaste,
  Download,
  Loader2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FilamentMaterial,
  PRODUCT_SECTIONS,
  PricingSettings,
  Product,
  ProductSection,
  SECTION_MENU_LABELS,
} from '../types/catalog';
import { resizeDataUrl, resizeImageFile } from '../utils/imageResize';
import {
  calculateSuggestedOldPrice,
  calculateSuggestedPrice,
  formatBRL,
  formatHoursToHHMM,
  getDiscountPercent,
  parseDurationToHours,
} from '../utils/pricing';
import { ProductVisual } from './ProductVisual';

interface AdminProductFormViewProps {
  editingProduct: Product | null;
  pricingSettings: PricingSettings;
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
  }) => Promise<void>;
  onDelete: (productId: string) => Promise<void>;
  onClose: () => void;
}

export function AdminProductFormView({
  editingProduct,
  pricingSettings,
  onSave,
  onDelete,
  onClose,
}: AdminProductFormViewProps) {
  const isEditing = Boolean(editingProduct);

  const [makerWorldUrl, setMakerWorldUrl] = useState('');
  const [fetchStatus, setFetchStatus] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);

  const [name, setName] = useState('');
  const [section, setSection] = useState<ProductSection>('Natal');
  const [material, setMaterial] = useState<FilamentMaterial>('PLA');
  const [hoursStr, setHoursStr] = useState('');
  const [gramsStr, setGramsStr] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [oldPriceStr, setOldPriceStr] = useState('');
  const [emoji, setEmoji] = useState('📦');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [coverIndex, setCoverIndex] = useState(0);
  const [photoStatus, setPhotoStatus] = useState('Nenhuma foto selecionada');
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [suggestionSummary, setSuggestionSummary] = useState<{
    cost: number;
    suggestedPrice: number;
    suggestedOldPrice: number;
    suggestedDiscountPercent: number | null;
    materialCost: number;
    energyCost: number;
    machineCost: number;
    errorCost: number;
    packagingCost: number;
    usedWeightGrams: number;
    estimatedByTime: boolean;
    material: FilamentMaterial;
  } | null>(null);
  const [suggestionError, setSuggestionError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setFetchStatus('');
    setIsFetchingUrl(false);
    setSuggestionSummary(null);
    setSuggestionError('');
    setSaveStatus('');
    setConfirmDelete(false);

    if (editingProduct) {
      setMakerWorldUrl(editingProduct.makerWorldUrl || '');
      setName(editingProduct.name || '');
      setSection(editingProduct.section || 'Natal');
      setMaterial(editingProduct.material === 'PETG' ? 'PETG' : 'PLA');
      setHoursStr(formatHoursToHHMM(editingProduct.hours));
      setGramsStr(editingProduct.grams > 0 ? String(editingProduct.grams) : '');
      setPriceStr(editingProduct.price > 0 ? String(editingProduct.price) : '');
      setOldPriceStr(
        editingProduct.oldPrice > 0 ? String(editingProduct.oldPrice) : '',
      );
      setEmoji(editingProduct.emoji || '📦');
      setDescription(editingProduct.description || '');

      const merged: string[] = [];
      if (editingProduct.photo) merged.push(editingProduct.photo);
      if (Array.isArray(editingProduct.photos)) {
        for (const p of editingProduct.photos) {
          if (p && !merged.includes(p) && merged.length < 4) merged.push(p);
        }
      }
      setPhotos(merged);
      setCoverIndex(0);
      setPhotoStatus(
        merged.length > 0
          ? `${merged.length}/4 ${merged.length === 1 ? 'foto carregada' : 'fotos carregadas'}`
          : 'Nenhuma foto selecionada',
      );
    } else {
      setMakerWorldUrl('');
      setName('');
      setSection('Natal');
      setMaterial('PLA');
      setHoursStr('');
      setGramsStr('');
      setPriceStr('');
      setOldPriceStr('');
      setEmoji('📦');
      setDescription('');
      setPhotos([]);
      setCoverIndex(0);
      setPhotoStatus('Nenhuma foto selecionada');
    }
  }, [editingProduct]);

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
        if (prev.length >= 4) {
          setPhotoStatus('Limite de 4 fotos atingido. Remova uma para adicionar outra.');
          return prev;
        }
        const next = [...prev];
        for (const item of resizedList) {
          if (next.length >= 4) break;
          if (!next.includes(item.dataUrl)) {
            next.push(item.dataUrl);
          }
        }
        const lastKb = resizedList[resizedList.length - 1]?.sizeKb || 0;
        setPhotoStatus(
          `${next.length}/4 ${next.length === 1 ? 'foto pronta' : 'fotos prontas'}${lastKb ? ` (${lastKb} KB)` : ''}`,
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
              if (prev.length >= 4 || prev.includes(resized.dataUrl)) return prev;
              const next = [...prev, resized.dataUrl];
              setPhotoStatus(
                `${next.length}/4 ${next.length === 1 ? 'foto pronta' : 'fotos prontas'} (${resized.sizeKb} KB)`,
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

  const parseNum = (val: string): number => {
    const normalized = val.replace(',', '.').trim();
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  };

  const handleFetchMakerWorld = async () => {
    const trimmed = makerWorldUrl.trim();
    if (!trimmed) {
      setFetchStatus('Cole um link do MakerWorld antes de buscar.');
      return;
    }

    setIsFetchingUrl(true);
    setFetchStatus('Buscando informações do MakerWorld...');
    try {
      const res = await fetch('/api/makerworld/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFetchStatus(data.error || 'Não foi possível buscar deste link.');
        return;
      }

      if (data.name) setName(String(data.name));
      if (data.description) setDescription(String(data.description));
      if (data.hours && Number(data.hours) > 0) {
        setHoursStr(formatHoursToHHMM(Number(data.hours)));
      }
      if (data.grams && Number(data.grams) > 0) setGramsStr(String(data.grams));
      if (data.material === 'PETG' || data.material === 'PLA') {
        setMaterial(data.material);
      }

      if (Array.isArray(data.images) && data.images.length > 0) {
        const compressed: string[] = [];
        for (const rawImg of data.images.slice(0, 4)) {
          try {
            const resized = await resizeDataUrl(String(rawImg));
            compressed.push(resized.dataUrl);
          } catch {
            // Skip invalid image
          }
        }
        if (compressed.length > 0) {
          setPhotos((prev) => {
            const combined = [...prev];
            for (const c of compressed) {
              if (!combined.includes(c) && combined.length < 4) {
                combined.push(c);
              }
            }
            setPhotoStatus(
              `${combined.length}/4 ${combined.length === 1 ? 'foto pronta' : 'fotos prontas'}`,
            );
            return combined;
          });
        }
      }

      setFetchStatus(data.notice || 'Informações preenchidas.');
    } catch {
      setFetchStatus('Erro de conexão ao buscar informações do link.');
    } finally {
      setIsFetchingUrl(false);
    }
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

  const handleCalculateSuggestion = () => {
    const hours = parseDurationToHours(hoursStr);
    const grams = parseNum(gramsStr);

    if (hours <= 0 && grams <= 0) {
      setSuggestionSummary(null);
      setSuggestionError(
        'Informe ao menos o tempo de produção (00:00) ou o peso em gramas.',
      );
      return;
    }

    setSuggestionError('');
    const result = calculateSuggestedPrice(
      hours,
      grams,
      material,
      pricingSettings,
    );
    setSuggestionSummary(result);

    if (!priceStr.trim()) {
      setPriceStr(result.suggestedPrice.toFixed(2));
    }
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
        setPhotoStatus(`${updated.length}/4 fotos selecionadas`);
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
    setSaveStatus('Salvando...');
    try {
      await onSave({
        id: editingProduct?.id,
        name: trimmedName,
        section,
        material,
        price: Math.round(price * 100) / 100,
        oldPrice: oldPrice > 0 ? Math.round(oldPrice * 100) / 100 : 0,
        emoji: emoji.trim() || '📦',
        description: description.trim(),
        photo: orderedPhotos[0] || '',
        photos: orderedPhotos.slice(0, 4),
        makerWorldUrl: makerWorldUrl.trim(),
        hours,
        grams,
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
            Link do MakerWorld
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="field-makerworld"
              type="url"
              value={makerWorldUrl}
              onChange={(e) => setMakerWorldUrl(e.target.value)}
              placeholder="https://makerworld.com/..."
              className={`${inputClass} bg-white dark:bg-zinc-900 flex-1`}
            />
            <button
              type="button"
              disabled={isFetchingUrl}
              onClick={handleFetchMakerWorld}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0"
            >
              {isFetchingUrl ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Buscar informações</span>
            </button>
          </div>
          {fetchStatus && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {fetchStatus}
            </p>
          )}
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
            <label
              htmlFor="field-section"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Seção
            </label>
            <select
              id="field-section"
              value={section}
              onChange={(e) => setSection(e.target.value as ProductSection)}
              className={inputClass}
            >
              {PRODUCT_SECTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {SECTION_MENU_LABELS[sec]}
                </option>
              ))}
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

        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleCalculateSuggestion}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Calculator className="w-4 h-4" />
              <span>Calcular preço sugerido</span>
            </button>

            {suggestionSummary && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setPriceStr(suggestionSummary.suggestedPrice.toFixed(2))
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 text-xs font-semibold hover:bg-zinc-900/5 dark:hover:bg-zinc-100/10 transition-colors"
                >
                  Aplicar {formatBRL(suggestionSummary.suggestedPrice)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!priceStr.trim()) {
                      setPriceStr(suggestionSummary.suggestedPrice.toFixed(2));
                    }
                    setOldPriceStr(
                      suggestionSummary.suggestedOldPrice.toFixed(2),
                    );
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Aplicar antigo {formatBRL(suggestionSummary.suggestedOldPrice)}
                </button>
              </div>
            )}
          </div>

          {suggestionError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {suggestionError}
            </p>
          )}

          {suggestionSummary && (
            <div className="text-xs space-y-1 text-zinc-600 dark:text-zinc-400 font-mono-num">
              <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-50">
                Preço sugerido: {formatBRL(suggestionSummary.suggestedPrice)}{' '}
                · Antigo sugerido:{' '}
                {formatBRL(suggestionSummary.suggestedOldPrice)}
                {suggestionSummary.suggestedDiscountPercent
                  ? ` (-${suggestionSummary.suggestedDiscountPercent}%)`
                  : ''}{' '}
                · Custo total: {formatBRL(suggestionSummary.cost)}
              </p>
              <p>
                {suggestionSummary.material} ({suggestionSummary.usedWeightGrams} g):{' '}
                {formatBRL(suggestionSummary.materialCost)} · Energia Cuiabá:{' '}
                {formatBRL(suggestionSummary.energyCost)} · Máquina:{' '}
                {formatBRL(suggestionSummary.machineCost)}
              </p>
              <p>
                Taxa de erros ({pricingSettings.errorRatePercent}%):{' '}
                {formatBRL(suggestionSummary.errorCost)} · Embalagem:{' '}
                {formatBRL(suggestionSummary.packagingCost)}
                {suggestionSummary.estimatedByTime
                  ? ' · peso estimado pelo tempo'
                  : ''}
              </p>
            </div>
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
              step="0.01"
              min="0.01"
              required
              value={priceStr}
              onChange={(e) => setPriceStr(e.target.value)}
              placeholder="49.90"
              className={`${inputClass} font-mono-num`}
            />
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
              step="0.01"
              min="0"
              value={oldPriceStr}
              onChange={(e) => setOldPriceStr(e.target.value)}
              placeholder="Opcional"
              className={`${inputClass} font-mono-num`}
            />
            {(() => {
              const basePrice =
                parseNum(priceStr) ||
                (suggestionSummary ? suggestionSummary.suggestedPrice : 0);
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
                Fotos do produto ({photos.length}/4)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>{photoStatus} · Aperte Ctrl+V para colar</span>
              </p>
            </div>

            {photos.length < 4 && (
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
