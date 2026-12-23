// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const project = resolve(import.meta.dirname, '..');
const sourceFile = '-sample file.ts';
const validSource = 'export const sample = 1;\n';
const invalidSource = 'export const sample=1\n';
const legacyFile = 'legacy.ts';
const legacyComment = '/*\n * A legacy explanation.\n */\n';
let scratch;
let worktree;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
}

function stage(path, content) {
  const file = join(worktree, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  git(worktree, 'add', '--', path);
}

function commit(env = process.env) {
  const result = spawnSync('git', ['commit', '-m', 'Test pre-commit'], {
    cwd: worktree,
    encoding: 'utf8',
    env,
  });
  if (result.error) throw result.error;
  return result;
}

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'bilingual-web-hook-'));
  const repo = join(scratch, 'repo');
  worktree = join(scratch, 'worktree');
  mkdirSync(repo);
  git(repo, 'init', '--quiet', '--template=');
  git(repo, 'config', 'user.name', 'Hook test');
  git(repo, 'config', 'user.email', 'hook-test@example.invalid');
  git(repo, 'config', 'commit.gpgsign', 'false');
  git(repo, 'config', '--local', 'core.hooksPath', '.githooks');
  copyFileSync(join(project, 'biome.json'), join(repo, 'biome.json'));
  writeFileSync(join(repo, legacyFile), legacyComment + validSource);
  symlinkSync(legacyFile, join(repo, 'linked.ts'));
  git(repo, 'add', 'biome.json', legacyFile, 'linked.ts');
  git(repo, 'commit', '--quiet', '-m', 'Initial configuration');
  git(repo, 'worktree', 'add', '--quiet', '--detach', worktree);

  mkdirSync(join(worktree, '.githooks'));
  for (const file of ['pre-commit', 'check-js-comments.mjs']) {
    copyFileSync(join(project, '.githooks', file), join(worktree, '.githooks', file));
  }
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

it('rejects a staged formatting violation without changing the file or index and accepts the re-staged fix', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage(sourceFile, invalidSource);
  writeFileSync(join(worktree, sourceFile), validSource);
  const stagedDiff = git(worktree, 'diff', '--cached');

  const rejected = commit();

  expect(rejected.status).not.toBe(0);
  expect(rejected.stderr).toContain(sourceFile);
  expect(rejected.stderr).toContain('bun run lint:fix');
  expect(readFileSync(join(worktree, sourceFile), 'utf8')).toBe(validSource);
  expect(git(worktree, 'diff', '--cached')).toBe(stagedDiff);

  git(worktree, 'add', '--', sourceFile);
  const accepted = commit();
  expect(accepted.status, accepted.stderr).toBe(0);
});

it('ignores unstaged violations even when they are in the same file as staged code', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage(sourceFile, validSource);
  writeFileSync(join(worktree, sourceFile), invalidSource);
  writeFileSync(join(worktree, 'untracked.ts'), invalidSource);

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
  expect(git(worktree, 'show', `HEAD:${sourceFile}`)).toBe(validSource);
  expect(readFileSync(join(worktree, sourceFile), 'utf8')).toBe(invalidSource);
});

it.each([
  ['-sample file.ts', '// Explain the sample.'],
  ['sample.tsx', '// Explain the sample.'],
  ['sample.js', '/* Explain the sample. */'],
  ['sample.jsx', '/** Explain the sample. */'],
  ['sample.mjs', '// Explain the sample.'],
  ['sample.cjs', '/* Explain the sample. */'],
  ['sample.mts', '/** Explain the sample. */'],
  ['sample.cts', '// Explain the sample.'],
])(
  'rejects the staged comment in %s without changing the working tree or index',
  (file, comment) => {
    symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
    const source = "const label = '範例 🧪';\n";
    stage(file, `${source}${comment}\n`);
    writeFileSync(join(worktree, file), source);
    const stagedDiff = git(worktree, 'diff', '--cached');

    const rejected = commit();

    expect(rejected.status).not.toBe(0);
    expect(rejected.stderr).toContain(`${file}:2: ${comment}`);
    expect(readFileSync(join(worktree, file), 'utf8')).toBe(source);
    expect(git(worktree, 'diff', '--cached')).toBe(stagedDiff);
  },
);

it('accepts a staged code edit next to a legacy comment and ignores an unstaged comment', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  const staged = `${legacyComment}export const sample = 2;\n`;
  stage(legacyFile, staged);
  const unstaged = `${staged}// Explain the sample.\n`;
  writeFileSync(join(worktree, legacyFile), unstaged);

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
  expect(git(worktree, 'show', `HEAD:${legacyFile}`)).toBe(staged);
  expect(readFileSync(join(worktree, legacyFile), 'utf8')).toBe(unstaged);
});

it('rejects a newly added line inside a legacy block comment', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage(
    legacyFile,
    legacyComment.replace(' */', ' * A newly added explanation.\n */') + validSource,
  );

  const result = commit();

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(
    `${legacyFile}:1: /* * A legacy explanation. * A newly added explanation. */`,
  );
});

