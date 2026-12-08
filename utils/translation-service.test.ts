import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { createIndexedDbTranslationCache } from './translation-cache';
import { createTranslationService } from './translation-service';

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  apiKey: 'sk-or-123',
  model: 'anthropic/claude-opus-5-5',
  targetLanguage: 'zh-TW',
};

/** An OpenRouter chat completions response whose message content is `content`. */
function completion(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(content: string) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => completion(content));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// A fresh IndexedDB per test; services created in one test share it, like a reloaded worker.
let indexedDB: IDBFactory;
beforeEach(() => {
  indexedDB = new IDBFactory();
});

function service(overrides: Partial<Settings> = {}) {
  return createTranslationService({
    getSettings: async () => ({ ...settings, ...overrides }),
    cache: createIndexedDbTranslationCache({ indexedDB }),
  });
}

const request = {
  title: 'Rust ownership explained',
  paragraphs: [
    { id: 'a', text: 'Hello world.' },
    { id: 'b', text: 'Borrowing rules.' },
  ],
};

function sentBody(fetchMock: ReturnType<typeof stubFetch>) {
  return JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
    model: string;
    messages: { role: string; content: string }[];
  };
}

describe('translation service', () => {
  it('calls OpenRouter chat completions with the saved key and model', async () => {
    const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

    const translations = await service().translate(request);

    expect(translations).toEqual({ a: '你好，世界。', b: '借用規則。' });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer sk-or-123');
    expect(sentBody(fetchMock).model).toBe('anthropic/claude-opus-5-5');
  });

  it('asks for Traditional Chinese in Taiwan usage with the page title as context', async () => {
    const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

    await service().translate(request);

    const system = sentBody(fetchMock).messages.find((m) => m.role === 'system')?.content ?? '';
    expect(system).toContain('zh-TW');
    expect(system).toContain('Traditional Chinese');
    expect(system).toMatch(/Taiwan vocabulary/);
    expect(system).toMatch(/Taiwan punctuation/);
    expect(system).toContain('Rust ownership explained');
  });

  it('asks to keep line breaks and blank lines while accepting a different returned line count', async () => {
    const fetchMock = stubFetch(JSON.stringify(['標題\n合併的段落。']));
    const translations = await service().translate({
      title: 'Post',
      paragraphs: [{ id: 'post', text: 'Title\n\nFirst line.\nSecond line.' }],
    });

    const body = sentBody(fetchMock);
    expect(body.messages.find((m) => m.role === 'system')?.content).toContain(
      "Keep each paragraph's line breaks (\\n) and blank lines in the same places in its translation.",
    );
    expect(JSON.parse(body.messages.find((m) => m.role === 'user')!.content)).toEqual([
      { n: 1, text: 'Title\n\nFirst line.\nSecond line.' },
    ]);
    expect(translations).toEqual({ post: '標題\n合併的段落。' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks to preserve every link and emoji marker and verbatim link text', async () => {
    const fetchMock = stubFetch('["譯文。", "譯文。"]');
    await service().translate(request);
    const system = sentBody(fetchMock).messages.find(
      (message) => message.role === 'system',
    )!.content;
    expect(system).toContain('<aN>…</aN>');
    expect(system).toContain('<eN/>');
    expect(system).toContain('every marker exactly once');
    expect(system).toContain('around the translated words');
    expect(system).toContain('matching place');
    expect(system).toContain('@mention, #hashtag, $cashtag, or URL');
  });

  it('names other target languages without the Taiwan instruction', async () => {
    const fetchMock = stubFetch('["Hallo Welt.", "Ausleihregeln."]');

    await service({ targetLanguage: 'de' }).translate(request);

    const system = sentBody(fetchMock).messages.find((m) => m.role === 'system')?.content ?? '';
    expect(system).toContain('German (de)');
    expect(system).not.toMatch(/Taiwan/);
  });

  it('sends the paragraphs as a numbered JSON array', async () => {
    const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

    await service().translate(request);

    const user = sentBody(fetchMock).messages.find((m) => m.role === 'user')?.content ?? '';
    expect(JSON.parse(user)).toEqual([
      { n: 1, text: 'Hello world.' },
      { n: 2, text: 'Borrowing rules.' },
    ]);
  });

  it('accepts a JSON array wrapped in a Markdown code fence', async () => {
    stubFetch('```json\n["你好，世界。", "借用規則。"]\n```');

    expect(await service().translate(request)).toEqual({ a: '你好，世界。', b: '借用規則。' });
  });

  it.each([
    ['too few items', '["你好，世界。"]'],
    ['too many items', '["一", "二", "三"]'],
    ['not a JSON array', 'Sorry, I cannot help.'],
    ['non-string items', '[1, 2]'],
  ])('fails the batch when the response has %s', async (_, content) => {
    stubFetch(content);

    await expect(service().translate(request)).rejects.toThrow();
  });

  describe('typed failures', () => {
    it.each([
      [401, { type: 'invalidKey' }],
      [403, { type: 'invalidKey' }],
      [402, { type: 'insufficientCredits' }],
      [429, { type: 'rateLimited' }],
      [500, { type: 'http', status: 500 }],
      [404, { type: 'http', status: 404 }],
    ])('rejects HTTP %i as %o', async (status, expected) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('error', { status })),
      );

      await expect(service().translate(request)).rejects.toMatchObject({ failure: expected });
    });

    it('rejects a failed fetch as network', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
      );

      await expect(service().translate(request)).rejects.toMatchObject({
        failure: { type: 'network' },
      });
    });

    it('aborts a request still pending after 60 s and rejects it as network', async () => {
      vi.useFakeTimers();
      try {
        let signal: AbortSignal | undefined;
        vi.stubGlobal(
          'fetch',
          vi.fn(
            (_url: string, init?: RequestInit) =>
              new Promise<Response>((_resolve, reject) => {
                signal = init?.signal ?? undefined;
                signal?.addEventListener('abort', () => reject(signal?.reason));
              }),
          ),
        );

        // An empty in-memory cache: fake-indexeddb does not run under fake timers.
        const result = createTranslationService({
          getSettings: async () => settings,
          cache: { getMany: async (keys) => keys.map(() => undefined), setMany: async () => {} },
        }).translate(request);
        const settled = vi.fn();
        result.catch(settled);
        await vi.advanceTimersByTimeAsync(59_999);
        expect(settled).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);

        await expect(result).rejects.toMatchObject({ failure: { type: 'network' } });
        expect(signal?.aborted).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it.each([
      ['too few items', completion('["你好，世界。"]')],
      ['not a JSON array', completion('Sorry, I cannot help.')],
      ['no message content', new Response(JSON.stringify({ choices: [] }), { status: 200 })],
      ['a body that is not JSON', new Response('<html>', { status: 200 })],
    ])('rejects a response with %s as badResponse', async (_, response) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => response),
      );

      await expect(service().translate(request)).rejects.toMatchObject({
        failure: { type: 'badResponse' },
      });
    });
  });

  describe('concurrency limit', () => {
    /** A fetch that stays pending until the test settles it. */
    function pendingFetch() {
      const settle: ((response: Response) => void)[] = [];
      const fetchMock = vi.fn(
        (_url: string, _init?: RequestInit) =>
          new Promise<Response>((resolve) => settle.push(resolve)),
      );
      vi.stubGlobal('fetch', fetchMock);
      return { fetchMock, settle };
    }

    const batch = (tab: string, n: number) => ({
      title: `Tab ${tab}`,
      paragraphs: [{ id: `${tab}${n}`, text: `Paragraph ${n}.` }],
    });

    it('starts at most 4 requests at once across all tabs', async () => {
      const { fetchMock } = pendingFetch();
      const shared = service();

      for (let n = 0; n < 3; n++) void shared.translate(batch('a', n));
      for (let n = 0; n < 3; n++) void shared.translate(batch('b', n));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('starts the next queued request when one settles', async () => {
      const { fetchMock, settle } = pendingFetch();
      const shared = service();

      const first = shared.translate(batch('a', 0));
      // Cache lookups finish in any order, so let the first batch reach fetch before the rest.
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      for (let n = 1; n < 6; n++) void shared.translate(batch('a', n));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));

      settle[0]?.(completion('["譯文"]'));
      expect(await first).toEqual({ a0: '譯文' });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    });

    it('frees the slot of a failed batch', async () => {
      const { fetchMock, settle } = pendingFetch();
      const shared = service();

      const first = shared.translate(batch('a', 0));
      // Cache lookups finish in any order, so let the first batch reach fetch before the rest.
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      for (let n = 1; n < 5; n++) void shared.translate(batch('a', n));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));

      settle[0]?.(completion('["one", "too many"]'));
      await expect(first).rejects.toThrow();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    });
  });

  it('sends no request without a key', async () => {
    const fetchMock = stubFetch('[]');

    await expect(service({ apiKey: ' ' }).translate(request)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('cache', () => {
    it('serves a repeated paragraph from the cache, even after a reload', async () => {
      const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');
      await service().translate(request);
      fetchMock.mockClear();

      const translations = await service().translate(request);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(translations).toEqual({ a: '你好，世界。', b: '借用規則。' });
    });

    it.each([
      ['model', { model: 'openai/gpt-6-luna' }],
      ['target language', { targetLanguage: 'ja' }],
    ])('requests a fresh translation for a different %s', async (_, overrides) => {
      const fetchMock = stubFetch('["一", "二"]');
      await service().translate(request);
      fetchMock.mockClear();

      await service(overrides).translate(request);

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('sends only the uncached paragraphs of a mixed batch', async () => {
      stubFetch('["你好，世界。"]');
      await service().translate({ title: 'T', paragraphs: [request.paragraphs[0]!] });
      const fetchMock = stubFetch('["借用規則。"]');

      const translations = await service().translate(request);

      const user = sentBody(fetchMock).messages.find((m) => m.role === 'user')?.content ?? '';
      expect(JSON.parse(user)).toEqual([{ n: 1, text: 'Borrowing rules.' }]);
      expect(translations).toEqual({ a: '你好，世界。', b: '借用規則。' });
    });

    it('uses the cache again after IndexedDB fails to open once', async () => {
      const working = new IDBFactory();
      const failingOpen = {
        error: new DOMException('open failed'),
        set onerror(handler: () => void) {
          queueMicrotask(handler);
        },
      };
      const flaky = {
        open: vi
          .fn()
          .mockReturnValueOnce(failingOpen)
          .mockImplementation((name: string, version?: number) => working.open(name, version)),
      } as unknown as IDBFactory;
      const cached = createTranslationService({
        getSettings: async () => settings,
        cache: createIndexedDbTranslationCache({ indexedDB: flaky }),
      });
      stubFetch('["你好，世界。", "借用規則。"]');
      await cached.translate(request);
      const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

      await cached.translate(request);

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('caches nothing from a failed batch', async () => {
      stubFetch('Sorry, I cannot help.');
      await expect(service().translate(request)).rejects.toThrow();
      const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

      await service().translate(request);

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
