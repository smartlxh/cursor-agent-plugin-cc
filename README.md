# Cursor Agent plugin for Claude Code

> This project is inspired by and based on [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc), adapted to integrate Cursor Agent into the Claude Code workflow.

Use Cursor Agent from inside Claude Code to delegate tasks or run code reviews.

This plugin is for Claude Code users who want to leverage Cursor Agent's capabilities from the workflow they already have.

## What You Get

- `/cursor-agent:review` for a read-only code review via Cursor Agent
- `/cursor-agent:adversarial-review` for a steerable challenge review
- `/cursor-agent:task`, `/cursor-agent:status`, `/cursor-agent:result`, and `/cursor-agent:cancel` to delegate work and manage background jobs

## Requirements

- **Cursor subscription and authenticated Cursor Agent CLI.**
- **Node.js 18.18 or later**

## Install

Add the marketplace in Claude Code:

```bash
/plugin marketplace add smartlxh/cursor-agent-plugin-cc
```

Install the plugin:

```bash
/plugin install cursor-agent@cursor-agent
```

Reload plugins:

```bash
/reload-plugins
```

Then run:

```bash
/cursor-agent:setup
```

<details>
<summary>Alternative: install from a local path</summary>

```bash
/plugin install --path /path/to/cursor-agent-plugin-cc/plugins/cursor-agent
/reload-plugins
```

</details>

`/cursor-agent:setup` will tell you whether Cursor Agent is ready. If the CLI is missing, it can offer to install it for you.

If you prefer to install the Cursor Agent CLI yourself:

```bash
curl https://cursor.com/install -fsSL | bash
```

If the CLI is installed but not logged in yet:

```bash
!agent login
```

After install, you should see:

- the slash commands listed below
- the `cursor-agent:cursor-rescue` subagent in `/agents`

One simple first run:

```bash
/cursor-agent:review --background
/cursor-agent:status
/cursor-agent:result
```

## Usage

### `/cursor-agent:review`

Runs a code review on your current work via Cursor Agent in read-only (`--mode=ask`) mode.

Use it when you want:

- a review of your current uncommitted changes
- a review of your branch compared to a base branch like `main`

Use `--base <ref>` for branch review. It also supports `--wait` and `--background`.

Examples:

```bash
/cursor-agent:review
/cursor-agent:review --base main
/cursor-agent:review --background
```

### `/cursor-agent:adversarial-review`

Runs a **steerable** review that questions the chosen implementation and design.

It uses the same target selection as `/cursor-agent:review`, including `--base <ref>`. Unlike the standard review, it accepts extra focus text after the flags.

Examples:

```bash
/cursor-agent:adversarial-review
/cursor-agent:adversarial-review --base main challenge whether this was the right caching design
/cursor-agent:adversarial-review --background look for race conditions
```

### `/cursor-agent:task`

Hands a task to Cursor Agent through the `cursor-agent:cursor-rescue` subagent.

Use it when you want Cursor Agent to:

- investigate a bug
- try a fix
- take a different approach

It supports `--background`, `--wait`, `--write`, `--model`, and `--cloud`.

Examples:

```bash
/cursor-agent:task investigate why the tests started failing
/cursor-agent:task --write fix the failing test with the smallest safe patch
/cursor-agent:task --model gpt-5.2 --background investigate the regression
/cursor-agent:task --cloud refactor the auth module
```

### `/cursor-agent:status`

Shows running and recent Cursor Agent jobs for the current repository.

```bash
/cursor-agent:status
/cursor-agent:status task-abc123
```

### `/cursor-agent:result`

Shows the final output for a finished job.

```bash
/cursor-agent:result
/cursor-agent:result task-abc123
```

### `/cursor-agent:cancel`

Cancels an active background job.

```bash
/cursor-agent:cancel
/cursor-agent:cancel task-abc123
```

### `/cursor-agent:setup`

Checks whether the Cursor Agent CLI is installed and authenticated.

## Architecture

This plugin wraps the [Cursor Agent CLI](https://cursor.com/docs/cli/overview) using its non-interactive print mode (`agent -p`). The companion script (`cursor-companion.mjs`) manages:

- **CLI detection and authentication** via `agent --version` and `agent status`
- **Task delegation** via `agent -p "prompt"` in non-interactive mode
- **Code review** by collecting git diff context and sending it to Cursor with a review-focused prompt
- **Background execution** via detached Node.js worker processes
- **Job tracking** with JSON state files scoped to the workspace

An experimental [ACP (Agent Client Protocol)](https://cursor.com/docs/cli/using) client is also included in `cursor-client.mjs` for richer JSON-RPC integration when the ACP protocol stabilizes.

## Typical Flows

### Review Before Shipping

```bash
/cursor-agent:review
```

### Hand A Problem To Cursor Agent

```bash
/cursor-agent:task investigate why the build is failing in CI
```

### Start Something Long-Running

```bash
/cursor-agent:adversarial-review --background
/cursor-agent:task --background investigate the flaky test
```

Then check in with:

```bash
/cursor-agent:status
/cursor-agent:result
```

## FAQ

### Does the plugin use a separate Cursor runtime?

No. This plugin delegates through your local Cursor Agent CLI on the same machine.

### Will it use my existing Cursor configuration?

Yes. The plugin uses the same Cursor Agent CLI you would use directly, including your authentication state and any `.cursor/` configuration.

### Can I hand off to Cursor Cloud Agent?

Yes. Use `--cloud` with `/cursor-agent:task` to push the task to a Cursor Cloud Agent.

## Acknowledgements

This project is based on [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc). The original project integrates OpenAI Codex into Claude Code; this fork replaces Codex with [Cursor Agent CLI](https://cursor.com/docs/cli/overview) while preserving the plugin architecture, job tracking, and command structure.
