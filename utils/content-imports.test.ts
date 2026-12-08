import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('../{entrypoints,utils}/**/*.{ts,tsx}', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const moduleUrl = import.meta.url;
const root = new URL('../', moduleUrl);
const storageSettings = new URL('utils/settings.ts', root).href;
const files = new Map(
  Object.entries(sources).map(([path, source]) => [new URL(path, import.meta.url).href, source]),
);

/** Walk local runtime imports/re-exports, without following erased type-only edges. */
function storageImports(
  entry: string,
  read = (path: string): string => {
    const source = files.get(path);
    if (source === undefined) throw new Error(`Cannot inspect ${path}`);
    return source;
  },
): string[] {
  const seen = new Set<string>();
  const violations: string[] = [];
  function walk(file: string) {
    if (seen.has(file)) return;
    seen.add(file);
    const source = read(file);
    // Import/export declarations end at their module string; clauses may span several lines.
    const declarations = source.matchAll(
      /\b(?:import|export)\s+(?!type\b)([^;'"`]*?)\s+from\s*['"]([^'"]+)['"]/g,
    );
    const edges: { specifier: string; storage: boolean }[] = [];
    for (const [, clause, specifier] of declarations) {
      const named = clause!.match(/^\s*\{([\s\S]*)\}\s*$/);
      const values = named?.[1]
        ?.split(',')
        .map((part) => part.trim())
        .filter((part) => part && !/^type\s/.test(part));
      if (values && !values.length) continue;
      edges.push({
        specifier: specifier!,
        storage: !values || values.some((part) => /^storage(?:\s|$)/.test(part)),
      });
    }
    // Side-effect imports and literal dynamic imports are runtime edges too.
    for (const [, specifier] of source.matchAll(/\bimport\s*(?:\(\s*)?['"]([^'"]+)['"]/g)) {
      edges.push({ specifier: specifier!, storage: true });
    }
    for (const { specifier, storage } of edges) {
      if (
        (specifier === '#imports' && storage) ||
        specifier === 'wxt/utils/storage' ||
        specifier === '@wxt-dev/storage'
      ) {
        violations.push(`${file}: ${specifier}`);
      }
      if (!specifier.startsWith('.') && !specifier.startsWith('@/')) continue;
      const target = new URL(
        specifier.startsWith('@/') ? specifier.slice(2) : specifier,
        specifier.startsWith('@/') ? root : file,
      ).href;
      const path = /\.tsx?$/.test(target) ? target : `${target}.ts`;
      if (path === storageSettings) violations.push(`${file}: ${specifier}`);
      else walk(path);
    }
  }
  walk(entry);
  return violations;
}

describe('content script storage boundary', () => {
  it.each([
    "import { storage } from '#imports';",
    "import { storage as local } from '#imports';",
    "import * as imports from '#imports';",
    "import { storage } from 'wxt/utils/storage';",
    "import { storage } from '@wxt-dev/storage';",
    "import { getSettings } from '@/utils/settings';",
    "export { getSettings } from './settings';",
    "import('./settings');",
  ])('detects a transitive storage edge: %s', (edge) => {
    const entry = new URL('utils/entry.ts', root).href;
    const bridge = new URL('utils/bridge.ts', root).href;
    const fixture = new Map([
      [entry, "import './bridge';"],
      [bridge, edge],
    ]);
    expect(storageImports(entry, (path) => fixture.get(path)!)).toHaveLength(1);
  });

  it('ignores type-only declarations and named type imports and re-exports', () => {
    const entry = new URL('utils/entry.ts', root).href;
    expect(
      storageImports(
        entry,
        () => `
      import type { Settings } from './settings';
      import { type Settings } from './settings';
      export type { Settings } from './settings';
      export { type Settings } from './settings';
    `,
      ),
    ).toEqual([]);
  });

  it('has no runtime path to extension storage', () => {
    expect(storageImports(new URL('entrypoints/content.ts', root).href)).toEqual([]);
  });
});
