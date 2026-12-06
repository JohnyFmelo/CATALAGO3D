import { List, PlusCircle, SlidersHorizontal, Store } from 'lucide-react';
import { AdminTab } from '../types/catalog';

interface OwnerBottomBarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
}

export function OwnerBottomBar({ activeTab, onSelectTab }: OwnerBottomBarProps) {
  const tabs: { id: AdminTab; label: string; icon: typeof Store }[] = [
    { id: 'catalogo', label: 'Catálogo', icon: Store },
    { id: 'anuncios', label: 'Anúncios', icon: List },
    { id: 'novo', label: 'Novo', icon: PlusCircle },
    { id: 'precos', label: 'Preços', icon: SlidersHorizontal },
  ];

  return (
    <nav
      aria-label="Navegação do painel do dono"
      className="fixed bottom-0 left-0 lg:left-68 right-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-4 h-14">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                isActive
                  ? 'text-zinc-900 dark:text-zinc-50 font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
