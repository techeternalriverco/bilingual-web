import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getSettings } from '@/utils/settings';
import App from './App';

describe('options page regions', () => {
  it.each([
    ['Header', 'header'],
    ['Footer', 'footer'],
    ['Navigation', 'navigation'],
    ['Sidebar', 'sidebar'],
  ] as const)('toggles %s using Tab and Space', async (name, region) => {
    const user = userEvent.setup();
    const page = render(<App />);
    const toggle = await screen.findByRole('switch', { name });
    for (let tab = 0; tab < 12 && document.activeElement !== toggle; tab++) await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard('[Space]');
    await vi.waitFor(async () => expect((await getSettings()).translateRegions[region]).toBe(true));
    expect(toggle).toBeChecked();
    page.unmount();
    render(<App />);
    expect(await screen.findByRole('switch', { name })).toBeChecked();
  });

  it.each([
    ['Header', 'header'],
    ['Footer', 'footer'],
    ['Navigation', 'navigation'],
    ['Sidebar', 'sidebar'],
  ] as const)('saves %s immediately and shows it after reopening', async (name, region) => {
    const user = userEvent.setup();
    const page = render(<App />);
    await user.click(await screen.findByRole('switch', { name }));
    await vi.waitFor(async () => expect((await getSettings()).translateRegions[region]).toBe(true));
    page.unmount();
    render(<App />);
    expect(await screen.findByRole('switch', { name })).toBeChecked();
    await user.click(screen.getByRole('switch', { name }));
    await vi.waitFor(async () =>
      expect((await getSettings()).translateRegions[region]).toBe(false),
    );
  });
  it('shows four off-by-default region switches with their explanation', async () => {
    render(<App />);
    expect(await screen.findByRole('region', { name: 'Page regions' })).toBeInTheDocument();
    for (const name of ['Header', 'Footer', 'Navigation', 'Sidebar']) {
      expect(screen.getByRole('switch', { name })).not.toBeChecked();
    }
    expect(
      screen.getByText(
        "Off by default: page translation skips the site's header, footer, menus, and sidebars. Hover translation always works.",
      ),
    ).toBeInTheDocument();
  });
});
