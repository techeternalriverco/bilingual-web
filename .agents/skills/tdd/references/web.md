# Test Layers in a React Web App

How the four test layers in the skill apply to a React web app tested with Testing Library and Playwright. The skill defines each layer and the order to try them in. This file says what belongs in each layer here, the tools it uses, and the rules that come with them.

## Unit

No DOM. Game rules, puzzle logic, parsers, dates, i18n and URL helpers, and their edge cases.

## Component

A React tree rendered in jsdom with Testing Library, real child components included, driven with `user-event`. It covers interaction, roles and accessible names, keyboard and focus order, and conditional UI states.

- Query the DOM the way a user finds things: role, label, text.
- Never assert on component state, hooks, or a markup snapshot.

## Integration

Scripts and CLIs that start Node, shell, or git processes; file reads and writes; a local server or route handler; and checks on the build output: generated HTML, routes, redirects, headers, and bundle and asset sizes.

## End-to-end

Playwright against the built app, from the first page to the end result: a user signs in, finishes a game, or completes a purchase.

- Each flow runs on every Playwright project the repo configures (by default Chromium and mobile Safari), so a flow that cannot finish on a phone fails.
- A user flow runs in one locale unless the flow itself differs by locale.
- A test that needs another engine or device says why in a comment.
- Mock third parties with `page.route()`.

## Manual checks

What a screen reader actually says, and layout at widths no Playwright project covers, are manual checks, not tests.
