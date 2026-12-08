# Linting scope

`biome.json` follows the shared project template. It uses Biome's current `preset: "recommended"` spelling for the same recommended rules.

- Markdown is excluded: it is documentation, not code, and Biome's formatter would rewrite pipeline-managed Specs and Tickets.
- The HTML captures in `specs/` and `utils/testing/` are excluded to preserve the original third-party DOM that the translation tests reproduce. Authored extension HTML remains checked.
- Test files and the `utils/testing/x-new.ts` fixture helper may assert that fixture values are non-null. These assertions keep the tested conditions readable and let missing fixture nodes or values fail the test directly. Application code keeps the recommended rule enabled.
