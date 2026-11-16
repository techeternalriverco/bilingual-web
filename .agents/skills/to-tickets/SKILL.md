---
name: to-tickets
description: Break a plan, spec, or the current conversation into ordered tracer-bullet Tickets and publish them according to the repository's Ticket placement and status rules.
disable-model-invocation: true
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

Before publishing in this repository, read [Ticket status](ticket-status.md) and [Spec status](../to-spec/spec-status.md). Local Ticket files belong in an applicable `todos/YYYY-MM-DD/<feature>/` folder; create the date and feature folders if needed. Consult agent instructions and documentation for any additional ticket and dependency conventions. If the applicable `todos/` directory or feature folder is unspecified, or the conventions conflict, ask rather than inventing a layout or precedence. Use an issue tracker only when the user requests it or the project's documented conventions require it.

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use terminology from the applicable product and implementation documentation, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first

</vertical-slice-rules>

Give each Ticket its **blocking edges**: the other Tickets whose work must precede its start. A Ticket with no blockers has no Ticket dependencies.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 4. Publish the tickets

Identify the sequence's source using the source documentation rules in [Ticket status](ticket-status.md). A plan, issue, or conversation can be converted directly into Tickets without creating a Spec or asking for one. If a source Spec exists, reference its path in each Ticket and check its first-line status before writing Tickets. Check for an existing Ticket sequence for the same source. If the source Spec's status is not `ready_for_planning` or a sequence already exists, ask the user how to proceed before changing artifacts.

Write the complete sequence under the placement rules above. Start each local Ticket with the exact first line `Status: ready_for_agent` only when its information, acceptance criteria, dependency order, and executable validation commands are sufficient to begin implementation once its blockers are resolved. Verify each Ticket's first line and destination, that every blocker resolves to a Ticket in the sequence, and that the dependency order has no cycles. Once the complete sequence is written and verified, update the source Spec from `ready_for_planning` to `planned` if one exists. Proceed directly to committing the verified artifacts; no Ticket approval checkpoint is required.

- **Local files** → write one file per Ticket in the applicable dated feature folder, with filenames numbered in dependency order (blockers first). Each file's "Blocked by" lists the identifiers/titles it depends on. Use the per-ticket file template below, adding any fields required by the project contract: one Ticket per file, never a single combined file.

Arrange Tickets in dependency order for planning and filename order within each sequence.

Do NOT close or modify any parent issue.

### 5. Commit and report

Commit the local Ticket files and any source Spec status update without requesting additional user approval. Stage only changes produced by this run, inspect the staged diff, and preserve unrelated working-tree and staged changes. If unrelated changes cannot be safely excluded or the commit fails, report the blocker rather than claiming completion. Pushes and external handoffs still require a separate user request.

Report the source reference or conversation topic, ordered Ticket references, and commit hash. For local artifacts, this skill is complete when the artifacts are written, verified, and committed. For tracker-only Tickets, report their references and commit any local source Spec status update; if there are no local changes, state that no commit was needed.

## Ticket templates

<local-ticket-template>
Status: ready_for_agent
# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Source:** the Spec or plan path, issue reference, or conversation topic. For a source without a Spec, include the agreed requirements, decisions, and scope boundaries needed for this Ticket.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

**Validation:** executable focused commands for this Ticket, with the acceptance-criteria/instructions basis: the test files and end-to-end specs this Ticket adds or changes, plus fast project checks such as typecheck. The full suite runs once for the whole sequence, before merge.

</local-ticket-template>

<issue-template>

## Parent

A reference to the parent issue on the tracker (if the source was an existing issue, otherwise omit this section).

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation. Include the source and scope boundaries under the source documentation rules in Ticket status; capture the relevant agreed requirements and decisions when there is no Spec.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)".

Add any other project-required fields (such as validation or required skills) before marking the issue ready.

</issue-template>

In either form, avoid implementation file paths or code snippets: they go stale fast. Source references, Ticket references, and executable validation commands are traceability and validation data, not implementation prescriptions. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.
