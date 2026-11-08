import { act, render, screen } from '@testing-library/react';
import { browser } from 'wxt/browser';
import { describe, expect, it } from 'vitest';
import { saveSettings } from '@/utils/settings';
import App from './App';

const optionsUrl = browser.runtime.getURL('/options.html');

describe('popup', () => {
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
      ).toBeInTheDocument();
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
});
