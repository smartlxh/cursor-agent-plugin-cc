import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  binaryAvailable,
  formatCommandFailure,
  terminateProcessTree
} from "../plugins/cursor-agent/scripts/lib/process.mjs";

describe("binaryAvailable", () => {
  it("returns available: true for node", () => {
    const result = binaryAvailable("node", ["--version"]);
    assert.strictEqual(result.available, true);
    assert.ok(result.detail.startsWith("v"));
  });

  it("returns available: false for a missing binary", () => {
    const result = binaryAvailable("__nonexistent_binary__", ["--version"]);
    assert.strictEqual(result.available, false);
    assert.strictEqual(result.detail, "not found");
  });
});

describe("formatCommandFailure", () => {
  it("formats a failed command with exit code", () => {
    const result = formatCommandFailure({
      command: "agent",
      args: ["--version"],
      status: 1,
      signal: null,
      stderr: "some error",
      stdout: ""
    });
    assert.ok(result.includes("agent --version"));
    assert.ok(result.includes("exit=1"));
    assert.ok(result.includes("some error"));
  });

  it("formats a signalled command", () => {
    const result = formatCommandFailure({
      command: "agent",
      args: [],
      status: null,
      signal: "SIGTERM",
      stderr: "",
      stdout: ""
    });
    assert.ok(result.includes("signal=SIGTERM"));
  });
});

describe("terminateProcessTree", () => {
  it("returns attempted: false for non-finite PID", () => {
    const result = terminateProcessTree(Number.NaN);
    assert.strictEqual(result.attempted, false);
    assert.strictEqual(result.delivered, false);
  });

  it("returns attempted: true, delivered: false for missing PID", () => {
    const result = terminateProcessTree(999999999);
    assert.strictEqual(result.attempted, true);
    assert.strictEqual(result.delivered, false);
  });
});
