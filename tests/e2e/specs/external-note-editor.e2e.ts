import { browser, expect } from "@wdio/globals";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { describe, it } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { parse } from "yaml";
import { community, communityText } from "../communities";
import { MANAGER, matterFixtureNote } from "../matters";
import {
  PLUGIN_ID,
  ROOT,
  installConsoleSpy,
  openFrameScreen,
  openView,
  pluginProblems,
} from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { name: "Testgemeinschaft", short_code: "TG" });
const MATTER_ID = "matter-00000000-0000-4000-8000-000000000001";
const TODO_ID = "todo-00000000-0000-4000-8000-000000000001";
const SOURCE_ID = "source-00000000-0000-4000-8000-000000000001";
const MATTER = "WEG Manager/Vorgänge/Beleuchtung.md";
const TODO = "WEG Manager/To-dos/Beleg vergleichen.md";
const SOURCE = "WEG Manager/Quellen/Beleg.md";
const ORIGINAL = "WEG Manager/Quellen/Original.png";
const COMMUNITY_NOTE = "WEG Manager/Gemeinschaften/Testgemeinschaft.md";
const MANAGER_NOTE = "WEG Manager/Kontakte/Verwaltung.md";
type FixturePath =
  | typeof MATTER
  | typeof TODO
  | typeof SOURCE
  | typeof ORIGINAL
  | typeof COMMUNITY_NOTE
  | typeof MANAGER_NOTE;
const ORIGINAL_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const INITIAL = "Anfrage vorbereiten";
const OFFLINE = "Rückmeldung lesen";
const MINE = "Verwaltung anrufen";
const FIRST = "Ersten Termin abwarten";
const SECOND = "Zweiten Termin abwarten";
const SOURCE_BODY = "Der Beleg nennt zwei Leuchten.";
const CHANGED_BODY = "Der Beleg nennt drei Leuchten.";

/** The WDIO worker is the external editor. Only the service's temporary fixture can be written. */
const editor = () => {
  const vault = realpathSync(obsidianPage.getVaultPath());
  const withinTemp = relative(realpathSync(tmpdir()), vault);
  if (!withinTemp || isAbsolute(withinTemp) || withinTemp.split(sep)[0] === "..") {
    throw new Error("The external editor requires a temporary test vault copy.");
  }
  const path = (name: FixturePath) => join(vault, name);
  return {
    bytes: (name: FixturePath) => readFileSync(path(name)),
    read: (name: FixturePath) => readFileSync(path(name), "utf8"),
    write(name: FixturePath, value: string | Buffer) {
      mkdirSync(dirname(path(name)), { recursive: true });
      writeFileSync(path(name), value);
    },
  };
};

const matterText = (nextStep: string, marker: string, body: string) =>
  (
    matterFixtureNote("matter", {
      id: MATTER_ID,
      community_id: COMMUNITY.id,
      number: 1,
      kind: "manager_promise",
      topic: "Beleuchtung",
      outcome: "Leuchte prüfen",
      responsible_id: MANAGER,
      status: "open",
      source: "Beleg",
      next_step: nextStep,
      external_marker: marker,
    }) + body
  ).replaceAll("\n", "\r\n");

const seed = (files: ReturnType<typeof editor>) => {
  files.write(COMMUNITY_NOTE, communityText(COMMUNITY));
  files.write(
    MANAGER_NOTE,
    matterFixtureNote("contact", {
      id: MANAGER,
      name: "Verwaltung",
      kind: "company",
      roles: [`${COMMUNITY.id}:manager`],
    }),
  );
  files.write(MATTER, matterText(INITIAL, "erfasst", "# Bestehender Text\n"));
  files.write(ORIGINAL, ORIGINAL_BYTES);
};

const matterCard = () => browser.$(ROOT).$("[data-testid=matter]");

const waitForMatter = (step: string) =>
  browser.waitUntil(() =>
    browser.executeObsidian(
      ({ app }, path, text) => {
        const file = app.vault.getFileByPath(path);
        return (
          file !== null && app.metadataCache.getFileCache(file)?.frontmatter?.["next_step"] === text
        );
      },
      MATTER,
      step,
    ),
  );

