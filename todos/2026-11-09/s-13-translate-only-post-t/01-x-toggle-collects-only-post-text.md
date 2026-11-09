Status: completed
# 01: Toggling translation on X collects only post text

**What to build:** On x.com, twitter.com, and any subdomain of either (for example mobile.x.com), toggling page translation (popup button or `Alt+A`) sends only post text: the main post's text, each reply's text, and a quoted post's text, all inside `[data-testid="tweetText"]`. Display names, @handles, timestamps, view and engagement counts, and X's own labels are never collected or sent. On those sites the `translateRegions` switches do nothing: post text inside a page-level `aside` with Sidebar off is still sent, and non-post text inside an enabled region is still not sent. On every other hostname, including lookalikes such as `notx.com` and `x.com.example.org`, collection behaves exactly as today, region skip included.

Follow the Spec's **Site content module**, **Where it applies**, **Collection on a listed site**, **Regions on a listed site**, and **Unlisted sites** decisions: a new storage-free site content module holds the built-in list as data (one entry: hosts `x.com`, `twitter.com`; content selector `[data-testid="tweetText"]`) and exports one function from hostname to content selector or `undefined` (match = equal, or ends with `.` + host). The list is not part of `Settings`, not stored, not user-editable. The page translator's page run uses it in place of the region skip on a listed site: a paragraph is collected only when the paragraph element or an ancestor matches the content selector. Paragraph tags, own-text rules, and exclusions (for example inline `code`) are unchanged. Hover (`paragraphAt`) is not touched.

**Docs:** add the "Site content" subsection under Page translation in `docs/behavior.md` (built-in list, its one site, hostnames and subdomain match with lookalikes excluded, the content selector, that only paragraphs inside it are collected on the toggle, `always`, and dynamic-content paths, that `translateRegions` is ignored there, that hover is unaffected). Update the Paragraphs line ("The whole of `document.body` is walked …") and Page regions (the skip applies only on sites not in the built-in list) to point to Site content.

**Source:** `specs/2026-11-09/13-translate-only-post-text-on-x.md` (User Stories 1–11, 14–16, 18–21; Implementation Decisions: Site content module, Where it applies, Collection on a listed site, Regions on a listed site, Unlisted sites, Docs; Testing Decisions: Site content module, X fixture, Hostnames, Regions). Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md` (Acceptance 1, 2, 3, 7, 9 for the X rule, 10).

**Blocked by:** None (can start immediately).

- [x] Site content module unit tests: `x.com`, `twitter.com`, `mobile.x.com`, `www.twitter.com` return `[data-testid="tweetText"]`; `notx.com`, `x.com.example.org`, `example.com`, `twitter.co` return `undefined`.
- [x] An X-like fixture (an `article` per post with display name, `@handle`, `time` in a link, view count, a `[role="group"]` of engagement buttons and counts, a "Show quoted post"-like label, a reply composer prompt, and `div[data-testid="tweetText"]` with spans, a link, and a hashtag; a main post, a reply, and a quoted post) toggled with `hostname: 'x.com'` sends exactly the three post texts to the `translate` stub and none of the name, handle, timestamp, counts, or labels.
- [x] The same fixture on `twitter.com` and `mobile.x.com` sends only post text; on `notx.com` and `x.com.example.org` it sends what it sends today (names and counts included).
- [x] On `x.com` with default settings, post text inside a page-level `aside` is sent; with `translateRegions.header: true`, a non-post paragraph inside a page-level `header` is not sent.
- [x] Existing page-translator and paragraph-collector tests pass unchanged (unlisted sites keep the region skip).
- [x] `docs/behavior.md` has the Site content subsection and the updated Paragraphs and Page regions lines.

**Validation:**
- `pnpm test utils/site-content` — hostname matching, including subdomains and lookalikes.
- `pnpm test utils/page-translator` — X fixture on listed, subdomain, and lookalike hostnames; region cases on `x.com`; existing behaviour unchanged.
- `pnpm test utils/paragraph-collector` — collector rules unchanged.
- `grep -n "Site content" docs/behavior.md` — the subsection exists.
- `pnpm compile` — type check passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.

## Validation results

- TDD seams are specified by the Spec: hostname-to-selector lookup and the page translator's DOM/viewport/translate boundary. The first lookup test failed because the module was absent, then passed; the X fixture failed with 39 observed paragraphs instead of 3, then passed after wiring the selector. Later hostname, region, nested-paragraph, and exclusion cases passed without extra production changes.
- `pnpm test utils/site-content`: passed, 8 tests.
- `pnpm test utils/page-translator`: passed, 139 tests.
- `pnpm test utils/paragraph-collector`: passed, 36 tests.
- `grep -n "Site content" docs/behavior.md`: passed; subsection and Paragraphs/Page regions references present.
- `pnpm compile`: passed.
- `pnpm test`: passed, 21 files / 397 tests.
- `pnpm check:zip`: passed; valid Manifest V3 zip built.
- Dynamic-content, always-rule, and hover regression coverage follows in Ticket 02.
