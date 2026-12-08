import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Read the source directly: jsdom's CSS import handling replaces even ?raw imports with an empty string.
const css = readFileSync('assets/ui.css', 'utf8');

function luminance(hex) {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((channel) => {
      const value = parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe('shared UI stylesheet', () => {
  it('gives the popup a compact layout using its shared stylesheet entry point', () => {
    expect(css).toMatch(/\.popup\s*\{[^}]*width:\s*320px/);
    expect(css).toMatch(/\.popup \.primary-button\s*\{[^}]*width:\s*100%/);
    expect(readFileSync('entrypoints/popup/main.tsx', 'utf8')).toContain(
      "import '@/assets/ui.css'",
    );
  });

  it('keeps the popup version secondary in a full-width divided footer row', () => {
    const footer = css.match(/\.popup-footer\s*\{([^}]*)\}/)?.[1];
    expect(footer).toBeDefined();
    expect(footer).toMatch(/display:\s*flex/);
    expect(footer).toMatch(/justify-content:\s*space-between/);
    expect(footer).toMatch(/align-items:\s*baseline/);
    expect(footer).toMatch(/border-top:\s*1px solid var\(--divider\)/);
    expect(footer).toMatch(/padding-top:\s*var\(--space-2\)/);
    expect(css).not.toMatch(/\.popup \.settings-link\s*\{[^}]*border-top/);

    const version = css.match(/\.popup-version\s*\{([^}]*)\}/)?.[1];
    expect(version).toBeDefined();
    expect(version).toMatch(/color:\s*var\(--help\)/);
    const fontSize = version.match(/font-size:\s*([\d.]+)rem/)?.[1];
    expect(Number(fontSize)).toBeGreaterThan(0);
    expect(Number(fontSize)).toBeLessThan(0.875);
  });

  it('follows the system scheme and exposes keyboard focus for every control', () => {
    expect(css).toContain('color-scheme: light dark');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain('system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
    const focusRule = css.match(/([^{}]*:focus-visible[^{}]*)\{([^{}]*)\}/);
    expect(focusRule).not.toBeNull();
    for (const selector of ['input', 'select', 'button', 'a', '[role="switch"]']) {
      expect(focusRule[1]).toContain(`${selector}:focus-visible`);
    }
    expect(focusRule[2]).toMatch(/outline:\s*2px solid var\(--accent\)/);
    expect(focusRule[2]).toMatch(/outline-offset:\s*\d+px/);
  });

  it.each(['light', 'dark'])('meets text and control contrast in %s mode', (scheme) => {
    const [light, dark] = css.split('@media (prefers-color-scheme: dark)');
    const tokens = Object.fromEntries(
      [...(scheme === 'light' ? light : dark).matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map(
        (match) => [match[1], match[2]],
      ),
    );
    const textPairs = [
      ['text', 'page'],
      ['text', 'card'],
      ['help', 'card'],
      ['link', 'card'],
      ['primary-text', 'accent'],
      ['secondary-text', 'secondary'],
      ['saved', 'card'],
      ['error', 'card'],
      ['placeholder', 'input'],
      ['option-text', 'option-highlight'],
      ['notice-text', 'notice-background'],
    ];
    const controlPairs = [
      ['accent', 'card'],
      ['switch-off', 'card'],
      ['switch-on', 'card'],
      ['switch-thumb', 'switch-off'],
      ['switch-thumb', 'switch-on'],
      ['border', 'card'],
    ];
    for (const [pairs, minimum] of [
      [textPairs, 4.5],
      [controlPairs, 3],
    ]) {
      for (const [foreground, background] of pairs) {
        expect(tokens, foreground).toHaveProperty(foreground);
        expect(tokens, background).toHaveProperty(background);
        expect(
          contrast(tokens[foreground], tokens[background]),
          `${foreground} on ${background}`,
        ).toBeGreaterThanOrEqual(minimum);
      }
    }
  });
});
