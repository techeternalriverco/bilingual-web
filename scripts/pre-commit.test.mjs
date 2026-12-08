// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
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

function commit() {
  const result = spawnSync('git', ['commit', '-m', 'Test pre-commit'], {
    cwd: worktree,
    encoding: 'utf8',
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
  git(repo, 'add', 'biome.json');
  git(repo, 'commit', '--quiet', '-m', 'Initial configuration');
  git(repo, 'worktree', 'add', '--quiet', '--detach', worktree);

  const hook = join(project, '.githooks', 'pre-commit');
  if (existsSync(hook)) {
    mkdirSync(join(worktree, '.githooks'));
    copyFileSync(hook, join(worktree, '.githooks', 'pre-commit'));
  }
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

it('rejects a staged formatting violation without changing the file or index and accepts the re-staged fix', () => {
  symlinkSync(join(project, 'node_modules'), join(worktree, 'node_modules'), 'dir');
  stage(sourceFile, invalidSource);
  // An unstaged edit is already formatted, but it is not what Git will commit.
  writeFileSync(join(worktree, sourceFile), validSource);
  const stagedDiff = git(worktree, 'diff', '--cached');

  const rejected = commit();

  expect(rejected.status).not.toBe(0);
  expect(rejected.stderr).toContain(sourceFile);
  expect(rejected.stderr).toContain('pnpm lint:fix');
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

it('allows documentation and ignored tool metadata without dependencies', () => {
  stage('notes.md', '# Notes\n');
  stage('skills-lock.json', '{"lockfile":true}\n');
  stage('.agents/skill.json', '{"metadata":true}\n');

  const result = commit();

  expect(result.status, result.stderr).toBe(0);
});

it.each(['sample.ts', 'sample.css', 'sample.jsonc'])(
  'requires pnpm install before committing %s without dependencies',
  (file) => {
    stage(file, '');

    const result = commit();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('pnpm install');
  },
);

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
