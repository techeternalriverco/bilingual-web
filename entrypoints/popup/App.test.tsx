import { render, screen } from '@testing-library/react';
import { browser } from 'wxt/browser';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('popup', () => {
  it('always shows a Settings link to the options page', () => {
    render(<App />);

    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link).toHaveAttribute('href', browser.runtime.getURL('/options.html'));
  });
});
