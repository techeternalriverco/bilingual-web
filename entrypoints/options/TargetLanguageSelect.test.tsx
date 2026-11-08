import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getSettings } from '@/utils/settings';
import App from './App';

describe('options page target language', () => {
  it('selects Traditional Chinese (zh-TW) when nothing was chosen', async () => {
    render(<App />);

    const select = await screen.findByRole('combobox', { name: 'Target language' });
    expect(select).toHaveValue('zh-TW');
    expect(within(select).getByRole('option', { selected: true })).toHaveTextContent(
      'Traditional Chinese',
    );
  });

  it('offers the required languages by readable name, stored as BCP 47 codes', async () => {
    render(<App />);
    const select = await screen.findByRole('combobox', { name: 'Target language' });

    const offered = within(select)
      .getAllByRole('option')
      .map((option) => [option.getAttribute('value'), option.textContent]);

    expect(offered).toEqual(
      expect.arrayContaining([
        ['zh-TW', expect.stringContaining('Traditional Chinese')],
        ['zh-CN', expect.stringContaining('Simplified Chinese')],
        ['en', expect.stringContaining('English')],
        ['ja', expect.stringContaining('Japanese')],
        ['ko', expect.stringContaining('Korean')],
        ['es', expect.stringContaining('Spanish')],
        ['fr', expect.stringContaining('French')],
        ['de', expect.stringContaining('German')],
      ]),
    );
  });

  it('persists a changed language and shows it when the page is reopened', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Target language' }),
      'ja',
    );

    await vi.waitFor(async () => expect((await getSettings()).targetLanguage).toBe('ja'));

    unmount();
    render(<App />);
    expect(await screen.findByRole('combobox', { name: 'Target language' })).toHaveValue('ja');
  });
});
