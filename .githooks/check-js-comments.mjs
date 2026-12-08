import { execFileSync } from 'node:child_process';

const allowedDirectives = [
  /^biome-ignore(?:-(?:all|start|end))?(?=\s|$)/,
  /^eslint-(?:disable|enable)(?:-(?:next-line|line))?(?=\s|$)/,
  /^eslint\s/,
  /^@ts-(?:expect-error|ignore|nocheck|check)(?=\s|:|$)/,
  /^@vitest-environment(?=\s|$)/,
  /^(?:v8|c8|istanbul)\s+ignore(?=\s|$)/,
  /^@?vite-ignore(?=\s|$)/,
  /^[@#]__(?:PURE|NO_SIDE_EFFECTS)__(?=\s|$)/,
];

function isAllowed(comment, source) {
  if (comment.start === 0 && source.startsWith('#!')) return true;
  if (comment.type === 'Line' && /^\/\s*<reference\s/.test(comment.value)) return true;
  return allowedDirectives.some((pattern) => pattern.test(comment.value.trim()));
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function stagedBlobs() {
  const fields = git(
    'diff',
    '--cached',
    '--raw',
    '--no-abbrev',
    '--find-renames',
    '--diff-filter=ACMRT',
    '-z',
  ).split('\0');
  const blobs = new Map();
  for (let i = 0; i < fields.length - 1; ) {
    const [, mode, before, after, status] = fields[i++].split(' ');
    if (status.startsWith('R') || status.startsWith('C')) i++;
    blobs.set(fields[i++], { mode, before, after, status });
  }
  return blobs;
}

function addedRanges({ before, after, status }) {
  if (status === 'A' || status === 'T') return [{ start: 1, end: Infinity }];
  if (before === after) return [];

  const diff = git(
    'diff',
    '--unified=0',
    '--inter-hunk-context=0',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '--text',
    before,
    after,
    '--',
  );
  return Array.from(diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm), (match) => {
    const start = Number(match[1]);
    return { start, end: start + Number(match[2] ?? 1) };
  }).filter(({ start, end }) => end > start);
}

function lineStarts(source) {
  return [0, ...Array.from(source.matchAll(/\n/g), ({ index }) => index + 1)];
}

function lineAt(starts, offset) {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (starts[mid] <= offset) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

async function loadParser() {
  try {
    const { parseSync } = await import('oxc-parser');
    return parseSync;
  } catch (error) {
    console.error(`pre-commit: could not load oxc-parser: ${error.message}`);
    console.error('pre-commit: run pnpm install to check staged JS/TS files.');
    process.exit(1);
  }
}

const parseSync = await loadParser();
const blobs = stagedBlobs();
for (const file of process.argv.slice(2)) {
  const staged = blobs.get(file);
  if (!staged) throw new Error(`Could not find staged blob for ${file}.`);
  if (!staged.mode.startsWith('100')) continue;
  const ranges = addedRanges(staged);
  if (ranges.length === 0) continue;

  const source = git('cat-file', 'blob', staged.after);
  const options = /\.[cm]?js$/.test(file) ? { lang: 'jsx' } : undefined;
  const { comments } = parseSync(file, source, options);
  const starts = lineStarts(source);
  for (const comment of comments) {
    const first = lineAt(starts, comment.start);
    const last = lineAt(starts, comment.end - 1);
    if (!ranges.some(({ start, end }) => first < end && last >= start)) continue;
    if (isAllowed(comment, source)) continue;

    const snippet = source.slice(comment.start, comment.end).replace(/\s+/g, ' ').trim();
    console.error(
      `${file}:${first}: ${snippet.length > 80 ? `${snippet.slice(0, 77)}...` : snippet}`,
    );
    process.exitCode = 1;
  }
}
if (process.exitCode === 1) {
  console.error('pre-commit: remove disallowed comments and re-stage the files.');
}