describe("PBI-42 · A separate file editor in the test vault", function () {
  it("writes a matter, a linked to-do and a source while WEG Manager is disabled", async function () {
    await installConsoleSpy();
    const files = editor();
    await obsidianPage.disablePlugin(PLUGIN_ID);
    try {
      seed(files);
      const saved = files.read(MATTER);
      expect(saved).toContain(`id: ${MATTER_ID}\r\n`);
      expect(saved).toContain(`community_id: ${COMMUNITY.id}\r\n`);
      expect(saved).toContain(`next_step: ${INITIAL}\r\n`);
      files.write(MATTER, saved.replace(`next_step: ${INITIAL}`, `next_step: ${OFFLINE}`));
      files.write(
        TODO,
        matterFixtureNote("todo", {
          id: TODO_ID,
          title: "Beleg vergleichen",
          community_id: COMMUNITY.id,
          matter_id: MATTER_ID,
          responsible: "board",
          status: "open",
        }),
      );
      files.write(
        SOURCE,
        matterFixtureNote("source", {
          id: SOURCE_ID,
          subject: "Beleg",
          kind: "document",
          community_id: COMMUNITY.id,
          matter_ids: [MATTER_ID],
          origin: "Ablage",
          files: [`[[${ORIGINAL}]]`],
        }) +
          SOURCE_BODY +
          "\n",
      );
      expect(files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
    } finally {
      await obsidianPage.enablePlugin(PLUGIN_ID);
    }

    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    const card = matterCard();
    await expect(card).toHaveText(expect.stringContaining(OFFLINE));
    const history = card.$("[data-testid=matter-history-toggle]");
    await history.waitForClickable();
    await history.click();
    await expect(card.$("[data-testid=matter-todo]")).toHaveText(
      expect.stringContaining("Beleg vergleichen"),
    );
    await expect(card.$("[data-testid=source-body]")).toHaveText(SOURCE_BODY);
    await expect(card.$("[data-testid=source-image]")).toBeDisplayed();
    expect(files.read(TODO)).toContain(`matter_id: ${MATTER_ID}`);
    expect(files.read(SOURCE)).toContain(`[[${ORIGINAL}]]`);
    expect(files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
  });

  it("asks for another conflict choice after a second external edit and preserves the surrounding bytes", async function () {
    const files = editor();
    const root = browser.$(ROOT);
    const edit = matterCard().$("[data-testid=matter-edit]");
    await edit.waitForClickable();
    await edit.click();
    const nextStep = root.$("[data-testid=field-next_step]");
    await expect(nextStep).toHaveValue(OFFLINE);
    await nextStep.setValue(MINE);
    files.write(MATTER, matterText(FIRST, "erste Fassung", "# Extern ergänzt\n"));
    await waitForMatter(FIRST);
    await root.$("[data-testid=matter-save]").click();

    const conflict = root.$("[data-testid=conflict-next_step]");
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.theirs(FIRST)));
    await conflict.$("[data-testid=choose-mine]").click();
    const latestBody = "\n## Fremde Notiz\n\n- Der Beleg bleibt unverändert.\n";
    const latest = matterText(SECOND, "zweite Fassung", latestBody);
    files.write(MATTER, latest);
    await waitForMatter(SECOND);
    const apply = root.$("[data-testid=conflict-apply]");
    await apply.click();
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.loaded(FIRST)));
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.theirs(SECOND)));
    await expect(conflict).toHaveText(expect.stringContaining(de.notes.conflict.mine(MINE)));
    expect(files.bytes(MATTER)).toEqual(Buffer.from(latest));

    await conflict.$("[data-testid=choose-mine]").click();
    await apply.click();
    await expect(root.$("[data-testid=matter-form]")).not.toExist();
    expect(files.bytes(MATTER)).toEqual(
      Buffer.from(matterText(MINE, "zweite Fassung", latestBody)),
    );
    expect(files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
  });

  it("requires a fresh sharing review after an external edit to approved source text", async function () {
    const files = editor();
    const card = matterCard();
    const history = card.$("[data-testid=matter-history-toggle]");
    if ((await history.getAttribute("aria-expanded")) !== "true") await history.click();
    const target = card.$(
      '[data-testid=source-classification-target][data-classification-target="text"]',
    );
    const button = (name: string) => target.$(`[data-testid="source-${name}"]`);
    const status = de.matters.sources.classification.statuses;
    await button("classification-open").waitForClickable();
    await button("classification-open").click();
    await button("classification-kind").selectByAttribute("value", "information");
    await button("classification-save").click();
    await button("sharing-review").waitForClickable();
    await button("sharing-review").click();
    await button("sharing-confirm").click();
    await expect(button("sharing-state")).toHaveText(status.reviewed);
    await expect(button("sharing-review")).not.toExist();

    const approved = files.read(SOURCE);
    const header = approved.split(/^---\r?$/m)[1] ?? "";
    const { classification_history: entries } = parse(header) as {
      readonly classification_history?: unknown;
    };
    const latest: unknown = Array.isArray(entries) ? entries.at(-1) : undefined;
    if (typeof latest !== "string") throw new Error("Missing persisted sharing review.");
    expect(JSON.parse(latest)).toMatchObject({ target: "text", reviewed: true });
    const changed = approved.replace(SOURCE_BODY, CHANGED_BODY);
    files.write(SOURCE, changed);
    await expect(card.$("[data-testid=source-body]")).toHaveText(CHANGED_BODY);
    await expect(button("sharing-state")).toHaveText(status.stale);
    await button("sharing-review").waitForClickable();
    expect(files.bytes(SOURCE)).toEqual(Buffer.from(changed));
    expect(files.bytes(ORIGINAL)).toEqual(ORIGINAL_BYTES);
    expect(await pluginProblems()).toEqual([]);
  });
});
