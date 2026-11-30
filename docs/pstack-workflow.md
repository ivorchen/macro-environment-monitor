# pstack for Macro Environment Monitor

Start with the outcome the user can observe. For a fund-flow change, for example, specify a week, a category, and the value expected to appear in Overview. Identify the first boundary where an incorrect value would become visible. Read the relevant contract from the [project guide](../AGENTS.md). For complex work, use the existing [astra-orchestrator](../.agents/skills/astra-orchestrator/SKILL.md) for delegation and model selection. Give each worker a bounded file scope and a concrete check. The integrating agent verifies the result.

## Choose a path

- **Investigate or debug.** Capture one failing observation. Follow its date, units and sign through the provider response, normalized row, cache, API and rendered panel until the first discrepancy. An HTTP 200 can still contain an unavailable payload. Check the observation date and retrieval timestamp separately. When independently published totals and components differ, compare the source tables and their precision before changing the calculation. For a fix, reproduce the failing case against the changed boundary and rerun the original user-visible path.
- **Build a feature.** Start with one real example and the expected result when its input is missing. Trace the smallest complete path from source to user. For a new descriptive panel, check that it leaves composite score and coverage intact. For scoring changes, compare the affected inputs, weights and coverage against the versioned methodology. Exercise the normal route and affected locales.
- **Review or verify.** Inspect the actual diff and the running revision. Prioritize errors that plausible-looking output could hide, such as joining releases from different weeks, treating a missing value as zero, or displaying cached data as newly fetched. For a review, report the finding with its location and reproduction. For a verification request, perform the checks directly.

## Establish what passed

Choose checks that could disprove the result. Run a focused regression during development and the repository validation gate for integrated code changes. For UI work, open the running dashboard in a browser, wait for the panel to settle, and exercise the affected control. Compare the rendered value with the API and the provider release for the same observation date. If the provider is unavailable, verify that state and identify which part of the live path remains untested. A fixture replay establishes parser or rendering behavior. A cache hit establishes what the server can currently serve. Claim a fresh upstream read only when measured.

When a check fails, use the failure to narrow the cause. If a different build mode or test input succeeds, name the mode or input that passed. Report the user-visible result and any remaining limitation. Apply the user's existing scope to publishing, pushing, or deployment.

This is an independently written Codex workflow informed by Lauren Tan's task routing and verification approach. [Upstream pstack](https://github.com/cursor/plugins/tree/main/pstack) · [Upstream license](https://github.com/cursor/plugins/blob/main/pstack/LICENSE)
