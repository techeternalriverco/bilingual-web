import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'bilingual-web',
    description: 'Bilingual webpage translation, powered by your own OpenRouter key.',
    permissions: ['storage'],
    host_permissions: ['https://openrouter.ai/*'],
  },
});
