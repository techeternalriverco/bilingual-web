---
name: to-tickets
description: Break a plan, spec, or the current conversation into ordered tracer-bullet Tickets, then write and commit them according to the repository's Ticket placement and status rules.
disable-model-invocation: true
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

Before writing in this repository, read [Ticket status](references/ticket-status.md). Consult agent instructions and documentation for any additional ticket and dependency conventions; if they conflict, ask rather than inventing a precedence.

When another skill delegated this run to you, that skill's decision rule answers every question this skill would ask the user, and the destination it gives overrides the rule below.

## Destination

Write the Tickets to `todos/YYYY-MM-DD/<slug>/` under the current date, creating the folders if needed. When the source is a Spec, `scripts/check-source.sh` in this skill's folder prints this path: `todos/` beside the Spec's `specs/`, and the Spec's file name as `<slug>`. Otherwise, run `bash scripts/new-sequence.sh <todos-dir> <topic>`: it prints the path, with `<slug>` cut from the topic, and fails when that sequence already exists. If the applicable `todos/` directory is unspecified, ask rather than inventing a layout.

## Process

### 1. Gather context and check the source

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

Before drafting, check that the source is ready and has no Ticket sequence yet, and ask the user how to proceed when it fails. For a Spec, run `bash scripts/check-source.sh <spec-path>` in this skill's folder: it fails unless the Spec is `ready_for_planning` and no `todos/*/<slug>/` folder or Ticket names it, and otherwise prints the destination. For another source, look for a Ticket whose **Source** names it.

A plan, issue, or conversation can be converted directly into Tickets without creating a Spec or asking for one.

### 2. Explore the codebase

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use terminology from the applicable product and implementation documentation, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Any prefactoring should be done first

</vertical-slice-rules>

Give each Ticket its **blocking edges**: the other Tickets whose work must precede its start. A Ticket with no blockers has no Ticket dependencies.

When the source is a Spec, give each Ticket the numbers of the Spec's User Stories it delivers.

A sequence holds at most 5 Tickets. When the source needs more, write no Ticket: say how many it needs and ask how to split the work into parts of 5 Tickets or fewer.

Every Ticket must carry the scope, acceptance criteria, blockers, and executable validation commands an implementer needs. When a Ticket lacks one and the source does not settle it, ask the user before writing any Ticket.

**Never plan a new end-to-end test on your own.** A Ticket asks for one only when the Spec's Testing Decisions name it, or, when the source is not a Spec, when the user asked for it. This covers a new test in an existing end-to-end file as well as a new file. When you believe a flow needs one the source does not name, leave it out and say so in your report. A Ticket may still change an existing end-to-end test so its flow keeps passing.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 4. Write and verify the Tickets

1. **Write.** Create each Ticket with `bash scripts/new-ticket.sh <ticket-dir> <title>` in this skill's folder, in dependency order (blockers first). It numbers the file `NN-<ticket-slug>.md` from `01`, writes the status line, the title, and every field of the template below, and prints the path. Then replace each `<fill in: ...>` note with the Ticket's content, and delete the `Covers` line when the source is not a Spec. Add any fields the project's conventions require.
2. **Verify.** Run `bash scripts/verify-tickets.sh <ticket-dir> [spec-path]` in this skill's folder, passing the Spec when it is the source. It checks file names and numbering, status lines, required fields, that no `<fill in: ...>` note is left, that every **Validation** names a command in backticks, that every **Blocked by** number is an earlier Ticket, the 5-Ticket cap, and that every User Story appears in some **Covers**. Fix every problem it prints. This step is done when it prints `OK`.
3. **Advance the Spec.** When the source is a Spec, run `bash scripts/advance-spec.sh <spec-path>`, which moves its first line from `ready_for_planning` to `planned`.

### 5. Commit and report

Check the current branch against the repo's branch rules; when the rules forbid committing on it, stop and report it. Then run `bash scripts/commit-tickets.sh <ticket-dir> [spec-path]` in this skill's folder. It refuses the default branch, a sequence that fails verification, and a Spec that is not `planned`; it commits only the Tickets and the Spec, leaving every other change as it was, and prints the commit hash. When it fails, report the blocker rather than claiming completion. Pushes and external handoffs require a separate user request.

Report the source reference or conversation topic, the ordered Ticket paths, and the commit hash. This skill is complete when the Tickets are written, verified, and committed. Whoever works a Ticket later moves its status with `bash scripts/set-status.sh <ticket-path> <status>` in this skill's folder.

## Ticket template

`new-ticket.sh` writes this shape. What each field holds:

<ticket-template>
Status: ready_for_agent
# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Source:** the Spec or plan path, issue reference, or conversation topic. For a source without a Spec, include the agreed requirements, decisions, and scope boundaries needed for this Ticket.

**Covers:** the Spec's User Story numbers this Ticket delivers, such as `#3, #5`. Leave the line out when the source is not a Spec.

**Blocked by:** the `NN` numbers of the tickets that gate this one, or "None (can start immediately)".

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

**Validation:** executable focused commands for this Ticket, with the acceptance-criteria/instructions basis: the test files this Ticket adds or changes, plus fast project checks such as typecheck. The full suite runs once for the whole sequence, before merge.

</ticket-template>

Avoid implementation file paths or code snippets: they go stale fast. Source references, Ticket references, and executable validation commands are traceability and validation data, not implementation prescriptions. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.