it('rejects a comment after JSX in a .js file accepted by Biome', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage('sample.js', 'export const sample = <div />;\n// Explain the JSX.\n');

  const result = commit();

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('sample.js:2: // Explain the JSX.');
});

it('does not treat unchanged comments in a staged rename as new lines', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  git(worktree, 'mv', legacyFile, 'moved.ts');

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
});

it('checks the staged source when a file replaces a symlink', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  rmSync(join(worktree, 'linked.ts'));
  stage('linked.ts', `${validSource}// Explain the new source.\n`);

  const result = commit();

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('linked.ts:2: // Explain the new source.');
});

it('accepts URL strings, shebangs and the allowed linter and compiler directives', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage('script.mjs', "#!/usr/bin/env node\nexport const url = 'https://example.com';\n");
  stage(
    'biome.ts',
    '// biome-ignore lint/suspicious/noDoubleEquals: fixture\nexport const equal = (a: number, b: string) => a == b;\n',
  );
  stage(
    'biome-all.ts',
    '// biome-ignore-all lint/suspicious/noDoubleEquals: fixture\nexport const equal = (a: number, b: string) => a == b;\n',
  );
  stage(
    'biome-range.ts',
    '// biome-ignore-start lint/suspicious/noDoubleEquals: fixture\nexport const equal = (a: number, b: string) => a == b;\n// biome-ignore-end lint/suspicious/noDoubleEquals: fixture\n',
  );
  stage(
    'directives.ts',
    [
      '/// <reference types="node" />',
      '// @ts-check',
      '// @ts-nocheck',
      '// @ts-expect-error: fixture',
      '// @ts-ignore: fixture',
      '// @vitest-environment node',
      '/* eslint no-alert: off */',
      '/* eslint-disable no-alert */',
      '/* eslint-enable no-alert */',
      '// eslint-disable-next-line no-alert',
      '// eslint-disable-line no-alert',
      '/* v8 ignore next */',
      '/* c8 ignore next */',
      '/* istanbul ignore next */',
      '/* vite-ignore */',
      '/* @vite-ignore */',
      '/* @__PURE__ */',
      '/* #__PURE__ */',
      '/* @__NO_SIDE_EFFECTS__ */',
      '/* #__NO_SIDE_EFFECTS__ */',
      validSource,
    ].join('\n'),
  );

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
});

it('allows documentation and ignored tool metadata without dependencies', () => {
  stage('notes.md', '# Notes\n');
  stage('bun.lock', '{"lockfileVersion":2,}\n');
  stage('bunfig.toml', '[install]\nlinker = "isolated"\n');
  stage('skills-lock.json', '{"lockfile":true}\n');
  stage('.agents/skill.json', '{"metadata":true}\n');
  stage('.agents/skill.js', '// Ignored tool source.\n');
  stage('fixture.sh', '# A shell comment.\n');

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
});

it.each([
  ['sample.ts', 'oxc-parser'],
  ['sample.css', 'biome'],
  ['sample.jsonc', 'biome'],
])('requires bun install before committing %s without %s', (file, dependency) => {
  stage(file, '');

  const result = commit();

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(dependency);
  expect(result.stderr).toContain('bun install');
});

it('allows CSS and JSONC comments with Biome installed but without oxc-parser', () => {
  const bin = join(worktree, 'node_modules', '.bin');
  mkdirSync(bin, { recursive: true });
  symlinkSync(join(project, 'node_modules', '.bin', 'biome'), join(bin, 'biome'));
  stage('style.css', '/* A stylesheet comment. */\n');
  stage('config.jsonc', '{\n  // A config comment.\n  "sample": true\n}\n');

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
});

it('prints a Node.js install hint when committing staged TypeScript without Node.js', () => {
  const path = join(scratch, 'bin');
  mkdirSync(path);
  for (const command of ['bash', 'git']) {
    const executable = execFileSync('bash', ['-c', 'command -v "$1"', 'bash', command], {
      encoding: 'utf8',
    }).trim();
    symlinkSync(executable, join(path, command));
  }
  stage(sourceFile, validSource);

  const result = commit({ ...process.env, PATH: path });

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('install Node.js');
  expect(result.stderr).toContain('bun install');
});

it('enforces React-domain lint rules when package.json is in the index but unstaged', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  copyFileSync(join(project, 'package.json'), join(worktree, 'package.json'));
  git(worktree, 'add', 'package.json');
  const setupCommit = commit();
  expect(setupCommit.status, setupCommit.stderr).toBe(0);

  stage(
    'components/Sample.tsx',
    "import { useEffect } from 'react';\n\nexport function Sample({ value }: { value: string }) {\n  useEffect(() => {\n    console.log(value);\n  }, []);\n  return <div>{value}</div>;\n}\n",
  );

  const rejected = commit();

  expect(rejected.status).not.toBe(0);
  expect(rejected.stderr).toContain('useExhaustiveDependencies');
});
