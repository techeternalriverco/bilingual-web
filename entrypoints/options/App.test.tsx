import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getSettings } from '@/utils/settings';
import App from './App';

describe('options page', () => {
  describe('API key', () => {
    it('explains local key storage and links to the OpenRouter credit limit next to the key field', async () => {
      render(<App />);
      const field = await screen.findByLabelText('OpenRouter API key');
      const note = screen.getByText("Your key is stored only in this browser on this computer. Set a credit limit on this key at OpenRouter so a leaked key can't spend much.");
      const link = screen.getByRole('link', { name: 'Manage your OpenRouter keys' });

      expect(field.nextElementSibling).toBe(note);
      expect(note).toContainElement(link);
      expect(link).toHaveAttribute('href', 'https://openrouter.ai/settings/keys');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('saves the key and shows it when the page is reopened', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<App />);

      await user.type(await screen.findByLabelText('OpenRouter API key'), 'sk-or-123');
      await user.click(screen.getByRole('button', { name: 'Save key' }));

      await screen.findByText('Saved.');
      expect((await getSettings()).apiKey).toBe('sk-or-123');

      unmount();
      render(<App />);
      expect(await screen.findByDisplayValue('sk-or-123')).toBeInTheDocument();
    });

    it('saves the key with surrounding whitespace trimmed', async () => {
      const user = userEvent.setup();
      render(<App />);

      const field = await screen.findByLabelText('OpenRouter API key');
      await user.type(field, '  sk-or-123  ');
      await user.click(screen.getByRole('button', { name: 'Save key' }));

      await screen.findByText('Saved.');
      expect((await getSettings()).apiKey).toBe('sk-or-123');
      expect(field).toHaveValue('sk-or-123');
    });
  });
});
