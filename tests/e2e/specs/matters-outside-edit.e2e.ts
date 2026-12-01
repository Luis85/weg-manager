import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, fileText, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const PATH = "WEG Manager/Vorgänge/Beleuchtung.md";
const LOADED = "Rückfrage vorbereiten";
const MINE = "Verwaltung anrufen";
const FIRST = "Ersten Termin abwarten";
const SECOND = "Zweiten Termin abwarten";

const text = (nextStep: string, marker: string, body: string) =>
  matterFixtureNote("matter", {
    id: "matter-00000000-0000-4000-8000-000000000001",
    community_id: AW.id,
    number: 1,
    kind: "manager_promise",
    topic: "Beleuchtung",
    outcome: "Beleuchtung",
    responsible_id: MANAGER,
    status: "open",
    source: "Protokoll",
    next_step: nextStep,
    external_marker: marker,
  }) + body;

describe("matters: a second outside edit during conflict resolution (PBI-31)", function () {
  it("asks for a fresh choice and preserves the latest surrounding bytes", async function () {
    const root = browser.$(ROOT);
    const field = root.$("[data-testid=field-next_step]");
    const conflict = root.$("[data-testid=conflict-next_step]");
    const apply = root.$("[data-testid=conflict-apply]");
    const latestBody = "\n## Externe Notizen\n\n- Geänderte Quelle\n";
    const latest = text(SECOND, "zweite Fassung", latestBody);

    await installConsoleSpy();
    await writeCommunityAndManager(AW);
    await writeNote(PATH, text(LOADED, "alte Fassung", "# Notizen\n"));
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    const edit = root.$("[data-testid=matter-edit]");
    await edit.waitForClickable();
    await edit.click();
    await expect(field).toHaveValue(LOADED);
    await field.setValue(MINE);
    await writeNote(PATH, text(FIRST, "erste Fassung", "# Zwischenstand\n"));
    await root.$("[data-testid=matter-save]").click();
    await conflict.waitForDisplayed();
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.mine(MINE)));
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.theirs(FIRST)));
    await conflict.$("[data-testid=choose-mine]").click();

    await writeNote(PATH, latest);
    await apply.click();
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.theirs(SECOND)));
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.loaded(FIRST)));
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.mine(MINE)));
    expect(await fileText(PATH)).toBe(latest);

    await conflict.$("[data-testid=choose-mine]").click();
    await apply.click();
    await root.$("[data-testid=matter-form]").waitForExist({ reverse: true });
    expect(await fileText(PATH)).toBe(text(MINE, "zweite Fassung", latestBody));
    expect(await pluginProblems()).toEqual([]);
  });
});
