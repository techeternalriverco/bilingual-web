Status: ready_for_planning
# <Spec title>

Brief: `<absolute path of the Brief this Spec serves>`

Only when the Spec serves a Brief, a requirement the user confirmed before this Spec was written. Leave the line out otherwise.

Depends on:
- `<path of an earlier sibling Spec>`: <what that Spec provides that this one uses>

Only when the work was split: one item per earlier sibling Spec this Spec depends on, by its path from the repo root, followed by what it provides that this Spec uses (a module, an interface, data, a page). Leave the list out otherwise.

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A numbered list of user stories that covers every user-visible behaviour the Spec delivers, one story per behaviour. Tickets cite stories by number, so keep the numbering stable. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

## Implementation Decisions

The **contract** the work must hold, binding on whoever implements it:

- User-visible behaviour and specific interactions
- Interfaces, schemas, and API contracts that other modules or Specs use
- Invariants that must keep holding
- Architectural decisions the Brief (if any) or a sibling Spec depends on

Leave the **approach** to the implementer: algorithms, heuristics, tool parameters, and how internal modules split. The implementer picks it and records why, so an approach that meets reality changes without a Spec revision.

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly. The `Brief` and `Depends on` paths are traceability data, not implementation file paths, so they stay.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Each new end-to-end test, on its own line as `New end-to-end test: <the user flow it covers>`, with where it was asked for. Name no other test, seam, or layer: the implementer chooses them
- Prior art for the tests (i.e. similar types of tests in the codebase)
- Manual checks after merge: any check that needs a push, a deploy, external credentials, or a human at a device, since agents cannot run it in an isolated checkout

## Out of Scope

A description of the things that are out of scope for this spec. When the work was split, name the sibling Specs that cover the excluded scope.
