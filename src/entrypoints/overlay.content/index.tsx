import '@/features/overlay/components/caption-overlay.css';
import { createRoot, type Root } from 'react-dom/client';
import { browser, createShadowRootUi, defineContentScript, type ShadowRootContentScriptUi } from '#imports';
import { OverlayApp } from '@/features/overlay/components/OverlayApp';
import { keepOnTopLayer } from '@/features/overlay/lib/top-layer';
import { createOverlayStore } from '@/features/overlay/overlay-store';
import { sendRuntime, type ContentMessage } from '@/shared/messaging';
import { collectPageContext } from '@/shared/page-context/collect-page-context';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',

  async main(ctx) {
    const store = createOverlayStore();
    let ui: Promise<ShadowRootContentScriptUi<Root>> | null = null;
    let releaseTopLayer: (() => void) | undefined;

    const mount = () => {
      ui ??= createShadowRootUi(ctx, {
        name: 'live-tab-translator',
        position: 'inline',
        anchor: 'body',
        onMount(container, _shadow, host) {
          const app = document.createElement('div');
          container.append(app);
          const root = createRoot(app);
          root.render(<OverlayApp store={store} />);
          releaseTopLayer = keepOnTopLayer(host);
          return root;
        },
        onRemove(root) {
          releaseTopLayer?.();
          root?.unmount();
        },
      }).then((created) => {
        created.mount();
        return created;
      });
    };

    const unmount = () => {
      void ui?.then((created) => created.remove());
      ui = null;
    };

    browser.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
      const msg = raw as ContentMessage;
      switch (msg.type) {
        case 'page/getContext':
          sendResponse(collectPageContext());
          return;
        case 'overlay/caption':
          mount();
          store.setText(msg.text);
          return;
        case 'overlay/status':
          mount();
          store.setStatus(msg.status, msg.message);
          return;
        case 'overlay/hide':
          unmount();
          store.setStatus('listening');
          return;
      }
    });

    // Capture survives in-tab navigation; re-show the overlay on the new page.
    if (await sendRuntime<boolean>({ type: 'session/isActiveForMe' }).catch(() => false)) mount();
  },
});
