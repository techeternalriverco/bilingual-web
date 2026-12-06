---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Bugs (does the code do something wrong, or break a rule the caller passes?) and Spec (does the code match what the originating spec asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Reviews committed changes only. Use when the user wants to review a branch, a PR, or asks to \"review since X\"."
---

Two-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Bugs**: does the code do something wrong, or break a rule in a source the caller passed?
- **Spec**: does the code faithfully implement the originating spec?

Both axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Run `bash scripts/review-range.sh <fixed-point>` in this skill's folder, from inside the repo. It prints the diff command (`git diff <fixed-point>...HEAD`, three-dot, so the comparison is against the merge-base), the commits, the changed files, and any uncommitted changes. It fails when the fixed point does not resolve or the diff is empty: stop there and report it, so a bad ref never reaches two parallel sub-agents.

The diff covers commits only. When the script lists uncommitted changes, say so and ask whether to commit them first: the review will not see them.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. A path the caller passed.
2. What `bash scripts/find-spec.sh <fixed-point>` prints, when the caller passed none. It lists candidates and you choose: a Spec file under a `specs/` folder that the diff touches or that is named like the branch, then issue references in the commit messages (`#123`, GitLab `!67`). For an issue, fetch its body and comments from the tracker.
3. If it prints `none`, or no candidate is the spec, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the rule sources

**Rule sources** are files the caller passed that hold rules the change must follow, such as a repo's test rules. When the caller passed none, there are none: do not search the repo for coding-standard documents. How code is written is the job of the repo's linter and other tooling, not of this review.

Two limits apply to every rule source:

- **Only what the diff shows.** A rule about how the work was done, rather than what the code looks like, leaves no trace in a diff, so skip it.
- **Skip what tooling enforces.** A rule the repo's linter, typechecker, or formatter already checks is not a finding.

### 4. Spawn both sub-agents in parallel

**Bugs sub-agent prompt** should include:

- The full diff command and commit list.
- The absolute path of each rule source, and the two limits on them from step 3.
- The absolute path of [references/finding-format.md](references/finding-format.md), with the instruction to read it before reporting. Pass the path; do not retype the format.
- The brief: "Report every finding, each in the format that file gives, and nothing else. Read the diff, and read the code around each hunk and the callers of anything it changes, so you judge the change in context. (a) `bug`: a defect the diff adds or makes worse: wrong logic, an input or state it mishandles, a broken caller of something it changed, a missing or wrong error path, a race, a leak. Every `bug` needs a failure scenario: a concrete input or state, and the wrong result it produces. If you cannot write that scenario, do not report the finding. (b) `violation`: a place where the diff clearly breaks a rule in a rule source you were given. Cite the rule as file + rule. If the breach is arguable, do not report it. Do not report naming, structure, style, anything tooling enforces, or a defect in code the diff did not touch."

**Spec sub-agent prompt** should include:

- The diff command and commit list.
- The path or fetched contents of the spec.
- Anything else the caller passed to hold against the spec, such as a list of the end-to-end tests the change added. An item the spec does not ask for is `unrequested`.
- The absolute path of [references/finding-format.md](references/finding-format.md), with the instruction to read it before reporting. Pass the path; do not retype the format.
- The brief: "Report every finding, each in the format that file gives, and nothing else. (a) `missing`: a requirement the spec asked for that is absent or partial. (b) `unrequested`: behaviour in the diff that wasn't asked for (scope creep). (c) `wrong`: a requirement that looks implemented but where the implementation looks wrong. The spec's testing decisions are requirements too: a test it asks for that is absent is a finding. Quote the spec line for each finding."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Read [references/finding-format.md](references/finding-format.md) yourself before you aggregate: it defines each kind and what a complete finding holds.

Write the two reports to one file, under `## Bugs` and `## Spec` headings, then run `bash scripts/check-findings.sh <that file>` in this skill's folder. It checks every finding against the format and prints the count per axis. Repair each finding it names, from what the sub-agent wrote, and run it again until it prints `OK`. Change nothing else: keep every finding and its kind as the sub-agent wrote it. Then present the file's contents. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

End with a one-line summary: the count of findings per axis, as the script printed them, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

## Why two axes

A change can pass one axis and fail the other:

- Code that works and breaks no rule but implements the wrong thing → **Bugs pass, Spec fail.**
- Code that does exactly what the spec asked but fails on an input the spec never mentioned → **Spec pass, Bugs fail.**

Reporting them separately stops one axis from masking the other.
