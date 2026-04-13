import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  renderSetupReport,
  renderReviewResult,
  renderTaskResult,
  renderStatusReport,
  renderCancelReport,
  renderStoredJobResult
} from "../plugins/cursor-agent/scripts/lib/render.mjs";

describe("renderSetupReport", () => {
  it("renders a ready report", () => {
    const report = {
      ready: true,
      node: { detail: "v22.0.0" },
      agent: { detail: "Cursor Agent 1.0.0" },
      auth: { detail: "Logged in as user@example.com" },
      actionsTaken: [],
      nextSteps: []
    };
    const output = renderSetupReport(report);
    assert.ok(output.includes("# Cursor Agent Setup"));
    assert.ok(output.includes("Status: ready"));
    assert.ok(output.includes("v22.0.0"));
  });

  it("renders a report needing attention", () => {
    const report = {
      ready: false,
      node: { detail: "v22.0.0" },
      agent: { detail: "not found" },
      auth: { detail: "not authenticated" },
      actionsTaken: [],
      nextSteps: ["Install Cursor Agent CLI."]
    };
    const output = renderSetupReport(report);
    assert.ok(output.includes("needs attention"));
    assert.ok(output.includes("Install Cursor Agent CLI."));
  });
});

describe("renderReviewResult", () => {
  it("renders a successful review", () => {
    const output = renderReviewResult(
      { status: 0, stdout: "No issues found.", stderr: "" },
      { reviewLabel: "Review", targetLabel: "working tree diff" }
    );
    assert.ok(output.includes("# Cursor Agent Review"));
    assert.ok(output.includes("No issues found."));
  });

  it("renders a failed review", () => {
    const output = renderReviewResult(
      { status: 1, stdout: "", stderr: "connection failed" },
      { reviewLabel: "Review", targetLabel: "working tree diff" }
    );
    assert.ok(output.includes("failed"));
  });
});

describe("renderTaskResult", () => {
  it("renders raw output when present", () => {
    const output = renderTaskResult(
      { rawOutput: "Task completed successfully.\n", failureMessage: "" },
      { title: "Task", jobId: "test-1", write: false }
    );
    assert.strictEqual(output, "Task completed successfully.\n");
  });

  it("renders failure message when no output", () => {
    const output = renderTaskResult(
      { rawOutput: "", failureMessage: "Agent crashed." },
      { title: "Task", jobId: "test-1", write: false }
    );
    assert.ok(output.includes("Agent crashed."));
  });
});

describe("renderStatusReport", () => {
  it("renders empty status", () => {
    const output = renderStatusReport({
      running: [],
      latestFinished: null,
      recent: [],
      config: {}
    });
    assert.ok(output.includes("No jobs recorded yet."));
  });

  it("renders running jobs", () => {
    const output = renderStatusReport({
      running: [{
        id: "task-1",
        status: "running",
        kindLabel: "task",
        phase: "running",
        elapsed: "5s",
        summary: "Fix bug"
      }],
      latestFinished: null,
      recent: [],
      config: {}
    });
    assert.ok(output.includes("task-1"));
    assert.ok(output.includes("Fix bug"));
  });
});

describe("renderCancelReport", () => {
  it("renders cancellation", () => {
    const output = renderCancelReport({
      id: "task-1",
      title: "Cursor Agent Task",
      summary: "Fix bug"
    });
    assert.ok(output.includes("Cancelled task-1"));
    assert.ok(output.includes("Fix bug"));
  });
});

describe("renderStoredJobResult", () => {
  it("renders raw output from stored job", () => {
    const output = renderStoredJobResult(
      { id: "task-1", status: "completed", title: "Task" },
      { result: { rawOutput: "Done!\n" } }
    );
    assert.strictEqual(output, "Done!\n");
  });

  it("renders fallback when no stored result", () => {
    const output = renderStoredJobResult(
      { id: "task-1", status: "completed", title: "Task" },
      null
    );
    assert.ok(output.includes("No captured result"));
  });
});
