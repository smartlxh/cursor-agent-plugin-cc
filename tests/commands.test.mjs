import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = path.resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "..",
  "plugins",
  "cursor-agent"
);

describe("command files", () => {
  const commandDir = path.join(PLUGIN_ROOT, "commands");
  const expectedCommands = [
    "setup.md",
    "review.md",
    "adversarial-review.md",
    "task.md",
    "status.md",
    "result.md",
    "cancel.md"
  ];

  for (const file of expectedCommands) {
    it(`${file} exists and has frontmatter`, () => {
      const filePath = path.join(commandDir, file);
      assert.ok(fs.existsSync(filePath), `Missing command file: ${file}`);
      const content = fs.readFileSync(filePath, "utf8");
      assert.ok(content.startsWith("---"), `${file} should start with frontmatter`);
      assert.ok(content.includes("description:"), `${file} should have a description`);
    });
  }
});

describe("agent files", () => {
  it("cursor-rescue.md exists with correct frontmatter", () => {
    const agentFile = path.join(PLUGIN_ROOT, "agents", "cursor-rescue.md");
    assert.ok(fs.existsSync(agentFile));
    const content = fs.readFileSync(agentFile, "utf8");
    assert.ok(content.includes("name: cursor-rescue"));
    assert.ok(content.includes("cursor-cli-runtime"));
  });
});

describe("skill files", () => {
  it("cursor-cli-runtime SKILL.md exists", () => {
    const skillFile = path.join(PLUGIN_ROOT, "skills", "cursor-cli-runtime", "SKILL.md");
    assert.ok(fs.existsSync(skillFile));
    const content = fs.readFileSync(skillFile, "utf8");
    assert.ok(content.includes("cursor-companion.mjs"));
  });
});

describe("hooks", () => {
  it("hooks.json is valid JSON with expected events", () => {
    const hooksFile = path.join(PLUGIN_ROOT, "hooks", "hooks.json");
    assert.ok(fs.existsSync(hooksFile));
    const hooks = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
    assert.ok(hooks.hooks.SessionStart);
    assert.ok(hooks.hooks.SessionEnd);
  });
});

describe("plugin manifest", () => {
  it("plugin.json is valid", () => {
    const manifestFile = path.join(PLUGIN_ROOT, ".claude-plugin", "plugin.json");
    assert.ok(fs.existsSync(manifestFile));
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    assert.strictEqual(manifest.name, "cursor-agent");
    assert.ok(manifest.version);
    assert.ok(manifest.description);
  });
});

describe("prompt templates", () => {
  it("adversarial-review.md exists with template variables", () => {
    const promptFile = path.join(PLUGIN_ROOT, "prompts", "adversarial-review.md");
    assert.ok(fs.existsSync(promptFile));
    const content = fs.readFileSync(promptFile, "utf8");
    assert.ok(content.includes("{{TARGET_LABEL}}"));
    assert.ok(content.includes("{{REVIEW_INPUT}}"));
  });
});
