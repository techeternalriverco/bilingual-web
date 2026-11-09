# Floating translate button: report

Brief: `briefs/2026-11-09/10-floating-translate-button.md`
Base: `cf1155bb62870c539449900e9fb90bdf3358b17c`
Head: `67e38cd`
Outcome: done
Version: . 0.3.0


## Specs

1. specs/2026-11-09/16-floating-translate-button.md — merged 9de47d1 (status e1f5d7b); 2 fix rounds (near-distance scrollbar, near on pointer leave, quirks-mode viewport); 5 baseline smells backlogged; untested: backlog s-16 -01..-04 (Chrome look/keyboard, classic scrollbar + pointer leave, quirks-mode proximity)
2. specs/2026-11-09/17-drag-the-floating-button.md — merged 6df92ec (status 67e38cd); 1 fix round (stuck drag on host removal); baseline smells backlog s-17-02..06; untested: real Chrome drag (backlog s-17-01)

## Decisions

- Two Specs along user-facing outcomes: 16 button + setting (~5 Tickets), 17 drag + remembered position (~2–3 Tickets); 17 depends on 16.
- Host element lives under document.documentElement outside <body> in a closed shadow root with !important :host rules (Brief Scope: restore byte-for-byte, host CSS cannot change look).
- Click calls translator.toggle() directly; the injection retry does not apply because the script is live (Brief Scope: same toggle, key gate, site rules).
- No key: content script asks background to call runtime.openOptionsPage via new message (content scripts cannot open it).
- Popup switch shown only while a key is set, consistent with other popup settings; options page always has it (Brief Scope: both can change it).
- Position stored as floatingButtonTop fraction in Settings, written only through a validated background message (content scripts cannot access storage; Brief: remembered for all sites, survives restarts).
- Drag threshold 4 px (Brief: a press that barely moves counts as a click).
- Icon: Lucide `languages` (ISC), inline SVG (Brief Scope allows openly licensed sets).
- Lint fixes applied: isTopFrame helper; !fullscreenElement; position on a shadow wrapper not host; 40 px constant, delta drag, clamp values; saveSettings injected into messaging listener; legal license comment + check-zip check; existing test updates listed; computed-style isolation assertions; PointerEvent + capture stubs + manual click; docs ripple (invalidation, never); stopPropagation like Retry.
- Lint decide 3 → (a): unit tests assert native button and use user.click; Tab/Enter/Space manual (user-event cannot reach closed shadow roots; closed root keeps Brief isolation).
- Lint decide 7 → (b): passive document pointermove within 48 px toggles a near class; no hit zone over page (Brief Scope: never changes page behaviour; Acceptance 16).
- Spec 17 was committed before its lint fixes landed (script error); fixed by a revise commit before launch.

- Accepted: no-key click on a translated page opens options instead of restoring (Spec-mandated; matches popup with no key; Brief Scope says no-key click opens options).

- Release: root component 0.2.0 → 0.3.0 minor (new floating button and settings the user can see and use).

## Acceptance

1. pass: fixed host at right edge, translateX(50%) idle, slides in on near (48 px), hover, focus-visible; floating-button tests.
2. pass: click calls the shared translator.toggle() used by Alt+A and popup; popup reads same state.
3. pass: green badge only when translated; hover translations fire no state change.
4. pass: onStateChange fires on every toggle path and always startup; button subscribes.
5. pass: host under documentElement outside body; restore test in both modes keeps body.innerHTML and root attributes identical with host present.
6. pass: vertical drag with 4 px threshold, no toggle after drag, saved via background saveFloatingButtonTop, read on start; restart persistence traced via chrome.storage.local.
7. pass: host hidden when site rule in effect is never.
8. pass: no key → openOptionsPage message, no translate call, tooltip is the no-key prompt.
9. pass: shared FloatingButtonSetting in options and popup (popup only while a key is set) with Saved.; live push removes/restores; default true.
10. pass: no all_frames, on-demand injection top frame only, isTopFrame guard.
11. pass: native button, aria-label, aria-pressed; real Tab traversal left to manual.
12. pass: !important :host rules and closed shadow root; test with * { all: unset } button { display: none }.
13. pass: fullscreenchange + !fullscreenElement gate; tests incl. mid-drag.
14. pass: stale hosts removed before mount; abort removes host; content tests.
15. pass: docs/behavior.md Floating button section and both settings rows, plus ripple sections.
16. manual: in Chrome on x.com and a news article: idle half-tucked, clean in light/dark, not covering content; approach/hover/Tab slide in; Enter/Space activate; drag holds after reload, another site, restart; click toggles with badge; Alt+A/popup keep badge in sync; fullscreen hides; switch removes from other tabs live (backlog s-16-01..04, s-17-01).
