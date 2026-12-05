---
name: to-spec
description: "Turn the current conversation into a spec and write it according to the project's spec conventions: synthesize what you've already discussed."
disable-model-invocation: true
---

This skill takes the current conversation context and codebase understanding and produces a spec. Synthesize settled decisions rather than restarting the requirements interview; ask only for missing decisions needed to write it.

Before writing the Spec, read [Spec status](references/spec-status.md). Choose the applicable `specs/` directory for the work, and get each Spec's path from `bash scripts/new-spec.sh <specs-dir> <title>` in this skill's folder: it prints `specs/YYYY-MM-DD/<slug>.md` under today's date and creates the date folder. Ticket planning reuses the slug as the Spec's Ticket folder name. When the script reports the path is taken, choose a more distinct title. Consult the project's agent instructions and documentation for any other destination conventions. If the applicable `specs/` directory is unspecified or the conventions conflict, ask the user rather than inventing a location or precedence.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use terminology from the applicable product and implementation documentation throughout the spec, and respect any ADRs in the area you're touching.

2. Settle the Spec's Testing Decisions. Leave the seams to test through, and the choice among unit, component, and integration tests, to the implementer: do not name them. Record only what the implementer cannot decide alone: any new end-to-end test, and any manual check after merge. Write each new end-to-end test on its own line as `New end-to-end test: <the user flow it covers>`, so `check-spec.sh` can find it.

   **Never plan a new end-to-end test on your own.** Plan one only when the Brief the Spec serves asks for that user flow, or, when the Spec serves no Brief, when the user asked for it in this conversation. This covers a new test in an existing end-to-end file as well as a new file. Changing an existing end-to-end test so its flow keeps passing needs no one's request.

3. Estimate how many Tickets the Spec will produce. A Ticket is one vertical slice: a narrow but complete path through every layer the change touches, demoable or verifiable on its own. Count any prefactoring as its own Ticket. Five is the limit because one review reads the whole Spec's diff, and one failed run holds up the whole Spec. If the estimate exceeds 5 Tickets, narrow the scope and split the work into several Specs, each estimated at 5 Tickets or fewer:

   - Split along user-facing outcomes so each Spec is demoable or verifiable on its own, not along layers.
   - Order the Specs so prerequisites come first; a Spec may depend only on Specs earlier in the order.
   - Record dependencies in each Spec's `Depends on` list, right after the title: one item per earlier sibling Spec it depends on, by path, with what that Spec provides that this one uses.

   A split is a scope decision. Before writing split Specs, show the user each Spec's title, user-facing outcome, Ticket estimate, and order, and write them once the user confirms. When another skill delegated this run to you, that skill's decision rule answers instead of the user.

4. Once requirements discussion is complete, write each spec to the path `new-spec.sh` printed, using the template in [spec-template.md](references/spec-template.md) with the exact first line `Status: ready_for_planning`.

5. Check and lint the Specs.

   First run `bash scripts/check-spec.sh <spec-path>...` in this skill's folder, with every Spec of this run in dependency order. It checks the structure: status line, path, title, `Brief` and `Depends on` lines, sections, and User Story numbering, and that a Spec with a `New end-to-end test:` line serves a Brief that names a `New end-to-end user flow:`. Fix every problem it prints and run it again until it prints `OK`. Check a Spec revised after it was planned with `check-spec.sh --revision <spec-path>`.

   Then dispatch one fresh sub-agent with the repo path, the Spec paths, the docs the Specs rely on, the Brief path and the docs its References name when the Specs serve a Brief, and the instructions in [spec-lint.md](references/spec-lint.md). Apply every **fix** finding. Ask the user about every **decide** finding; when another skill delegated this run to you, that skill's decision rule answers instead. Run `check-spec.sh` again after every edit, and lint again after changes that touch the contract. This step is done when `check-spec.sh` prints `OK` and the sub-agent returns "No findings" or every finding is applied or decided.

Report the resulting paths in dependency order for Ticket planning. Creating the Spec does not advance it to `planned`, `implementing`, `completed`, or `merged`. Whoever moves it later runs `bash scripts/set-status.sh <spec-path> <status>` in this skill's folder, which allows only the moves [Spec status](references/spec-status.md) names. This skill is complete when the files are written and linted; Git commits, pushes, and external handoffs require a separate user request.
