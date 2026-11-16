---
name: to-spec
description: "Turn the current conversation into a spec and publish it according to the project's spec conventions: synthesize what you've already discussed."
disable-model-invocation: true
---

This skill takes the current conversation context and codebase understanding and produces a spec. Synthesize settled decisions rather than restarting the requirements interview; ask only for missing decisions needed to publish.

Before writing the Spec, read [Spec status](spec-status.md). Choose the applicable `specs/` directory for the work and write under its current-date `YYYY-MM-DD` folder, creating that folder if needed. Consult the project's agent instructions and documentation for any other destination conventions. If the applicable `specs/` directory is unspecified or the conventions conflict, ask the user rather than inventing a location or precedence.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use terminology from the applicable product and implementation documentation throughout the spec, and respect any ADRs in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

   Give each seam its test layer.

3. Estimate how many Tickets the Spec will produce. Sketch the tracer-bullet slices that [to-tickets](../to-tickets/SKILL.md) would draft: apply its vertical-slice rules, count any prefactoring as its own Ticket, and size each slice to fit a single fresh context window. If the estimate exceeds 5 Tickets, narrow the scope and split the work into several Specs, each estimated at 5 Tickets or fewer:

   - Split along user-facing outcomes so each Spec is demoable or verifiable on its own, not along layers.
   - Order the Specs so prerequisites come first; a Spec may depend only on Specs earlier in the order.
   - Record dependencies in each Spec's `Depends on` list, right after the title: one item per earlier sibling Spec it depends on, by path, with what that Spec provides that this one uses.

4. Once requirements discussion is complete, write each spec using the template in [spec-template.md](spec-template.md) with the exact first line `Status: ready_for_planning`, then place it in the applicable dated `specs/` folder. Verify each Spec's first line, destination, and that its Ticket estimate is 5 or fewer, then report the resulting paths in dependency order for Ticket planning. Creating the Spec does not advance it to `planned`, `implementing`, `completed`, or `merged`. This skill is complete when the file is written and verified; Git commits, pushes, and external handoffs require a separate user request.
