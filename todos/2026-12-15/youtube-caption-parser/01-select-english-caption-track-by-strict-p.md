Status: in_progress
# 01: Select English caption track by strict priority

**What to build:** A pure, stateless English caption track selector that inspects a list of YouTube caption track descriptors and returns either the highest-priority English track (manual English first, auto-generated English second) or an explicit unavailable result when no English caption track exists.

**Source:** `specs/2026-12-15/youtube-caption-parser.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #1

**Blocked by:** None (can start immediately)

- [ ] Accepts YouTube caption track descriptors carrying `languageCode`, optional `kind` (`'asr'` for auto-generated captions), optional `vssId` (leading `a.` also indicates ASR when `kind` is absent), optional `tlang`, and optional `baseUrl`.
- [ ] Matches English tracks strictly by `languageCode` equal to `en` or starting with `en-` (case-insensitive), excluding non-English languages (e.g. `ja`, `ko`, `zh-TW`, `es`, `eng`) and translated tracks (non-empty `tlang` field or non-empty `tlang` query parameter on `baseUrl`).
- [ ] Applies strict priority: manual English first (preferring exact `en` over `en-*` and preserving input order on ties), auto-generated English (ASR) second (preferring exact `en` over `en-*` and preserving input order on ties), and returns a discriminated unavailable result when no English track is available (including empty or missing lists).
- [ ] Remains pure and free of extension storage or network imports so content scripts can import it without violating the storage boundary.
- [ ] Automated tests verify track lists containing (a) both manual `en`/`en-*` and ASR `en`, (b) ASR `en` only, (c) non-English tracks only, and (d) empty lists and translated (`tlang`) tracks.

**Validation:** Run `pnpm test -- <new track-selection test file>` to verify English track selection priority and exclusions, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Validation results:** `pnpm test utils/youtube-tracks.test.ts` passed (3 tests). `pnpm compile` and `pnpm lint` passed. The file filter uses no standalone `--` because Vitest treats it as the end of option parsing and runs all files.
