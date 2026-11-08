// Plain TypeScript only: the content script must not add a UI framework to host pages.
import { chromeLanguageDetector } from '@/utils/language-check';
import { createPageTranslator } from '@/utils/page-translator';
import { listenForPageMessages, requestTranslation } from '@/utils/runtime-messages';
import { getSettings } from '@/utils/settings';

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main() {
    listenForPageMessages(
      createPageTranslator({
        document,
        getSettings,
        translate: requestTranslation,
        detector: chromeLanguageDetector,
      }),
    );
  },
});
