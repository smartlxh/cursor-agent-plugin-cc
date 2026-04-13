import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  generateJobId,
  loadState,
  saveState,
  upsertJob,
  listJobs,
  writeJobFile,
  resolveJobFile,
  setConfig,
  getConfig
} from "../plugins/cursor-agent/scripts/lib/state.mjs";

function createTempWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cursor-agent-test-"));
  fs.mkdirSync(path.join(dir, ".git"), { recursive: true });
  return dir;
}

describe("generateJobId", () => {
  it("generates unique ids with prefix", () => {
    const a = generateJobId("task");
    const b = generateJobId("task");
    assert.ok(a.startsWith("task-"));
    assert.ok(b.startsWith("task-"));
    assert.notStrictEqual(a, b);
  });

  it("uses default prefix", () => {
    const id = generateJobId();
    assert.ok(id.startsWith("job-"));
  });
});

describe("state persistence", () => {
  let workspace;

  beforeEach(() => {
    workspace = createTempWorkspace();
    process.env.CLAUDE_PLUGIN_DATA = path.join(workspace, ".plugin-data");
  });

  it("loads default state when no file exists", () => {
    const state = loadState(workspace);
    assert.deepStrictEqual(state.jobs, []);
    assert.strictEqual(state.version, 1);
  });

  it("saves and loads state", () => {
    saveState(workspace, { config: {}, jobs: [{ id: "test-1", status: "running", updatedAt: new Date().toISOString() }] });
    const state = loadState(workspace);
    assert.strictEqual(state.jobs.length, 1);
    assert.strictEqual(state.jobs[0].id, "test-1");
  });

  it("upserts a new job", () => {
    upsertJob(workspace, { id: "job-1", status: "queued" });
    const jobs = listJobs(workspace);
    assert.strictEqual(jobs.length, 1);
    assert.strictEqual(jobs[0].id, "job-1");
    assert.strictEqual(jobs[0].status, "queued");
  });

  it("upserts an existing job", () => {
    upsertJob(workspace, { id: "job-1", status: "queued" });
    upsertJob(workspace, { id: "job-1", status: "running" });
    const jobs = listJobs(workspace);
    assert.strictEqual(jobs.length, 1);
    assert.strictEqual(jobs[0].status, "running");
  });

  it("manages config", () => {
    setConfig(workspace, "foo", "bar");
    const config = getConfig(workspace);
    assert.strictEqual(config.foo, "bar");
  });

  it("writes and reads job files", () => {
    upsertJob(workspace, { id: "job-1", status: "completed" });
    writeJobFile(workspace, "job-1", { result: "ok" });
    const jobFile = resolveJobFile(workspace, "job-1");
    const data = JSON.parse(fs.readFileSync(jobFile, "utf8"));
    assert.strictEqual(data.result, "ok");
  });
});
