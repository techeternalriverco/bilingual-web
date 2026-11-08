import { browser } from 'wxt/browser';
import { TOGGLE_COMMAND } from '@/utils/commands';
import { listenForTranslateRequests, toggleActiveTab } from '@/utils/runtime-messages';
import { getSettings } from '@/utils/settings';
import { createTranslationService } from '@/utils/translation-service';

export default defineBackground(() => {
  listenForTranslateRequests(createTranslationService({ getSettings }));

  browser.commands.onCommand.addListener((command) => {
    if (command === TOGGLE_COMMAND) void toggleActiveTab();
  });
});
