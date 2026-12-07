import { Download, PanelRight, X } from 'lucide-react';
import { useEffect } from 'react';

interface ChromeExtensionModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChromeExtensionModal({
  open,
  onClose,
}: ChromeExtensionModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Extensão Chrome — Painel Lateral"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-zinc-50 shrink-0">
              <PanelRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50">
                Extensão lateral do Chrome
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Capture modelos do MakerWorld e publique direto no catálogo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300 list-decimal pl-5 leading-relaxed">
          <li>
            Clique em <strong>Baixar extensão (.zip)</strong> abaixo e extraia
            todos os arquivos em uma pasta no seu computador.
          </li>
          <li>
            No Google Chrome, abra{' '}
            <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-xs font-mono">
              chrome://extensions
            </code>{' '}
            e ative o <strong>Modo do desenvolvedor</strong> (canto superior
            direito).
          </li>
          <li>
            Clique em <strong>Carregar sem compactação</strong> e selecione a
            pasta extraída.
          </li>
          <li>
            Fixe o ícone da <strong>Criar Studio 3D</strong> na barra do
            Chrome, clique nele para abrir o painel lateral e conecte sua conta
            Google na primeira vez.
          </li>
        </ol>

        <div className="pt-2 flex items-center justify-end gap-2.5 flex-wrap border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Fechar
          </button>
          <a
            href="/downloads/criar-studio-3d-extensao-chrome.zip"
            download="criar-studio-3d-extensao-chrome.zip"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Baixar extensão (.zip)</span>
          </a>
        </div>
      </div>
    </div>
  );
}
