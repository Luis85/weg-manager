import { afterEach, describe, expect, it } from "vitest";
import { NoteStore, readCurrentNote } from "../../../../src/application/notes";
import { openRoute, type Memory } from "../../../support/communities/screen";
import {
  AW,
  FOLDER,
  contactId,
  contactNote,
  matterId,
  matterNote,
} from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const supplier = contactId(202);
const sourceId = (id: number) =>
  `source-00000000-0000-4000-8000-${id.toString(16).padStart(12, "0")}`;
const offerId = (id: number) =>
  `offer-00000000-0000-4000-8000-${(id + 100).toString(16).padStart(12, "0")}`;
const sourceFolder = "WEG Manager/Quellen";
const offerFolder = "WEG Manager/Angebote";
const matterTitle = "Hofbeleuchtung prüfen";
const source = (id: number, matter: string, subject: string) => ({
  schema: "weg-manager.source/v1",
  id: sourceId(id),
  subject,
  kind: "mail",
  origin: "Mail",
  community_id: AW,
  matter_ids: [matter],
});
const offer = (id: number, data: Record<string, unknown> = {}) => ({
  schema: "weg-manager.offer/v1",
  id: offerId(id),
  supplier_id: supplier,
  source_id: sourceId(1),
  matter_id: matterId(1),
  community_id: AW,
  version: `Fassung ${id}`,
  scope_version: "Beleuchtung v1",
  ...data,
});
const seed = (notes: Memory) => {
  vault(
    ["Hof.md", matterNote(1, { outcome: matterTitle })],
    ["Nebenvorgang.md", matterNote(2)],
  )(notes);
  notes.seed(
    "WEG Manager/Kontakte/Lichttechnik.md",
    contactNote(202, AW, { name: "Lichttechnik", kind: "company", roles: [`${AW}:third_party`] }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Andere Werkstatt.md",
    contactNote(203, TG, {
      name: "Andere Werkstatt",
      kind: "company",
      roles: [`${TG}:third_party`],
    }),
  );
  notes.seed(`${sourceFolder}/Erste Quelle.md`, source(1, matterId(1), "Erste Quelle"));
  notes.seed(`${sourceFolder}/Nachtrag.md`, source(2, matterId(1), "Nachtrag"));
  notes.seed(`${sourceFolder}/Fremder Vorgang.md`, source(3, matterId(2), "Fremder Vorgang"));
};

const enterComparison = async (seedOffers = false) => {
  const screen = await openRoute({ name: "matters" }, "matters-screen", {
    seed: (notes) => {
      seed(notes);
      if (seedOffers) {
        notes.seed(
          `${offerFolder}/Frühere Fassung.md`,
          offer(1, { amount_eur: 0, price_basis: "net" }),
        );
        notes.seed(
          `${offerFolder}/Anderer Stand.md`,
          offer(2, { scope_version: "Beleuchtung v2" }),
        );
      }
    },
  });
  const firstMatter = screen
    .all("matter-name")
    .find((element) => element.textContent.includes(matterTitle))
    ?.closest("li");
  await screen.click(
    firstMatter?.querySelector("[data-testid=matter-history-toggle]") ?? undefined,
  );
  const entry = firstMatter?.querySelector("[data-testid=matter-offers-open]") ?? undefined;
  expect(entry).toBeDefined();
  await screen.click(entry);
  await screen.until(() => expect(screen.q("offer-comparison-screen")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof enterComparison>>;
const field = (key: string) => `offer-field-${key}`;
const shownOffer = (screen: Screen, version: string) =>
  screen.all("offer-row").find((row) => row.dataset["offerVersion"] === version);
const offerAction = (screen: Screen, version: string, target: string) =>
  shownOffer(screen, version)?.querySelector(`[data-testid="${target}"]`) ?? undefined;
const notePaths = async (screen: Screen) =>
  (await screen.runtime.runPromise(NoteStore.use((store) => store.list)))
    .map(({ path }) => path)
    .filter((path) => path.startsWith(offerFolder));
const savedMatter = (screen: Screen) =>
  screen.runtime.runPromise(readCurrentNote(`${FOLDER}/Hof.md`));

describe("offer comparison (PBI-38)", () => {
  it("creates an offer from only the selected matter's source and supplier", async () => {
    const screen = await enterComparison();
    await screen.until(() => expect(screen.q("offer-empty")).toBeDefined());
    await screen.click(screen.q("offer-add"));
    await screen.until(() => expect(screen.q("offer-form")).toBeDefined());
    const supplierChoices = screen.q(field("supplier_id"));
    expect(supplierChoices?.textContent).toContain("Lichttechnik");
    expect(supplierChoices?.textContent).not.toContain("Andere Werkstatt");
    expect(supplierChoices?.textContent).not.toContain("Verwaltung");
    expect(screen.q(field("source_id"))?.textContent).not.toContain("Fremder Vorgang");

    await choose(supplierChoices, supplier);
    await choose(screen.q(field("source_id")), sourceId(1));
    await screen.click(screen.q("offer-save"));
    expect(screen.q(field("version"))?.getAttribute("aria-invalid")).toBe("true");
    expect(await notePaths(screen)).toEqual([]);
    await screen.type(field("version"), "Vergleichsfassung 1");
    await screen.click(screen.q("offer-save"));
    await screen.until(() => expect(shownOffer(screen, "Vergleichsfassung 1")).toBeDefined());
    expect(shownOffer(screen, "Vergleichsfassung 1")?.textContent).toContain("Unbekannt");
    expect(screen.q("offer-preference")).toBeUndefined();
    expect(await notePaths(screen)).toHaveLength(1);
  });

  it("shows differing scopes and keeps a justified preference on the old version after creating a successor", async () => {
    const screen = await enterComparison(true);
    await screen.until(() => expect(screen.all("offer-row")).toHaveLength(2));
    expect(screen.q("offer-scope-difference")).toBeDefined();
    expect(screen.q("offer-preference")).toBeUndefined();
    expect(shownOffer(screen, "Fassung 1")?.textContent).toContain("0,00");
    expect(shownOffer(screen, "Fassung 1")?.textContent?.toLowerCase()).toContain("netto");
    await screen.click(offerAction(screen, "Fassung 1", "offer-prefer"));
    await screen.until(() => expect(screen.q("offer-preference-form")).toBeDefined());
    await screen.type("offer-preference-reason", "Plausibler Leistungsumfang.");
    await screen.click(screen.q("offer-preference-save"));
    await screen.until(() =>
      expect(offerAction(screen, "Fassung 1", "offer-preference")).toBeDefined(),
    );
    expect((await savedMatter(screen)).frontmatter?.["preferred_offer_id"]).toBe(offerId(1));

    await screen.click(offerAction(screen, "Fassung 1", "offer-revise"));
    await screen.until(() => expect(screen.q("offer-form")).toBeDefined());
    await screen.type(field("version"), "Fassung 3");
    await choose(screen.q(field("source_id")), sourceId(2));
    await screen.click(screen.q("offer-save"));
    await screen.until(() => expect(shownOffer(screen, "Fassung 3")).toBeDefined());
    expect(offerAction(screen, "Fassung 1", "offer-previous")).toBeDefined();
    expect(offerAction(screen, "Fassung 1", "offer-preference")).toBeDefined();
    expect(offerAction(screen, "Fassung 3", "offer-preference")).toBeUndefined();
    expect(await notePaths(screen)).toHaveLength(3);
    expect((await savedMatter(screen)).frontmatter?.["preferred_offer_reason"]).toBe(
      "Plausibler Leistungsumfang.",
    );
  });

  it("keeps the focused preference reason and its text when saving fails", async () => {
    const screen = await enterComparison(true);
    await screen.until(() => expect(shownOffer(screen, "Fassung 1")).toBeDefined());
    await screen.click(offerAction(screen, "Fassung 1", "offer-prefer"));
    await screen.until(() => expect(screen.q("offer-preference-form")).toBeDefined());
    const id = "offer-preference-reason";
    await screen.type(id, "Diese Fassung passt zum Vorhaben.");
    const textarea = screen.q(id) as HTMLTextAreaElement;
    textarea.focus();
    screen.notes.holdWrites();
    try {
      screen
        .q("offer-preference-form")
        ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await screen.until(() => expect(screen.notes.heldWrites()).toBeGreaterThan(0));
      expect(document.activeElement).toBe(textarea);
      expect(textarea.readOnly).toBe(true);
      screen.notes.setFailWrites(true);
    } finally {
      screen.notes.releaseWrites();
    }
    await screen.until(() => {
      expect(screen.q("offer-preference-form")?.querySelector("[role=alert]")).toBeInstanceOf(
        HTMLElement,
      );
      expect(textarea.readOnly).toBe(false);
    });
    expect(textarea.value).toBe("Diese Fassung passt zum Vorhaben.");
    expect(document.activeElement).toBe(textarea);
  });
});
