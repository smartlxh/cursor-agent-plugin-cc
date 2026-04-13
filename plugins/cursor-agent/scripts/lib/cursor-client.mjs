import { spawn } from "node:child_process";
import process from "node:process";
import readline from "node:readline";

import { binaryAvailable } from "./process.mjs";

/**
 * Checks whether the Cursor Agent CLI (`agent`) is installed and returns
 * version information.
 */
export function getCursorAgentAvailability(cwd) {
  return binaryAvailable("agent", ["--version"], { cwd });
}

/**
 * Checks authentication status by running `agent status`.
 */
export function getCursorAgentAuthStatus(cwd) {
  const result = binaryAvailable("agent", ["status"], { cwd });
  if (!result.available) {
    return {
      available: false,
      loggedIn: false,
      detail: result.detail
    };
  }

  const output = result.detail.toLowerCase();
  const loggedIn = output.includes("logged in") ||
                   output.includes("authenticated") ||
                   output.includes("email:") ||
                   !output.includes("not logged in");
  return {
    available: true,
    loggedIn,
    detail: result.detail
  };
}

/**
 * Runs `agent -p` (non-interactive / print mode) with the given prompt
 * and returns the full stdout/stderr output.
 *
 * This is the primary execution path for delegating one-shot tasks to
 * Cursor Agent from within Claude Code.
 */
export function runNonInteractive(cwd, options = {}) {
  const args = ["-p", options.prompt ?? ""];

  if (options.model) {
    args.push("--model", options.model);
  }
  if (options.mode) {
    args.push("--mode", options.mode);
  }
  if (options.outputFormat) {
    args.push("--output-format", options.outputFormat);
  }
  if (options.worktree) {
    args.push("--worktree");
  }

  return new Promise((resolve, reject) => {
    const child = spawn("agent", args, {
      cwd,
      env: options.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true
    });

    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      options.onStdout?.(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      options.onStderr?.(chunk);
    });

    child.on("error", reject);

    child.on("exit", (code, signal) => {
      resolve({
        status: code ?? 1,
        signal,
        stdout,
        stderr,
        pid: child.pid
      });
    });
  });
}

/**
 * ACP (Agent Client Protocol) client that communicates with Cursor Agent
 * over stdio using JSON-RPC.
 *
 * Spawns `agent acp` as a child process and provides request/notification
 * methods following the same pattern as the Codex app-server client.
 */
export class CursorAcpClient {
  constructor(cwd, options = {}) {
    this.cwd = cwd;
    this.options = options;
    this.pending = new Map();
    this.nextId = 1;
    this.stderr = "";
    this.closed = false;
    this.exitError = null;
    this.notificationHandler = null;

    this.exitPromise = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
  }

  static async connect(cwd, options = {}) {
    const client = new CursorAcpClient(cwd, options);
    await client.initialize();
    return client;
  }

  async initialize() {
    this.proc = spawn("agent", ["acp"], {
      cwd: this.cwd,
      env: this.options.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true
    });

    this.proc.stdout.setEncoding("utf8");
    this.proc.stderr.setEncoding("utf8");

    this.proc.stderr.on("data", (chunk) => {
      this.stderr += chunk;
    });

    this.proc.on("error", (error) => {
      this.handleExit(error);
    });

    this.proc.on("exit", (code, signal) => {
      const detail =
        code === 0
          ? null
          : new Error(`agent acp exited unexpectedly (${signal ? `signal ${signal}` : `exit ${code}`}).`);
      this.handleExit(detail);
    });

    this.readline = readline.createInterface({ input: this.proc.stdout });
    this.readline.on("line", (line) => {
      this.handleLine(line);
    });

    await this.request("initialize", {
      clientInfo: {
        name: "cursor-agent-plugin",
        version: "0.1.0"
      }
    });
  }

  request(method, params) {
    if (this.closed) {
      throw new Error("Cursor ACP client is closed.");
    }

    const id = this.nextId;
    this.nextId += 1;

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.sendMessage({ jsonrpc: "2.0", id, method, params });
    });
  }

  notify(method, params = {}) {
    if (this.closed) {
      return;
    }
    this.sendMessage({ jsonrpc: "2.0", method, params });
  }

  setNotificationHandler(handler) {
    this.notificationHandler = handler;
  }

  handleLine(line) {
    if (!line.trim()) {
      return;
    }

    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }

    if (message.id !== undefined && !message.method) {
      const pending = this.pending.get(message.id);
      if (!pending) {
        return;
      }
      this.pending.delete(message.id);

      if (message.error) {
        pending.reject(new Error(message.error.message ?? `ACP ${pending.method} failed.`));
      } else {
        pending.resolve(message.result ?? {});
      }
      return;
    }

    if (message.method && this.notificationHandler) {
      this.notificationHandler(message);
    }
  }

  handleExit(error) {
    if (this.exitResolved) {
      return;
    }

    this.exitResolved = true;
    this.exitError = error ?? null;

    for (const pending of this.pending.values()) {
      pending.reject(this.exitError ?? new Error("Cursor ACP connection closed."));
    }
    this.pending.clear();
    this.resolveExit(undefined);
  }

  sendMessage(message) {
    const line = `${JSON.stringify(message)}\n`;
    const stdin = this.proc?.stdin;
    if (!stdin) {
      throw new Error("Cursor ACP stdin is not available.");
    }
    stdin.write(line);
  }

  async close() {
    if (this.closed) {
      await this.exitPromise;
      return;
    }

    this.closed = true;

    if (this.readline) {
      this.readline.close();
    }

    if (this.proc && !this.proc.killed) {
      this.proc.stdin.end();
      setTimeout(() => {
        if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
          this.proc.kill("SIGTERM");
        }
      }, 50).unref?.();
    }

    await this.exitPromise;
  }
}
