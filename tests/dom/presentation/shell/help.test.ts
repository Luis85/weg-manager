import { afterEach, describe, expect, it } from "vitest";
import { setLogLevel } from "../../../../src/application/shell";
import { closeAll, openCommunities, openSettings } from "../../../support/communities/screen";

afterEach(closeAll);

describe("the local help (PBI-32)", () => {
  it("explains the weekly work and opens the restore tools from the English settings", async () => {
    const screen = await openCommunities({ language: "en" });
    const help = screen.button("Help");
    expect(help).toBeDefined();
    await screen.click(help);
    await screen.until(() => expect(screen.q("help-screen")).toBeDefined());

    expect(help?.getAttribute("aria-current")).toBe("page");
    expect(screen.text("help-screen")).toContain("Send messages in your email app");
    expect(screen.text("help-screen")).toContain("Restore in an empty vault");
    expect(screen.clipboard.writes()).toEqual([]);
    const backup = screen.q("help-open-backup");
    backup?.focus();
    await screen.click(backup);
    await screen.until(() => expect(screen.q("backup-screen")).toBeDefined());
    expect(document.activeElement).toBe(screen.button("Backup"));
  });

  it("copies only after confirmation and preserves the exact reviewed report as diagnostics change", async () => {
    const screen = await openCommunities();
    const help = screen.button("Hilfe");
    expect(help).toBeDefined();
    await screen.click(help);
    await screen.until(() => expect(screen.q("help-screen")).toBeDefined());
    expect(screen.q("help-diagnostics-text")).toBeUndefined();
    expect(screen.clipboard.writes()).toEqual([]);

    await screen.click(screen.q("help-diagnostics-preview"));
    await screen.until(() => expect(screen.q("help-diagnostics-text")).toBeDefined());
    const preview = screen.q("help-diagnostics-text");
    const report = preview?.textContent;
    expect(report).toContain("WEG Manager – Diagnose");
    expect(report).toContain("Protokollstufe: warn");
    expect(document.activeElement).toBe(preview);
    expect(screen.clipboard.writes()).toEqual([]);

    await screen.runtime.runPromise(setLogLevel("debug"));
    await screen.click(screen.q("help-diagnostics-copy"));
    expect(screen.clipboard.writes()).toEqual([report]);
    expect(screen.text("help-diagnostics-status")).toBe("Diagnosebericht kopiert.");

    await screen.click(screen.q("help-diagnostics-preview"));
    await screen.until(() =>
      expect(screen.text("help-diagnostics-text")).toContain("Protokollstufe: debug"),
    );
    expect(screen.clipboard.writes()).toEqual([report]);
  });

  it("saves the local file contracts only on request and shows the resulting vault path", async () => {
    const screen = await openSettings("help", { language: "en" });
    const destination = "WEG Manager/Dokumentation/WEG-Manager-Dateivertraege.zip";
    expect(screen.files.paths()).toEqual([]);
    await screen.until(() => expect(screen.button("Save file contracts as ZIP")).toBeDefined());
    await screen.click(screen.button("Save file contracts as ZIP"));
    await screen.until(() =>
      expect(screen.text("help-file-contracts-saved")).toContain(destination),
    );
    expect(screen.files.paths()).toEqual([destination]);
  });
});
