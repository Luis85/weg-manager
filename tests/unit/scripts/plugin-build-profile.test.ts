import { describe, expect, it } from "vitest";
import { pluginBuildProfile } from "../../../configs/plugin-build-profile";

const manifest = '{ "name": "WEG Manager", "isDesktopOnly": true }\n';

describe("Windows chat pilot packaging", () => {
  it("keeps the normal install and its manifest at the release path", () => {
    expect(pluginBuildProfile("production", manifest)).toEqual({
      manifest,
      outDir: "dist",
      recordPackages: true,
    });
  });

  it("stages a visibly marked desktop pilot apart from the release output", () => {
    const pilot = pluginBuildProfile("windows-chat-pilot", manifest);
    expect(pilot.outDir).toBe("reports/windows-chat-pilot/weg-manager");
    expect(pilot.recordPackages).toBe(false);
    expect(pilot.banner).toBe("/*! weg-manager:private-windows-chat-pilot */");
    expect(JSON.parse(pilot.manifest)).toEqual({
      name: "WEG Manager (Windows Chat Pilot)",
      isDesktopOnly: true,
    });
  });
});
