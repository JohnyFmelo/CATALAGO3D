import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CategoryItem } from '../types/catalog';
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from '../utils/categoryIcons';

interface AdminCategoriesViewProps {
  categories: CategoryItem[];
  sectionCounts: Record<string, number>;
  onCreateCategory: (label: string, icon: string) => Promise<void>;
  onUpdateCategory: (id: string, label: string, icon: string) => Promise<void>;
  onMoveCategory: (id: string, direction: 'up' | 'down') => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onClose: () => void;
}

function IconPicker({
  selectedIcon,
  onSelect,
}: {
  selectedIcon: string;
  onSelect: (iconId: string) => void;
}) {
  const [filter, setFilter] = useState('');

  const filteredIcons = useMemo(() => {
    const q = filter
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
    if (!q) return CATEGORY_ICON_OPTIONS;
    return CATEGORY_ICON_OPTIONS.filter((opt) => {
      const hay = `${opt.label} ${opt.keywords} ${opt.id}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [filter]);

  const currentOption = CATEGORY_ICON_OPTIONS.find((o) => o.id === selectedIcon);

  return (
    <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          <span>Ícone do menu:</span>
          {selectedIcon ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100">
              <CategoryIcon name={selectedIcon} className="w-3.5 h-3.5" />
              <span>{currentOption?.label || selectedIcon}</span>
            </span>
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500">Sem ícone</span>
          )}
        </div>

        <div className="relative w-full sm:w-48">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar ícones..."
            aria-label="Filtrar ícones"
            className="w-full min-h-[34px] pl-8 pr-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
        <button
          type="button"
          onClick={() => onSelect('')}
          title="Sem ícone"
          aria-label="Sem ícone"
          className={`min-h-[36px] rounded-lg border flex items-center justify-center transition-colors ${
            selectedIcon === ''
              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
              : 'bg-white dark:bg-zinc-900 text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          <Ban className="w-4 h-4" />
        </button>

        {filteredIcons.map((opt) => {
          const Icon = opt.component;
          const active = selectedIcon === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              title={opt.label}
              aria-label={opt.label}
              className={`min-h-[36px] rounded-lg border flex items-center justify-center transition-colors ${
                active
                  ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                  : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AdminCategoriesView({
  categories,
  sectionCounts,
  onCreateCategory,
  onUpdateCategory,
  onMoveCategory,
  onDeleteCategory,
  onClose,
}: AdminCategoriesViewProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newIcon, setNewIcon] = useState('Box');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [editingIcon, setEditingIcon] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setStatusIsError(true);
      setStatus('Digite o nome da nova seção.');
      return;
    }
    setIsBusy(true);
    setStatusIsError(false);
    setStatus('Adicionando seção...');
    try {
      await onCreateCategory(trimmed, newIcon);
      setNewLabel('');
      setNewIcon('Box');
      setStatusIsError(false);
      setStatus('Seção adicionada!');
    } catch (err) {
      setStatusIsError(true);
      setStatus(
        err instanceof Error ? err.message : 'Erro ao adicionar seção.',
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartEdit = (cat: CategoryItem) => {
    setOpenMenuId(null);
    setEditingId(cat.id);
    setEditingLabel(cat.label);
    setEditingIcon(cat.icon || '');
    setConfirmDeleteId(null);
    setStatus('');
    setStatusIsError(false);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingLabel.trim();
    if (!trimmed) {
      setStatusIsError(true);
      setStatus('O nome da seção não pode ficar vazio.');
      return;
    }
    setIsBusy(true);
    setStatusIsError(false);
    setStatus('Salvando alteração...');
    try {
      await onUpdateCategory(id, trimmed, editingIcon);
      setEditingId(null);
      setStatusIsError(false);
      setStatus('Seção atualizada!');
    } catch (err) {
      setStatusIsError(true);
      setStatus(
        err instanceof Error ? err.message : 'Erro ao atualizar seção.',
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleMove = async (id: string, direction: 'up' | 'down') => {
    setIsBusy(true);
    setStatus('');
    setStatusIsError(false);
    try {
      await onMoveCategory(id, direction);
    } catch (err) {
      setStatusIsError(true);
      setStatus(err instanceof Error ? err.message : 'Erro ao reordenar.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setIsBusy(true);
    setStatusIsError(false);
    setStatus('Removendo seção...');
    try {
      await onDeleteCategory(id);
      setConfirmDeleteId(null);
      setOpenMenuId(null);
      setStatusIsError(false);
      setStatus('Seção removida.');
    } catch (err) {
      setStatusIsError(true);
      setStatus(err instanceof Error ? err.message : 'Erro ao remover seção.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="max-w-2xl mx-auto space-y-5 pb-24">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Seções de menu ({categories.length})
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Crie, renomeie, escolha ícones, reordene ou remova as categorias do menu. Destaques e Ofertas são automáticos e fixos.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="min-w-[44px] min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Form to create new sidebar category */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <label
          htmlFor="new-category-label"
          className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
        >
          Nova opção do menu lateral
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-[44px] h-[44px] rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0">
              {newIcon ? (
                <CategoryIcon name={newIcon} className="w-4 h-4" />
              ) : (
                <Ban className="w-4 h-4 text-zinc-400" />
              )}
            </div>
            <input
              id="new-category-label"
              type="text"
              maxLength={60}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Ex.: Acessórios, Decoração, Chaveiros..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={isBusy}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar</span>
          </button>
        </div>

        <IconPicker selectedIcon={newIcon} onSelect={setNewIcon} />

        {status && (
          <p
            className={`text-xs font-medium ${
              statusIsError
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {status}
          </p>
        )}
      </form>

      {/* List of categories */}
      {categories.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Nenhuma seção cadastrada ainda. Adicione uma opção acima.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800">
          {categories.map((cat, index) => {
            const isEditingThis = editingId === cat.id;
            const isMenuOpen = openMenuId === cat.id;
            const isConfirmingDelete = confirmDeleteId === cat.id;
            const count = sectionCounts[cat.id] || 0;
            const openUpward = categories.length > 2 && index >= categories.length - 1;

            return (
              <div
                key={cat.id}
                className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap"
              >
                {isEditingThis ? (
                  <div className="w-full space-y-3 py-1">
                    <div className="flex items-center gap-2 w-full">
                      <div className="w-[40px] h-[40px] rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0">
                        {editingIcon ? (
                          <CategoryIcon name={editingIcon} className="w-4 h-4" />
                        ) : (
                          <Ban className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={60}
                        autoFocus
                        value={editingLabel}
                        onChange={(e) => setEditingLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEdit(cat.id);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        aria-label="Editar nome da seção"
                        className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-100 text-sm text-zinc-900 dark:text-zinc-50 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveEdit(cat.id)}
                        aria-label="Salvar alterações"
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center hover:opacity-90 shrink-0"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setEditingId(null)}
                        aria-label="Cancelar edição"
                        className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <IconPicker
                      selectedIcon={editingIcon}
                      onSelect={setEditingIcon}
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy || index === 0}
                          onClick={() => void handleMove(cat.id, 'up')}
                          aria-label={`Subir ${cat.label}`}
                          className="w-7 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-25 transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || index === categories.length - 1}
                          onClick={() => void handleMove(cat.id, 'down')}
                          aria-label={`Descer ${cat.label}`}
                          className="w-7 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-25 transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0">
                        {cat.icon ? (
                          <CategoryIcon name={cat.icon} className="w-4 h-4" />
                        ) : (
                          <Ban className="w-3.5 h-3.5 text-zinc-400" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                          {cat.label}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                          {count} {count === 1 ? 'item' : 'itens'}
                        </p>
                      </div>
                    </div>

                    <div
                      ref={isMenuOpen ? menuContainerRef : null}
                      className="relative shrink-0"
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setOpenMenuId((prev) => (prev === cat.id ? null : cat.id));
                        }}
                        aria-label={`Opções de ${cat.label}`}
                        aria-expanded={isMenuOpen}
                        aria-haspopup="menu"
                        className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className={`absolute right-0 z-30 min-w-[176px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg p-1.5 space-y-1 ${
                            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                          }`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            disabled={isBusy}
                            onClick={() => handleStartEdit(cat)}
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            disabled={isBusy}
                            onClick={() => void handleDelete(cat.id)}
                            className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors ${
                              isConfirmingDelete
                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isConfirmingDelete ? 'Confirmar exclusão' : 'Excluir'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
