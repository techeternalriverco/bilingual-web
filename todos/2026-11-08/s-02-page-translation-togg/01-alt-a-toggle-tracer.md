Status: completed
# 01: Alt+A translates the page's paragraphs and restores the original

**What to build:** The tracer bullet through every layer. On any `http`/`https` page with a key saved, pressing `Alt+A` sends a toggle to the active tab's content script. The content script collects `p` paragraphs in `document.body`, sends their text to the background service worker over runtime messaging, and the background Translation service calls OpenRouter's chat completions endpoint with the saved key and model. Each translation is appended as the paragraph's last child in a block-display element carrying an extension-owned attribute. Pressing `Alt+A` again removes every inserted element and the page's `innerHTML` is byte-for-byte what it was before. With no key, the toggle does nothing and sends nothing. This Ticket deliberately uses a minimal collector (`p` only) and sends all collected paragraphs as one batch; Tickets 02 to 04 widen collection, add the language skip, and add batch and concurrency limits.

**Source:** `specs/2026-11-08/02-page-translation-toggle.md` (User Stories 1, 2, 4, 5, 6, 10, 11, 12, 15; Implementation Decisions: Translation controller, Translation service, OpenRouter client, Prompt, Content script, Triggers (command part), Key gate, `docs/behavior.md`; Testing Decisions: Translation controller, Translation service (prompt and length mismatch), Key gate). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 4, 12).

**Blocked by:** None (can start immediately).

- [x] The manifest declares the content script on `http://*/*` and `https://*/*` at `document_idle`, and a `commands` entry with suggested key `Alt+A` (rebindable at `chrome://extensions/shortcuts`). The command's description text lives in the messages module. The content script stays plain TypeScript with no UI framework.
- [x] The background handles the command by sending a toggle to the active tab's content script; when no content script answers, the error is swallowed and nothing happens.
- [x] Toggle on a jsdom page with a stubbed translation service inserts exactly one translation element as the last child of each `p`, rendered as a block under the original text.
- [x] Toggling again removes every inserted element; the original page's `body.innerHTML` equals the pre-translation snapshot byte-for-byte. Paragraph ids and per-paragraph state live in a `Map`/`WeakMap`, never in the DOM.
- [x] A translation response arriving after restore inserts nothing.
- [x] Key gate: with no key saved (empty or whitespace-only, via the settings module's has-key check), toggle inserts nothing, sends no runtime message to the service, and `fetch` is never called.
- [x] Translation service with a stubbed `fetch`: the request goes to OpenRouter's chat completions endpoint with the saved key and model; the system prompt names the target language, asks for Traditional Chinese in Taiwan usage (Taiwan vocabulary and punctuation) when the target is zh-TW, and includes the page title as context; paragraphs go in as a numbered JSON array; translations come back keyed by paragraph id.
- [x] A model response whose JSON array length differs from the input fails that batch: its paragraphs stay untranslated and no partial translation is inserted.
- [x] `<head>` and the page title are never collected or translated.
- [x] `docs/behavior.md` gains a Page translation section: the toggle and `Alt+A` command, insertion under the paragraph and byte-for-byte restore, the key gate on the toggle, and the prompt's requirements. It replaces the "Later Specs extend the permissions and the content script's `matches`" note with the actual content script matches.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — controller toggle/restore (byte-for-byte `innerHTML`), late-response-after-restore, key gate (no message, no fetch), Translation service prompt contents (title, Taiwan usage, numbered JSON array), and length-mismatch tests pass, plus all existing tests.
- `pnpm build && jq -e '(.content_scripts[0].matches | index("http://*/*") and index("https://*/*")) and (.content_scripts[0].run_at == "document_idle") and ([.commands[] | .suggested_key.default] | index("Alt+A"))' .output/chrome-mv3/manifest.json` — manifest has the content script matches and the Alt+A command.
- `pnpm check:zip` — zip still valid.
- `grep -q 'Alt+A' docs/behavior.md && grep -qi 'Taiwan' docs/behavior.md` — behavior doc records the toggle and prompt rules.
- Manual (after merge, recorded as untested if not run): on a live English article with a real key, press `Alt+A`, read the translations, press again, confirm the page is restored.

## Validation results (2026-11-08)

- `pnpm compile` — pass.
- `pnpm test` — pass: 8 files, 54 tests (controller toggle/restore byte-for-byte, late response after restore, rapid double toggle, key gate empty and whitespace, failed batch, head never sent; service endpoint/key/model, prompt with zh-TW Taiwan usage and title, numbered JSON array, fenced reply, length mismatch and non-array replies, non-OK response, no key; runtime messaging round trip and no-content-script case).
- `pnpm build && jq -e ...` — `true`.
- `pnpm check:zip` — "valid Manifest V3 zip".
- `grep` behavior doc checks — pass.
- Manual live-article check — not run (no Chrome or real key available to the agent); recorded in the backlog as untested.
- Implementation note: Ticket 01 collects `p` only and sends one batch; Tickets 02 to 04 widen this.
