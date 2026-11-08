import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getSettings } from '@/utils/settings';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

describe('options page regions', () => {
  it.each([
    ['Header', 'header'], ['Footer', 'footer'], ['Navigation', 'navigation'], ['Sidebar', 'sidebar'],
  ] as const)('saves %s immediately and shows it after reopening', async (name, region) => {
    const user = userEvent.setup();
    const page = render(<App />);
    await user.click(await screen.findByRole('checkbox', { name }));
    await vi.waitFor(async () => expect((await getSettings()).translateRegions[region]).toBe(true));
    page.unmount();
    render(<App />);
    expect(await screen.findByRole('checkbox', { name })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name }));
    await vi.waitFor(async () => expect((await getSettings()).translateRegions[region]).toBe(false));
  });
  it('shows four off-by-default region switches with their explanation', async () => {
    render(<App />);
    expect(await screen.findByRole('group', { name: 'Translate these page regions too' })).toBeInTheDocument();
    for (const name of ['Header', 'Footer', 'Navigation', 'Sidebar']) {
      expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
    }
    expect(screen.getByText("Off by default: page translation skips the site's header, footer, menus, and sidebars. Hover translation always works.")).toBeInTheDocument();
  });
});
