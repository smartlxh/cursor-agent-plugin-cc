---
description: Run a steerable adversarial code review via Cursor Agent
argument-hint: '[--wait|--background] [--base <ref>] [--scope auto|working-tree|branch] [focus text]'
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node:*), Bash(git:*), AskUserQuestion
---

Run a Cursor Agent adversarial review through the companion script.

Raw slash-command arguments:
`$ARGUMENTS`

Core constraint:
- This command is review-only.
- Do not fix issues, apply patches, or suggest that you are about to make changes.
- Your only job is to run the review and return the output verbatim to the user.

This command works the same as `/cursor-agent:review` but uses an adversarial review prompt.
It supports extra focus text after the flags.

Execution mode rules:
- If the raw arguments include `--wait`, run in foreground.
- If the raw arguments include `--background`, run in background.
- Otherwise, estimate review size and use `AskUserQuestion` exactly once with:
  - `Wait for results`
  - `Run in background`

Foreground flow:
- Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cursor-companion.mjs" adversarial-review "$ARGUMENTS"
```
- Return the command stdout verbatim.

Background flow:
- Launch with `Bash` in the background.
- Tell the user: "Cursor Agent adversarial review started in the background. Check `/cursor-agent:status` for progress."
