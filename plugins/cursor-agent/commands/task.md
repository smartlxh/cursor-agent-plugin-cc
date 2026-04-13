---
description: Delegate a coding task to Cursor Agent
argument-hint: "[--background|--wait] [--write] [--model <model>] [--cloud] [what Cursor Agent should do]"
context: fork
allowed-tools: Bash(node:*), AskUserQuestion
---

Route this request to the `cursor-agent:cursor-rescue` subagent.
The final user-visible response must be the Cursor Agent output verbatim.

Raw user request:
$ARGUMENTS

Execution mode:

- If the request includes `--background`, run the `cursor-agent:cursor-rescue` subagent in the background.
- If the request includes `--wait`, run the `cursor-agent:cursor-rescue` subagent in the foreground.
- If neither flag is present, default to foreground.
- `--background` and `--wait` are execution flags for Claude Code. Do not forward them to `task`, and do not treat them as part of the natural-language task text.
- `--model` is a runtime-selection flag. Preserve it for the forwarded `task` call, but do not treat it as part of the natural-language task text.
- `--cloud` means hand off to Cursor cloud agent. Forward it to the companion script.

Operating rules:

- The subagent is a thin forwarder only. It should use one `Bash` call to invoke `node "${CLAUDE_PLUGIN_ROOT}/scripts/cursor-companion.mjs" task ...` and return that command's stdout as-is.
- Return the companion stdout verbatim to the user.
- Do not paraphrase, summarize, rewrite, or add commentary before or after it.
- Leave `--model` unset unless the user explicitly asks for a specific model.
- If the user did not supply a request, ask what Cursor Agent should investigate or fix.
