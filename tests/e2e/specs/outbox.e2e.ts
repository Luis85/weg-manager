import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn, fileText, writeNote, writeNotes } from "../communities";
import { MANAGER, writeCommunityAndManager } from "../matters";
import {
  ROOT,
  VIEW_TYPE,
  installConsoleSpy,
  openFrameScreen,
  openView,
  pluginProblems,
} from "../support";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const ORIGINAL = "WEG Manager/Quellen/Angebot.png";
const BUNDLE_FOLDER = "WEG Manager/Nachrichtenbündel";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const CONFIRMED_AT = "2026-11-29T10:00:00.000Z";
const id = (type: string, n: number) =>
  `${type}-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const note = (schema: string, fields: Record<string, unknown>, body = "") =>
  [
    "---",
    `schema: weg-manager.${schema}/v1`,
    ...Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}`),
    "---",
    body,
  ].join("\n");

const originals = () =>
  browser.executeObsidian(
    async ({ app }, path, base64) => {
      const data = Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0));
      await app.vault.createBinary(path, data.buffer);
    },
    ORIGINAL,
    PNG,
  );

const copyCapture = () =>
  browser.executeObsidian(() => {
    const target = window as Window & { outboxCopies?: string[] };
    target.outboxCopies = [];
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: (text: string) => {
        target.outboxCopies?.push(text);
        return Promise.resolve();
      },
    });
  });

const copied = () =>
  browser.executeObsidian(
    () => (window as Window & { outboxCopies?: string[] }).outboxCopies ?? [],
  );

const fixtures = (n: number, title: string, body: string) => {
  const matter = id("matter", n);
  const card = id("decision-card", n);
  return [
    [
      `WEG Manager/Vorgänge/${title}.md`,
      note("matter", {
        id: matter,
        number: n,
        community_id: AW.id,
        kind: "manager_promise",
        topic: title,
        outcome: title,
        responsible_id: MANAGER,
        status: "open",
        source: "Mail",
        next_step: title,
      }),
    ],
    [
      `WEG Manager/Entscheidungskarten/${title}.md`,
      note("decision-card", {
        id: card,
        title,
        community_id: AW.id,
        matter_ids: [matter],
        option_1_label: title,
        option_1_consequences: "Der Sachstand ist geklärt.",
        choice: "option_1",
        decided_at: CONFIRMED_AT,
        confirmation_revision: 1,
        status: "decided",
      }),
    ],
    [
      `WEG Manager/Nachrichtenentwürfe/${title}.md`,
      note(
        "message-draft",
        {
          id: id("message-draft", n),
          title,
          community_id: AW.id,
          matter_ids: [matter],
          decision_card_id: card,
          decision_choice: "option_1",
          decision_confirmed_at: CONFIRMED_AT,
          decision_revision: 1,
          recipient_ids: [MANAGER],
        },
        body,
      ),
    ],
  ] as const;
};

describe("outbox", function () {
  it("reviews and copies a bundle with the selected original and a saved board profile", async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(AW);
    await writeNotes([
      ...fixtures(1, "Dach", "Bitte prüfe das Angebot."),
      ...fixtures(2, "Tür", "Bitte nenne den Termin."),
      [
        "WEG Manager/Quellen/Angebot.md",
        note("source", {
          id: id("source", 1),
          subject: "Angebot",
          kind: "document",
          origin: "Ablage",
          community_id: AW.id,
          matter_ids: [id("matter", 1)],
          files: [`[[${ORIGINAL}]]`],
        }),
      ],
    ]);
    await originals();
    await copyCapture();
    await openView();
    const root = browser.$(ROOT);
    await root.$("[data-testid=community-edit]").click();
    for (const [key, value] of Object.entries({
      board_name: "Beirat",
      board_role: "Vertretung",
      closing_de: "Viele Grüße",
      closing_en: "Kind regards",
    })) {
      await root.$(`[data-testid="field-${key}"]`).setValue(value);
    }
    await root.$("[data-testid=community-save]").click();
    await expect(root.$("[data-testid=community-form]")).not.toExist();

    await openFrameScreen("Postausgang", "outbox-screen");
    const state = await browser.executeObsidian(
      ({ app }, type) => app.workspace.getLeavesOfType(type)[0]?.getViewState().state,
      VIEW_TYPE,
    );
    expect(state).toMatchObject({ route: { name: "outbox" } });
    const field = (name: string) => root.$(`[data-testid="outbox-${name}"]`);
    await field("build").click();
    await field("occasion").setValue("Rückfragen zum Sachstand");
    await field("bundle-render-preview").click();
    await field("attachment-choice").click();
    await field("bundle-save").click();
    await expect(field("bundle")).toBeDisplayed();

    const communityPath = "WEG Manager/Gemeinschaften/Ahornweg.md";
    const profile = (await fileText(communityPath)) ?? "";
    expect(profile).toContain("closing_de: Viele Grüße");
    await writeNote(
      communityPath,
      profile.replace("closing_de: Viele Grüße", "closing_de: Beste Grüße"),
    );
    await browser.waitUntil(() =>
      browser.executeObsidian(({ app }, path) => {
        const file = app.vault.getFileByPath(path);
        return (
          file !== null &&
          app.metadataCache.getFileCache(file)?.frontmatter?.["closing_de"] === "Beste Grüße"
        );
      }, communityPath),
    );

    await field("bundle-open").click();
    await field("bundle-copy").click();
    await browser.waitUntil(async () => (await copied()).length === 1);
    await field("bundle-copy-attachments").click();
    await browser.waitUntil(async () => (await copied()).length === 2);

    const [path] = await filesIn(BUNDLE_FOLDER);
    if (path === undefined) throw new Error("bundle note is missing");
    const saved = (await fileText(path)) ?? "";
    expect(saved).toContain("schema: weg-manager.message-bundle/v1");
    expect(saved).toContain("closing_en: Kind regards");
    const [message, attachments] = await copied();
    expect(message).toContain("Bitte prüfe das Angebot.");
    expect(message).toContain("Bitte nenne den Termin.");
    expect(message).toContain("Viele Grüße");
    expect(message).toContain("Vertretung");
    expect(message).not.toContain("Angebot.png");
    expect(attachments).toContain("Angebot.png");
    expect(attachments).not.toContain("WEG Manager/");
    expect(await pluginProblems()).toEqual([]);
  });
});
