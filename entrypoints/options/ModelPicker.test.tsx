import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSettings, saveSettings } from '@/utils/settings';
import App from './App';

const models = [
  { id: 'openai/gpt-6-luna', name: 'OpenAI: GPT-6 Luna' },
  { id: 'anthropic/claude-opus-5-5', name: 'Anthropic: Claude Opus 5.5' },
  { id: 'google/gemini-4-pro', name: 'Google: Gemini 4 Pro' },
];

function stubModelList(respond: () => Promise<Response>) {
  const fetchMock = vi.fn(respond);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function okResponse() {
  return Promise.resolve(Response.json({ data: models }));
}

async function openModelList() {
  const user = userEvent.setup();
  const combobox = await screen.findByRole('combobox', { name: 'Model' });
  await user.click(combobox);
  return { user, combobox, listbox: await screen.findByRole('listbox', { name: 'Model' }) };
}

function optionNames(listbox: HTMLElement) {
  return within(listbox)
    .getAllByRole('option')
    .map((option) => option.textContent);
}

describe('options page model dropdown', () => {
  beforeEach(() => {
    stubModelList(okResponse);
  });

  it("lists the models from OpenRouter's models endpoint", async () => {
    const fetchMock = stubModelList(okResponse);
    render(<App />);

    const { listbox } = await openModelList();

    expect(fetchMock).toHaveBeenCalledWith('https://openrouter.ai/api/v1/models');
    await within(listbox).findByRole('option', { name: /claude-opus-5-5/ });
    expect(optionNames(listbox)).toHaveLength(3);
  });

  it('filters by case-insensitive substring of the model id', async () => {
    render(<App />);
    const { user, combobox, listbox } = await openModelList();
    await within(listbox).findByRole('option', { name: /claude-opus-5-5/ });

    await user.type(combobox, 'GEMINI-4');

    expect(optionNames(listbox)).toEqual(['Google: Gemini 4 Pro (google/gemini-4-pro)']);
  });

  it('filters by case-insensitive substring of the model name', async () => {
    render(<App />);
    const { user, combobox, listbox } = await openModelList();
    await within(listbox).findByRole('option', { name: /claude-opus-5-5/ });

    await user.type(combobox, 'opus 5.5');

    expect(optionNames(listbox)).toEqual([
      'Anthropic: Claude Opus 5.5 (anthropic/claude-opus-5-5)',
    ]);
  });

  it('lists a model that has no name by its id', async () => {
    stubModelList(() =>
      Promise.resolve(Response.json({ data: [...models, { id: 'acme/nameless' }] })),
    );
    render(<App />);
    const { user, combobox, listbox } = await openModelList();
    await within(listbox).findByRole('option', { name: /claude-opus-5-5/ });

    await user.type(combobox, 'nameless');

    expect(optionNames(listbox)).toEqual(['acme/nameless']);
  });

  it('shows openai/gpt-6-luna when no model has been chosen', async () => {
    render(<App />);

    expect(await screen.findByRole('combobox', { name: 'Model' })).toHaveValue(
      'openai/gpt-6-luna',
    );
  });

  it('persists a chosen model and shows it when the page is reopened', async () => {
    const { unmount } = render(<App />);
    const { user, combobox, listbox } = await openModelList();

    await user.type(combobox, 'claude');
    await user.click(within(listbox).getByRole('option', { name: /claude-opus-5-5/ }));

    await vi.waitFor(async () =>
      expect((await getSettings()).model).toBe('anthropic/claude-opus-5-5'),
    );
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    unmount();
    render(<App />);
    expect(await screen.findByRole('combobox', { name: 'Model' })).toHaveValue(
      'anthropic/claude-opus-5-5',
    );
  });

  it('chooses a model with the keyboard', async () => {
    render(<App />);
    const { user, combobox, listbox } = await openModelList();
    await within(listbox).findByRole('option', { name: /claude-opus-5-5/ });

    await user.type(combobox, 'google{ArrowDown}{Enter}');

    await vi.waitFor(async () =>
      expect((await getSettings()).model).toBe('google/gemini-4-pro'),
    );
  });

  describe.each([
    ['the request is rejected', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the response is not OK', () => Promise.resolve(new Response('oops', { status: 503 }))],
  ])('when %s', (_, failedResponse) => {
    it('keeps the saved model and shows the failure note', async () => {
      await saveSettings({ model: 'anthropic/claude-opus-5-5' });
      stubModelList(failedResponse);
      render(<App />);

      expect(
        await screen.findByText("Couldn't load the model list. Your saved model is kept."),
      ).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue(
        'anthropic/claude-opus-5-5',
      );
      const { listbox } = await openModelList();
      expect(optionNames(listbox)).toEqual(['anthropic/claude-opus-5-5']);
      expect((await getSettings()).model).toBe('anthropic/claude-opus-5-5');
    });

    it('shows the default model when none was saved', async () => {
      stubModelList(failedResponse);
      render(<App />);

      await screen.findByText("Couldn't load the model list. Your saved model is kept.");
      expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('openai/gpt-6-luna');
    });
  });
});
