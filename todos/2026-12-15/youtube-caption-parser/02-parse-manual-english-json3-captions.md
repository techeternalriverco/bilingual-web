Status: in_progress
# 02: Parse manual English json3 captions

**What to build:** A pure manual English `json3` caption parser that converts YouTube timed-event payloads into clean, ordered, timestamped English cues while dropping empty events, normalizing line breaks and whitespace, and preserving natural cue boundaries and accurate timestamps.

**Source:** `specs/2026-12-15/youtube-caption-parser.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #2

**Blocked by:** 01

- [ ] Parses `json3` payloads containing `events` with `tStartMs`, optional `dDurationMs`, and optional `segs` (`{ utf8?, tOffsetMs? }`), returning an ordered array of `{ startMs, endMs, text }` cues.
- [ ] Joins each event's segment strings, normalizes line breaks (`\r\n`, `\r`, `\n`) and whitespace runs to single spaces, trims leading and trailing whitespace, and omits events with missing/invalid `tStartMs`, missing segments, or empty/whitespace-only normalized text.
- [ ] Preserves natural cue boundaries for manual captions without merging across adjacent events.
- [ ] Produces finite timestamps with `startMs >= 0`, `endMs >= startMs` (using `tStartMs + dDurationMs` when `dDurationMs` is positive and finite, otherwise falling back to the next cue's `startMs` when at least `startMs` or `startMs`), and monotonically non-decreasing `startMs` (preserving input order on equal start times).
- [ ] Returns an empty cue array rather than throwing for invalid, non-object, or event-less payloads, and stays free of extension storage or network calls.
- [ ] Automated tests with representative manual English `json3` fixtures verify empty-event omission, whitespace/newline normalization, natural boundary preservation, invalid-payload handling, and monotonic accurate timestamps.

**Validation:** Run `pnpm test -- <new caption parser test file>` to verify manual `json3` parsing against representative fixtures, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Validation results:** `pnpm test utils/youtube-captions.test.ts` passed (3 tests). `pnpm compile` and `pnpm lint` passed. The file filter uses no standalone `--` because Vitest treats it as the end of option parsing and runs all files.
