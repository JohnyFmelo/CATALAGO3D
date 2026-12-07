import { CheckCircle2, LogIn, RefreshCw, ShieldAlert } from 'lucide-react';
import { User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { BrandLogo } from './BrandLogo';

interface ExtensionAuthScreenProps {
  user: User | null;
  authReady: boolean;
  isOwner: boolean;
  authError: string | null;
  onLoginClick: () => void;
}

export function ExtensionAuthScreen({
  user,
  authReady,
  isOwner,
  authError,
  onLoginClick,
}: ExtensionAuthScreenProps) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'ack' | 'no-ext'>('idle');
  const [extensionDetected, setExtensionDetected] = useState(false);

  const sendCredentialsToExtension = useCallback(async () => {
    if (!user || !isOwner) return;
    setStatus('sending');
    try {
      const idToken = await user.getIdToken(true);
      const payload = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
        idToken,
        refreshToken: user.refreshToken || '',
        apiKey: firebaseConfig.apiKey,
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        appUrl: window.location.origin,
        obtainedAt: Date.now(),
      };

      window.postMessage(
        {
          type: 'CRIAR_STUDIO_EXT_AUTH',
          closeTab: true,
          payload,
        },
        window.location.origin,
      );
    } catch {
      setStatus('no-ext');
    }
  }, [user, isOwner]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') {
        return;
      }
      if (event.data.type === 'CRIAR_STUDIO_EXT_PONG') {
        setExtensionDetected(true);
      }
      if (event.data.type === 'CRIAR_STUDIO_EXT_AUTH_ACK') {
        if (event.data.ok) {
          setStatus('ack');
        } else {
          setStatus('no-ext');
        }
      }
    };

    window.addEventListener('message', handleMessage);
    window.postMessage({ type: 'CRIAR_STUDIO_EXT_PING' }, window.location.origin);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (authReady && user && isOwner) {
      void sendCredentialsToExtension();
      const fallbackTimer = window.setTimeout(() => {
        setStatus((prev) => (prev === 'sending' ? 'no-ext' : prev));
      }, 1800);
      return () => window.clearTimeout(fallbackTimer);
    }
  }, [authReady, user, isOwner, sendCredentialsToExtension]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <BrandLogo variant="compact" />
          <div>
            <h1 className="text-base font-bold">Criar Studio 3D</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Conexão com a extensão lateral do Chrome
            </p>
          </div>
        </div>

        {!authReady ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Verificando sua conta Google...
          </p>
        ) : !user ? (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Entre com sua conta Google de administrador para liberar a publicação rápida pela extensão lateral.
            </p>
            {authError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{authError}</p>
            )}
            <button
              type="button"
              onClick={onLoginClick}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar com Google</span>
            </button>
          </div>
        ) : !isOwner ? (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 space-y-2">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-semibold text-sm">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Conta sem permissão de administrador</span>
            </div>
            <p className="text-xs text-rose-600 dark:text-rose-400">
              Você entrou como {user.email}. Apenas administradores autorizados podem usar a extensão para cadastrar produtos.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {status === 'ack'
                    ? 'Extensão conectada com sucesso!'
                    : status === 'no-ext'
                      ? 'Sessão pronta para a extensão'
                      : 'Enviando conexão para a extensão...'}
                </span>
              </div>
              <p className="text-xs text-emerald-700/90 dark:text-emerald-300/90">
                Conectado como <strong>{user.email}</strong>.
                {status === 'ack'
                  ? ' Esta aba pode ser fechada e você já pode usar o painel lateral.'
                  : !extensionDetected
                    ? ' Se a extensão já estiver instalada no Chrome, recarregue-a em chrome://extensions e clique abaixo.'
                    : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void sendCredentialsToExtension()}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reenviar sessão para a extensão</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
