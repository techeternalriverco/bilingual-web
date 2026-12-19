import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { expect, it } from 'vitest';

const permissions = ['storage', 'scripting', 'activeTab'];
const youtube = {
  matches: ['https://www.youtube.com/*'],
  world: 'MAIN',
  run_at: 'document_start',
  js: ['content-scripts/youtube.js'],
};
const icons = { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' };
function check(overrides, replacementIcon, iconPath = icons[16]) {
  const cwd = mkdtempSync(join(tmpdir(), 'caption-archive-'));
  try {
    mkdirSync(join(cwd, '.output'));
    cpSync('public/icon', join(cwd, 'icon'), { recursive: true });
    mkdirSync(join(cwd, 'content-scripts'));
    if (replacementIcon) writeFileSync(join(cwd, iconPath), replacementIcon);
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version: '1' }));
    writeFileSync(
      join(cwd, 'manifest.json'),
      JSON.stringify({
        version: '1',
        manifest_version: 3,
        icons,
        permissions,
        host_permissions: ['https://openrouter.ai/*'],
        content_scripts: [youtube],
        ...overrides,
      }),
    );
    writeFileSync(
      join(cwd, 'content-scripts/content.js'),
      '@license Lucide languages icon Copyright (c) 2026 Lucide Icons and Contributors Permission to use, copy, modify, and/or distribute OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.',
    );
    writeFileSync(join(cwd, 'content-scripts/youtube.js'), '');
    execFileSync(
      'zip',
      ['-qr', '.output/test-chrome.zip', 'manifest.json', 'content-scripts', 'icon'],
      { cwd },
    );
    return spawnSync(process.execPath, [resolve('scripts/check-zip.mjs')], {
      cwd,
      encoding: 'utf8',
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

it('requires a complete extension icon map', () => {
  expect(check({ icons: undefined }).status).toBe(1);
  expect(check({ icons: { ...icons, 48: undefined } }).status).toBe(1);
});

it('allows a complete toolbar icon map but not a string or partial map', () => {
  expect(check({ action: { default_icon: icons } }).status).toBe(0);
  for (const default_icon of [icons[16], { ...icons, 32: undefined }, null]) {
    expect(check({ action: { default_icon } }).status).toBe(1);
  }
});

it('requires every declared extension and toolbar icon in the archive', () => {
  expect(check({ icons: { ...icons, 16: 'missing.png' } }).status).toBe(1);
  expect(check({ action: { default_icon: { ...icons, 64: 'missing.png' } } }).status).toBe(1);
});

it('reads the literal icon path even when it matches another file as a glob', () => {
  const path = 'icon/[1]6.png';
  const manifest = { icons: { ...icons, 16: path } };
  expect(check(manifest, 'not a PNG', path).status).toBe(1);
  const valid = PNG.sync.write(new PNG({ width: 16, height: 16 }));
  expect(check(manifest, valid, path).status).toBe(0);
});

it('rejects non-PNG files and icons with the wrong dimensions', () => {
  for (const path of ['manifest.json', icons[32]]) {
    expect(check({ icons: { ...icons, 16: path } }).status).toBe(1);
  }
});

it('rejects an RGB icon without an alpha channel', () => {
  const rgb = PNG.sync.write(new PNG({ width: 16, height: 16 }), { colorType: 2 });
  expect(check({}, rgb).status).toBe(1);
});

it('accepts only the exact permission set regardless of order', () => {
  expect(check({ permissions: [...permissions].reverse() }).status).toBe(0);
  expect(check({ permissions: [...permissions, 'tabs'] }).status).toBe(1);
  expect(check({ permissions: ['storage', 'scripting', 'storage'] }).status).toBe(1);
});

it('requires a top-frame YouTube MAIN script at document start', () => {
  for (const change of [
    { world: 'ISOLATED' },
    { run_at: 'document_idle' },
    { matches: ['<all_urls>'] },
    { all_frames: true },
    { js: ['missing.js'] },
  ]) {
    expect(check({ content_scripts: [{ ...youtube, ...change }] }).status).toBe(1);
  }
});

it('rejects filters that narrow the YouTube registration', () => {
  for (const filter of [
    { exclude_matches: ['https://www.youtube.com/watch*'] },
    { exclude_globs: ['*watch*'] },
    { include_globs: ['*shorts*'] },
  ]) {
    expect(check({ content_scripts: [{ ...youtube, ...filter }] }).status).toBe(1);
  }
});

it('rejects a second registration of the same script on other sites', () => {
  expect(
    check({ content_scripts: [youtube, { ...youtube, matches: ['<all_urls>'], all_frames: true }] })
      .status,
  ).toBe(1);
});
