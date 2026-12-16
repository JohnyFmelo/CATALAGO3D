import {
  Instagram,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Package,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CategoryItem, NavSection } from '../types/catalog';
import { CategoryIcon } from '../utils/categoryIcons';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  categories: CategoryItem[];
  offerCount: number;
  sectionCounts: Record<string, number>;
  ordersCount: number;
  isOwner: boolean;
  isAffiliate?: boolean;
  affiliateWhatsApp?: string | null;
  onRegisterAffiliatePhone?: () => void;
  isManagingCategories?: boolean;
  userEmail: string | null;
  userName: string | null;
  userPhotoUrl?: string | null;
  authError: string | null;
  onLoginClick: () => void;
  onAffiliateClick: () => void;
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
  isAffiliate = false,
  affiliateWhatsApp = null,
  onRegisterAffiliatePhone,
  isManagingCategories = false,
  userEmail,
  userName,
  userPhotoUrl = null,
  authError,
  onLoginClick,
  onAffiliateClick,
  onLogoutClick,
  theme,
  onToggleTheme,
  searchQuery,
  onSearchChange,
}: SidebarNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [copyNotice, setCopyNotice] = useState('');
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotoError(false);
  }, [userPhotoUrl]);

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
    { id: 'Destaques', label: 'Todos' },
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

  // Clientes não veem seções sem produtos; o dono vê todas para poder gerenciar.
  const visibleCategoryItems = isOwner
    ? categoryItems
    : categoryItems.filter((item) => item.count > 0);

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    setDrawerOpen(false);
    setMobileSearchOpen(false);
  };

  const catalogShareUrl =
    affiliateWhatsApp && typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${affiliateWhatsApp}`
      : '';

  const handleShareCatalog = async () => {
    if (!catalogShareUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Criar Studio 3D',
          text: 'Confira o catálogo da Criar Studio 3D:',
          url: catalogShareUrl,
        });
        return;
      } catch {
        // Compartilhamento cancelado ou indisponível: tenta copiar o link.
      }
    }
    try {
      await navigator.clipboard.writeText(catalogShareUrl);
      setCopyNotice('Link do catálogo copiado.');
    } catch {
      setCopyNotice('Não foi possível copiar o link.');
    }
  };

  const renderSidebarContent = (showClose: boolean) => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 relative shrink-0">
        {showClose && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar menu"
            className="absolute top-2 right-3 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className={`flex items-center gap-2.5 ${showClose ? 'pr-10' : ''}`}>
          <BrandLogo variant="compact" />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
              Criar Studio 3D
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              Catálogo de itens
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col">
        <nav
          aria-label="Seções do catálogo"
          className="px-3 py-3.5 space-y-1"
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
          {visibleCategoryItems.map((item) => {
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

        {userEmail && (
          <div className="pt-2 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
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

        <div className="pt-2 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <a
            href="https://www.instagram.com/criar3destudio?utm_source=qr&jplx=MXBwN2g1a29taGJidA=="
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setDrawerOpen(false);
              setMobileSearchOpen(false);
            }}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50 flex items-center gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
          >
            <Instagram className="w-4 h-4 shrink-0" />
            <span className="truncate">Instagram</span>
          </a>
          <PWAInstallButton
            onAction={() => {
              setDrawerOpen(false);
              setMobileSearchOpen(false);
            }}
          />
        </div>
        </nav>

        {/* Scrollable Theme Switch & Account / Entrar Section */}
        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 mt-auto space-y-3">
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 select-none">
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
            )}
            <span>Modo escuro</span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label="Modo escuro"
            onClick={onToggleTheme}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
              theme === 'dark'
                ? 'bg-zinc-700 border-zinc-600'
                : 'bg-zinc-200 border-zinc-300/90'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-xs transition-transform duration-200 ${
                theme === 'dark'
                  ? 'translate-x-[21px] text-zinc-900'
                  : 'translate-x-[1px] text-amber-500'
              }`}
            >
              {theme === 'dark' ? (
                <Moon className="w-3 h-3" />
              ) : (
                <Sun className="w-3 h-3" />
              )}
            </span>
          </button>
        </div>

        {authError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {authError}
          </p>
        )}

        {userEmail ? (
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                {userPhotoUrl && !photoError ? (
                  <img
                    src={userPhotoUrl}
                    alt={userName || userEmail}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoError(true)}
                    className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-zinc-200/80 dark:bg-zinc-700 flex items-center justify-center border border-zinc-200 dark:border-zinc-700">
                    <UserIcon className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
                  </div>
                )}
                {isOwner && (
                  <span
                    title="Administrador"
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center ring-2 ring-zinc-50 dark:ring-zinc-900"
                  >
                    <ShieldCheck className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 truncate leading-tight">
                  {userName || userEmail}
                </p>
                <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 truncate leading-tight">
                  {isOwner ? 'Administrador' : isAffiliate ? 'Afiliado' : 'Cliente'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate leading-tight">
                  {userEmail}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onLogoutClick();
                setDrawerOpen(false);
              }}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-50 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onLoginClick();
                setDrawerOpen(false);
              }}
              className="min-h-[44px] px-2 py-2.5 rounded-xl text-sm font-medium text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Entrar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onAffiliateClick();
                setDrawerOpen(false);
              }}
              className="min-h-[44px] px-2 py-2.5 rounded-xl text-xs font-semibold text-white dark:text-zinc-900 bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">Seja afiliado</span>
            </button>
          </div>
        )}

        {isAffiliate && (
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2.5">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-[13px] font-semibold text-emerald-800 dark:text-emerald-300">
                Painel do afiliado
              </span>
            </div>

            {affiliateWhatsApp ? (
              <>
                <p className="text-[11px] text-emerald-700/90 dark:text-emerald-400/90 leading-relaxed">
                  Seus pedidos chegam no WhatsApp{' '}
                  <span className="font-semibold">{affiliateWhatsApp}</span>.
                  Encaminhe para a produção.
                </p>
                <button
                  type="button"
                  onClick={() => void handleShareCatalog()}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold text-white dark:text-emerald-950 bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Compartilhar catálogo</span>
                </button>
                {copyNotice && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {copyNotice}
                  </p>
                )}
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 leading-relaxed">
                  Para vender um produto, abra o anúncio e toque em "Compartilhar
                  para vender".
                </p>
                {onRegisterAffiliatePhone && (
                  <button
                    type="button"
                    onClick={onRegisterAffiliatePhone}
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
                  >
                    Alterar meu WhatsApp
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="text-[11px] text-emerald-700/90 dark:text-emerald-400/90 leading-relaxed">
                  Cadastre seu WhatsApp para começar a receber os pedidos dos seus
                  links.
                </p>
                <button
                  type="button"
                  onClick={onRegisterAffiliatePhone}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold text-white dark:text-emerald-950 bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Cadastrar WhatsApp</span>
                </button>
              </>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Sticky Header with Labeled Menu Button, Brand Cube Emblem & Quick Categories Bar */}
      <div className="lg:hidden sticky top-0 z-30 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <header className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2 min-h-[60px]">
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
                className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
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
                className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-50 flex items-center justify-center transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 flex-1 min-w-0">
                <BrandLogo variant="compact" />
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                    Criar Studio 3D
                  </h1>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                aria-label="Buscar produto"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-900 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
              >
                <Search className="w-5 h-5" />
              </button>
            </>
          )}
        </header>

        {/* Horizontal Scrollable Categories Strip on Mobile */}
        <nav
          aria-label="Navegação rápida de categorias"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 sm:px-4 pb-2.5 pt-0.5"
        >
          {fixedItems.map((item) => {
            const active = !isManagingCategories && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 border transition-colors shrink-0 ${
                  active
                    ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                    : 'bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {item.id === 'Destaques' ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono-num text-[10px] ${
                      active
                        ? 'text-zinc-300 dark:text-zinc-600'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          {visibleCategoryItems.map((item) => {
            const active = !isManagingCategories && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 border transition-colors shrink-0 ${
                  active
                    ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                    : 'bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <CategoryIcon name={item.icon} className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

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
