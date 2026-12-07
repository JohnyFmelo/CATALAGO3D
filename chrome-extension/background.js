chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'CRIAR_EXT_AUTH_SUCCESS') {
    const payload = message.payload;
    if (!payload || !payload.uid || !payload.idToken) {
      sendResponse({ ok: false, error: 'Dados de autenticação incompletos.' });
      return false;
    }

    const storagePatch = { firebaseAuth: payload };
    if (typeof payload.appUrl === 'string' && /^https?:\/\//i.test(payload.appUrl)) {
      storagePatch.appUrl = payload.appUrl;
    }

    chrome.storage.local
      .set(storagePatch)
      .then(() => {
        chrome.runtime
          .sendMessage({ type: 'CRIAR_EXT_AUTH_UPDATED', payload })
          .catch(() => {});

        if (message.closeTab && sender.tab && typeof sender.tab.id === 'number') {
          setTimeout(() => {
            chrome.tabs.remove(sender.tab.id).catch(() => {});
          }, 900);
        }

        sendResponse({ ok: true });
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Falha ao salvar sessão.',
        });
      });

    return true;
  }

  if (message.type === 'CRIAR_EXT_FETCH_IMAGE') {
    const url = typeof message.url === 'string' ? message.url.trim() : '';
    if (!/^https?:\/\//i.test(url)) {
      sendResponse({ ok: false, error: 'URL inválida' });
      return false;
    }

    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        const res = await fetch(url, {
          signal: controller.signal,
          credentials: 'omit',
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
          },
        });
        clearTimeout(timer);

        if (!res.ok) {
          sendResponse({ ok: false, error: `HTTP ${res.status}` });
          return;
        }

        const contentType = res.headers.get('content-type') || 'image/jpeg';
        if (!contentType.startsWith('image/')) {
          sendResponse({ ok: false, error: 'Não é imagem' });
          return;
        }

        const buf = await res.arrayBuffer();
        if (buf.byteLength > 8 * 1024 * 1024) {
          sendResponse({ ok: false, error: 'Imagem muito grande' });
          return;
        }

        const base64 = arrayBufferToBase64(buf);
        sendResponse({
          ok: true,
          dataUrl: `data:${contentType.split(';')[0]};base64,${base64}`,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Erro ao baixar imagem',
        });
      }
    })();

    return true;
  }

  return false;
});
