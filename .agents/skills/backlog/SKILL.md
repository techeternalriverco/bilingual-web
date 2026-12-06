---
name: backlog
description: "Record, query, and close follow-up work (baseline smells, untested paths) in a component's backlog/backlog.jsonl. Use when adding backlog records, listing open ones to pick work for a Spec, or marking records fixed or wontfix."
---

# Backlog

A component's backlog is `<component>/backlog/backlog.jsonl`, beside its `specs/` directory (`backlog/backlog.jsonl` when Specs live in the repo root's `specs/`). Write it only through `scripts/backlog.sh`; `.gitattributes` merges it with `merge=union`.

The file is append-only. A record starts as one line, and every status change appends `{id, updated, status, ref}` for that id, so one id spans several lines. Read records with `backlog.sh list`, which folds each id into its current state; a plain search returns every line.

## Record

| Field | Meaning |
|---|---|
| `id` | `<date>-<slug>-NN`, from the run or topic slug |
| `ts` | creation time (UTC); `updated` is the latest status change |
| `kind` | `smell` (a baseline smell from review) or `untested` (a path, device, or browser not checked) |
| `smell` | for `smell`: the smell name used in code review (Duplicated Code, Feature Envy, ...) |
| `summary` | one line |
| `detail` | the evidence: symbols, files, and why it matters |
| `files` | paths it concerns, for grouping related records into one Spec |
| `source` | `{spec, merge}`: the Spec and merge commit whose run found it |
| `status` | `open`, `specced`, `fixed`, or `wontfix` |
| `ref` | the Spec path (`specced`), merge sha (`fixed`), or reason (`wontfix`) |

## Commands

Run from the repo root:

- Add: `bash .agents/skills/backlog/scripts/backlog.sh add <file> <slug> <smell|untested> "<summary>" "<detail>" [--smell "<name>"] [--file <path>]... [--spec <path>] [--merge <sha>]` prints the new id.
- Change status: `backlog.sh status <file> <id> <open|specced|fixed|wontfix> <ref>`.
- Query: `backlog.sh list <file> [status]`; `list <file> open` is the work still waiting for a Spec.

Commit backlog changes on their own as `docs(backlog): <what changed>`.
