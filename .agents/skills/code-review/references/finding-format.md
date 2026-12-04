# Finding format

Every finding in a code review has this shape, so whoever acts on the review can sort findings without reading them again:

```markdown
- **<kind>** | <rule> | `<path>:<line>`
  - Evidence: <the hunk, quoted; a Spec finding quotes the spec line too>
  - Failure: <`bug` only: the input or state, then the wrong result>
  - Fix: <what to change, in one sentence>
```

`<kind>` is exactly one of:

| Axis | Kind | Meaning |
| --- | --- | --- |
| Bugs | `bug` | A defect the diff adds or makes worse, with its failure scenario. |
| Bugs | `violation` | A clear breach of a rule in a rule source. |
| Spec | `missing` | A requirement that is absent or partial. |
| Spec | `unrequested` | Behaviour the spec did not ask for. |
| Spec | `wrong` | A requirement implemented incorrectly. |

Every finding must be fixed before the change is done, so report only what you are sure of. A breach you would have to argue for is not a finding: leave it out.

`<rule>` is the defect in a few words, the rule as `<file>: <rule>`, or the spec requirement in a few words. A `bug` without a `Failure` line is not a finding: drop it. `<path>:<line>` is the place in the diff; a `missing` finding with no place in the diff writes `-`.

Report every finding: there is no word limit, and one finding is one entry, never a paragraph that covers several. A sub-agent with no findings replies with the single line `No findings.`
