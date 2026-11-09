import { defineConfig } from 'wxt';
import { TOGGLE_COMMAND } from './utils/commands';
import { messages } from './utils/messages';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // Keep the inlined Lucide icon's ISC notice in production content scripts.
  vite: () => ({ build: { rolldownOptions: { output: { comments: { legal: true } } } } }),
  manifest: {
    name: messages.extensionName,
    description: messages.extensionDescription,
    action: { default_title: messages.extensionName },
    permissions: ['storage', 'scripting', 'activeTab'],
    host_permissions: ['https://openrouter.ai/*'],
    commands: {
      [TOGGLE_COMMAND]: {
        suggested_key: { default: 'Alt+A' },
        description: messages.toggleCommandDescription,
      },
    },
  },
});
