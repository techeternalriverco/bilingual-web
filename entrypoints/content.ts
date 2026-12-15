import { createFloatingButton, isTopFrame } from '@/utils/floating-button';
import { chromeLanguageDetector } from '@/utils/language-check';
import {
  listenForPageMessages,
  requestOpenOptionsPage,
  requestPageSettings,
  requestTabTranslationMark,
  requestTranslation,
  saveFloatingButtonTop,
  setTabTranslationMark,
  watchPageSettings,
} from '@/utils/messaging';
import { createPageTranslator } from '@/utils/page-translator';

import { createCaptionController } from '@/utils/youtube-controller';

function waitForPrerenderActivation(
  document: Document,
  signal: AbortSignal,
): Promise<void> | undefined {
  if (signal.aborted || !('prerendering' in document) || !document.prerendering) return;
  return new Promise((resolve) => {
    function finish() {
      document.removeEventListener('prerenderingchange', finish);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    document.addEventListener('prerenderingchange', finish);
    signal.addEventListener('abort', finish);
  });
}

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main(ctx) {
    const topFrame = isTopFrame(window);
    const translator = createPageTranslator({
      document,
      getSettings: requestPageSettings,
      watchSettings: watchPageSettings,
      translate: requestTranslation,
      detector: chromeLanguageDetector,
      hostname: location.hostname,
      tabTranslationMark: topFrame
        ? {
            read: async () => {
              await waitForPrerenderActivation(document, ctx.signal);
              return requestTabTranslationMark(ctx.signal);
            },
            set: (marked) => setTabTranslationMark(marked, ctx.signal),
          }
        : undefined,
      signal: ctx.signal,
    });
    if (topFrame) {
      if (location.origin === 'https://www.youtube.com') createCaptionController(ctx.signal);
      createFloatingButton({
        document,
        translator,
        getSettings: requestPageSettings,
        watchSettings: watchPageSettings,
        openOptions: requestOpenOptionsPage,
        saveFloatingButtonTop,
        signal: ctx.signal,
      });
    }
    listenForPageMessages(translator, ctx.signal);
  },
});
