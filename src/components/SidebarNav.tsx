import {
  LogIn,
  LogOut,
  Menu,
  Moon,
  Package,
  Pencil,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CategoryItem, NavSection } from '../types/catalog';
import { CategoryIcon } from '../utils/categoryIcons';
import { BrandLogo } from './BrandLogo';

interface SidebarNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  categories: CategoryItem[];
  offerCount: number;
  sectionCounts: Record<string, number>;
  ordersCount: number;
  isOwner: boolean;
  isManagingCategories?: boolean;
  onManageCategoriesClick?: () => void;
  userEmail: string | null;
  userName: string | null;
  authError: string | null;
  onLoginClick: () => void;
  onLogoutClick: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function SidebarNav({
  activeSection,
  onSelectSection,
  categories,
  offerCount,
  sectionCounts,
  ordersCount,
  isOwner,
  isManagingCategories = false,
  onManageCategoriesClick,
  userEmail,
  userName,
  authError,
  onLoginClick,
  onLogoutClick,
  theme,
  onToggleTheme,
  searchQuery,
  onSearchChange,
}: SidebarNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [drawerOpen]);

  const fixedItems: { id: NavSection; label: string; count?: number }[] = [
    { id: 'Destaques', label: 'Destaques' },
    { id: 'Ofertas', label: 'Ofertas', count: offerCount },
  ];

  const categoryItems: {
    id: NavSection;
    label: string;
    icon?: string;
    count: number;
  }[] = categories.map((cat) => ({
    id: cat.id,
    label: cat.label,
    icon: cat.icon,
    count: sectionCounts[cat.id] || 0,
  }));

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    setDrawerOpen(false);
    setMobileSearchOpen(false);
  };

  const renderSidebarContent = (showClose: boolean) => (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-5 pb-4 border-b border-zinc-200 dark:border-zinc-800 relative">
        {showClose && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar menu"
            className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        <BrandLogo variant="full" />
        <p className="mt-1.5 text-center text-[11px] font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
          Catálogo de itens
        </p>
      </div>

      <nav
        aria-label="Seções do catálogo"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {fixedItems.map((item) => {
          const active = !isManagingCategories && activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {item.id === 'Destaques' ? (
                  <Sparkles className="w-4 h-4 shrink-0" />
                ) : (
                  <Tag className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono-num text-xs shrink-0 ${
                    active
                      ? 'text-white/75 dark:text-zinc-900/75'
                      : 'text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-2 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
          {categoryItems.map((item) => {
            const active = !isManagingCategories && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon ? (
                    <CategoryIcon name={item.icon} className="w-4 h-4 shrink-0" />
                  ) : null}
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono-num text-xs shrink-0 ${
                    active
                      ? 'text-white/75 dark:text-zinc-900/75'
                      : 'text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {isOwner && onManageCategoriesClick && (
          <div className="pt-2 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <button
              type="button"
              onClick={() => {
                onManageCategoriesClick();
                setDrawerOpen(false);
                setMobileSearchOpen(false);
              }}
              className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                isManagingCategories
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50 border border-dashed border-zinc-300 dark:border-zinc-700'
              }`}
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Seções de menu</span>
            </button>
          </div>
        )}

        {userEmail && (
          <div className="pt-3 mt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => handleNavClick('MeusPedidos')}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                activeSection === 'MeusPedidos'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Package className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isOwner ? 'Pedidos recebidos' : 'Meus pedidos'}
                </span>
              </span>
              <span
                className={`font-mono-num text-xs shrink-0 ${
                  activeSection === 'MeusPedidos'
                    ? 'text-white/75 dark:text-zinc-900/75'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {ordersCount}
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom Account / Entrar Section */}
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 mt-auto space-y-2.5">
        {authError && (
          <p className="mb-2 text-xs text-rose-600 dark:text-rose-400">
            {authError}
          </p>
        )}

        <button
          type="button"
          role="switch"
          aria-checked={theme === 'dark'}
          aria-label="Alternar modo escuro"
          onClick={onToggleTheme}
          className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
            <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
          </span>
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
              theme === 'dark' ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-zinc-900 shadow-xs transition-transform ${
                theme === 'dark' ? 'translate-x-[18px]' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>

        {userEmail ? (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                {isOwner ? (
                  <ShieldCheck className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
                ) : (
                  <UserIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                  {userName || userEmail}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {isOwner ? 'Administrador' : 'Cliente'} · {userEmail}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onLogoutClick();
                setDrawerOpen(false);
              }}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onLoginClick();
              setDrawerOpen(false);
            }}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Entrar</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact Header with Brand Cube Emblem & Inline Search */}
      <header className="lg:hidden bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 py-2.5 flex items-center justify-between gap-2.5 min-h-[65px]">
        {mobileSearchOpen ? (
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={mobileSearchInputRef}
                type="search"
                aria-label="Buscar produto"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    onSearchChange('');
                    setMobileSearchOpen(false);
                  }
                }}
                placeholder="Buscar produto"
                className="w-full min-h-[42px] pl-10 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setMobileSearchOpen(false);
              }}
              aria-label="Fechar busca"
              className="min-w-[44px] min-h-[44px] -mr-1.5 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu lateral"
              className="min-w-[44px] min-h-[44px] -ml-1.5 rounded-xl flex items-center justify-center text-zinc-900 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <BrandLogo variant="compact" />
              <div className="min-w-0">
                <h1 className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Criar Studio 3D
                </h1>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  Catálogo de itens
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="Buscar produto"
              className="min-w-[44px] min-h-[44px] -mr-1.5 rounded-xl flex items-center justify-center text-zinc-900 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <Search className="w-5 h-5" />
            </button>
          </>
        )}
      </header>

      {/* Mobile Slide-out Sidebar Drawer */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu lateral"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-76 max-w-[85vw] h-full bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800">
        {renderSidebarContent(false)}
      </aside>
    </>
  );
}
