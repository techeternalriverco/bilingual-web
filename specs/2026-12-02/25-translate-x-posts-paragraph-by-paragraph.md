Status: ready_for_planning
# Translate X posts paragraph by paragraph

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md`

## Problem Statement

On X, a post with several paragraphs gets one block of translation under the whole post, so in bilingual mode the reader has to match paragraphs by eye between the original at the top and the translation at the bottom. Web pages and X Articles already show each paragraph followed by its own translation. The cause is structural: X renders a post body as one `pre-wrap` element whose inline spans separate paragraphs only by blank lines, often inside one text node, and the extension treats the whole post as one unit, sends it as one paragraph, and appends one translation as its last child.

## Solution

Each X post whose text has two or more paragraphs (separated by blank lines) is translated paragraph by paragraph. Each paragraph segment is sent as its own paragraph, so alignment never depends on the model keeping blank lines. Instead of touching X's own text nodes, the extension hides the post's original content with an attribute and CSS and appends one extension-owned bilingual copy inside the post: for each segment, in order, the original paragraph (with working links, @mentions and emoji) followed by its translation. Translation-only mode shows only the translations, one per paragraph. Restore removes the copy and the attribute, so the post is exactly as before. When X replaces the post's text, as "Show more" does, the copy is rebuilt from the new text. Single-paragraph posts and X Articles look and behave as in 0.8.0.

## User Stories

1. As an X reader in bilingual mode, I want each paragraph of a long post followed by its own translation, so that I can read original and translation side by side.
2. As an X reader, I want the paragraphs in the same order as the original, so that the post reads naturally.
3. As an X reader, I want every translation under its own paragraph even when the model drops or adds blank lines, so that the layout never drifts.
4. As an X reader, I want line breaks inside one paragraph kept in both the original and its translation, as today, so that lists of lines inside a paragraph still read well.
5. As an X reader, I want @mentions, #hashtags, $cashtags and URLs in the original paragraphs to stay links to their usual targets, so that I can still follow them.
6. As an X reader, I want links in each translation kept as links, in their original color, as today, so that translations stay usable.
7. As an X reader, I want emoji in the original paragraphs and translations kept, so that the tone stays.
8. As an X reader, I want to select and copy the original and translated text, so that I can quote it.
9. As an X reader in translation-only mode, I want only the translated paragraphs, in order, so that the post reads in my language.
10. As an X reader in translation-only mode, I want a paragraph that needed no translation (for example a URL-only line) to still show its original, so that nothing disappears.
11. As an X reader, I want the grey and dashed-underline styles on every paragraph translation, so that styles behave as on other pages.
12. As an X reader, I want a spinner under a paragraph while it waits and an inline error with Retry under a paragraph that failed, so that one failed paragraph does not hide the others.
13. As an X reader, I want a post that is already in my language left as it is, so that nothing changes on posts I can read.
14. As an X reader, I want to click "Show more" on a long post and see the bilingual view rebuilt for the full text, with no duplicated or missing paragraph.
15. As an X reader, I want restore to put every post back exactly as it was, so that the extension leaves no trace.
16. As an X reader, I want multi-paragraph posts translated paragraph by paragraph on the timeline, profiles, single-post pages, replies and quoted posts, so that every place reads the same.
17. As an X reader, I want single-paragraph posts to look exactly as today, so that short posts do not change.
18. As an X reader, I want X Articles to keep their current paragraph-by-paragraph translation, so that nothing regresses there.
19. As an X reader, I want posts translated as they approach the viewport, as today, so that I do not pay for posts I never see.
20. As an X reader, I want paragraphs I have already translated served from the cache, so that rereading costs nothing.
21. As an X reader, I want hover translation on a post to keep working at least as well as today, so that on-demand translation still helps.
22. As a maintainer, I want tests built from a live new-X multi-paragraph post, so that they catch what the real site does.
23. As a maintainer, I want `docs/behavior.md` to describe the paragraph-by-paragraph X post behaviour, so that later work keeps it.

## Implementation Decisions

- **Size.** Estimated at 5 Tickets: segmenter and fixture; per-segment requests, the copy in bilingual mode, and restore; hiding originals, translation-only mode and styles; per-segment spinner, error and Retry; change detection ("Show more"), hover and docs.

- **Live markup.** Captured on 2026-12-02 from https://x.com/mvanhorn/status/2127495216013922630 in Lester's logged-in session, classes, styles, ids and media stripped: `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.fixture.html`. The post text is one `div[dir="auto"][lang="en"]` (computed `white-space: pre-wrap`) whose direct children are 13 inline `span`s, some wrapping `@mention` `a` elements. Paragraphs are separated only by `\n\n` inside span text nodes (10 blank-line runs, each exactly `\n\n`, so 11 paragraphs; 6 links, all @mentions; 0 `<br>`); a boundary can fall in the middle of one text node. On the live timeline, "Show more" is a `button` inside the post-text element, after the text and a whitespace-only text node (`utils/testing/x-new-timeline.html`); clicking it expands the text in place in the same element (100 to 1139 characters) and removes the button.
- **Which units.** Paragraph segmentation applies to X post-text units only, in both the new markup (`article [dir="auto"][lang]`) and the old (`[data-testid="tweetText"]`). X Article titles and body blocks are untouched and keep 0.8.0 behaviour.
- **Segments.** A post's collected paragraph text (own text with `<aN>` and `<eN/>` markers and `\n` line breaks, as collected today) is split at every run of one or more blank lines into segments, in order. A boundary is never placed inside an open link marker. Single line breaks stay inside their segment. A post with one segment is not segmented and keeps today's single translation, appended as the unit's last child. Each segment keeps the marker ids it contains and the post's inline items, so links and emoji resolve as today.
- **Requests.** Language detection stays per post: a post in the target language sends nothing. Otherwise each segment with own text is sent as its own paragraph, with its own id, through the existing batcher and cache. A segment with no own text (only markers or emoji) is not sent. A segment's reply is compared and shown on its own: an unchanged reply shows nothing under that segment; a missing reply or failed request shows that segment's inline error with Retry, which re-sends that segment only. The page-run, viewport, and handled-paragraph rules keep working per post: a post is registered, observed, and handled once.
- **The bilingual copy.** When the first segment of a post shows a spinner, an error, or a translation that differs, the extension:
  1. marks the post-text element with a new extension attribute, and
  2. inserts one extension-owned element (the copy) into the post-text element: immediately before the first excluded child that follows the post's text (such as X's "Show more" button), or as the last child when there is none. The copy holds, for each segment in order, the segment's original text rendered from its markers (cloned links with their `href` and original color, emoji images, line breaks) followed by that segment's spinner, error, or translation.

  The attribute plus the injected stylesheet hide every original child of the post-text element except the copy and excluded content (the paragraph exclusions and the site's `excludedSelector`), in both display modes, so "Show more" stays visible after the text and still works through X's own listener. X's own nodes are never edited, moved, wrapped, split, or removed. If the post-text element has a direct child text node with non-whitespace content (which the stylesheet cannot hide), that post is not segmented and keeps today's single translation; whitespace-only text nodes do not block segmentation. The copy carries an attribute in the excluded set, so it is never collected, never counts as post text for language checks or change detection, and is ignored by hover. Whenever no segment of a post shows a spinner, an error, or a differing translation any more (for example, every reply came back unchanged after the spinner appeared, including after Retry), the copy and the post attribute are removed and the post looks exactly as in 0.8.0, with no translated or unit attributes left; its segments still count as handled.
- **Display modes and styles.** Bilingual: each original segment followed by its translation, with the existing blank-line spacing between a paragraph and its translation, and one blank line between one segment's group and the next, matching X's own paragraph gap. Translation-only: one blank line between consecutive segments too; inside the copy only translations, spinners and errors are shown; a segment with no differing translation shows its original segment instead. The grey and dashed-underline styles apply to every segment translation. Mode and style changes apply live, as today.
- **Change detection.** The existing X change detection keeps working per post: when X replaces the post's text (for example "Show more"), the copy and the attribute are removed and the post is re-collected and re-segmented from the new text; unchanged segments come from the cache. The copy's own insertion and updates never trigger change detection.
- **Restore.** Restore removes every copy and the new attribute along with everything else the session inserted, so `body.innerHTML` is byte-for-byte what it was before translation.
- **Hover.** Hover over a multi-paragraph post translates it through the same segmented path; the Brief only requires it to be no worse than today.
- **Unchanged.** Translation requests format, prompts, models, the cache key (the text of each sent paragraph), the OpenRouter key flow, the popup, X Articles, and generic web pages.
- **Docs.** `docs/behavior.md`: Site content and Paragraphs (an X post with two or more paragraphs is split at blank lines into segments, each sent as its own paragraph; the "Show more" visibility rule now holds in bilingual mode too), Viewport gating (a post is registered once, its segments are sent), Insertion and restore (the bilingual copy, its position before trailing excluded controls, and the hidden originals for segmented posts; single-paragraph posts unchanged), Pending spinner and Errors (per segment, inside the copy), Retry (per segment), Translation cache (segment texts miss the old whole-post entries once; nothing is cleared), Display modes (both modes for segmented posts, segment spacing, unchanged segments in translation-only), Dynamic content and change detection (rebuild after "Show more"), Hover translation (segmented path), and replace the 0.6.0 statements that an X post is always translated as one piece.

## Testing Decisions

- Good tests assert external behaviour: the text handed to `translate`, the rendered DOM, and `body.innerHTML` after restore. Prior art: the jsdom page translator tests with the fake `IntersectionObserver`, the `x.com` hostname, a `translate` stub, and the live new-X fixtures from the previous Brief (`utils/testing/x-new-*.html`). Layer: integration through `createPageTranslator`; unit tests for the segmenter where they are cheaper.
- Fixture: add the captured post to `utils/testing/` verbatim from the Spec's fixture file. jsdom does not compute `white-space` from X's classes, so tests set `white-space: pre-wrap` on the post-text element with an inline style or a test stylesheet, as the line-break tests already do.
- Segments (Acceptance 1): toggling on the captured post sends exactly 11 paragraphs, one per paragraph of the post, in order, with each segment's link markers in place; the rendered copy shows each original paragraph followed by its own translation, in order.
- Blank-line robustness (Acceptance 2): a stub reply that removes or adds blank lines inside one segment's translation still renders every translation under its own original paragraph.
- Links (Acceptance 3): each `@mention` in the copy's original paragraphs and in the translations is a link with the original `href`; translation links keep the original link color.
- Translation-only (Acceptance 4): only the translations show, one per paragraph, in order; an unchanged segment shows its original segment; the X post's original children are hidden.
- Restore and no text-node edits (Acceptance 5): `body.innerHTML` after restore equals the value before toggling; X's own text nodes keep identity and `nodeValue` throughout translation (captured before toggling and compared after the translations render and after restore).
- Show more (Acceptance 6): replacing the post's text in place (short text with a "Show more" button, then the full multi-paragraph text without it) rebuilds one copy from the new text, with each new paragraph once and no stale paragraph.
- Errors and spinners: a failed batch shows an inline error under each affected segment; Retry re-sends that segment only; a spinner appears under a waiting segment after 300 ms.
- Not segmented: a single-paragraph post, a post in the target language, a post whose segments all return unchanged (including the case where the spinner appeared first), and a post whose text element has a non-whitespace bare text child show exactly what 0.8.0 shows.
- Show more control: on a segmented truncated post (text, whitespace-only text node, "Show more" button), the copy sits before the button, the button stays visible in both modes, and clicking it reaches X's own listener.
- Spacing: one blank line separates consecutive segment groups in bilingual mode and consecutive translations in translation-only mode.
- Regression (Acceptance 7): every existing single-paragraph X post, X Article, and generic page test passes unchanged.
- Repo-wide (Acceptance 8): `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge (Acceptance 9): in Ego lite, logged in to X, with the new build loaded and reloaded: https://x.com/mvanhorn/status/2127495216013922630 shows paragraph-by-paragraph translation; a timeline post with "Show more" (before and after expanding), a reply and a quoted post look right; clicking an @mention in the copy opens its profile; text in the copy can be selected.

## Out of Scope

- X Articles, which already interleave and keep 0.8.0 behaviour (Brief Out of scope).
- Generic web pages whose paragraphs are separated only by `<br><br>`.
- Editing X's text nodes in place.
- Hover translation beyond keeping it no worse than today; any gap goes to the backlog.
- Changes to the translation provider, prompts, models, the OpenRouter key flow, or the popup.
- The CHANGELOG entry, which the Firstmate writes at release.
