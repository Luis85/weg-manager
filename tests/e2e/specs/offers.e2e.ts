import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { community, filesIn, fileText, writeNotes } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { installConsoleSpy, openFrameScreen, openView, pluginProblems, ROOT } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { short_code: "AG", name: "Testgemeinschaft Angebote" });
const id = (type: string, value: number) =>
  `${type}-00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const MATTER = id("matter", 1);
const MATTER_PATH = "WEG Manager/Vorgänge/Beleuchtung erneuern.md";
const OFFERS = "WEG Manager/Angebote";
const firstVersion = "Erstangebot";
const secondVersion = "Alternative";
const revisedVersion = "Überarbeitung";
const firstReason = "Der Leistungsumfang ist klar belegt.";
const revisedReason = "Die überarbeitete Fassung deckt die Montage ab.";

const sourcePath = (number: number) => `WEG Manager/Quellen/Angebotsbeleg ${number}.md`;
const supplier = (number: number) =>
  [
    `WEG Manager/Kontakte/Anbieter ${number}.md`,
    matterFixtureNote("contact", {
      id: id("contact", number),
      name: `Anbieter ${number}`,
      kind: "company",
      roles: [`${COMMUNITY.id}:third_party`],
    }),
  ] as const;
const source = (number: number) =>
  [
    sourcePath(number),
    matterFixtureNote("source", {
      id: id("source", number),
      subject: `Angebotsbeleg ${number}`,
      kind: "document",
      community_id: COMMUNITY.id,
      matter_ids: [MATTER],
      origin: "Ablage",
    }) + `Beleg zur Fassung ${number}.\n`,
  ] as const;

const seed = async () => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNotes([
    [
      MATTER_PATH,
      matterFixtureNote("matter", {
        id: MATTER,
        community_id: COMMUNITY.id,
        number: 1,
        kind: "question",
        topic: "Beleuchtung",
        outcome: "Beleuchtung erneuern",
        responsible_id: MANAGER,
        status: "open",
        source: "Angebotsbelege",
        next_step: "Angebote vergleichen",
      }),
    ],
    supplier(1),
    supplier(2),
    ...[1, 2, 3].map(source),
  ]);
};

const control = (name: string) => browser.$(ROOT).$(`[data-testid="${name}"]`);
const field = (name: string) => control(`offer-field-${name}`);
const row = (version: string) =>
  control("offer-comparison-screen").$(
    `[data-testid="offer-row"][data-offer-version="${version}"]`,
  );

const enterDetails = async (version: string, proof: number, scope: string) => {
  await field("source_id").selectByAttribute("value", id("source", proof));
  await field("version").setValue(version);
  await field("scope_version").setValue(scope);
};

const saveOffer = async (version: string) => {
  await control("offer-save").click();
  await expect(control("offer-form")).not.toExist();
  await row(version).waitForDisplayed();
};

const prefer = async (version: string, reason: string) => {
  await row(version).$('[data-testid="offer-prefer"]').click();
  await control("offer-preference-form").waitForDisplayed();
  await control("offer-preference-reason").setValue(reason);
  await control("offer-preference-save").click();
  await expect(row(version).$('[data-testid="offer-preference"]')).toBeDisplayed();
};

describe("offer comparison (PBI-38)", function () {
  before(async function () {
    await installConsoleSpy();
    await seed();
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    await control("matter-history-toggle").click();
    await control("matter-offers-open").waitForDisplayed();
    await control("matter-offers-open").click();
    await control("offer-comparison-screen").waitForDisplayed();
  });

  it("keeps revisions and source notes separate and changes a preference only on explicit review", async function () {
    await control("offer-empty").waitForDisplayed();
    expect(await filesIn(OFFERS)).toEqual([]);
    await control("offer-add").click();
    await field("supplier_id").selectByAttribute("value", id("contact", 1));
    await enterDetails(firstVersion, 1, "Leistungsstand A");
    await field("amount_eur").setValue("1250,50");
    await field("price_basis").selectByAttribute("value", "gross");
    await field("execution_on").setValue("2027-01-20");
    await field("exclusions").setValue("Malerarbeiten");
    await saveOffer(firstVersion);
    await expect(row(firstVersion)).toHaveText(expect.stringContaining("1.250,50"));
    await expect(row(firstVersion)).toHaveText(expect.stringMatching(/brutto/iu));
    await expect(row(firstVersion)).toHaveText(expect.stringContaining("Malerarbeiten"));
    const [originalPath] = await filesIn(OFFERS);
    if (originalPath === undefined) throw new Error("Missing first offer note.");
    const original = await fileText(originalPath);
    const originalSource = await fileText(sourcePath(1));
    await prefer(firstVersion, firstReason);
    const selectedBeforeRevision = await fileText(MATTER_PATH);
    expect(selectedBeforeRevision).toContain(firstReason);

    await control("offer-add").click();
    await field("supplier_id").selectByAttribute("value", id("contact", 2));
    await enterDetails(secondVersion, 2, "Leistungsstand B");
    await saveOffer(secondVersion);
    await expect(row(secondVersion)).toHaveText(expect.stringContaining("Unbekannt"));
    await expect(control("offer-scope-difference")).toBeDisplayed();

    await row(firstVersion).$('[data-testid="offer-revise"]').click();
    await enterDetails(revisedVersion, 3, "Leistungsstand A");
    await field("amount_eur").setValue("1190");
    await field("price_basis").selectByAttribute("value", "net");
    await saveOffer(revisedVersion);
    await expect(row(revisedVersion)).toHaveText(expect.stringMatching(/netto/iu));
    expect(await filesIn(OFFERS)).toHaveLength(3);
    expect(await fileText(originalPath)).toBe(original);
    expect(await fileText(sourcePath(1))).toBe(originalSource);
    expect(await fileText(MATTER_PATH)).toBe(selectedBeforeRevision);
    await expect(row(firstVersion).$('[data-testid="offer-previous"]')).toBeDisplayed();

    await prefer(revisedVersion, revisedReason);
    const selected = await fileText(MATTER_PATH);
    expect(selected).toContain(await row(revisedVersion).getAttribute("data-offer-id"));
    expect(selected).toContain(revisedReason);
    expect(await pluginProblems()).toEqual([]);
  });
});
