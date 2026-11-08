import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getSettings, saveSettings } from '@/utils/settings';
import App from './App';

describe('options page hover translation', () => {
  it('reaches the hover switch with Tab and toggles it with Space after reopening', async () => {
    const user = userEvent.setup();
    const page = render(<App />);
    const toggle = await screen.findByRole('switch', { name: 'Hover translation' });
    for (let tab = 0; tab < 12 && document.activeElement !== toggle; tab++) await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard('[Space]');
    await vi.waitFor(async () => expect((await getSettings()).hoverEnabled).toBe(false));
    expect(toggle).not.toBeChecked();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    page.unmount();
    render(<App />);
    expect(await screen.findByRole('switch', { name: 'Hover translation' })).not.toBeChecked();
  });

  it('shows hover translation on by default and saves it turned off', async () => {
    const user = userEvent.setup();
    render(<App />);

    const toggle = await screen.findByRole('switch', { name: 'Hover translation' });
    expect(toggle).toBeChecked();
    await user.click(toggle);

    await vi.waitFor(async () => expect((await getSettings()).hoverEnabled).toBe(false));
    expect(toggle).not.toBeChecked();
  });

  it('shows a saved off switch and saves it turned back on', async () => {
    await saveSettings({ hoverEnabled: false });
    const user = userEvent.setup();
    render(<App />);

    const toggle = await screen.findByRole('switch', { name: 'Hover translation' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    await vi.waitFor(async () => expect((await getSettings()).hoverEnabled).toBe(true));
  });

  it('offers Shift, Alt, and Ctrl with Shift selected by default', async () => {
    render(<App />);

    const select = await screen.findByRole('combobox', { name: 'Hover modifier key' });
    expect(select).toHaveValue('shift');
    expect([...(select as HTMLSelectElement).options].map((o) => [o.value, o.text])).toEqual([
      ['shift', 'Shift'],
      ['alt', 'Alt'],
      ['ctrl', 'Ctrl'],
    ]);
  });

  it.each(['alt', 'ctrl'] as const)('saves the modifier %s when chosen', async (modifier) => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Hover modifier key' }),
      modifier,
    );

    await vi.waitFor(async () => expect((await getSettings()).hoverModifier).toBe(modifier));
  });

  it('shows the saved modifier', async () => {
    await saveSettings({ hoverModifier: 'ctrl' });
    render(<App />);

    expect(await screen.findByRole('combobox', { name: 'Hover modifier key' })).toHaveValue('ctrl');
  });
});
