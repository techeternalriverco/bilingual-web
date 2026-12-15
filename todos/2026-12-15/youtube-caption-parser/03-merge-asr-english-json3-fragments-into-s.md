Status: in_progress
# 03: Merge ASR English json3 fragments into sentences

**What to build:** A pure auto-generated English (ASR) `json3` caption parser that omits empty events, normalizes whitespace, and merges adjacent fragmented ASR cues into sentence-coherent timestamped cues using terminal punctuation, speech pauses, and length and duration bounds while preserving accurate monotonic timestamps and losing zero words.

**Source:** `specs/2026-12-15/youtube-caption-parser.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #3

**Blocked by:** 02

- [ ] Filters empty, whitespace-only, newline-only, and invalid events and normalizes line breaks and whitespace before merging ASR fragments.
- [ ] Merges adjacent non-empty ASR fragments separated by single spaces into sentence-level cues, splitting when a fragment ends with terminal punctuation (`.`, `?`, `!`, optionally followed by closing quotes or brackets), when a genuine speech pause meets or exceeds the speech-pause threshold (even when YouTube ASR events have overlapping rolling-display `dDurationMs`, without falsely splitting continuous speech), or when adding the next fragment would exceed reasonable character-length or cue-duration bounds.
- [ ] Preserves every word across all non-empty source events in exact order with zero dropped, duplicated, or reordered words, emitting single fragments that exceed length or duration bounds intact rather than truncating them.
- [ ] Computes accurate, monotonic, non-overlapping timestamps for merged cues (`startMs >= 0`, `startMs <= endMs`, and `cue[i].endMs <= cue[i + 1].startMs`) spanning from the first to last fragment in each merged cue.
- [ ] Automated tests with representative ASR English `json3` fixtures (including overlapping rolling-display durations, newline append events, punctuation boundaries, speech pauses, and long unpunctuated runs) verify sentence merging, timestamp monotonicity and accuracy, and zero dropped words.

**Validation:** Run `pnpm test -- <caption parser test files>` to verify track selection, manual parsing, and ASR sentence merging, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Validation results:** `pnpm test utils/youtube-*.test.ts` passed (12 tests). `pnpm compile` and `pnpm lint` passed. The file filter uses no standalone `--` because Vitest treats it as the end of option parsing and runs all files.
