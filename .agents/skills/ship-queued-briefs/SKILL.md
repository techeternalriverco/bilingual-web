---
name: ship-queued-briefs
description: "Deliver this repo's queued Briefs one at a time with ship-brief until the queue is empty, recording each Brief's state in .pipeline/briefs.jsonl. Invoke as `/ship-queued-briefs` from the main checkout."
disable-model-invocation: true
---

# Ship Queued Briefs

Deliver the repo's queued Briefs one at a time with the `ship-brief` skill, oldest first, until none is queued. A **Brief** is a requirement the user confirmed in the hub; you own everything from it to a pushed result. Run every script from the repo's main checkout; the scripts find the repo from their own location.

## Queue

`.pipeline/briefs.jsonl` is the only record of what has been delivered. It is append-only: each line is `{"ts", "brief", "state", "sha"?, "message"?}` with `state` one of `queued | started | done | partial | blocked`, and a Brief's latest line is its state. Write it only through these scripts:

- `bash .agents/skills/ship-queued-briefs/scripts/enqueue.sh <brief-path>` appends `queued` unless the Brief is already `queued`, `started`, or `blocked`.
- `bash .agents/skills/ship-queued-briefs/scripts/start-next.sh` takes the oldest queued Brief, appends `started`, and prints its path, or prints "queue empty".
- `bash .agents/skills/ship-queued-briefs/scripts/record.sh <brief-path> <started|done|partial|blocked> [sha] [message]` appends a later state and, for `done`, `partial`, and `blocked`, shows the user a desktop notification. Those three are the only notifications the user gets about a Brief, so make the message the one line they need.

## Rules

1. Deliver at most one Brief at a time. A run is active from the moment `start-next.sh` prints a Brief until `ship-brief` records `done`, `partial`, or `blocked` for it.
2. When no run is active and you are not paused, run `start-next.sh`. If it prints a Brief, invoke the `ship-brief` skill with the Skill tool on that path. If it prints "queue empty", reply "queue empty" and stop.
3. After `done` or `partial`, apply rule 2.
4. After `blocked`, you are paused: start no other Brief and wait for the user in this pane. When the user's answer lets the run go on, record `started` again and continue `ship-brief` where it stopped. When the user abandons it, record `partial` with what was delivered, and you are unpaused.
5. When `/ship-queued-briefs` is invoked again, apply rule 2 if no run is active and you are unpaused; otherwise acknowledge in one line. A `[ship-spec-auto <slug>]` prompt belongs to the active run: hand it to `ship-brief`.
6. Never push except where `ship-brief` says, never force, and never touch `main`. Stay in the main checkout on the ship branch: the `target=` value in `.agents/ship-spec.conf`, read each time you need it. If the file or the key is absent, record `blocked` with that reason.

Start now by applying rule 2.
