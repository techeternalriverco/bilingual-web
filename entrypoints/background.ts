import { browser } from 'wxt/browser';
import { TOGGLE_COMMAND } from '@/utils/commands';
import {
  listenForOpenOptionsPage,
  listenForPageSettings,
  listenForSaveFloatingButtonTop,
  listenForTranslateRequests,
  listenForYouTubeBridge,
  toggleActiveTab,
} from '@/utils/messaging';
import { getSettings, saveSettings, watchSettings } from '@/utils/settings';
import { listenForTabTranslationMarks } from '@/utils/tab-translation-marks';
import { createIndexedDbTranslationCache } from '@/utils/translation-cache';
import { createTranslationService } from '@/utils/translation-service';

export default defineBackground(() => {
  void browser.storage.local
    .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
    .catch((error: unknown) => {
      console.error('Failed to restrict local storage access', error);
    });
  listenForYouTubeBridge();
  listenForOpenOptionsPage();
  listenForPageSettings({ getSettings, watchSettings });
  listenForSaveFloatingButtonTop({ saveSettings });
  listenForTabTranslationMarks();
  listenForTranslateRequests(
    createTranslationService({ getSettings, cache: createIndexedDbTranslationCache() }),
  );

  browser.commands.onCommand.addListener((command) => {
    if (command === TOGGLE_COMMAND) void toggleActiveTab();
  });
});
