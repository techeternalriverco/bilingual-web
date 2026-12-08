import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getSettings } from '@/utils/settings';
import App from './App';

describe('options page', () => {
  it('saves the floating button switch with feedback and restores it on reopen', async () => {
    const { unmount } = render(<App />);
    const card = await screen.findByRole('region', { name: 'Floating button' });
    const control = within(card).getByRole('switch', { name: 'Show floating translate button' });
    expect(control).toBeChecked();
    expect(control).toHaveAccessibleDescription(
      'A button at the right edge of every page that translates it with one click.',
    );
    expect(screen.getAllByRole('region').at(-1)).toBe(card);
    await userEvent.click(control);
    expect(await within(card).findByText('Saved.')).toBeInTheDocument();
    expect((await getSettings()).floatingButtonEnabled).toBe(false);
    unmount();
    render(<App />);
    expect(
      await screen.findByRole('switch', { name: 'Show floating translate button' }),
    ).not.toBeChecked();
  });
  it('groups settings into five named cards', async () => {
    render(<App />);
    const account = await screen.findByRole('region', { name: 'OpenRouter account' });
    expect(within(account).getByLabelText('OpenRouter API key')).toBeInTheDocument();
    expect(within(account).getByRole('combobox', { name: 'Model' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Translation' })).getByLabelText('Target language'),
    ).toBeInTheDocument();
    const regions = screen.getByRole('region', { name: 'Page regions' });
    for (const name of ['Header', 'Footer', 'Navigation', 'Sidebar']) {
      expect(within(regions).getByLabelText(name)).toBeInTheDocument();
    }
    const hover = screen.getByRole('region', { name: 'Hover translation' });
    expect(within(hover).getByLabelText('Hover translation')).toBeInTheDocument();
    expect(within(hover).getByLabelText('Hover modifier key')).toBeInTheDocument();
    expect(screen.getAllByRole('region')).toHaveLength(5);
  });
  it('explains each setting through its accessible description', async () => {
    render(<App />);
    await screen.findByLabelText('OpenRouter API key');
    const descriptions = [
      ['OpenRouter API key', 'Your key from openrouter.ai. Translation requests are billed to it.'],
      ['Model', "The model that translates. You pay OpenRouter's price for it."],
      ['Target language', 'The language pages are translated into.'],
      ['Header', "Translate the site's header too."],
      ['Footer', "Translate the site's footer too."],
      ['Navigation', "Translate the site's navigation menus too."],
      ['Sidebar', "Translate the site's sidebars too."],
      [
        'Hover translation',
        'Hold a key while pointing at a paragraph to translate just that paragraph.',
      ],
      ['Hover modifier key', 'The key to hold.'],
    ] as const;
    for (const [name, description] of descriptions) {
      expect(
        screen.getByLabelText(name, { selector: 'input, select' }),
      ).toHaveAccessibleDescription(description);
    }
  });

  describe('API key', () => {
    it('explains local key storage and links to the OpenRouter credit limit next to the key field', async () => {
      render(<App />);
      const field = await screen.findByLabelText('OpenRouter API key');
      const note = screen.getByText(
        "Your key is stored only in this browser on this computer. Set a credit limit on this key at OpenRouter so a leaked key can't spend much.",
      );
      const link = screen.getByRole('link', { name: 'Manage your OpenRouter keys' });

      expect(field.closest('form')).toContainElement(note);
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
