import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, filesIn, fileText, writeNote } from "../communities";
import { berlinToday, MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { installConsoleSpy, openFrameScreen, openView, pluginProblems, ROOT } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { name: "Testgemeinschaft", short_code: "TG" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const SOURCE = "source-00000000-0000-4000-8000-000000000001";
const FACT = "Die Leuchten sind geliefert.";
const INTERNAL = "Interner Vermerk zur Lieferfrist.";
const FOLDER = "WEG Manager/Berichte";
const day = berlinToday();

const control = (name: string) => browser.$(ROOT).$(`[data-testid="${name}"]`);
const click = async (name: string) => {
  const button = control(name);
  await button.waitForClickable();
  await button.click();
};

const seed = async (occurredOn: string) => {
  await writeCommunityAndManager(COMMUNITY);
  const event = `- ${occurredOn} ${INTERNAL} [kind:: reply] [actor:: board] [source_id:: ${SOURCE}] [recorded:: ${occurredOn}] [id:: 00112233]`;
  await writeNote(
    "WEG Manager/Vorgänge/Beleuchtung.md",
    matterFixtureNote("matter", {
      id: MATTER,
      community_id: COMMUNITY.id,
      number: 1,
      kind: "manager_promise",
      topic: "Beleuchtung",
      outcome: "Leuchten prüfen",
      responsible_id: MANAGER,
      status: "open",
      source: "Beleg",
      next_step: "Lieferung prüfen",
    }) + `\n## Verlauf\n\n${event}\n`,
  );
  await writeNote(
    "WEG Manager/Quellen/Lieferschein.md",
    matterFixtureNote("source", {
      id: SOURCE,
      subject: "Lieferschein",
      kind: "document",
      received_on: occurredOn,
      community_id: COMMUNITY.id,
      matter_ids: [MATTER],
      origin: "Ablage",
    }) +
      FACT +
      "\n",
  );
  await writeNote(
    "WEG Manager/Entscheidungskarten/Beleuchtung.md",
    matterFixtureNote("decision-card", {
      id: "decision-card-00000000-0000-4000-8000-000000000001",
      community_id: COMMUNITY.id,
      matter_ids: [MATTER],
      title: "Beleuchtung beraten",
      status: "open",
      context: "Die Montage ist zu planen.",
      context_source_ids: [SOURCE],
      option_1_label: "Montage bündeln",
      option_1_consequences: "Ein gemeinsamer Termin.",
      recommendation: "option_1",
      recommendation_source_ids: [SOURCE],
      resolution_draft: "Die Montage wird gemeinsam beauftragt.",
    }),
  );
};

const reviewFact = async () => {
  await openFrameScreen(de.matters.route, "matters-screen");
  await click("matter-history-toggle");
  await expect(control("source-body")).toHaveText(FACT);
  await click("source-classification-open");
  await control("source-classification-kind").waitForDisplayed();
  await control("source-classification-kind").selectByAttribute("value", "information");
  await click("source-classification-save");
  await click("source-sharing-review");
  await click("source-sharing-confirm");
  await expect(control("source-sharing-state")).toHaveText(
    de.matters.sources.classification.statuses.reviewed,
  );
};

describe("reports and assembly templates", function () {
  before(async function () {
    await installConsoleSpy();
    await seed(day);
    await openView();
    await reviewFact();
  });

  it("writes a bilingual quarterly overview based on a deliberately reviewed fact", async function () {
    const year = day.slice(0, 4);
    const quarter = String(Math.ceil(Number(day.slice(5, 7)) / 3));
    await openFrameScreen(de.outbox.route, "outbox-screen");
    await click("quarterly-open");
    await control("quarterly-screen").waitForDisplayed();
    await control("quarterly-community").selectByAttribute("value", COMMUNITY.id);
    await control("quarterly-year").setValue(year);
    await control("quarterly-quarter").selectByAttribute("value", quarter);
    await click("quarterly-fact");
    await control("quarterly-german").setValue("Die Lieferung ist eingetroffen.");
    await control("quarterly-english").setValue("The delivery has arrived.");
    await click("quarterly-preview-action");
    await expect(control("quarterly-preview")).toHaveText(expect.stringContaining(FACT));
    expect(await filesIn(FOLDER)).toEqual([]);
    await click("quarterly-review-german");
    await click("quarterly-review-english");
    await click("quarterly-save");
    await control("quarterly-saved").waitForDisplayed();
    const [path] = await filesIn(FOLDER);
    if (path === undefined) throw new Error("Missing quarterly overview.");
    const saved = await fileText(path);
    expect(saved).toContain(`${year}-Q${quarter}`);
    expect(saved).toContain("Die Lieferung ist eingetroffen.");
    expect(saved).toContain("The delivery has arrived.");
    expect(saved).not.toContain(INTERNAL);
  });

  it("saves the assembly template with a separately labeled draft resolution", async function () {
    await openFrameScreen(de.outbox.route, "outbox-screen");
    await click("agenda-open");
    await control("agenda-screen").waitForDisplayed();
    await control("agenda-community").selectByAttribute("value", COMMUNITY.id);
    await click("agenda-card");
    await click("agenda-preview-action");
    await expect(control("agenda-preview")).toHaveText(expect.stringContaining("Beschlussentwurf"));
    await click("agenda-save");
    await control("agenda-saved").waitForDisplayed();
    const paths = await filesIn(FOLDER);
    const path = paths.find((entry) => entry.includes("Versammlungsvorlage"));
    if (path === undefined) throw new Error("Missing assembly template.");
    const saved = await fileText(path);
    expect(saved).toContain("Interner Arbeitsentwurf");
    expect(saved).toContain("Beleuchtung beraten");
    expect(saved).toContain("Die Montage ist zu planen");
    expect(saved).toContain("Montage bündeln");
    expect(saved).toContain("Lieferschein");
    expect(saved).toContain("Die Montage wird gemeinsam beauftragt");
    expect(await pluginProblems()).toEqual([]);
  });
});
