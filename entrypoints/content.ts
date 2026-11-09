// Plain TypeScript only: the content script must not add a UI framework to host pages.
import { chromeLanguageDetector } from '@/utils/language-check';
import { createPageTranslator } from '@/utils/page-translator';
import { createFloatingButton, isTopFrame } from '@/utils/floating-button';
import {
  listenForPageMessages, requestTranslation, requestPageSettings, watchPageSettings, requestOpenOptionsPage,
  saveFloatingButtonTop,
} from '@/utils/messaging';

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main(ctx) {
    const translator = createPageTranslator({
      document,
      getSettings: requestPageSettings,
      watchSettings: watchPageSettings,
      translate: requestTranslation,
      detector: chromeLanguageDetector,
      hostname: location.hostname,
      signal: ctx.signal,
    });
    if (isTopFrame(window)) {
      createFloatingButton({
        document, translator,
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
