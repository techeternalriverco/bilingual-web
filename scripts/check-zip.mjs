// Verifies the zip built by `pnpm zip`: it exists and holds a Manifest V3 manifest.json
// with the permissions the extension needs. Run via `pnpm check:zip`.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const zips = readdirSync('.output').filter((name) => name.endsWith('-chrome.zip'));
if (zips.length !== 1) {
  throw new Error(`Expected one *-chrome.zip in .output/, found ${zips.length}`);
}

const manifest = JSON.parse(
  execFileSync('unzip', ['-p', `.output/${zips[0]}`, 'manifest.json'], { encoding: 'utf8' }),
);

const problems = [];
if (manifest.manifest_version !== 3) problems.push('manifest_version is not 3');
if (!manifest.permissions?.includes('storage')) problems.push('missing permission "storage"');
if (!manifest.host_permissions?.includes('https://openrouter.ai/*')) {
  problems.push('missing host permission "https://openrouter.ai/*"');
}

if (problems.length > 0) {
  console.error(`${zips[0]}: ${problems.join('; ')}`);
  process.exit(1);
}
console.log(`${zips[0]}: valid Manifest V3 zip`);
