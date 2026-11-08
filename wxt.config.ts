import { defineConfig } from 'wxt';
import { messages } from './utils/messages';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: messages.extensionName,
    description: messages.extensionDescription,
    action: { default_title: messages.extensionName },
    permissions: ['storage'],
    host_permissions: ['https://openrouter.ai/*'],
  },
});
