---
name: issue-to-spec
description: "Plan dependency-ordered Specs from one approved GitHub issue for ship-issue; use the issue URL and approved body as the requirements source."
---

# Issue to Spec

Start with the canonical issue URL, its approved body, and the project checkout from `ship-issue`. The caller owns approval, labels, progress comments, and commits. Return a blocker if the approved body or required decision is missing; comments and unapproved recommendations are not authorization to expand scope.

1. Read the issue, its references, the project's instructions, applicable ADRs, and affected code. Identify the required outcomes, exclusions, delivery criteria, and manual checks. Resolve implementation choices inside the approved scope; return choices that change acceptance to the Firstmate for a decision from Lester.
2. Split by independently verifiable outcomes, not by technical layer. Estimate at most five vertical-slice Tickets per Spec, counting prefactoring. Order prerequisites first and record each sibling dependency under `Depends on` with its repo-relative path and what it provides.
3. Read [Spec status](references/spec-status.md). In the applicable project `specs/` directory, obtain each path with `bash scripts/new-spec.sh <specs-dir> <title>` (script paths here are relative to this skill). Write the [Spec template](references/spec-template.md), starting at `ready_for_planning`, with the same canonical `Issue:` URL on every Spec. Keep numbered User Stories stable for Ticket planning. Describe the contract, not the implementation approach.
4. Carry `(manual)` criteria into Testing Decisions with prerequisites and expected evidence. Leave lower-level test selection to the implementer. Plan a new end-to-end test only when the approved body explicitly asks for that test and flow; record it as `New end-to-end test: <flow>`. Checking a delivered outcome does not by itself require a new end-to-end test.
5. Run `bash scripts/check-spec.sh --issue <url> <spec-path>...` with all Specs in dependency order until it prints `OK`. For a planned Spec revised later, pass `--revision` as well. The script verifies structure and source identity offline; it does not authorize an issue or judge coverage.
6. Give a fresh reviewer the repo path, Spec paths, issue URL and approved body, referenced docs, and [Spec lint](references/spec-lint.md). Apply all **fix** findings. Resolve **decide** findings within scope or return the unresolved decision to the caller. Repeat the structural check after edits and lint again after contract changes. Return the verified paths in dependency order once all findings are resolved. Leave commits, Tickets, and delivery to the caller.
