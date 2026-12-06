---
name: tdd
description: "Test-driven development and the test rules: which layer (unit, component, integration, end-to-end) each test belongs to, and what each layer may mock. Use whenever you write, plan, choose the layer for, or review a test, build features or fix bugs test-first, or hear \"red-green\"."
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: what a good test is, which layer it belongs to, where tests go, the anti-patterns, and the rules of the loop. Every section applies on every cycle: consult them before and during the loop, not after. The test layers also apply when you review tests, even outside a TDD loop.

When exploring the codebase, read the applicable product and implementation documentation so test names and interface vocabulary match the documented behavior, and respect ADRs in the area you're touching.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification: "user can checkout with valid cart" tells you exactly what capability exists, and it survives refactors because it doesn't care about internal structure.

See [tests.md](references/tests.md) for examples and [mocking.md](references/mocking.md) for mocking guidelines.

## Test layers

**Never add an end-to-end test on your own.** Add one only when the Ticket you are working on asks for it, or, when the work has no Ticket, when the user asks for it. This covers a new test in an existing end-to-end file as well as a new file. When you believe a behaviour needs one that nobody asked for, test it at another layer, and say in your report which flow you think deserves an end-to-end test and why. Changing an existing end-to-end test so its flow keeps passing, such as after a UI change, needs no one's request.

Before you report your work done, run `bash scripts/new-e2e-tests.sh <start>` in this skill's folder, where `<start>` is the commit your work started from. It lists every end-to-end test your commits added, in JavaScript and TypeScript files inside an `e2e` folder or named `.e2e.`. Remove any test on that list that nobody asked for.

Every test sits at one of four layers. Among unit, component, and integration, choose freely: take the one where the test observes the behaviour and reads most clearly. End-to-end is the only layer you may not choose yourself.

1. **Unit**: one module through its public interface, with no I/O.
2. **Component**: one piece of the user interface, rendered on its own without starting the whole program, and driven the way a user drives it. A project with no user interface has no component layer.
3. **Integration**: several real modules with real I/O on this machine: processes, files, a local server, a local database. Nothing reaches another machine or a third-party service.
4. **End-to-end**: the whole built program, driven from outside the way a user drives it, for complete **user flows** only: from the user's first step to the result they came for. A project with no such flow has no end-to-end layer.

To learn whether the code you are testing belongs to a React web app, run `bash scripts/project-kind.sh <path>...` in this skill's folder with the files or folders you are working in. When it prints `react-web`, read [web.md](references/web.md) before you write a test: it says what belongs in each layer there, the tools each layer uses, and the rules that come with them.

Mock only what is outside your control or nondeterministic: the network, the clock, randomness, and third-party services. See [mocking.md](references/mocking.md).

Some behaviour no automated test can check: it needs a deploy, external credentials, or a person looking at or listening to a real device. That is a **manual check**, not a test. Do not write a test that pretends to cover it, and do not count it as tested. Name it in your report as a check a person must do.

## Seams: where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without reaching inside. Tests live at seams, never against internals.

You choose the seams. Before writing any test, write down the seams you will test through. You can't test everything, so choosing them up front is how testing effort lands on the critical paths and complex logic instead of every edge case. Prefer a seam the codebase already tests through to a new one.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel (querying the database instead of using the interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth: a known-good literal, a worked example, the spec.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead: one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it. Don't anticipate future tests or add speculative features.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
