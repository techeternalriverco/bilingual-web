Status: ready_for_planning
# Keep a tab translating across pages on the same site

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Keep a Tab Translating Across Pages on the Same Site.md`

## Problem Statement

The translated state lives only in the current document. When a reader turns on page translation and then follows a link or reloads, the next page on the same site loads showing the original, the floating button is back in its untranslated state, and the popup reads "Translate page". Reading a site page by page means toggling translation again on every page.

## Solution

Turning translation on in a tab remembers that tab's hostname for the rest of the browsing session. Every later page loaded in that same tab on the same hostname, a reload included, starts translated automatically, as an `always` site rule would, with the floating button's translated badge and "Show original" in the popup. The memory ends when the reader shows the original, when the tab loads a page on another hostname, when the tab closes, or when the browser restarts. It is never saved as a site rule.

## User Stories

1. As a reader, I want a page I open in the same tab on the same hostname after turning translation on, including a reload, to start translated, with the floating button's translated badge and "Show original" in the popup, so that I do not toggle again on every page.
2. As a reader, I want showing the original to stop later pages in that tab from translating automatically, so that turning translation off sticks.
3. As a reader, I want a page on another hostname in that tab to show the original, and a later return to the first hostname in that tab to show the original too, so that translation does not follow me to other sites or come back unasked.
4. As a reader, I want other tabs, including tabs opened from this one, to be unaffected, so that translation stays tied to the tab where I asked for it.
5. As a reader, I want a `never` site rule and a missing API key to still prevent any automatic translation, so that my existing safeguards keep holding.
6. As a reader, I want hover translations alone not to make later pages translate, so that only an explicit page toggle carries over.
7. As a reader, I want this memory to end when I close the tab or restart the browser, and never to change my saved site rules, so that it is only a temporary convenience.

## Implementation Decisions

- **The tab mark.** The extension keeps at most one mark per tab: the hostname (`location.hostname` of the tab's top-frame page) on which the reader turned translation on. Marks are kept by the background in session-only extension storage that the content script cannot read or write directly, so they survive the background service worker sleeping, are cleared when the browser restarts, and are never written to `chrome.storage.local` or `siteRules`. Only the top frame's page sets, clears, or reads its tab's mark; iframes never do. Reading, setting, and clearing the mark follow the page-settings request policy: an unanswered or invalid reply is retried once; if a read still fails the page does not resume; if a set or clear still fails, the toggle's own result on the current page stands and the toggle neither fails nor reverts.
- **Setting the mark.** When the reader's toggle (floating button, popup button, or `Alt+A`, including a toggle sent after on-demand injection) moves the page from the original to the translated state, the tab is marked with the page's hostname, replacing any earlier mark. A toggle that does not reach the translated state (no API key, `never` rule) sets nothing. Hover translations never set the mark. An `always` rule's automatic start and an automatic resume from the mark do not change the mark.
- **Clearing the mark.** The mark is cleared when:
  - the reader's toggle moves the page back to the original;
  - a page whose content script runs loads in that tab on a different hostname (the check happens when that page's content script starts); a later page on the first hostname in that tab then shows the original;
  - the tab is closed;
  - the browser restarts, or the extension is reloaded, updated, or disabled (session-only extension storage is emptied then).
  Content-script invalidation, page unload, and navigation by themselves do not clear the mark.
- **Resuming.** When the content script starts in the top frame of a tab marked with the page's hostname, the page enters the translated state automatically by the same path and the same key gate as an `always` site rule: with no API key nothing is sent and the page stays original; with a `never` rule for the hostname nothing is translated automatically (the mark is left in place, and the `never` page cannot be toggled on). An `always` rule behaves as today. The resumed state is the ordinary translated state: the floating button shows its translated badge, `getPageStatus` reports `translated` (so the popup reads "Show original"), and on-demand injection never toggles a resumed page back to the original, exactly as for an `always` page. A failure to read the mark means no resume, and the page follows its site rule as today.
- **Shown pages only.** A page counts only once it is actually shown in the tab: a page the browser preloads or prerenders in the background neither reads nor clears the mark until it is shown, so a preloaded link on another hostname never clears the mark while the reader is still on the marked hostname.
- **Back and forward.** A page the browser restores from its back/forward cache keeps the state it had when it was left; the mark is checked only when a content script starts on a newly loaded page.
- **Scope of a mark.** Hostnames match exactly: `www.example.com` and `example.com` are different. Other tabs, including tabs opened from the marked one, have no mark of their own until their reader turns translation on there. A page on which no content script runs (such as `chrome://` pages) neither reads nor clears the mark.
- **Permissions.** No new permission and no new install-time warning; the manifest permissions stay `storage`, `scripting`, and `activeTab`.
- **Docs.** `docs/behavior.md` describes the tab mark (set, clear, resume, scope, shown pages, back/forward, and its relation to site rules) in the Page translation section. It also updates: the Site rules, Toggle, and Floating button text that names only `always` as an automatic start, and the Toggle line saying injected scripts apply hover and site rules as on a newly loaded page, to include the resume; Extension surfaces, for session storage under the `storage` permission and the resume among in-flight startup work an invalidated instance abandons; Settings access, for the content script's new page-originated request that sets or clears its tab's mark through the background and its retry policy; and every line that names an `always` site rule among the paths a rule applies to (Pending spinner, Site content, Page regions, Insertion and restore), either by naming the resume beside `always` or by one sentence in the tab-mark section saying a resume follows every rule written for an `always` start. The Site rules sentence that every page on a hostname behaves the same is qualified for the tab mark.

## Testing Decisions

- Test external behaviour: what a newly started content script does in a tab given earlier toggles in that tab, what the floating button and page status report, and that `siteRules` in storage is unchanged. Do not test the storage layout of the mark, with one exception: closing a tab may be checked by asserting that no mark data remains for it, since a closed tab's mark cannot be observed any other way.
- Cover Brief Acceptance 1 to 8: resume on the same hostname (badge and `translated` status), cleared after showing the original, cleared by a page on another hostname and not resumed on returning, another tab unaffected, `never` rule, no API key, hover-only translations, and `siteRules` unchanged throughout. Also cover that closing the tab clears its mark and that a prerendered page neither clears nor resumes until it is shown.
- Prior art: the existing tests of `always` site rule startup, the key gate, on-demand injection, the floating button badge, and background message listeners.
- Manual check after merge: in real Chrome, translate `https://gefeisites.lester-account.workers.dev/admin/start`, click a sidebar link to another admin page, and confirm the new page is translated automatically (Brief Acceptance 9). Browser restart clearing the mark is checked manually as well, since it depends on Chrome's session storage lifetime.

## Out of Scope

- Carrying the state to other tabs, including new tabs opened from this one.
- Sharing the state across subdomains or the registrable domain.
- Keeping the state across browser restarts.
- Changes to the site rule UI or the meaning of `always` and `never`.
- Clearing the mark when the tab visits a page where no content script runs.
- Re-checking the mark on a page restored from the back/forward cache.
