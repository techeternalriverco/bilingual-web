Status: ready_for_planning
# YouTube caption parser

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/4`

## Problem Statement

YouTube serves captions as `json3` timed-event payloads that contain empty formatting events, line breaks, and irregular whitespace. Auto-generated English captions (ASR) arrive as fragmented short phrases without sentence grouping and with overlapping rolling-display durations, which would produce choppy and inaccurate translations if passed downstream verbatim. Downstream capture also needs a deterministic rule to choose an English track over non-English tracks and prefer manual English captions over auto-generated ones.

## Solution

Provide a deterministic English caption track selector and a `json3` caption parser that turns YouTube manual and auto-generated English payloads into clean, ordered, timestamped English cues. Manual payloads keep their natural cue boundaries while dropping empty events and normalizing whitespace; ASR payloads merge adjacent fragments into coherent sentence-level cues by terminal punctuation, speech pauses, and reasonable length and duration bounds without losing any words.

## User Stories

1. As a downstream YouTube caption capture feature, I want to select an English caption track with strict priority—manual English first, auto-generated English second, or an explicit unavailable result—so that manual captions are always preferred when present and non-English tracks are never selected.
2. As a downstream subtitle translation feature, I want manual English `json3` payloads parsed into clean, timestamped cues with empty events removed and whitespace normalized while keeping natural cue boundaries, so that manual captions remain faithful to their original timing and phrasing.
3. As a downstream subtitle translation feature, I want auto-generated English (ASR) `json3` payloads merged into sentence-coherent timestamped cues using terminal punctuation, speech pauses, and length and duration bounds with zero dropped words, so that ASR captions are suitable for accurate downstream translation.

## Implementation Decisions

- **English track selection contract.** Given a list of YouTube caption track descriptors (each carrying at least a BCP 47 `languageCode`, optional `kind` where `'asr'` indicates auto-generated captions, optional `vssId` where a leading `a.` also indicates auto-generated captions when `kind` is absent, optional `tlang`, and optional `baseUrl`), selection returns a discriminated result: either a selected track marked as `manual` or `asr`, or an explicit unavailable result indicating that no English caption track is available.
  - A track counts as English only when its `languageCode` is `en` or starts with `en-` (case-insensitive, e.g. `en`, `en-US`, `en-GB`, `en-orig`). Non-English tracks (such as `ja`, `ko`, `zh-TW`, `es`) and translated tracks (where either a non-empty `tlang` field or a non-empty `tlang` query parameter on `baseUrl` is present) are never selected.
  - Strict priority order:
    1. Manual English (non-ASR English track), preferring exact `en` over regional `en-*` variants and preserving input order on ties.
    2. Auto-generated English (ASR English track), preferring exact `en` over regional `en-*` variants and preserving input order on ties.
    3. Explicitly unavailable when neither exists (including an empty or missing track list).
- **Normalized cue contract.** Both manual and ASR parsing produce an ordered array of cues, each containing `{ startMs: number, endMs: number, text: string }`.
  - Every emitted cue has non-empty trimmed `text`, finite `startMs >= 0`, and `endMs >= startMs`.
  - Emitted cues are ordered with monotonically non-decreasing `startMs` (preserving input order for equal start times).
  - Invalid, non-object, or event-less `json3` payloads yield an empty cue list rather than throwing.
- **Manual English `json3` parsing contract.**
  - Reads timed events (`tStartMs`, optional `dDurationMs`, optional `segs` array of `{ utf8?, tOffsetMs? }` text segments).
  - Joins each event's segment strings, converts line breaks (`\r\n`, `\r`, `\n`) and whitespace runs into single spaces, and trims leading and trailing whitespace.
  - Drops events that lack a finite non-negative `tStartMs`, lack segments, or normalize to empty text (such as newline-only append events or whitespace-only events).
  - Preserves natural cue boundaries: manual events are not merged across adjacent events.
  - Preserves accurate timestamps: `startMs` is the event's `tStartMs`, and `endMs` is `tStartMs + dDurationMs` when `dDurationMs` is a positive finite number; when `dDurationMs` is missing or non-positive, `endMs` falls back to the next cue's `startMs` (if at least `startMs`) or `startMs` so timestamps stay accurate and valid.
- **Auto-generated English (ASR) `json3` merging contract.**
  - Applies the same event filtering and whitespace/line-break normalization as manual parsing, dropping empty or whitespace-only events before merging.
  - Merges adjacent non-empty fragments into coherent sentence-level cues separated by single spaces, flushing the current cue when any of the following boundaries is reached:
    1. **Terminal punctuation:** the current fragment ends with sentence-ending punctuation (`.`, `?`, or `!`, optionally followed by closing quotes or brackets).
    2. **Speech pause:** a genuine speech pause between adjacent fragments meets or exceeds the speech-pause threshold, splitting on real pauses even when YouTube ASR events carry overlapping rolling-display `dDurationMs`, without falsely splitting continuous speech.
    3. **Length or duration cap:** adding the next fragment would exceed a reasonable maximum character length or maximum cue duration for a single subtitle cue.
  - **Zero dropped words invariant:** concatenating the words of all emitted ASR cues equals the exact ordered sequence of words across all non-empty source events—no words are dropped, duplicated, or reordered, including when a single fragment alone exceeds the length or duration cap (it is emitted intact rather than truncated).
  - **Accurate monotonic timestamps invariant:** each merged cue's `startMs` equals the first merged fragment's start time and its `endMs` reflects the last merged fragment's end time, bounded so consecutive merged cues are monotonically ordered and never overlap (`cue[i].endMs <= cue[i + 1].startMs`, while maintaining `cue[i].endMs >= cue[i].startMs`).
- **Storage and isolation boundary.** All track selection and caption parsing logic is pure, stateless, and free of extension storage or network calls so it can be imported safely by content scripts without violating the content-script storage boundary.

## Testing Decisions

- Test external behaviour through representative manual English and auto-generated English (ASR) `json3` fixtures and caption track lists: verify empty/whitespace-only and segment-less events are omitted, line breaks and whitespace are normalized, timestamps remain monotonic and accurate, manual cues preserve natural boundaries, and ASR fragments merge into coherent cues by terminal punctuation, speech pause thresholds, and length/duration caps with zero dropped words.
- Verify track selection across lists containing (a) both manual `en`/`en-*` and ASR `en`, (b) ASR `en` only, (c) non-English tracks only, and (d) empty lists or translated tracks, confirming strict manual-first, ASR-second, unavailable-fallback priority.
- Prior art: existing pure-logic Vitest suites in the repository (such as language matching, post segmentation, and paragraph collection tests).
- Manual checks after merge: covered in `specs/2026-12-15/youtube-caption-capture.md` once the parser is wired into live Chrome caption capture on `www.youtube.com`.

## Out of Scope

- Intercepting `/api/timedtext` in the `MAIN` world, buffering captions per `videoId`, triggering player tracks on demand, SPA navigation reset, content-script invalidation cleanup, and `docs/behavior.md` documentation (covered by sibling Spec `specs/2026-12-15/youtube-caption-capture.md`).
- OpenRouter translation requests, subtitle translation prompts, and IndexedDB cache changes.
- YouTube player control bar button, bilingual subtitle overlay, and lookahead translation scheduling.
- Non-English source caption tracks (such as Japanese or Korean).
- YouTube Shorts and embedded YouTube iframes on third-party sites.
- Adding new Chrome extension permissions or host permissions.
