import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, filesIn, fileText, writeNotes } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1, { short_code: "RG", name: "Testgemeinschaft Rechnung" });
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const SUPPLIER = "contact-00000000-0000-4000-8000-000000000002";
const SOURCE = "source-00000000-0000-4000-8000-000000000001";
const CORRECTION = "source-00000000-0000-4000-8000-000000000002";
const POSTINGS = "WEG Manager/Kostenbuchungen";
const MOVEMENTS = "WEG Manager/Kontobewegungen";
const control = (key: string) => browser.$(ROOT).$(`[data-testid="${key}"]`);
const invoice = (key: string) => control(`finance-posting-${key}`);
const payment = (key: string) => control(`finance-payment-${key}`);

const invoiceDocument = (id: string, subject: string, text: string) =>
  [
    `WEG Manager/Quellen/${subject}.md`,
    matterFixtureNote("source", {
      id,
      community_id: COMMUNITY.id,
      matter_ids: [MATTER],
      subject,
      kind: "document",
      origin: "Ablage",
    }) +
      text +
      "\n",
  ] as const;

const seed = async () => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNotes([
    [
      "WEG Manager/Vorgänge/Hoflicht.md",
      matterFixtureNote("matter", {
        id: MATTER,
        community_id: COMMUNITY.id,
        number: 1,
        kind: "question",
        topic: "Hoflicht",
        outcome: "Rechnung prüfen",
        responsible_id: MANAGER,
        status: "open",
        source: "Rechnungsdokument",
        next_step: "Zahlbetrag abgleichen",
      }),
    ],
    [
      "WEG Manager/Kontakte/Lichtbetrieb.md",
      matterFixtureNote("contact", {
        id: SUPPLIER,
        name: "Lichtbetrieb",
        kind: "company",
        roles: [`${COMMUNITY.id}:third_party`],
      }),
    ],
    invoiceDocument(
      SOURCE,
      "Rechnungsbeleg",
      "Gesamt 500 EUR, angerechnet 100 EUR, Zahlbetrag 400 EUR.",
    ),
    invoiceDocument(
      CORRECTION,
      "Berichtigung",
      "Gesamt 640 EUR, angerechnet 250 EUR einschließlich der letzten Zahlung, Zahlbetrag 390 EUR.",
    ),
  ]);
};

const recordBasis = async () => {
  const add = control("finance-add-posting");
  await expect(control("invoice-balance-screen")).toHaveText(
    expect.stringContaining(de.finance.add),
  );
  await expect(add).not.toHaveAttribute("aria-disabled", "true");
  await add.scrollIntoView({ block: "center" });
  await add.waitForClickable();
  await add.click();
  await invoice("supplier").selectByAttribute("value", SUPPLIER);
  await invoice("source").selectByAttribute("value", SOURCE);
  await invoice("number").setValue("R-39");
  await invoice("date").setValue("2026-12-01");
  await invoice("kind").selectByAttribute("value", "final");
  await invoice("version").setValue("Erstfassung");
  await invoice("total").setValue("500");
  await invoice("credited").setValue("100");
  await invoice("payable").setValue("400");
  await invoice("save").click();
  await expect(control("finance-balance")).toHaveText(expect.stringContaining("400,00"));
};

const recordPayment = async () => {
  await control("finance-add-payment").click();
  await payment("amount").setValue("-150");
  await payment("status").selectByAttribute("value", "reported_paid");
  await payment("date").setValue("2026-12-02");
  await payment("assignment").selectByAttribute("value", "additional");
  await payment("save").click();
  await expect(control("finance-balance")).toHaveText(expect.stringContaining("250,00"));
};

describe("documented invoice balance (PBI-39)", function () {
  it("uses the stated payable and preserves the earlier basis while reviewing a corrected invoice", async function () {
    await installConsoleSpy();
    await seed();
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    await control("matter-history-toggle").click();
    await control("matter-invoice-balance-open").click();
    await control("invoice-balance-screen").waitForDisplayed();
    await recordBasis();
    const [path] = await filesIn(POSTINGS);
    if (path === undefined) throw new Error("Missing cost posting.");
    const original = await fileText(path);
    expect(original).toContain("payable_cents: 40000");
    await recordPayment();
    await control("finance-revise-posting").click();
    await invoice("source").selectByAttribute("value", CORRECTION);
    await invoice("date").setValue("2026-12-03");
    await invoice("version").setValue("Berichtigte Fassung");
    await invoice("total").setValue("640");
    await invoice("credited").setValue("250");
    await invoice("payable").setValue("390");
    await invoice("save").click();
    await expect(control("finance-posting-form")).not.toExist();
    const revised = browser.$(ROOT).$('[data-posting-version="Berichtigte Fassung"]');
    await revised.waitForDisplayed();
    const balance = revised.$('[data-testid="finance-balance"]');
    await expect(balance).toHaveText(expect.stringContaining("Zu klären"));
    await revised.$('[data-testid="finance-review-payment"]').click();
    await control("finance-review-assignment").selectByAttribute("value", "included");
    await control("finance-review-save").click();
    await expect(balance).toHaveText(expect.stringContaining("390,00"));
    expect(await filesIn(POSTINGS)).toHaveLength(2);
    expect(await filesIn(MOVEMENTS)).toHaveLength(1);
    expect(await fileText(path)).toBe(original);
    expect(await pluginProblems()).toEqual([]);
  });
});
