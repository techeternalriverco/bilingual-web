import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '@/entrypoints/background';
import { requestPageSettings, requestTranslation, saveFloatingButtonTop } from '@/utils/messaging';
import { saveSettings } from '@/utils/settings';
import { TOGGLE_COMMAND } from './commands';

beforeEach(() => {
  vi.spyOn(browser.storage.local, 'setAccessLevel').mockResolvedValue();
  vi.spyOn(browser.commands.onCommand, 'addListener').mockImplementation(() => {});
});

describe('background startup', () => {
  it('injects one MAIN bridge per top-frame YouTube document and rejects other senders', async () => {
    const pending = Promise.withResolvers<never[]>();
    const inject = vi
      .spyOn(browser.scripting, 'executeScript')
      .mockImplementation(async () => pending.promise);
    background.main();
    await fakeBrowser.windows.create({ focused: true });
    const tab = await fakeBrowser.tabs.create({ url: 'https://www.youtube.com/watch?v=A' });
    type Sender = Parameters<typeof fakeBrowser.runtime.onMessage.trigger>[1];
    const sender: Sender = {
      tab,
      frameId: 0,
      documentId: 'original',
      url: 'https://www.youtube.com/watch?v=A',
      documentLifecycle: 'active',
    };
    const reply = vi.fn();
    const request = (changes: Partial<typeof sender> = {}) =>
      fakeBrowser.runtime.onMessage.trigger(
        { type: 'injectYouTubeBridge' },
        { ...sender, ...changes },
        reply,
      );
    for (const changes of [
      { frameId: 2 },
      { documentId: undefined },
      { documentId: '' },
      { documentId: '   ' },
      { url: 'https://www.youtube.com.evil.test' },
      { url: 'invalid' },
      { documentLifecycle: 'cached' as const },
      { tab: undefined },
    ])
      await request(changes);
    expect(inject).not.toHaveBeenCalled();
    expect(reply.mock.calls).toEqual(Array(8).fill([false]));
    reply.mockClear();
    await request();
    await request();
    expect(inject).toHaveBeenCalledExactlyOnceWith({
      world: 'MAIN',
      target: { tabId: tab.id, documentIds: ['original'] },
      files: ['content-scripts/youtube.js'],
    });
    await request({ documentId: 'replacement' });
    expect(inject).toHaveBeenCalledTimes(2);
    expect(inject).toHaveBeenLastCalledWith({
      world: 'MAIN',
      target: { tabId: tab.id, documentIds: ['replacement'] },
      files: ['content-scripts/youtube.js'],
    });
    pending.resolve([]);
    await vi.waitFor(() => expect(reply.mock.calls).toEqual([[true], [true], [true]]));
    inject.mockRejectedValueOnce(new Error('denied'));
    await request();
    await vi.waitFor(() => expect(reply).toHaveBeenLastCalledWith(false));
  });
  it('persists a page-originated position and pushes it to every tab without changing other settings', async () => {
    await saveSettings({ apiKey: 'sk-or-secret', targetLanguage: 'de' });
    await fakeBrowser.windows.create({ focused: true });
    const first = await fakeBrowser.tabs.create({ url: 'https://example.com' });
    const second = await fakeBrowser.tabs.create({ url: 'https://other.example' });
    const send = vi.spyOn(browser.tabs, 'sendMessage').mockResolvedValue(undefined);
    background.main();
    await saveFloatingButtonTop(0.2);
    const settings = await requestPageSettings();
    expect(settings).toMatchObject({
      floatingButtonTop: 0.2,
      targetLanguage: 'de',
      hasApiKey: true,
    });
    await vi.waitFor(() => {
      for (const tab of [first, second])
        expect(send).toHaveBeenCalledWith(tab.id, {
          type: 'pageSettingsChanged',
          settings,
        });
    });
    expect(settings).not.toHaveProperty('apiKey');
  });
  it('registers the content-script setup action', async () => {
    const open = vi.spyOn(browser.runtime, 'openOptionsPage').mockResolvedValue();
    background.main();
    await browser.runtime.sendMessage({ type: 'openOptionsPage' });
    expect(open).toHaveBeenCalledTimes(1);
  });
  it.each(['original', 'translated'] as const)(
    'Alt+A injects an unanswered tab and ends translated after ready reports %s',
    async (state) => {
      await fakeBrowser.windows.create({ focused: true });
      const tab = await fakeBrowser.tabs.create({ url: 'https://example.com', active: true });
      const send = vi
        .spyOn(browser.tabs, 'sendMessage')
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockImplementationOnce(async () => ({
          state,
          hostname: 'example.com',
          siteRule: state === 'translated' ? 'always' : 'default',
        }))
        .mockImplementation(async () => ({
          state: 'translated',
          hostname: 'example.com',
          siteRule: 'default',
        }));
      const inject = vi
        .spyOn(browser.scripting, 'executeScript')
        .mockImplementation(async () => []);
      background.main();
      const onCommand = vi.mocked(browser.commands.onCommand.addListener).mock.calls[0]![0];
      onCommand(TOGGLE_COMMAND);

      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(state === 'original' ? 3 : 2));
      expect(inject).toHaveBeenCalledExactlyOnceWith({
        target: { tabId: tab.id },
        files: ['content-scripts/content.js'],
      });
      expect(send).toHaveBeenNthCalledWith(2, tab.id, { type: 'getPageStatus' });
      const toggles = send.mock.calls.filter(
        ([, message]) => (message as { type: string }).type === 'togglePage',
      );
      expect(toggles).toHaveLength(state === 'original' ? 2 : 1);
    },
  );

  it('restricts local storage to trusted contexts before registering listeners', () => {
    const runtimeListener = vi.spyOn(browser.runtime.onMessage, 'addListener');
    background.main();

    expect(browser.storage.local.setAccessLevel).toHaveBeenCalledExactlyOnceWith({
      accessLevel: 'TRUSTED_CONTEXTS',
    });
    expect(browser.storage.local.setAccessLevel).toHaveBeenCalledBefore(runtimeListener);
    expect(browser.storage.local.setAccessLevel).toHaveBeenCalledBefore(
      vi.mocked(browser.commands.onCommand.addListener),
    );
  });

  it('logs a restriction failure but still serves settings, translation, and commands', async () => {
    const error = new Error('Storage access restriction failed');
    const failed = Promise.reject(error);
    void failed.catch(() => {});
    vi.mocked(browser.storage.local.setAccessLevel).mockImplementation(() => failed);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    background.main();

    await vi.waitFor(() =>
      expect(log).toHaveBeenCalledWith('Failed to restrict local storage access', error),
    );
    expect((await requestPageSettings()).hasApiKey).toBe(false);
    await expect(
      requestTranslation({ title: 'Title', paragraphs: [{ id: '0', text: 'Hello.' }] }),
    ).rejects.toMatchObject({ failure: { type: 'invalidKey' } });
    expect(browser.commands.onCommand.addListener).toHaveBeenCalledOnce();
  });

  it('forwards nonblank subtitle context to OpenRouter and returns only cue translations', async () => {
    await saveSettings({ apiKey: 'sk-or-secret', targetLanguage: 'de' });
    background.main();
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ choices: [{ message: { content: '["Hallo!"]' } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const send = vi.spyOn(browser.runtime, 'sendMessage');
    const request = {
      kind: 'subtitle' as const,
      title: 'An interview',
      context: ['Meet Jane.', '  ', 'She smiles.'],
      paragraphs: [{ id: 'c', text: 'Hello!' }],
    };
    expect(await requestTranslation(request)).toEqual({ c: 'Hallo!' });
    expect(send).toHaveBeenCalledWith({ type: 'translateBatch', request });
    const { messages } = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(messages[0].content).toContain('German (de)');
    expect(messages[0].content).not.toContain('Taiwan');
    expect(messages[0].content).toContain('Preceding captions: ["Meet Jane.","She smiles."]');
    expect(JSON.parse(messages[1].content)).toEqual([{ n: 1, text: 'Hello!' }]);
  });

  it.each(['page', 'subtitle'] as const)(
    'returns only translations or a typed failure in raw %s replies',
    async (kind) => {
      await saveSettings({ apiKey: 'sk-or-secret' });
      background.main();
      const fetchMock = vi.fn(async () =>
        Response.json({ choices: [{ message: { content: '["你好！"]' } }] }),
      );
      fetchMock.mockResolvedValueOnce(new Response('sk-or-secret', { status: 401 }));
      vi.stubGlobal('fetch', fetchMock);
      const message = {
        type: 'translateBatch',
        request: { kind, title: 'Welcome', paragraphs: [{ id: 'a', text: 'Hello!' }] },
      };
      expect(await browser.runtime.sendMessage(message)).toStrictEqual({
        ok: false,
        failure: { type: 'invalidKey' },
      });
      expect(await browser.runtime.sendMessage(message)).toStrictEqual({
        ok: true,
        translations: { a: '你好！' },
      });
    },
  );

  it('serves key-free settings to content scripts', async () => {
    await saveSettings({ apiKey: 'sk-or-secret' });
    background.main();

    const settings = await requestPageSettings();
    expect(settings.hasApiKey).toBe(true);
    expect(settings).not.toHaveProperty('apiKey');
  });
});
