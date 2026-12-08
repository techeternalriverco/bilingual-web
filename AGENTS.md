# Agent Instructions

## Communication

Invoke the globally installed `$i-have-adhd` skill at the start of every session and follow it for all communication with Lester until he says "stop adhd mode" or "normal mode".

## Project Context

Shared project rules, terminology, behavior, and decisions live in `docs/`. Create it when the first rule needs it. Source code, configuration, and tests are the source of truth for the current implementation state.

When documentation is missing, ambiguous, or in conflict, surface the gap and ask instead of inventing a project rule. When a change introduces or modifies a rule, update the document that owns it in the same change.

## Linting and Pre-Commit

Every commit runs the repository's `.githooks/pre-commit` hook via `git config core.hooksPath .githooks`, checking lint, formatting, and disallowed comments on staged code files. In JS/TS and Go code, add only shebangs and linter/compiler directives as comments. The hook enforces this on newly added staged JS/TS lines; this repository has no Go code. Never bypass the hook with `git commit --no-verify`. Include the repository's full lint and formatting checks in the full verification suite before merging.

## Backlog

When work turns up a code smell you leave in place, or a path, device, or browser you could not test, record it with the `backlog` skill before you finish, rather than only mentioning it in your reply or report.
