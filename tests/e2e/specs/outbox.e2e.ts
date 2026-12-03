import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn, fileText, writeNote, writeNotes } from "../communities";
import { MANAGER, writeCommunityAndManager } from "../matters";
import {
  ROOT,
  VIEW_TYPE,
  captureClipboardWrites as copyCapture,
  clipboardWrites as copied,
  installConsoleSpy,
  openFrameScreen,
  openView,
  pluginProblems,
} from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const ORIGINAL = "WEG Manager/Quellen/Angebot.png";
const BUNDLE_FOLDER = "WEG Manager/Nachrichtenbündel";
const SOURCE_PATH = "WEG Manager/Quellen/Angebot.md";
const DISPATCH_FOLDER = "WEG Manager/Versandnachweise";
const CORRECTION_FOLDER = "WEG Manager/Versandkorrekturen";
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

const ownerControl = (name: string) => browser.$(ROOT).$(`[data-testid="outbox-owner-${name}"]`);

const reviewOwnerLanguage = async (control: typeof ownerControl, language: "de" | "en") => {
  const review = control(`review-${language}`);
  await review.waitForDisplayed();
  await expect(review).not.toHaveAttribute("aria-disabled", "true");
  await review.waitForStable();
  await review.click();
  await expect(control(`review-status-${language}`)).toHaveText(de.outbox.owner.reviewed);
};

const reviewOwnerBoth = async (first: "de" | "en", control = ownerControl) => {
  const second = first === "de" ? "en" : "de";
  await expect(control(`copy-${first}`)).toHaveAttribute("aria-disabled", "true");
  await reviewOwnerLanguage(control, first);
  await expect(control(`copy-${second}`)).toHaveAttribute("aria-disabled", "true");
  await reviewOwnerLanguage(control, second);
  await expect(control(`copy-${first}`)).not.toHaveAttribute("aria-disabled", "true");
};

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

const reviewOriginalForHandoff = async () => {
  await openFrameScreen("Vorgänge", "matters-screen");
  const roof = browser.$(ROOT).$("h3=Dach").parentElement().parentElement();
  await roof.$("[data-testid=matter-history-toggle]").click();
  const original = roof.$(
    `[data-testid=source-classification-target][data-original-path="${ORIGINAL}"]`,
  );
  const control = (name: string) => original.$(`[data-testid="source-${name}"]`);
  const classify = control("classification-open");
  await classify.waitForClickable();
  await expect(classify).not.toHaveAttribute("aria-disabled", "true");
  await classify.click();
  await control("classification-kind").selectByAttribute("value", "information");
  await control("classification-save").click();
  await expect(control("classification-kind")).not.toExist();
  const review = control("sharing-review");
  await review.waitForDisplayed();
  await review.scrollIntoView({ block: "center" });
  await review.waitForClickable();
  await review.click();
  await control("sharing-confirm").waitForDisplayed();
  const openOriginal = control("classification-open-original");
  await openOriginal.waitForDisplayed();
  await openOriginal.scrollIntoView({ block: "center" });
  await openOriginal.waitForClickable();
  await expect(openOriginal).not.toHaveAttribute("aria-disabled", "true");
  const windowHandle = await browser.getWindowHandle();
  await openOriginal.click();
  await browser.waitUntil(() =>
    browser.executeObsidian(
      ({ app }, path) => app.workspace.getActiveFile()?.path === path,
      ORIGINAL,
    ),
  );
  await openView();
  await browser.switchToWindow(windowHandle);
  await browser.waitUntil(() =>
    browser.executeObsidian(({ app }, type) => {
      const view = app.workspace.getMostRecentLeaf()?.view;
      return (
        view?.getViewType() === type && view.containerEl.ownerDocument.visibilityState === "visible"
      );
    }, VIEW_TYPE),
  );
  const confirm = control("sharing-confirm");
  await confirm.waitForDisplayed();
  await expect(confirm).not.toHaveAttribute("aria-disabled", "true");
  await confirm.click();
  await expect(confirm).not.toExist();
  await browser.waitUntil(() =>
    browser.executeObsidian(({ app }, path) => {
      const file = app.vault.getFileByPath(path);
      const history: unknown =
        file === null
          ? undefined
          : app.metadataCache.getFileCache(file)?.frontmatter?.["classification_history"];
      return (
        Array.isArray(history) &&
        history.some(
          (entry: unknown) => typeof entry === "string" && entry.includes('"reviewed":true'),
        )
      );
    }, SOURCE_PATH),
  );
};

