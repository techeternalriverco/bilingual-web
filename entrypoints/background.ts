import { browser } from 'wxt/browser';
import { TOGGLE_COMMAND } from '@/utils/commands';
import { listenForPageSettings, listenForTranslateRequests, toggleActiveTab } from '@/utils/messaging';
import { getSettings, watchSettings } from '@/utils/settings';
import { createIndexedDbTranslationCache } from '@/utils/translation-cache';
import { createTranslationService } from '@/utils/translation-service';

export default defineBackground(() => {
  listenForPageSettings({ getSettings, watchSettings });
  listenForTranslateRequests(
    createTranslationService({ getSettings, cache: createIndexedDbTranslationCache() }),
  );

  browser.commands.onCommand.addListener((command) => {
    if (command === TOGGLE_COMMAND) void toggleActiveTab();
  });
});
