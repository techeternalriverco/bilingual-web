import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { PageState } from '@/utils/page-translator';
import { getSettings, type SiteRuleChoice, saveSettings } from '@/utils/settings';
import App from './App';

const optionsUrl = browser.runtime.getURL('/options.html');

afterEach(() => vi.useRealTimers());

/**
 * Opens a page on example.com in the active tab whose content script starts in `initial` state
 * and reports `siteRule` as the rule in effect.
 */
async function openPage(initial: PageState, siteRule: SiteRuleChoice = 'default') {
  await fakeBrowser.windows.create({ focused: true });
  const tab = await fakeBrowser.tabs.create({ url: 'https://example.com/article', active: true });
  let state = initial;
  const sendMessage = vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockImplementation((async (
    _tabId: number,
    message: { type: string },
  ) => {
    if (message.type === 'togglePage') state = state === 'original' ? 'translated' : 'original';
    return { state, hostname: 'example.com', siteRule };
  }) as never);
  return { tab, sendMessage };
}

describe('popup', () => {
  it('saves and reloads the floating button switch with Saved feedback', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    await openPage('original');
    const { unmount } = render(<App />);
    const control = await screen.findByRole('switch', { name: 'Show floating translate button' });
    expect(control).toBeChecked();
    await userEvent.click(control);
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect((await getSettings()).floatingButtonEnabled).toBe(false);
    unmount();
    render(<App />);
    expect(
      await screen.findByRole('switch', { name: 'Show floating translate button' }),
    ).not.toBeChecked();
  });
  it('shows the loaded manifest version next to Settings without an API key', async () => {
    vi.mocked(fakeBrowser.runtime.getManifest).mockReturnValue({
      manifest_version: 3,
      name: 'bilingual-web',
      version: '9.8.7',
    });
    render(<App />);

    await screen.findByText('Set your OpenRouter API key to start translating.');
    const version = screen.getByText('v9.8.7');
    const settings = screen.getByRole('link', { name: 'Settings' });
    expect(settings.parentElement).toHaveClass('popup-footer');
    expect(version.parentElement).toBe(settings.parentElement);
    expect(version).toHaveClass('popup-version');
    expect(version.closest('button, a, .notice, [role="status"], [aria-live]')).toBeNull();
    expect(version).not.toHaveAttribute('tabindex');
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Open settings' })).toHaveFocus();
    await user.tab();
    expect(settings).toHaveFocus();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it('shows the version before settings load', async () => {
    let finishRead!: (value: Record<string, unknown>) => void;
    vi.spyOn(fakeBrowser.storage.local, 'get').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve;
        }),
    );
    render(<App />);

    await waitFor(() => expect(finishRead).toBeTypeOf('function'));
    expect(
      screen.queryByText('Set your OpenRouter API key to start translating.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('v0.0.0-test')).toBeVisible();
    expect(screen.getByRole('main').children).toHaveLength(1);
    await act(async () => finishRead({}));
    expect(
      await screen.findByText('Set your OpenRouter API key to start translating.'),
    ).toBeInTheDocument();
    expect(screen.getByText('v0.0.0-test')).toBeVisible();
  });

  describe('save feedback', () => {
    it.each([
      ['Display mode', 'translationOnly'],
      ['Translation style', 'dashedUnderline'],
      ['This site: example.com', 'always'],
    ])('keeps a failed %s save visible until its next change', async (name, value) => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('original');
      render(<App />);
      await screen.findByRole('combobox', { name: /This site:/ });
      const select = screen.getByRole('combobox', { name });
      const status = within(select.parentElement!).getByRole('status');
      const set = vi
        .spyOn(fakeBrowser.storage.local, 'set')
        .mockRejectedValueOnce(new Error('storage unavailable'));
      vi.useFakeTimers();

      await act(async () => {
        fireEvent.change(select, { target: { value } });
      });
      expect(status).toHaveTextContent("Couldn't save. Try again.");
      expect(screen.getAllByText("Couldn't save. Try again.")).toHaveLength(1);
      await act(async () => vi.advanceTimersByTime(10000));
      expect(status).toHaveTextContent("Couldn't save. Try again.");

      let finishSave!: () => void;
      set.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          }),
      );
      await act(async () => {
        fireEvent.change(select, { target: { value } });
      });
      expect(status).toBeEmptyDOMElement();
      await act(async () => finishSave());
      expect(status).toHaveTextContent('Saved.');
    });

    it.each([
      ['Display mode', 'translationOnly'],
      ['Translation style', 'dashedUnderline'],
      ['This site: example.com', 'always'],
    ])('confirms %s only after saving and clears after two seconds', async (name, value) => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('original');
      render(<App />);
      await screen.findByRole('combobox', { name: /This site:/ });
      const select = screen.getByRole('combobox', { name });
      const status = within(select.parentElement!).getByRole('status');
      expect(status).toBeEmptyDOMElement();

      let finishSave!: () => void;
      vi.spyOn(fakeBrowser.storage.local, 'set').mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          }),
      );
      vi.useFakeTimers();
      await act(async () => {
        fireEvent.change(select, { target: { value } });
      });
      expect(status).toBeEmptyDOMElement();
      await act(async () => finishSave());
      expect(status).toHaveTextContent('Saved.');
      expect(status).toHaveAttribute('aria-live', 'polite');
      expect(screen.getAllByText('Saved.')).toHaveLength(1);
      await act(async () => vi.advanceTimersByTime(1999));
      expect(status).toHaveTextContent('Saved.');
      await act(async () => vi.advanceTimersByTime(1));
      expect(status).toBeEmptyDOMElement();
    });
  });

  it('keeps the primary action above the same selects while page status loads', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    const { sendMessage } = await openPage('original');
    let finishStatus!: (status: {
      state: PageState;
      hostname: string;
      siteRule: SiteRuleChoice;
    }) => void;
    sendMessage.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishStatus = resolve;
        }),
    );
    render(<App />);

    const displayMode = await screen.findByRole('combobox', { name: 'Display mode' });
    const style = screen.getByRole('combobox', { name: 'Translation style' });
    const settings = screen.getByRole('link', { name: 'Settings' });
    const main = screen.getByRole('main');
    const pending = screen.getByRole('button', { name: 'Translate page' });
    expect(pending).toBeDisabled();
    expect(pending).toHaveClass('primary-button');
    expect([...main.querySelectorAll('button, select, a')]).toEqual([
      pending,
      displayMode,
      style,
      settings,
    ]);

    await act(async () =>
      finishStatus({
        state: 'original',
        hostname: 'example.com',
        siteRule: 'default',
      }),
    );
    const button = screen.getByRole('button', { name: 'Translate page' });
    expect(button).toBeEnabled();
    expect([...main.querySelectorAll('button, select, a')]).toEqual([
      button,
      displayMode,
      style,
      screen.getByRole('combobox', { name: /This site:/ }),
      settings,
    ]);
  });

  it('orders keyboard controls from the primary action through settings', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    await openPage('original');
    render(<App />);

    await screen.findByRole('combobox', { name: /This site:/ });
    const controls = [...screen.getByRole('main').querySelectorAll('button, select, input, a')];
    expect(controls).toEqual([
      screen.getByRole('button', { name: 'Translate page' }),
      screen.getByRole('combobox', { name: 'Display mode' }),
      screen.getByRole('combobox', { name: 'Translation style' }),
      screen.getByRole('switch', { name: 'Show floating translate button' }),
      screen.getByRole('combobox', { name: /This site:/ }),
      screen.getByRole('link', { name: 'Settings' }),
    ]);
    const user = userEvent.setup();
    for (const control of controls) {
      await user.tab();
      expect(control).toHaveFocus();
    }
    expect(screen.getByRole('main')).toHaveClass('popup');
    expect(controls[0]).toHaveClass('primary-button');
    const version = screen.getByText('v0.0.0-test');
    expect(version).toBeVisible();
    expect(version.parentElement).toBe(controls.at(-1)!.parentElement);
    expect(version.closest('button, a, .notice, [role="status"], [aria-live]')).toBeNull();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it('always shows a Settings link to the options page', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Settings' });
    expect(link).toHaveAttribute('href', optionsUrl);
  });

  describe('with no API key saved', () => {
    it('prompts to set the key and links to the options page', async () => {
      render(<App />);

      expect(
        await screen.findByText('Set your OpenRouter API key to start translating.'),
      ).toHaveClass('notice');
      expect(screen.getByRole('link', { name: 'Open settings' })).toHaveAttribute(
        'href',
        optionsUrl,
      );
    });

    it('offers no translate action', async () => {
      render(<App />);

      await screen.findByText('Set your OpenRouter API key to start translating.');
      expect(screen.queryByRole('button', { name: /translate/i })).not.toBeInTheDocument();
    });
  });

  it('shows no key prompt once a key is saved', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    render(<App />);

    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(
      screen.queryByText('Set your OpenRouter API key to start translating.'),
    ).not.toBeInTheDocument();
  });

  describe('translate button', () => {
    it.each([
      ['original', 'Translate page'],
      ['translated', 'Show original'],
    ] as const)('reads the page state %s as "%s"', async (initial, label) => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage(initial);
      render(<App />);

      await waitFor(() => expect(screen.getByRole('button', { name: label })).toBeEnabled());
    });

    it('sends the toggle to the active tab and follows the new state', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      const { tab, sendMessage } = await openPage('original');
      render(<App />);

      await screen.findByRole('combobox', { name: /This site:/ });
      await userEvent.click(screen.getByRole('button', { name: 'Translate page' }));

      expect(await screen.findByRole('button', { name: 'Show original' })).toBeEnabled();
      expect(sendMessage).toHaveBeenCalledWith(tab.id, { type: 'togglePage' });

      await userEvent.click(screen.getByRole('button', { name: 'Show original' }));
      expect(await screen.findByRole('button', { name: 'Translate page' })).toBeEnabled();
    });

    it('is disabled while a toggle is pending, so a second click sends nothing', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('original');
      let reply: (value: { state: PageState; hostname: string; siteRule: SiteRuleChoice }) => void =
        () => {};
      const sendMessage = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockImplementation((async (_tabId: number, message: { type: string }) =>
          message.type === 'togglePage'
            ? new Promise((resolve) => (reply = resolve))
            : { state: 'original', hostname: 'example.com', siteRule: 'default' }) as never);
      render(<App />);
      await screen.findByRole('combobox', { name: /This site:/ });
      const button = screen.getByRole('button', { name: 'Translate page' });

      await userEvent.click(button);
      expect(button).toBeDisabled();
      await userEvent.click(button);
      reply({ state: 'translated', hostname: 'example.com', siteRule: 'default' });

      expect(await screen.findByRole('button', { name: 'Show original' })).toBeEnabled();
      const toggles = sendMessage.mock.calls.filter(
        ([, message]) => (message as { type: string }).type === 'togglePage',
      );
      expect(toggles).toHaveLength(1);
    });

    it('shows normal controls and translates after injecting a tab with no content script', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      const { tab, sendMessage } = await openPage('original');
      sendMessage.mockRejectedValueOnce(new Error('No receiver'));
      const inject = vi
        .spyOn(browser.scripting, 'executeScript')
        .mockImplementation(async () => []);
      render(<App />);

      expect(await screen.findByRole('combobox', { name: /This site:/ })).toHaveValue('default');
      const button = screen.getByRole('button', { name: 'Translate page' });
      expect(button).toBeEnabled();
      expect(screen.queryByText('Not available on this page.')).not.toBeInTheDocument();
      expect(inject).toHaveBeenCalledExactlyOnceWith({
        target: { tabId: tab.id },
        files: ['content-scripts/content.js'],
      });
      await userEvent.click(button);
      expect(await screen.findByRole('button', { name: 'Show original' })).toBeEnabled();
      expect(inject).toHaveBeenCalledTimes(1);
    });

    it('is disabled with a note when no content script answers', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await fakeBrowser.windows.create({ focused: true });
      await fakeBrowser.tabs.create({ url: 'chrome://extensions', active: true });
      const send = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockRejectedValue(
          new Error('Could not establish connection. Receiving end does not exist.'),
        );
      vi.spyOn(browser.scripting, 'executeScript').mockRejectedValue(
        new Error('Cannot access this page'),
      );
      render(<App />);

      expect(await screen.findByText('Not available on this page.')).toHaveClass('notice');
      expect(screen.getByRole('button', { name: 'Translate page' })).toBeDisabled();
      expect(send).toHaveBeenCalledTimes(1);
      const version = screen.getByText('v0.0.0-test');
      expect(version).toBeVisible();
      expect(version.parentElement).toBe(
        screen.getByRole('link', { name: 'Settings' }).parentElement,
      );
      expect(version.closest('button, a, .notice, [role="status"], [aria-live]')).toBeNull();
      const user = userEvent.setup();
      const controls = [
        screen.getByRole('combobox', { name: 'Display mode' }),
        screen.getByRole('combobox', { name: 'Translation style' }),
        screen.getByRole('switch', { name: 'Show floating translate button' }),
        screen.getByRole('link', { name: 'Settings' }),
      ];
      for (const control of controls) {
        await user.tab();
        expect(control).toHaveFocus();
      }
      await user.tab();
      expect(document.body).toHaveFocus();
    });
  });

  describe('display mode control', () => {
    it('shows the saved mode and writes a change to settings', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('translated');
      render(<App />);

      const select = await screen.findByRole('combobox', { name: 'Display mode' });
      expect(select).toHaveValue('bilingual');
      expect(screen.getByRole('option', { name: 'Bilingual' })).toBeInTheDocument();

      await userEvent.selectOptions(select, 'Translation only');

      await vi.waitFor(async () =>
        expect((await getSettings()).displayMode).toBe('translationOnly'),
      );
      expect(select).toHaveValue('translationOnly');
    });

    it('is not shown while no key is set', async () => {
      render(<App />);

      await screen.findByText('Set your OpenRouter API key to start translating.');
      expect(screen.queryByRole('combobox', { name: 'Display mode' })).not.toBeInTheDocument();
    });
  });

  describe('translation style control', () => {
    it('shows the saved style and writes a change to settings', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('translated');
      render(<App />);

      const select = await screen.findByRole('combobox', { name: 'Translation style' });
      expect(select).toHaveValue('none');
      expect(screen.getByRole('option', { name: 'None' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Grey text' })).toBeInTheDocument();

      await userEvent.selectOptions(select, 'Dashed underline');

      await vi.waitFor(async () =>
        expect((await getSettings()).translationStyle).toBe('dashedUnderline'),
      );
      expect(select).toHaveValue('dashedUnderline');
    });
  });

  describe('site rule control', () => {
    const siteRuleSelect = () => screen.findByRole('combobox', { name: /This site:/ });

    it('shows the hostname with Default selected when no rule is saved', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('original');
      render(<App />);

      const select = await siteRuleSelect();
      expect(screen.getByText('This site:')).toBeInTheDocument();
      expect(screen.getByText('example.com')).toBeInTheDocument();
      expect(select).toHaveValue('default');
      expect([...(select as HTMLSelectElement).options].map((o) => o.text)).toEqual([
        'Default',
        'Always translate',
        'Never translate',
      ]);
    });

    it('shows the saved rule for the hostname', async () => {
      await saveSettings({ apiKey: 'sk-or-123', siteRules: { 'example.com': 'always' } });
      await openPage('translated', 'always');
      render(<App />);

      expect(await siteRuleSelect()).toHaveValue('always');
    });

    it('saves Always and Never for the hostname, and Default removes it, keeping other sites', async () => {
      await saveSettings({ apiKey: 'sk-or-123', siteRules: { 'other.example': 'never' } });
      await openPage('original');
      render(<App />);
      const select = await siteRuleSelect();

      await userEvent.selectOptions(select, 'Always translate');
      await vi.waitFor(async () =>
        expect((await getSettings()).siteRules).toEqual({
          'other.example': 'never',
          'example.com': 'always',
        }),
      );

      await userEvent.selectOptions(select, 'Never translate');
      await vi.waitFor(async () =>
        expect((await getSettings()).siteRules['example.com']).toBe('never'),
      );

      await userEvent.selectOptions(select, 'Default');
      await vi.waitFor(async () =>
        expect((await getSettings()).siteRules).toEqual({ 'other.example': 'never' }),
      );
    });

    it('disables translate with a note when the open page runs under never', async () => {
      await saveSettings({ apiKey: 'sk-or-123', siteRules: { 'example.com': 'never' } });
      await openPage('original', 'never');
      render(<App />);

      expect(await screen.findByText('Translation is off for this site.')).toHaveClass('notice');
      expect(screen.getByRole('button', { name: 'Translate page' })).toBeDisabled();
    });

    it('keeps translate enabled after choosing Never until the page reloads', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await openPage('original');
      render(<App />);

      await userEvent.selectOptions(await siteRuleSelect(), 'Never translate');
      await vi.waitFor(async () =>
        expect((await getSettings()).siteRules['example.com']).toBe('never'),
      );

      expect(screen.getByRole('button', { name: 'Translate page' })).toBeEnabled();
      expect(screen.queryByText('Translation is off for this site.')).not.toBeInTheDocument();
    });

    it('is not shown when no content script answers', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });
      await fakeBrowser.windows.create({ focused: true });
      await fakeBrowser.tabs.create({ url: 'chrome://extensions', active: true });
      vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockRejectedValue(new Error('No receiver'));
      render(<App />);

      expect(await screen.findByText('Not available on this page.')).toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: /This site:/ })).not.toBeInTheDocument();
    });
  });
});
