import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { parseArgs, splitRawArgumentString } from "../plugins/cursor-agent/scripts/lib/args.mjs";

describe("parseArgs", () => {
  it("parses boolean options", () => {
    const result = parseArgs(["--json", "--background"], {
      booleanOptions: ["json", "background"]
    });
    assert.deepStrictEqual(result.options, { json: true, background: true });
    assert.deepStrictEqual(result.positionals, []);
  });

  it("parses value options", () => {
    const result = parseArgs(["--model", "gpt-5", "--base", "main"], {
      valueOptions: ["model", "base"]
    });
    assert.deepStrictEqual(result.options, { model: "gpt-5", base: "main" });
    assert.deepStrictEqual(result.positionals, []);
  });

  it("parses value options with = syntax", () => {
    const result = parseArgs(["--model=gpt-5"], {
      valueOptions: ["model"]
    });
    assert.deepStrictEqual(result.options, { model: "gpt-5" });
  });

  it("collects positionals", () => {
    const result = parseArgs(["--json", "fix", "the", "bug"], {
      booleanOptions: ["json"]
    });
    assert.strictEqual(result.options.json, true);
    assert.deepStrictEqual(result.positionals, ["fix", "the", "bug"]);
  });

  it("supports alias map", () => {
    const result = parseArgs(["-m", "gpt-5"], {
      valueOptions: ["model"],
      aliasMap: { m: "model" }
    });
    assert.deepStrictEqual(result.options, { model: "gpt-5" });
  });

  it("throws on missing value", () => {
    assert.throws(() => {
      parseArgs(["--model"], { valueOptions: ["model"] });
    }, /Missing value/);
  });

  it("treats unknown flags as positionals", () => {
    const result = parseArgs(["--unknown", "value"], {
      booleanOptions: ["json"]
    });
    assert.deepStrictEqual(result.positionals, ["--unknown", "value"]);
  });

  it("handles -- passthrough", () => {
    const result = parseArgs(["--json", "--", "--not-a-flag"], {
      booleanOptions: ["json"]
    });
    assert.strictEqual(result.options.json, true);
    assert.deepStrictEqual(result.positionals, ["--not-a-flag"]);
  });
});

describe("splitRawArgumentString", () => {
  it("splits simple whitespace", () => {
    assert.deepStrictEqual(splitRawArgumentString("foo bar baz"), ["foo", "bar", "baz"]);
  });

  it("handles single-quoted strings", () => {
    assert.deepStrictEqual(splitRawArgumentString("'hello world' test"), ["hello world", "test"]);
  });

  it("handles double-quoted strings", () => {
    assert.deepStrictEqual(splitRawArgumentString('"hello world" test'), ["hello world", "test"]);
  });

  it("handles escaped characters", () => {
    assert.deepStrictEqual(splitRawArgumentString("hello\\ world"), ["hello world"]);
  });

  it("returns empty array for empty input", () => {
    assert.deepStrictEqual(splitRawArgumentString(""), []);
  });

  it("handles flags with values", () => {
    assert.deepStrictEqual(
      splitRawArgumentString("--model gpt-5 fix the bug"),
      ["--model", "gpt-5", "fix", "the", "bug"]
    );
  });
});
