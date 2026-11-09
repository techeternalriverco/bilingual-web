Status: completed
# 01: "Show more" is never translated on X

**What to build:** On x.com, twitter.com, and their subdomains, the post's "Show more" link (`[data-testid="tweet-text-show-more-link"]`) is never collected by page translation (toggle, `always` rule, and content added later) and never translated by hover. Its text is left out of any surrounding paragraph's own text, and holding the hover modifier over it sends nothing. Other X hover behaviour (non-post paragraphs translatable on demand) is unchanged. On every other host the same markup is translated exactly as today.

Follow the Spec's **Site content list** and **Show more exclusion** decisions: the built-in X entry gains an excluded selector, and the site content lookup returns it per host alongside the existing content selector (other hosts get none; still storage-free and not user-editable). On X hosts the excluded selector is treated like the existing excluded contexts for page collection and hover targeting. The re-translate flag from the same decision belongs to Ticket 02.

**Docs:** `docs/behavior.md` Site content (the "Show more" exclusion on X) and Hover translation ("Show more" sends nothing on X).

**Source:** `specs/2026-11-09/19-translate-expanded-x-posts.md` (User Stories 1, 2, 13; Implementation Decisions: Site content list, Show more exclusion, Docs; Testing Decisions: Show more, Site content lookup). Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md` (Acceptance 7, 13 Show more part).

**Blocked by:** None (can start immediately).

- [x] Site content lookup tests: X and Twitter hosts (including subdomains) get the content selector and the "Show more" excluded selector; lookalike and other hosts get none.
- [x] On `x.com`, a post fixture with a "Show more" link both inside and next to `[data-testid="tweetText"]` sends no "Show more" text on toggle, and none when the same markup is added later.
- [x] On `x.com`, hover with the modifier over the "Show more" link sends no request; hover over post text sends the post text without "Show more".
- [x] On a non-X host, the same markup is collected and hover-translated as today.
- [x] Existing page-translator, paragraph-collector, and site-content tests still pass.
- [x] `docs/behavior.md` states the exclusion in Site content and Hover translation.

**Validation:**
- `pnpm test utils/site-content` — per-host lookup including the excluded selector.
- `pnpm test utils/page-translator utils/paragraph-collector` — collection and hover exclusion on X; unchanged elsewhere.
- `grep -n "tweet-text-show-more-link" docs/behavior.md utils/site-content.ts` — the rule and the docs entry are present.
- `pnpm compile` — type check passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.

**Validation results:** Site-content lookup red → green (8 tests); X page exclusion and hover exclusion red → green. Focused suites: 225 passed. `pnpm compile` passed. Full suite: 533 passed across 22 files. `pnpm check:zip` passed (valid Manifest V3 zip). Documentation grep passed. Test seams were pre-agreed in the Spec (site lookup and page-translator DOM/request boundary).
