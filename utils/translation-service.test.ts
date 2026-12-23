import { forceCloseDatabase, IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { createIndexedDbTranslationCache, translationCacheKey } from './translation-cache';
import { createTranslationService } from './translation-service';
import { scheduleSubtitles } from './youtube-scheduler';

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  apiKey: 'sk-or-123',
  model: 'anthropic/claude-opus-5-5',
  targetLanguage: 'zh-TW',
};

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

const subtitle = { ...request, kind: 'subtitle' as const };

describe('translation service', () => {
  it('requests concise spoken subtitles and maps only the ordered cues from a fenced reply', async () => {
    const fetchMock = stubFetch('```json\n["哈囉！","借用規則。"]\n```');
    expect(await service().translate(subtitle)).toEqual({ a: '哈囉！', b: '借用規則。' });
    const [system, user] = sentBody(fetchMock).messages;
    expect(system?.content).toMatch(/spoken video captions.*zh-TW/);
    expect(system?.content).toMatch(/naturally and concisely.*on-screen/);
    expect(system?.content).toContain('Detect the source language');
    expect(system?.content).toMatch(
      /Traditional Chinese.*Taiwan vocabulary.*Taiwan punctuation.*，。「」/,
    );
    expect(system?.content).toMatch(/terminology and pronouns/);
    expect(system?.content).toMatch(/Video title.*Rust ownership explained/);
    expect(system?.content).toContain('context only');
    expect(system?.content).not.toMatch(
      /Preceding|<\/?aN>|<eN\/>|@mention|#hashtag|\$cashtag|URL|line breaks|blank lines/,
    );
    expect(system?.content).toContain(
      'Reply with only a JSON array of numbered objects [{"n": number, "text": string}]',
    );
    expect(system?.content).toContain('only the input numbers');
    expect(system?.content).toContain('do not translate, number or return it');
    expect(JSON.parse(user!.content)).toEqual([
      { n: 1, text: 'Hello world.' },
      { n: 2, text: 'Borrowing rules.' },
    ]);
  });

  it('aligns numbered subtitles inside fenced prose by the first valid input number', async () => {
    const payload = JSON.stringify([
      { n: 3, text: 'context' },
      { n: 2, text: '  ' },
      { n: 2, text: 'Say "]" [now]' },
      { n: 1, text: 'hello' },
      { n: 1, text: 'duplicate' },
    ]);
    stubFetch(`Here [note]:\n\`\`\`json\n${payload}\n\`\`\`\nDone [ok]`);
    expect(await service().translate(subtitle)).toEqual({ a: 'hello', b: 'Say "]" [now]' });
  });

  it('merges hits with valid fresh subtitles and requests only the uncached omissions next time', async () => {
    stubFetch('["hit"]');
    await service().translate({ ...subtitle, paragraphs: [request.paragraphs[0]!] });
    const batch = {
      ...subtitle,
      paragraphs: [...request.paragraphs, { id: 'c', text: 'third' }, { id: 'd', text: 'fourth' }],
    };
    stubFetch(
      '[null,{"n":1,"text":3},{"n":"1","text":"wrong"},{"n":1.5,"text":"wrong"},{"n":2,"text":"valid"}]',
    );
    expect(await service().translate(batch)).toStrictEqual({ a: 'hit', c: 'valid' });
    const next = stubFetch('["second","last"]');
    expect(await service().translate(batch)).toEqual({
      a: 'hit',
      b: 'second',
      c: 'valid',
      d: 'last',
    });
    expect(JSON.parse(sentBody(next).messages[1]!.content)).toEqual([
      { n: 1, text: 'Borrowing rules.' },
      { n: 2, text: 'fourth' },
    ]);
  });

  it('omits blank positional subtitle translations from prose-wrapped replies', async () => {
    stubFetch('Translations: [" ","two"] done');
    expect(await service().translate(subtitle)).toStrictEqual({ b: 'two' });
    stubFetch('["one"]');
    expect(await service().translate(subtitle)).toEqual({ a: 'one', b: 'two' });
  });

  it.each([
    '[" ",""]',
    '[]',
    '{"translations":["one","two"]}',
    '{"input":["One","Two"],"translations":',
    '[{"n":0,"text":"extra"},{"n":3,"text":"extra"}]',
    '[{"n":1,"text":false},{"n":2,"text":" "}]',
  ])('rejects unusable subtitle output %s without caching', async (content) => {
    stubFetch(content);
    await expect(service().translate(subtitle)).rejects.toMatchObject({
      failure: { type: 'badResponse' },
    });
    stubFetch('["fresh","both"]');
    expect(await service().translate(subtitle)).toEqual({ a: 'fresh', b: 'both' });
  });

  it('skips numeric annotations before the subtitle payload', async () => {
    stubFetch('Translation for cue [1]: [{"n":1,"text":"Bonjour"}]');
    expect(await service().translate(subtitle)).toStrictEqual({ a: 'Bonjour' });
  });

  it('prefers a fenced subtitle answer over quoted source strings in the introduction', async () => {
    const fetchMock = stubFetch(
      'For ["One","Two"] the translations are:\n```json\n[{"n":1,"text":"一"},{"n":2,"text":"二"}]\n```',
    );
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('recovers after unmatched prose brackets but skips nested arrays in JSON objects', async () => {
    stubFetch(
      'I preserved the literal [ character:\n{"example":["a","b"]}\n[{"n":1,"text":"一 ["}]',
    );
    expect(await service().translate(subtitle)).toStrictEqual({ a: '一 [' });
  });

  it('refreshes legacy blank subtitle hits alongside fresh cues and reuses their replacements', async () => {
    const key = await translationCacheKey(
      'Hello world.',
      settings.model,
      settings.targetLanguage,
      'subtitle',
    );
    await createIndexedDbTranslationCache({ indexedDB }).setMany([[key, '  ']]);
    const fetchMock = stubFetch('[{"n":1,"text":"hello"},{"n":2,"text":"rules"}]');
    expect(await service().translate(subtitle)).toEqual({ a: 'hello', b: 'rules' });
    expect(await service().translate(subtitle)).toEqual({ a: 'hello', b: 'rules' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('prefers unfenced numbered translations over positional source strings', async () => {
    const fetchMock = stubFetch(
      'For ["One","Two"] the translations are: [{"n":1,"text":"一"},{"n":2,"text":"二"}]',
    );
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('keeps an inline subtitle array after a prose inch mark', async () => {
    stubFetch('For the 12" screen: [{"n":1,"text":"十二吋螢幕"}]');
    expect(
      await service().translate({ ...subtitle, paragraphs: subtitle.paragraphs.slice(0, 1) }),
    ).toEqual({ a: '十二吋螢幕' });
  });

  it('recovers inline subtitles after a quoted opening bracket in prose', async () => {
    stubFetch('I preserved the literal "[" character: [{"n":1,"text":"一 ["}]');
    expect(await service().translate(subtitle)).toStrictEqual({ a: '一 [' });
  });

  it('caches the numbered answer instead of an equally ranked source echo', async () => {
    const single = { ...subtitle, paragraphs: subtitle.paragraphs.slice(0, 1) };
    const fetchMock = stubFetch(
      'Source: [{"n":1,"text":"Hello world."}]\nTranslation: [{"n":1,"text":"你好，世界。"}]',
    );
    expect(await service().translate(single)).toEqual({ a: '你好，世界。' });
    expect(await service().translate(single)).toEqual({ a: '你好，世界。' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('accepts unchanged numbered text when it is the only answer', async () => {
    stubFetch('[{"n":1,"text":"Hello world."},{"n":2,"text":"Borrowing rules."}]');
    expect(await service().translate(subtitle)).toEqual({
      a: 'Hello world.',
      b: 'Borrowing rules.',
    });
  });

  it.each([
    ['~~~json', '~~~'],
    ['```json title="answer"', '```'],
    ['~~~~ json title="answer" `extra`\n~~~\n```\n~~~~ info', '~~~~~'],
    ['``` json', '```'],
  ])(
    'prefers positional subtitles inside a %s fence over surrounding examples',
    async (open, close) => {
      stubFetch(
        [
          'For ["One"] the translation is:',
          open,
          '["一"]',
          close,
          'Other: [{"n":1,"text":"example"}]',
        ].join('\n'),
      );
      expect(
        await service().translate({ ...subtitle, paragraphs: subtitle.paragraphs.slice(0, 1) }),
      ).toEqual({ a: '一' });
    },
  );

  it('keeps a subtitle payload on the same line as its Markdown delimiters', async () => {
    stubFetch('```json [{"n":1,"text":"一"}]```');
    expect(await service().translate(subtitle)).toStrictEqual({ a: '一' });
  });

  it('finds a standalone numbered answer after an invalid prose array prefix', async () => {
    stubFetch('Translated cue with literal [:\n[{"n":1,"text":"左方括號"}]');
    expect(await service().translate(subtitle)).toStrictEqual({ a: '左方括號' });
  });

  it('keeps positional omissions after a quoted prose bracket on the same line', async () => {
    stubFetch('I kept "[" as requested: ["","右方括號"]');
    expect(await service().translate(subtitle)).toStrictEqual({ b: '右方括號' });
  });

  it('prefers a complete translation over a partial numbered source echo', async () => {
    const fetchMock = stubFetch(
      'Source for the first cue: [{"n":1,"text":"Hello world."}]\nTranslation: [{"n":1,"text":"你好，世界。"},{"n":2,"text":"借用規則。"}]',
    );
    expect(await service().translate(subtitle)).toEqual({ a: '你好，世界。', b: '借用規則。' });
    expect(await service().translate(subtitle)).toEqual({ a: '你好，世界。', b: '借用規則。' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('resumes after malformed prose objects without promoting their nested examples', async () => {
    stubFetch('Example {"input":["source","example"],"note":...} Answer: ["一","二"]');
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
  });

  it('does not open a Markdown block when a backtick occurs in backtick fence info', async () => {
    stubFetch('["一","二"]\n```json title=`example`\n["wrong","example"]');
    expect(await service().translate(subtitle)).toEqual({ a: '一', b: '二' });
  });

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

  it('omits blank preceding context and falls back to an unknown language code', async () => {
    const fetchMock = stubFetch('["one","two"]');
    await service({ targetLanguage: 'xyz' }).translate({ ...subtitle, context: ['', '  '] });
    expect(sentBody(fetchMock).messages[0]?.content).toContain('into xyz.');
    expect(sentBody(fetchMock).messages[0]?.content).not.toContain('Preceding');
  });

  it.each([undefined, 'page'] as const)(
    'preserves the exact webpage messages and output for kind %s',
    async (kind) => {
      const fetchMock = stubFetch('```json\n["一","二"]\n```');
      expect(await service().translate({ ...request, kind, context: ['ignored'] })).toEqual({
        a: '一',
        b: '二',
      });
      expect(sentBody(fetchMock).messages).toEqual([
        {
          role: 'system',
          content: [
            'You translate web page paragraphs into Traditional Chinese (Taiwan) (zh-TW).',
            'Detect the source language of each paragraph yourself.',
            'The text may contain <aN>…</aN> link markers and <eN/> emoji markers. Keep every marker exactly once.',
            'Put each link marker around the translated words it belongs to, and keep each emoji marker at the matching place.',
            'Leave text inside a link marker unchanged when it is an @mention, #hashtag, $cashtag, or URL.',
            "Keep each paragraph's line breaks (\\n) and blank lines in the same places in its translation.",
            'Write Traditional Chinese as used in Taiwan: use Taiwan vocabulary and Taiwan punctuation (full-width marks such as ，。「」).',
            'The page title, for context only (do not translate it): "Rust ownership explained"',
            'The user message is a JSON array of objects {"n": number, "text": string}.',
            'Reply with only a JSON array of strings: the translation of each item, in the same order, with exactly as many items as the input.',
          ].join('\n'),
        },
        {
          role: 'user',
          content: '[{"n":1,"text":"Hello world."},{"n":2,"text":"Borrowing rules."}]',
        },
      ]);
    },
  );

  describe.each([
    ['page', request],
    ['subtitle', subtitle],
  ] as const)('%s typed failures', (_, request) => {
    it.each(['', '   '])('rejects key %j without sending a request', async (apiKey) => {
      const fetchMock = stubFetch('[]');
      await expect(service({ apiKey }).translate(request)).rejects.toMatchObject({
        failure: { type: 'invalidKey' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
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
      ['non-string items', completion('["one",2]')],
      ['a JSON object', completion('{}')],
      ['too many items', completion('["one","two","three"]')],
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
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      for (let n = 1; n < 6; n++) void shared.translate(batch('a', n));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));

      settle[0]?.(completion('["譯文"]'));
      expect(await first).toEqual({ a0: '譯文' });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    });

    it('serves cached subtitles while page slots are full and starts a queued cue after failure', async () => {
      const shared = service();
      stubFetch('["cached A","cached B"]');
      await shared.translate(subtitle);
      const { fetchMock, settle } = pendingFetch();
      const pages = Array.from({ length: 4 }, (_, n) => shared.translate(batch('a', n)));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
      const queued = shared.translate({ ...batch('b', 5), kind: 'subtitle' });
      expect(
        await shared.translate({ ...subtitle, title: 'Different', context: ['Earlier'] }),
      ).toEqual({ a: 'cached A', b: 'cached B' });
      expect(fetchMock).toHaveBeenCalledTimes(4);
      const failed = Promise.all(pages);
      settle[0]!(new Response(null, { status: 429 }));
      await expect(failed).rejects.toMatchObject({ failure: { type: 'rateLimited' } });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
      for (const resolve of settle.slice(1)) resolve(completion('["translated"]'));
      expect(await queued).toEqual({ b5: 'translated' });
      await Promise.allSettled(pages);
    });

    it.each([
      ['the target becomes English', { targetLanguage: 'en' }],
      ['the target changes to Japanese', { targetLanguage: 'ja' }],
      ['the model changes', { model: 'new-model' }],
      ['the key is removed', { apiKey: '' }],
      ['the key is replaced', { apiKey: 'replacement' }],
    ] as const)('skips queued subtitles without caching when %s', async (_, change) => {
      const current = { ...settings };
      const shared = service(current);
      stubFetch('["cached A","cached B"]');
      await shared.translate(subtitle);
      const { fetchMock, settle } = pendingFetch();
      const pages = Array.from({ length: 4 }, (_, n) => shared.translate(batch('a', n)));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
      const cue = { ...batch('b', 5), kind: 'subtitle' as const };
      const queued = shared.translate({
        ...cue,
        paragraphs: [subtitle.paragraphs[0]!, ...cue.paragraphs],
      });
      await shared.translate(subtitle);
      Object.assign(current, change);
      fetchMock.mockImplementation(async () => completion('["stale"]'));
      for (const resolve of settle) resolve(completion('["page"]'));
      await Promise.all(pages);
      expect(await queued).toEqual('apiKey' in change && change.apiKey ? { a: 'cached A' } : {});
      expect(fetchMock).toHaveBeenCalledTimes(4);
      Object.assign(current, settings);
      stubFetch('["fresh"]');
      expect(await shared.translate(cue)).toEqual({ b5: 'fresh' });
    });

    it('retains a skipped retry for explicit resubmission with the replacement key', async () => {
      const current = { ...settings };
      const shared = service(current);
      stubFetch('["cached A","cached B"]');
      await shared.translate(subtitle);
      const { fetchMock, settle } = pendingFetch();
      const status = vi.fn();
      const render = vi.fn();
      const video = Object.assign(new EventTarget(), { currentTime: 0 });
      const scheduler = scheduleSubtitles(
        video,
        [{ startMs: 0, endMs: 1000, text: 'Retry me' }],
        'Film',
        shared.translate,
        render,
        undefined,
        status,
      );
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      settle[0]!(new Response(null, { status: 429 }));
      await vi.waitFor(() =>
        expect(status).toHaveBeenLastCalledWith(
          { type: 'rateLimited' },
          false,
          expect.any(Function),
        ),
      );
      const pages = Array.from({ length: 4 }, (_, n) => shared.translate(batch('a', n)));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
      status.mock.lastCall![2]();
      expect(status).toHaveBeenLastCalledWith({ type: 'rateLimited' }, true, expect.any(Function));
      await shared.translate(subtitle);
      current.apiKey = 'replacement';
      fetchMock.mockImplementation(async () => completion('["fresh"]'));
      for (const resolve of settle.slice(1)) resolve(completion('["page"]'));
      await Promise.all(pages);
      await vi.waitFor(() => expect(status.mock.lastCall![1]).toBe(false));
      expect(status.mock.lastCall![0]).toEqual({ type: 'badResponse' });
      video.dispatchEvent(new Event('seeked'));
      expect(fetchMock).toHaveBeenCalledTimes(5);
      status.mock.lastCall![2]();
      await vi.waitFor(() => expect(render).toHaveBeenLastCalledWith({ 0: 'fresh' }));
      expect(fetchMock).toHaveBeenCalledTimes(6);
      expect(fetchMock.mock.lastCall![1]?.headers).toMatchObject({
        Authorization: 'Bearer replacement',
      });
      expect(status).toHaveBeenLastCalledWith(undefined, false, expect.any(Function));
      scheduler.stop();
    });

    it('frees the slot of a failed batch', async () => {
      const { fetchMock, settle } = pendingFetch();
      const shared = service();

      const first = shared.translate(batch('a', 0));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      for (let n = 1; n < 5; n++) void shared.translate(batch('a', n));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));

      settle[0]?.(completion('["one", "too many"]'));
      await expect(first).rejects.toThrow();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    });
  });

  describe('cache', () => {
    it.each([401, 402, 429, 500, 'network', 'badResponse'])(
      'leaves no subtitle cache hits after %s',
      async (failure) => {
        vi.stubGlobal('fetch', async () => {
          if (failure === 'network') throw new TypeError('offline');
          return typeof failure === 'number'
            ? new Response(null, { status: failure })
            : completion('["partial"]');
        });
        await expect(service().translate(subtitle)).rejects.toThrow();
        const fetchMock = stubFetch('["fresh A","fresh B"]');
        expect(await service().translate(subtitle)).toEqual({ a: 'fresh A', b: 'fresh B' });
        expect(fetchMock).toHaveBeenCalledOnce();
      },
    );
    it.each(['page', 'subtitle'] as const)(
      'isolates identical text when %s is cached first',
      async (first) => {
        const second = first === 'page' ? 'subtitle' : 'page';
        const shared = service();
        stubFetch('["first A","first B"]');
        await shared.translate({ ...request, kind: first });
        const fetchMock = stubFetch('["second A","second B"]');
        expect(await shared.translate({ ...request, kind: second })).toEqual({
          a: 'second A',
          b: 'second B',
        });
        expect(await service().translate({ ...request, kind: first })).toEqual({
          a: 'first A',
          b: 'first B',
        });
        expect(fetchMock).toHaveBeenCalledOnce();
      },
    );

    it.each([undefined, 'page'] as const)(
      'reads legacy SHA-256 entries for kind %s',
      async (kind) => {
        const cache = createIndexedDbTranslationCache({ indexedDB });
        await cache.setMany([
          ['1f25423b6eb43dbd91540d6bd3d3f9a14e02208d27c630276100c1527821b922', 'legacy'],
        ]);
        const fetchMock = stubFetch('[]');
        expect(
          await service().translate({ ...request, kind, paragraphs: [request.paragraphs[0]!] }),
        ).toEqual({ a: 'legacy' });
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    it('merges subtitle hits by ID and sends only misses with current context', async () => {
      stubFetch('["first"]');
      await service().translate({ ...subtitle, paragraphs: [request.paragraphs[0]!] });
      const fetchMock = stubFetch('["second"]');
      const result = await service().translate({
        ...subtitle,
        title: 'Next episode',
        context: ['Prior line'],
        paragraphs: [request.paragraphs[1]!, { id: 'new', text: 'Hello world.' }],
      });
      expect(result).toEqual({ b: 'second', new: 'first' });
      const [system, user] = sentBody(fetchMock).messages;
      expect(system?.content).toContain('Next episode');
      expect(system?.content).toContain('Prior line');
      expect(JSON.parse(user!.content)).toEqual([{ n: 1, text: 'Borrowing rules.' }]);
      fetchMock.mockClear();
      expect(await service().translate(subtitle)).toEqual({ a: 'first', b: 'second' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns subtitles when the connection closes between the read and write', async () => {
      const open = vi.spyOn(indexedDB, 'open');
      const fetchMock = stubFetch('["fresh","translation"]');
      fetchMock.mockImplementationOnce(async () => {
        open.mock.results[0]!.value.result.close();
        return completion('["one","two"]');
      });
      expect(await service().translate(subtitle)).toEqual({ a: 'one', b: 'two' });
      expect(await service().translate(subtitle)).toEqual({ a: 'fresh', b: 'translation' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('reopens the subtitle cache after an unexpected database close', async () => {
      const open = vi.spyOn(indexedDB, 'open');
      const shared = service();
      const fetchMock = stubFetch('["one","two"]');
      await shared.translate(subtitle);
      const db = open.mock.results[0]!.value.result;
      const closed = new Promise((resolve) => db.addEventListener('close', resolve));
      forceCloseDatabase(db);
      await closed;
      expect(await shared.translate(subtitle)).toEqual({ a: 'one', b: 'two' });
      expect(fetchMock).toHaveBeenCalledOnce();
    });
  });

  describe.each([
    ['page', request],
    ['subtitle', subtitle],
  ] as const)('%s cache', (_, request) => {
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
      await service().translate({ ...request, title: 'T', paragraphs: [request.paragraphs[0]!] });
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
      stubFetch('["partial"]');
      await expect(service().translate(request)).rejects.toMatchObject({
        failure: { type: 'badResponse' },
      });
      const fetchMock = stubFetch('["你好，世界。", "借用規則。"]');

      expect(await service().translate(request)).toEqual({ a: '你好，世界。', b: '借用規則。' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
