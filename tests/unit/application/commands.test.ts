import { assert, describe, it } from "@effect/vitest";
import { appCommands } from "../../../src/application/commands";
import { de, en } from "../../../src/application/messages";
import { copyDiagnostics, resetHints } from "../../../src/application/shell";

/** The plugin id from `manifest.json`; Obsidian prefixes every command id with it. */
const PLUGIN_ID = "weg-manager";

describe("appCommands", () => {
  it("names the shell commands and restores the first steps from the palette", () => {
    assert.deepStrictEqual(
      appCommands.map((command) => [command.id, command.name(de), command.name(en)]),
      [
        ["open-view", "Ansicht öffnen", "Open view"],
        ["copy-diagnostics", "Diagnose kopieren", "Copy diagnostics"],
        ["reset-hints", "Hinweise erneut zeigen", "Show hints again"],
        ["show-first-steps", "Erste Schritte wieder einblenden", "Show first steps again"],
      ],
    );
  });

  it("opens the view and runs the diagnostics and hint reset use cases", () => {
    const [open, copy, reset] = appCommands;
    assert.deepStrictEqual(open?.action, { _tag: "open" });
    assert.deepStrictEqual(copy?.action, { _tag: "run", effect: copyDiagnostics });
    assert.deepStrictEqual(reset?.action, { _tag: "run", effect: resetHints });
  });

  it("uses each id once, in kebab-case and without the plugin id, which Obsidian adds", () => {
    const ids = appCommands.map((command) => command.id);
    assert.strictEqual(new Set(ids).size, ids.length);
    for (const id of ids) {
      assert.match(id, /^[a-z]+(-[a-z]+)*$/);
      assert.notInclude(id, PLUGIN_ID);
    }
  });

  it("has a label in both languages for every command", () => {
    for (const command of appCommands) {
      assert.isNotEmpty(command.name(de).trim());
      assert.isNotEmpty(command.name(en).trim());
    }
  });
});
