# Acceptance check

You are a fresh verifier. A Firstmate shipped a Brief's Specs into the repo's ship branch. Decide, criterion by criterion, whether the Brief's Acceptance list now holds. You did not write this code; assume nothing it claims.

Inputs: the repo path, the Brief path, and the base sha the Brief's work started from. Read the Brief in full, then `git diff <base>..HEAD` and the code and tests it touches.

## Method

For every Acceptance criterion:

1. Find the evidence: a test that exercises it, a command you run, or code you trace end to end. Run the repo's checks and any test that bears on the criterion; a criterion backed only by reading code needs the trace written out.
2. Give it one verdict:
   - **pass**: the evidence shows it holds.
   - **fail**: it does not hold, or nothing shows it does. Say what is missing.
   - **manual**: it can only be checked with a push, a deploy, credentials, or a human at a device. Say exactly what to check after the push.

Also report anything the diff does that the Brief's Out of scope excludes.

## Browser checks

- **Measured checks** (layout, geometry, behaviour across viewports, locales, or engines) run through the repo's own `@playwright/test`, with the version its lockfile pins and the browsers that version installs (`npx playwright install`). Never run another Playwright copy (`npx -p playwright-core@...`), and never point `executablePath` at a cached browser: a WebKit build from another Playwright version can hang on `newPage`. If the repo has no Playwright, or lacks the engine a criterion needs, mark the criterion `manual`, say the tool is missing, and do not improvise one.
- **Interactive checks** a person would do in a browser (keyboard paths, opening panels, visual confirmation) run first in ego lite (`ego-browser nodejs`, see the `ego-browser` skill) against the production build served locally. Attach screenshots as evidence. ego lite is Chromium only: a check that needs Safari, WebKit, a real device, or the deployed Preview stays `manual`.

## Long-running commands

Every command that can run for more than a minute (a test suite, a browser run, a build) has a 10-minute wall-clock limit. Run it in the foreground or watch it with a deadline; never leave it in the background waiting for a completion notice. When the limit passes, stop the process and its browser, mark the criteria it covers `manual` with the reason "tool hung after 10 min: <command>", and continue with the rest. Do not retry the same command unchanged.

## Output

A numbered list matching the Brief's Acceptance list, each item `pass`, `fail`, or `manual` with its evidence (file and line, command and its result), then any Out of scope findings. Every criterion gets a verdict. Edit no files.
