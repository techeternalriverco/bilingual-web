Status: ready_for_planning
# YouTube subtitle batch translation resilience

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/9`

## Problem Statement

On YouTube watch pages, bilingual subtitle translation currently submits up to 20 mid-sentence-fragmented captions per batch (along with up to 3 preceding context lines) and requires the model to reply with a strict bare JSON array of strings whose length matches the batch exactly. Any minor model deviation—merging two fragments, numbering or translating a preceding context line, echoing the `{"n", "text"}` input schema, or adding brief prose around the JSON—discards all 20 cues as `badResponse` (`Unexpected response from the model.`) with zero caching and zero automatic recovery. Clicking `Retry` then resends the exact same 20-cue batch verbatim and fails again.

## Solution

Make YouTube `subtitle` mode (`kind === 'subtitle'`) batch translation fault-tolerant while keeping webpage (`page` mode) translation completely unchanged:

- Ask the model for a JSON array of numbered objects `[{"n": number, "text": string}]` matching only the requested cue numbers `n`, never translating or numbering preceding captions or the video title.
- Parse `subtitle` replies tolerantly across Markdown code fences and surrounding prose, matching entries by `n` (`1..N`) while also accepting an exact-length bare JSON array of strings for backward compatibility, and caching and returning any valid non-empty cue translations even when other cues in the batch are omitted or invalid.
- Cap each submitted `subtitle` batch (both lookahead and manual `Retry`) at 10 cues while preserving the 180-second / 40-cue lookahead window.
- Perform at most one automatic recovery pass per cue per translation generation for `badResponse` multi-cue batches (splitting in half) and partially succeeding batches with omitted cue IDs (resending only the omitted cues), without ever auto-retrying other error types or looping on playback events.
- Update `docs/behavior.md` to match the new `subtitle` mode contract.

## User Stories

1. As a YouTube viewer using bilingual subtitles, I want `subtitle` translation requests to use numbered object alignment (`[{"n": number, "text": string}]`) with tolerant JSON extraction and partial recovery, so that minor model formatting deviations, surrounding prose, extra out-of-range items, or a few omitted cues do not discard the valid translations in a batch.
2. As a YouTube viewer using bilingual subtitles, I want each submitted subtitle batch (for both forward lookahead and manual `Retry`) to contain at most 10 cues within the existing 180-second / 40-cue lookahead window, so that fragmented spoken captions stay small enough for models to align reliably.
3. As a YouTube viewer using bilingual subtitles, I want a failed multi-cue `badResponse` batch to automatically split in half once and a partially translated batch to automatically resend only its omitted cues once (at most one automatic recovery attempt per cue per generation, and never for `invalidKey`, `insufficientCredits`, `rateLimited`, `http`, or `network` errors), so that transient alignment glitches recover automatically without entering a retry loop.
4. As a user translating regular webpages, I want webpage (`page` mode) prompts, strict response parsing, cache keys, batch sizing, and error UI to remain completely unchanged, and I want `docs/behavior.md` to accurately reflect the updated `subtitle` mode rules.

## Implementation Decisions

- **Subtitle prompt & output contract (`kind === 'subtitle'` only).**
  - Instruct the model to reply with a JSON array of numbered objects `[{"n": number, "text": string}]` matching only the input item numbers `n` (`1..N`).
  - Keep the context-only instruction forbidding translating, numbering, or returning the provided context (the video title and any included preceding captions), while continuing to omit the `Preceding captions` line (and not emitting the literal `Preceding captions` label) when no nonblank `context` lines are present.
  - Keep all existing `subtitle` prompt rules intact: source-language auto-detection, natural and concise spoken-caption translation for on-screen readability, target language naming, Taiwan Traditional Chinese (`zh-TW`) vocabulary and punctuation (`，。「」`), and omission of webpage link/emoji markers (`<aN>`, `<eN/>`) and line-break rules.
  - Leave `page` mode (`kind` omitted or `'page'`) prompt wording and output format completely unchanged.

- **Subtitle response parsing, partial recovery, and caching (`kind === 'subtitle'` only).**
  - Tolerate Markdown code fences and incidental prose before or after the JSON array by safely extracting the JSON array payload, without being confused by brackets or quotes inside translated cue strings.
  - When the extracted JSON array contains numbered objects (`{"n": number, "text": string}`), match entries by integer `n` in `1..N` back to the requested uncached cues. Ignore unknown or out-of-range `n` values, non-integer `n`, non-string or blank/whitespace-only `text`, and malformed elements. If the same valid `n` appears multiple times, keep the first valid non-empty translation for that `n`.
  - For backward compatibility, also accept an exact-length bare JSON array of strings (length `N`, optionally wrapped in code fences or incidental prose), mapping each non-empty string translation by position `1..N` and treating blank/whitespace-only strings as invalid/untranslated. Wrong-length bare string arrays (fewer or more than `N` items) are rejected rather than shifted.
  - When at least one requested uncached cue yields a valid non-empty string translation (`text.trim().length > 0`), write only those valid fresh translations to the cache, return cached hits combined with the valid fresh translations keyed by cue ID, and omit missing or invalid cue IDs from the returned response (writing nothing to cache for missing or invalid cues).
  - When no valid entries can be parsed at all for the requested uncached cues (for example, unparseable prose, non-array JSON, empty array, wrong-length string array, only out-of-range `n`, or only empty/non-string `text`), reject with `badResponse` and write nothing to cache.
  - Keep `subtitle` IndexedDB cache key derivation unchanged so existing cached subtitle entries remain compatible.
  - Keep `page` mode strict response parsing, cache key derivation, and cache isolation completely unchanged.
  - Preserve existing background settings guards (key check, target `en` skip, superseded target/model/removed-key empty reply, and key-replacement cached-hits-only reply omitting skipped cue IDs) without changing the `TranslateResponse` / `translateBatch` messaging contract.

- **YouTube subtitle batch sizing.**
  - Keep the existing forward lookahead window of 180 seconds and at most 40 active/upcoming cues.
  - Cap each submitted `subtitle` batch at **10 cues** instead of 20 cues for both normal lookahead and manual `Retry`.
  - Preserve existing title and preceding-context selection (up to 3 nonblank preceding English cue lines before the first cue of each submitted batch) across lookahead, automatic recovery, and manual `Retry`.

- **Bounded automatic recovery in YouTube subtitle scheduling.**
  - Track automatic recovery usage per cue per translation generation; resetting or stopping the scheduler (such as changing `targetLanguage` or `model`, or toggling subtitles OFF and back ON) starts a fresh generation and clears that tracking.
  - Each cue may undergo **at most one** automatic recovery attempt per translation generation before remaining untranslated cues are marked failed.
  - **Split recovery on multi-cue `badResponse`:** When a batch of more than 1 cue rejects with `badResponse`:
    - Any cue in the batch that already used its automatic recovery attempt in the current generation is marked failed with `badResponse`.
    - If eligible cues remain (and the player is not showing an ad), mark those eligible cues as having used their automatic recovery attempt and resend them automatically: split more than 1 eligible cue in half into two non-empty consecutive batches (for example, 10 → 5 + 5, 5 → 3 + 2 or 2 + 3), or resend a single remaining eligible cue alone.
    - A single-cue batch (`1` cue) that rejects with `badResponse` is never split or automatically retried; it is marked failed immediately.
  - **Missing-cue recovery on partial success:** When a batch resolves with at least one valid translation among its requested cues while omitting one or more requested cue IDs:
    - Render all returned translations immediately.
    - Any omitted cue that already used its automatic recovery attempt in the current generation is marked failed with `badResponse`.
    - Any omitted cues that have not yet used their automatic recovery attempt (when the player is not showing an ad) are marked as having used it and automatically resent once as a single batch in playback order, before marking any still-untranslated cues as failed.
    - A resolved reply with zero translations for the batch's cues (such as an empty `{}` reply when superseded or when an all-miss batch is skipped on key replacement) is not a partial success and triggers no automatic recovery; its cues are marked failed with `badResponse` as before so explicit manual `Retry` still works after key replacement. If a queued mixed batch (both cached hits and uncached misses) is skipped on key replacement and returns only its cached hits, the scheduler renders those hits and treats the omitted misses as a partial reply, triggering at most one automatic missing-cue recovery pass (which runs under the replacement key, never the superseded key).
  - **No automatic retry for other failures or playback events:** Never automatically retry `invalidKey`, `insufficientCredits`, `rateLimited`, `http`, or `network` failures; mark their cues failed immediately. Repeated `timeupdate` and `seeked` events never re-trigger recovery or enter a retry loop.
  - **Pending state, manual `Retry`, ads, and stale generations:**
    - Keep recovering cues marked pending while automatic recovery batches are in flight, and do not mark them failed until their recovery pass fails or omits them.
    - If automatic recovery spawns from a manual `Retry` batch, keep `Retry` disabled until all retry batches and their automatic recovery batches settle.
    - Do not start automatic recovery requests while `.html5-video-player.ad-showing` is present; mark remaining untranslated cues failed instead so no translation request runs during ads.
    - Ignore stale replies from an invalidated or reset generation; never render, record failures, or launch recovery from them.

- **Product documentation (`docs/behavior.md`).**
  - Update `YouTube bilingual subtitles` and `Background translation modes` in `docs/behavior.md` to replace the 20-cue subtitle batch limit, strict string-array subtitle reply requirement, and zero-auto-retry rule with the 10-cue subtitle batch limit (lookahead and manual `Retry`), numbered-object subtitle output (`[{"n": number, "text": string}]`) with tolerant extraction, backward-compatible exact-length string array parsing, partial recovery/caching, bounded one-time automatic split/missing-cue recovery for `badResponse`/missing IDs only, and the resulting key-replacement behavior (all-miss skipped batches remain failed for explicit `Retry`, while mixed batches returning cached hits recover omitted misses under the replacement key).
  - Keep the `badResponse` entry in `docs/behavior.md` (`Errors`) consistent with both `page` mode and `subtitle` mode without changing any documented `page` mode rule.

## Testing Decisions

- Test external, user- and caller-observable behavior rather than internal helper implementation details:
  - Verify `subtitle` translation requests instruct the model to reply with `[{"n": number, "text": string}]` for requested cues only while preserving language, Taiwan `zh-TW`, spoken-caption conciseness, and context-only rules; verify parsing handles numbered object arrays (including Markdown fences, surrounding prose, out-of-order `n`, brackets inside translated strings, and extra out-of-range `n`), backward-compatible exact-length bare string arrays, partial recovery (returning and caching only valid non-empty translations while leaving missing/invalid cues untranslated and uncached), and full rejection as `badResponse` with zero cache writes when no valid entries can be parsed.
  - Verify YouTube subtitle scheduling caps submitted batches at 10 cues for both forward lookahead and manual `Retry` within the 180-second / 40-cue window; splits a multi-cue `badResponse` batch in half for one automatic recovery attempt; automatically resends only omitted cue IDs once after a partially succeeding batch; never automatically retries any cue more than once per generation; never automatically retries single-cue `badResponse`, empty skipped replies, or `invalidKey`, `insufficientCredits`, `rateLimited`, `http`, or `network` failures; never loops on repeated `timeupdate`/`seeked` events; keeps `Retry` busy across spawned recovery batches; respects ads and generation resets; and updates existing scheduler expectations affected by the 10-cue limit and partial-recovery pass.
  - Verify existing `page` mode translation, strict parsing, and `page`/`subtitle` cache isolation behavior remain unchanged and green, `docs/behavior.md` matches the new contract, and `pnpm verify` exits with code 0.
- Prior art: existing Vitest suites covering the translation service, IndexedDB translation cache, YouTube subtitle scheduler, background message handling, and YouTube bilingual subtitle playback.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked extension in Chrome with a valid OpenRouter API key and a non-English target language (such as `zh-TW`).
  - **Check & expected evidence:** Open 1–2 uncached long English YouTube talks with mid-sentence-fragmented captions, enable bilingual subtitles, play and seek across multiple segments, confirm subtitles translate reliably without frequent `Unexpected response from the model.` errors, and record the tested video URLs and pass/fail notes on the issue.

## Out of Scope

- Any change to webpage (`page` mode) prompts, parser strictness, cache keys, batch sizing (20 paragraphs / 2,000 characters), or error UI.
- Any change to `subtitle` IndexedDB cache key derivation (existing cached subtitle entries remain compatible).
- Changing when the YouTube subtitle error bar is displayed relative to playback position (covered by a separate issue).
- Guarantees of zero model errors or specific latency targets.
