import { defineConfig } from 'wxt';
import { TOGGLE_COMMAND } from './utils/commands';
import { messages } from './utils/messages';

const LUCIDE_LANGUAGES_LICENSE = [
  '/*!',
  ' * @license Lucide languages icon — ISC License',
  ' * Copyright (c) 2026 Lucide Icons and Contributors',
  ' * https://github.com/lucide-icons/lucide/blob/main/icons/languages.svg',
  ' *',
  ' * Permission to use, copy, modify, and/or distribute this software for any',
  ' * purpose with or without fee is hereby granted, provided that the above',
  ' * copyright notice and this permission notice appear in all copies.',
  ' *',
  ' * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES',
  ' * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF',
  ' * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR',
  ' * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES',
  ' * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN',
  ' * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF',
  ' * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.',
  ' */',
].join('\n');

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    build: {
      rolldownOptions: {
        output: {
          comments: { legal: true },
          banner: (chunk) =>
            chunk.fileName === 'content-scripts/content.js' ? LUCIDE_LANGUAGES_LICENSE : '',
        },
      },
    },
  }),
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
