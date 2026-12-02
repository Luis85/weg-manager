import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { short_code: "G1" });
const MATTER = "WEG Manager/Vorgänge/Beleuchtung.md";
const RESPONDER = "contact-00000000-0000-4000-8000-0000000000c8";
const RESPONDER_NAME = "Technischer Dienst";

const matterText = (responsible: string) =>
  matterFixtureNote("matter", {
    id: "matter-00000000-0000-4000-8000-000000000001",
    community_id: COMMUNITY.id,
    number: 1,
    kind: "question",
    topic: "Beleuchtung",
    outcome: "Leuchte prüfen",
    responsible_id: responsible,
    status: "open",
    source: "Protokoll",
    next_step: "Rückfrage vorbereiten",
    external_marker: "Externe Prüfung",
  }) + "\n## Fremde Notiz\n\n- Rückmeldung steht aus.\n";

const matterBytes = () =>
  browser.executeObsidian(async ({ app }, path) => {
    const file = app.vault.getFileByPath(path);
    if (file === null) throw new Error("Missing matter fixture.");
    return [...new Uint8Array(await app.vault.readBinary(file))];
  }, MATTER);

describe("matters: a broken reference introduced during use (PBI-31)", function () {
  it("reports the missing contact and clears the issue on recovery without changing the note", async function () {
    const card = browser.$(ROOT).$("[data-testid=matter]");
    const issues = card.$("[data-testid=matter-issues]");
    const external = matterText(RESPONDER).replaceAll("\n", "\r\n");
    const originalBytes = [...new TextEncoder().encode(external)];

    await installConsoleSpy();
    await writeCommunityAndManager(COMMUNITY);
    await writeNote(MATTER, matterText(MANAGER));
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    await expect(card).toHaveText(
      expect.stringContaining(de.matters.screen.responsible("Verwaltung")),
    );
    await expect(issues).not.toExist();

    await writeNote(MATTER, external);
    const missing = de.notes.referenceIssues["reference.missing"](
      { code: "reference.missing", key: "responsible_id", id: RESPONDER },
      de.matters.fields.responsible_id,
    );
    await expect(issues).toHaveText(missing);
    expect(await matterBytes()).toEqual(originalBytes);

    await writeNote(
      `WEG Manager/Kontakte/${RESPONDER_NAME}.md`,
      matterFixtureNote("contact", {
        id: RESPONDER,
        name: RESPONDER_NAME,
        kind: "company",
        roles: [`${COMMUNITY.id}:manager`],
      }),
    );
    await expect(card).toHaveText(
      expect.stringContaining(de.matters.screen.responsible(RESPONDER_NAME)),
    );
    await expect(issues).not.toExist();
    expect(await matterBytes()).toEqual(originalBytes);
    expect(await pluginProblems()).toEqual([]);
  });
});
