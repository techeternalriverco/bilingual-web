import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const zips = readdirSync('.output').filter((name) => name.endsWith('-chrome.zip'));
if (zips.length !== 1) {
  throw new Error(`Expected one *-chrome.zip in .output/, found ${zips.length}`);
}

const manifest = JSON.parse(
  execFileSync('unzip', ['-p', `.output/${zips[0]}`, 'manifest.json'], { encoding: 'utf8' }),
);

const problems = [];
if (manifest.manifest_version !== 3) problems.push('manifest_version is not 3');
const packageVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (manifest.version !== packageVersion) {
  problems.push(
    `manifest version "${manifest.version}" does not match package.json version "${packageVersion}"`,
  );
}
const permissions = ['storage', 'scripting', 'activeTab'];
if (
  !Array.isArray(manifest.permissions) ||
  manifest.permissions.length !== permissions.length ||
  !permissions.every((permission) => manifest.permissions.includes(permission))
) {
  problems.push('permissions must be exactly storage, scripting and activeTab');
}
if (JSON.stringify(manifest.host_permissions) !== JSON.stringify(['https://openrouter.ai/*'])) {
  problems.push('host_permissions must be exactly ["https://openrouter.ai/*"]');
}
const entries = execFileSync('unzip', ['-Z1', `.output/${zips[0]}`], { encoding: 'utf8' }).split(
  '\n',
);

function checkIcons(name, icons) {
  if (
    !icons ||
    typeof icons !== 'object' ||
    Array.isArray(icons) ||
    ![16, 32, 48, 128].every((size) => icons[size])
  ) {
    problems.push(`${name} must declare 16, 32, 48 and 128 pixel icons`);
    return;
  }
  for (const [size, path] of Object.entries(icons)) {
    if (!entries.includes(path)) {
      problems.push(`missing ${name}[${size}] file "${path}"`);
      continue;
    }
    try {
      const literalPattern = path.replace(/[\\*?[]/g, '\\$&');
      const png = PNG.sync.read(
        execFileSync('unzip', ['-p', `.output/${zips[0]}`, literalPattern]),
      );
      if (png.colorType !== 6 || png.depth !== 8) {
        problems.push(`${name}[${size}] must be an 8-bit RGBA PNG`);
      }
      if (String(png.width) !== size || png.height !== png.width) {
        problems.push(`${name}[${size}] must be ${size}×${size}`);
      }
    } catch {
      problems.push(`invalid PNG for ${name}[${size}]: "${path}"`);
    }
  }
}

checkIcons('icons', manifest.icons);
if (manifest.action?.default_icon !== undefined) {
  checkIcons('action.default_icon', manifest.action.default_icon);
}

const youtube = 'content-scripts/youtube.js';
const registrations =
  manifest.content_scripts?.filter((script) => script.js?.includes(youtube)) ?? [];
const [script] = registrations;
if (
  !entries.includes(youtube) ||
  registrations.length !== 1 ||
  script.world !== 'MAIN' ||
  script.run_at !== 'document_start' ||
  script.all_frames ||
  script.exclude_matches?.length ||
  script.exclude_globs?.length ||
  script.include_globs ||
  JSON.stringify(script.matches) !== JSON.stringify(['https://www.youtube.com/*'])
) {
  problems.push(
    'expected exactly one unfiltered top-frame YouTube MAIN content script at document_start',
  );
}
if (!entries.includes('content-scripts/content.js')) {
  problems.push('missing content script "content-scripts/content.js"');
}

if (entries.includes('content-scripts/content.js')) {
  const content = execFileSync(
    'unzip',
    ['-p', `.output/${zips[0]}`, 'content-scripts/content.js'],
    { encoding: 'utf8' },
  );
  if (
    !content.includes('@license Lucide languages icon') ||
    !content.includes('Copyright (c) 2026 Lucide Icons and Contributors') ||
    !content.includes('Permission to use, copy, modify, and/or distribute') ||
    !content.includes('OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.')
  ) {
    problems.push('missing Lucide languages ISC license notice in content script');
  }
}

if (problems.length > 0) {
  console.error(`${zips[0]}: ${problems.join('; ')}`);
  process.exit(1);
}
console.log(`${zips[0]}: valid Manifest V3 zip`);
