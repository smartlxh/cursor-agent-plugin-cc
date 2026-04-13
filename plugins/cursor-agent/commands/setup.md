---
description: Check whether the Cursor Agent CLI is installed and authenticated
argument-hint: ''
allowed-tools: Bash(node:*), Bash(curl:*), Bash(agent:*), AskUserQuestion
---

Run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cursor-companion.mjs" setup --json $ARGUMENTS
```

If the result says the Cursor Agent CLI is unavailable:
- Use `AskUserQuestion` exactly once to ask whether Claude should install the Cursor Agent CLI now.
- Put the install option first and suffix it with `(Recommended)`.
- Use these two options:
  - `Install Cursor Agent CLI (Recommended)`
  - `Skip for now`
- If the user chooses install, run:

```bash
curl https://cursor.com/install -fsSL | bash
```

- Then rerun:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cursor-companion.mjs" setup --json $ARGUMENTS
```

If the Cursor Agent CLI is already installed or curl is unavailable:
- Do not ask about installation.

Output rules:
- Present the final setup output to the user.
- If installation was skipped, present the original setup output.
- If the CLI is installed but not authenticated, preserve the guidance to run `!agent login`.
