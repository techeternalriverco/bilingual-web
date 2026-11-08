// Plain TypeScript only: the content script must not add a UI framework to host pages.
import { chromeLanguageDetector } from '@/utils/language-check';
import { createPageTranslator } from '@/utils/page-translator';
import {
  listenForPageMessages, requestTranslation, requestPageSettings, watchPageSettings,
} from '@/utils/messaging';

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main(ctx) {
    listenForPageMessages(
      createPageTranslator({
        document,
        getSettings: requestPageSettings,
        watchSettings: watchPageSettings,
        translate: requestTranslation,
        detector: chromeLanguageDetector,
        hostname: location.hostname,
        signal: ctx.signal,
      }),
      ctx.signal,
    );
  },
});
