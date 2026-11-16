---
name: tdd
description: "Test-driven development and the test rules: which layer (unit, component, integration, end-to-end) each test belongs to, what each layer may mock, and when an end-to-end test may be added. Use whenever you write, plan, choose the layer for, or review a test, build features or fix bugs test-first, or hear \"red-green-refactor\"."
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: what a good test is, which layer it belongs to, where tests go, the anti-patterns, and the rules of the loop. Every section applies on every cycle: consult them before and during the loop, not after. The test layers and the end-to-end rules also apply when you plan tests in a Spec or review them, even outside a TDD loop.

When exploring the codebase, read the applicable product and implementation documentation so test names and interface vocabulary match the documented behavior, and respect ADRs in the area you're touching.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification: "user can checkout with valid cart" tells you exactly what capability exists, and it survives refactors because it doesn't care about internal structure.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Test layers

Test each behaviour at the cheapest layer that observes it. Try the layers in this order and stop at the first one that can:

1. **Unit**: one module through its public interface, with no DOM and no I/O. Game rules, puzzle logic, parsers, dates, i18n and URL helpers, and their edge cases. Most tests belong here.
2. **Component**: a React tree rendered in jsdom with Testing Library, real child components included, driven with `user-event`. Interaction, roles and accessible names, keyboard and focus order, and conditional UI states. Query the DOM the way a user finds things (role, label, text); never assert on component state, hooks, or a markup snapshot.
3. **Integration**: several real modules with real I/O on this machine. Scripts and CLIs that start Node, shell, or git processes; file reads and writes; a local server or route handler; and checks on the build output: generated HTML, routes, redirects, headers, and bundle and asset sizes. Nothing reaches another machine or a third-party service.
4. **End-to-end**: Playwright against the built app, for complete **user flows** only, from the first page to the end result: a user signs in, finishes a game, or completes a purchase. Each flow runs on every Playwright project the repo configures (by default Chromium and mobile Safari), so a flow that cannot finish on a phone fails.

Mock only what is outside your control or nondeterministic: the network, the clock, randomness, and third-party services. In end-to-end tests, mock third parties with `page.route()`. See [mocking.md](mocking.md).

What only a person can judge is a **manual check**, not a test: what a screen reader actually says, layout at widths no Playwright project covers, anything that needs a deploy, credentials, or a device.

A user flow runs in one locale unless the flow itself differs by locale. A test that needs another engine or device says why in a comment.

When an end-to-end test catches a bug, add a test at a cheaper layer that would have caught it too.

### End-to-end files

The end-to-end files are the repo's list of user flows: each file holds one complete user flow, and its file name and test title describe that flow. There is no other list to keep in sync.

- **Adding** a file adds a flow, and needs a Brief whose Scope names it with a line `New end-to-end user flow: <flow>`. A Spec asks for a new end-to-end file only then, and an implementer adds one only when its Spec asks for it.
- **Changing** a file to keep its flow passing, such as after a UI change, needs no Brief.
- **Deleting** a file whose flow no longer exists, or that is not a complete user flow, needs no Brief; the Firstmate records the deletion and why under Decisions in the Brief's report note.

When you believe a flow needs a new end-to-end file the Brief does not name, test the behaviour at the cheapest layer that observes it now, and propose the flow as `ship-brief` says. Never add the file.

## Seams: where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without reaching inside. Tests live at seams, never against internals.

**Test only at pre-agreed seams.** Before writing any test, write down the seams under test and confirm them with the user. No test is written at an unconfirmed seam. You can't test everything, so agreeing the seams up front is how testing effort lands on the critical paths and complex logic instead of every edge case.

Ask: "What's the public interface, and which seams should we test?"

When the shape of that interface is itself in question (how deep the module is, where the seam belongs, what the interface should expose), call the Skill tool with "codebase-design" for the vocabulary. It is the shared source of the module, interface, depth, seam, adapter, leverage and locality terms, and it is a reference to consult, not a session to run.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel (querying the database instead of using the interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth: a known-good literal, a worked example, the spec.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead: one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it. Don't anticipate future tests or add speculative features.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Refactoring is not part of the loop.** It belongs to the review stage (see the `code-review` skill), not the red → green implementation cycle.