describe("outbox", function () {
  it("reviews and copies a bundle with the selected original and a saved board profile", async function () {
    await installConsoleSpy();
    await writeCommunityAndManager(AW);
    await writeNotes([
      ...fixtures(1, "Dach", "Bitte prüfe das Angebot."),
      ...fixtures(2, "Tür", "Bitte nenne den Termin."),
      [
        SOURCE_PATH,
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
    await expect(field("attachment-disclosure")).toBeDisplayed();
    await expect(field("bundle-copy-attachments")).not.toExist();
    await field("bundle-copy").click();
    await browser.waitUntil(async () => (await copied()).length === 1);
    await reviewOriginalForHandoff();
    await openFrameScreen("Postausgang", "outbox-screen");
    await field("bundle-open").click();
    await field("bundle-copy-attachments").waitForDisplayed();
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

  it("copies each owner text only after both reviews and requires both again after an edit", async function () {
    await copyCapture();
    const root = browser.$(ROOT);
    const owner = ownerControl;
    const german = "Die Arbeiten beginnen am Montag.";
    const english = "Work begins on Monday.";
    const updated = "Work starts on Monday.";

    await owner("add").click();
    await owner("community").selectByAttribute("value", AW.id);
    await owner("title").setValue("Hinweis zu Arbeiten");
    await owner("facts").setValue("Die Arbeiten sind beauftragt.");
    await owner("deadlines").setValue("Beginn am Montag.");
    await owner("actions").setValue("Bitte Zugang freihalten.");
    await owner("body-de").setValue(german);
    await owner("body-en").setValue(english);
    await root.$(`[data-testid="outbox-owner-matter"][value="${id("matter", 1)}"]`).click();
    await owner("load-originals").click();
    await root.$(`[data-testid="outbox-owner-attachment"][value="${ORIGINAL}"]`).click();
    await owner("save").click();
    await expect(owner("form")).not.toExist();
    await owner("open").click();

    await reviewOwnerBoth("de");
    await owner("copy-de").click();
    await browser.waitUntil(async () => (await copied()).length === 1);
    await expect(owner("copy-en")).not.toHaveAttribute("aria-disabled", "true");
    await owner("copy-en").click();
    await browser.waitUntil(async () => (await copied()).length === 2);
    expect(await copied()).toEqual([german, english]);

    await owner("edit").click();
    await owner("body-en").setValue(updated);
    await owner("save").click();
    await expect(owner("form")).not.toExist();
    await owner("open").click();
    await reviewOwnerBoth("en");
    await owner("copy-en").click();
    await browser.waitUntil(async () => (await copied()).length === 3);
    expect(await copied()).toEqual([german, english, updated]);

    await browser.executeObsidian(async ({ app }, path) => {
      const file = app.vault.getFileByPath(path);
      if (file === null) throw new Error("original is missing");
      const previous = new Uint8Array(await app.vault.readBinary(file));
      const changed = new Uint8Array(previous.length + 1);
      changed.set(previous);
      changed[previous.length] = 42;
      await app.vault.modifyBinary(file, changed.buffer);
    }, ORIGINAL);
    await owner("open").click();
    await expect(owner("copy-de")).not.toExist();
    await owner("open").click();
    await expect(owner("copy-de")).toHaveAttribute("aria-disabled", "true");
    await expect(owner("copy-en")).toHaveAttribute("aria-disabled", "true");

    const [path] = await filesIn("WEG Manager/Eigentümerinformationen");
    if (path === undefined) throw new Error("owner information note is missing");
    const saved = (await fileText(path)) ?? "";
    expect(saved).toContain("schema: weg-manager.owner-information/v1");
    expect(saved).not.toContain("recipient_id");
    expect(await pluginProblems()).toEqual([]);
  });

  it("records only the actual English dispatch and projects its receipt and correction into the matter history", async function () {
    await copyCapture();
    const root = browser.$(ROOT);
    const dispatch = (name: string) => root.$(`[data-testid="outbox-dispatch-${name}"]`);
    const ownerId = id("owner-information", 3);
    const card = root.$(`[data-testid="outbox-owner-draft"][data-card-key="id:${ownerId}"]`);
    const owner = (name: string) => card.$(`[data-testid="outbox-owner-${name}"]`);
    await writeNote(
      "WEG Manager/Eigentümerinformationen/Versandhinweis.md",
      note("owner-information", {
        id: ownerId,
        title: "Versandhinweis",
        community_id: AW.id,
        matter_ids: [id("matter", 1)],
        facts: "Die Arbeiten sind beauftragt.",
        text_de: "Die Arbeiten beginnen am Montag.",
        text_en: "Work starts on Monday.",
      }),
    );
    const matterPath = "WEG Manager/Vorgänge/Dach.md";
    const matterBefore = await fileText(matterPath);
    expect(matterBefore).toContain("weg-manager.matter/v1");
    expect(await filesIn(DISPATCH_FOLDER)).toEqual([]);

    const open = owner("open");
    await open.waitForDisplayed();
    await open.click();
    await owner("copy-de").waitForDisplayed();
    await reviewOwnerBoth("de", owner);
    await card.$("[data-testid=outbox-dispatch]").click();
    const sentOn = await dispatch("date").getValue();
    expect(sentOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await dispatch("channel").selectByAttribute("value", "mail");
    await dispatch("language").selectByAttribute("value", "en");
    await dispatch("recipient").setValue("Eigentümerverteiler");
    await dispatch("reference").setValue("Nachricht im Postfach");
    await dispatch("save").click();
    await expect(dispatch("form")).not.toExist();
    await expect(dispatch("receipt")).toBeDisplayed();

    const receipts = await filesIn(DISPATCH_FOLDER);
    expect(receipts).toHaveLength(1);
    const [path] = receipts;
    if (path === undefined) throw new Error("dispatch record is missing");
    const sent = (await fileText(path)) ?? "";
    expect(sent).toContain("schema: weg-manager.dispatch/v1");
    expect(sent).toContain(`sent_on: ${sentOn}`);
    expect(sent).toContain("recipient_label: Eigentümerverteiler");
    expect(sent).toContain("text_en: Work starts on Monday.");
    expect(sent).not.toContain("text_de:");
    expect(await copied()).toEqual([]);

    await dispatch("open").click();
    await expect(dispatch("text-en")).toHaveText("Work starts on Monday.");
    await expect(dispatch("text-de")).not.toExist();
    await dispatch("correct").click();
    await dispatch("correction").setValue("Die Postfachreferenz wurde intern geprüft.");
    await dispatch("correction-save").click();
    await expect(dispatch("receipt")).toHaveText(
      expect.stringContaining("Die Postfachreferenz wurde intern geprüft."),
    );
    const corrections = await filesIn(CORRECTION_FOLDER);
    expect(corrections).toHaveLength(1);
    const [correctionPath] = corrections;
    if (correctionPath === undefined) throw new Error("dispatch correction note is missing");
    const correction = (await fileText(correctionPath)) ?? "";
    expect(correction).toContain("schema: weg-manager.dispatch-correction/v1");
    expect(correction).toContain("remark: Die Postfachreferenz wurde intern geprüft.");
    expect(await filesIn(DISPATCH_FOLDER)).toEqual(receipts);
    expect(await fileText(path)).toBe(sent);

    await openFrameScreen("Vorgänge", "matters-screen");
    const matter = root.$("h3=Dach").parentElement().parentElement();
    await matter.$("[data-testid=matter-history-toggle]").click();
    await expect(matter.$("[data-testid=matter-dispatch]")).toHaveText(
      expect.stringContaining("Eigentümerverteiler"),
    );
    await expect(matter.$("[data-testid=matter-dispatch]")).toHaveText(
      expect.stringContaining("Die Postfachreferenz wurde intern geprüft."),
    );
    expect(await fileText(matterPath)).toBe(matterBefore);
    expect(await pluginProblems()).toEqual([]);
  });
});
