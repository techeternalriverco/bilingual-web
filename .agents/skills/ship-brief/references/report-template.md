# <Brief title>: report

Brief: `<brief path>`
Base: `<sha the work started from>`
Head: `<ship branch sha after the last merge, before this report>`
Outcome: done | partial
Version: <component X.Y.Z for each released component, or "none" with the reason>

## Specs

One line per Spec in ship order: path, merge commit, and anything its run left open (baseline smells, untested paths). Gap rounds are marked `gap round 1` or `gap round 2`.

## Decisions

Every decision the Firstmate made without the user, one per line: what was decided, and the Brief section or evidence it rests on.

## Acceptance

The final acceptance check, one line per criterion: `pass`, `fail`, or `manual`, with its evidence. For `manual`, what the user should check on the preview.

## Escalations

Each time the run was `blocked`: why, what the user decided, and when. Leave the section out when there were none.
