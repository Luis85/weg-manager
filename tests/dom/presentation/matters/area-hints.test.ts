import { afterEach, describe, expect, it } from "vitest";
import { de } from "../../../../src/application/messages";
import { FOLDER, matterNote } from "../../../support/matters/fixture";
import { closeAll, openMatters, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "matters" });

afterEach(closeAll);

const PATH = FOLDER + "/Prüfung.md";

describe("first-use hints in the matter and source views (PBI-77)", () => {
  it("moves from the matter to source capture and acknowledges a hint only through use", async () => {
    const screen = await openMatters(vault(["Prüfung.md", matterNote(1), "Interne Notiz"]));
    expect(screen.q("area-hint-matter")).toBeUndefined();
    expect(screen.q("area-hint-capture")).toBeUndefined();

    await screen.click(screen.q("matter-history-toggle"));
    await screen.until(() => expect(screen.q("area-hint-matter")).toBeDefined());
    expect(screen.q("matter-history")?.contains(screen.q("area-hint-matter") ?? null)).toBe(true);

    await screen.click(screen.q("matter-history-toggle"));
    expect(screen.q("area-hint-matter")).toBeUndefined();
    await screen.click(screen.q("matter-history-toggle"));
    await screen.until(() => expect(screen.q("area-hint-matter")).toBeDefined());

    await screen.click(screen.q("source-add"));
    await screen.until(() => expect(screen.q("area-hint-capture")).toBeDefined());
    expect(screen.q("area-hint-matter")).toBeUndefined();
    expect(screen.q("source-form")?.contains(screen.q("area-hint-capture") ?? null)).toBe(true);
    expect(screen.q("source-files")).toBeDefined();
    expect(screen.q("area-hint-capture")?.contains(document.activeElement)).toBe(false);

    await screen.type("source-text", "Gelesene Quelle");
    await screen.until(() => expect(screen.q("area-hint-capture")).toBeUndefined());
    expect(screen.input("source-text").value).toBe("Gelesene Quelle");
    await screen.click(screen.button(de.matters.sources.form.cancel));
    await screen.click(screen.q("source-add"));
    await screen.until(() => expect(screen.q("source-form")).toBeDefined());
    expect(screen.q("area-hint-capture")).toBeUndefined();
    expect(screen.q("area-hint-matter")).toBeUndefined();
    expect(screen.notes.body(PATH)).toBe("Interne Notiz");
    expect(screen.store.saved()).toEqual([]);
  });
});
