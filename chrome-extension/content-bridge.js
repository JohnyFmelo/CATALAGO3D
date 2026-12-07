(() => {
  const params = new URLSearchParams(window.location.search);
  const isExtAuthPage = params.get('ext-auth') === '1';

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return;
    }

    if (event.data.type === 'CRIAR_STUDIO_EXT_PING') {
      window.postMessage({ type: 'CRIAR_STUDIO_EXT_PONG' }, window.location.origin);
      return;
    }

    if (event.data.type === 'CRIAR_STUDIO_EXT_AUTH') {
      chrome.runtime.sendMessage(
        {
          type: 'CRIAR_EXT_AUTH_SUCCESS',
          payload: event.data.payload,
          closeTab: isExtAuthPage && Boolean(event.data.closeTab),
        },
        (response) => {
          if (chrome.runtime.lastError) {
            window.postMessage(
              {
                type: 'CRIAR_STUDIO_EXT_AUTH_ACK',
                ok: false,
                error: chrome.runtime.lastError.message,
              },
              window.location.origin,
            );
            return;
          }
          window.postMessage(
            {
              type: 'CRIAR_STUDIO_EXT_AUTH_ACK',
              ok: Boolean(response && response.ok),
              error: response && response.error ? response.error : null,
            },
            window.location.origin,
          );
        },
      );
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'CRIAR_EXT_REQUEST_SYNC') {
      window.postMessage(
        { type: 'CRIAR_STUDIO_EXT_REQUEST_SYNC' },
        window.location.origin,
      );
    }
  });
})();
