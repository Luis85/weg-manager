import { beforeAll, afterEach, describe, expect, it } from "vitest";
import { readInvoiceLedger } from "../../../../src/application/finance";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute, type Memory } from "../../../support/communities/screen";
import { AW, contactId, contactNote, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";

beforeAll(async () => {
  await import("../../../../src/presentation/finance");
});
afterEach(closeAll);

const postingId = (i: number) => `cost-posting-00000000-0000-4000-8000-00000000000${i}`;
const supplier = contactId(202);
const sourceId = "source-00000000-0000-4000-8000-000000000001";
const postingPath = (i: number) => `WEG Manager/Kostenbuchungen/Rechnung ${i}.md`;
const postingFields = (i: number, amount: number) => ({
  schema: "weg-manager.cost-posting/v1",
  id: postingId(i),
  paying_community_id: AW,
  matter_id: matterId(1),
  supplier_id: supplier,
  source_id: sourceId,
  invoice_number: `R-${i}`,
  posted_on: "2026-12-01",
  version: "Erstfassung",
  invoice_kind: "single",
  amount_cents: amount,
  payable_cents: amount,
});

const seed = (notes: Memory) => {
  vault(["Beleuchtung.md", matterNote(1, { outcome: "Beleuchtung abrechnen" })])(notes);
  notes.seed(
    "WEG Manager/Kontakte/Dienst.md",
    contactNote(202, AW, { name: "Fachbetrieb", roles: [`${AW}:third_party`] }),
  );
  notes.seed("WEG Manager/Quellen/Rechnung.md", {
    schema: "weg-manager.source/v1",
    id: sourceId,
    subject: "Rechnungsdokument",
    community_id: AW,
    matter_ids: [matterId(1)],
    kind: "document",
    origin: "Ablage",
  });
};

const enter = async () => {
  const screen = await openRoute({ name: "matters" }, "matters-screen", { seed });
  await screen.click(screen.q("matter-history-toggle"));
  const entry = screen.q("matter-invoice-balance-open");
  expect(entry).toBeDefined();
  await screen.click(entry);
  await screen.until(() => expect(screen.q("finance-add-posting")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof enter>>;
const revisionControl = (screen: Screen, version: string, id: string) =>
  screen
    .all("finance-posting")
    .find((card) => card.dataset["postingVersion"] === version)
    ?.querySelector<HTMLElement>(`[data-testid="${id}"]`) ?? undefined;
const revisionBalance = (screen: Screen, version: string) =>
  revisionControl(screen, version, "finance-balance")?.textContent.replace(/\s+/gu, " ").trim();
const seedPostings = async (screen: Screen, amounts: readonly number[]) => {
  const ledger = await screen.runtime.runPromise(readInvoiceLedger(matterId(1)));
  const sourceProof = ledger.sources.find(({ value }) => value === sourceId)?.basis;
  expect(sourceProof).toBeDefined();
  const postings = amounts.map((amount, index) => ({
    ...postingFields(index + 1, amount),
    source_basis: sourceProof,
  }));
  postings.forEach((value, index) => screen.notes.seed(postingPath(index + 1), value));
  await screen.until(() => expect(screen.all("finance-add-payment")).toHaveLength(amounts.length));
  return postings;
};
const fillInvoice = async (screen: Screen, payable: string) => {
  await screen.click(screen.q("finance-add-posting"));
  await screen.until(() => expect(screen.q("finance-posting-form")).toBeDefined());
  await choose(screen.q("finance-posting-supplier"), supplier);
  await choose(screen.q("finance-posting-source"), sourceId);
  await screen.type("finance-posting-number", "R-39");
  await screen.type("finance-posting-date", "2026-12-01");
  await screen.type("finance-posting-version", "Erstfassung");
  await screen.type("finance-posting-total", "500");
  await screen.type("finance-posting-credited", "100");
  if (payable !== "") await screen.type("finance-posting-payable", payable);
  await screen.click(screen.q("finance-posting-save"));
  await screen.until(() => expect(screen.q("finance-posting-form")).toBeUndefined());
};
const pay = async (screen: Screen) => {
  await screen.click(screen.q("finance-add-payment"));
  await screen.type("finance-payment-amount", "-150");
  await choose(screen.q("finance-payment-status"), "reported_paid");
  await screen.type("finance-payment-date", "2026-12-02");
  await choose(screen.q("finance-payment-assignment"), "additional");
  await screen.click(screen.q("finance-payment-save"));
  await screen.until(() => expect(revisionBalance(screen, "Erstfassung")).toBe("Rest · 250,00 €"));
};

describe("documented balance in a matter (PBI-39)", () => {
  it("keeps the balance unresolved when the invoice gives no explicit payable", async () => {
    const screen = await enter();
    await fillInvoice(screen, "");
    await screen.until(() => expect(revisionBalance(screen, "Erstfassung")).toBe("Zu klären"));
    expect(screen.text("finance-posting")).toContain("500,00");
    expect(screen.text("finance-posting")).toContain("100,00");
  });

  it("reduces the stated payable once and requires assignment review for a new revision", async () => {
    const screen = await enter();
    await fillInvoice(screen, "400");
    await screen.until(() =>
      expect(revisionBalance(screen, "Erstfassung")).toBe("Rest · 400,00 €"),
    );
    await pay(screen);

    await screen.click(screen.q("finance-revise-posting"));
    await choose(screen.q("finance-posting-source"), sourceId);
    await screen.type("finance-posting-date", "2026-12-03");
    await screen.type("finance-posting-total", "510");
    await screen.type("finance-posting-version", "Korrektur");
    await screen.type("finance-posting-payable", "410");
    await screen.click(screen.q("finance-posting-save"));
    await screen.until(() => expect(screen.q("finance-posting-form")).toBeUndefined());
    await screen.until(() => expect(revisionBalance(screen, "Korrektur")).toBe("Zu klären"));
    expect(screen.all("finance-posting")).toHaveLength(2);
    await screen.click(revisionControl(screen, "Korrektur", "finance-review-payment"));
    await choose(screen.q("finance-review-assignment"), "included");
    await screen.click(screen.q("finance-review-save"));
    await screen.until(() => expect(revisionBalance(screen, "Korrektur")).toBe("Rest · 410,00 €"));
  });

  it("keeps both invoices unresolved for one collective movement and assigns its entire amount explicitly", async () => {
    const screen = await enter();
    await seedPostings(screen, [40000, 30000]);
    const posting = (i: number) =>
      screen.root.querySelector<HTMLElement>(`[data-posting-id="${postingId(i)}"]`);
    const rowAction = (i: number, id: string) =>
      posting(i)?.querySelector(`[data-testid="${id}"]`) ?? undefined;
    await screen.click(rowAction(1, "finance-add-payment"));
    await screen.type("finance-payment-amount", "-150");
    await choose(screen.q("finance-payment-status"), "reported_paid");
    await screen.type("finance-payment-date", "2026-12-02");
    await screen.click(screen.q("finance-payment-form")?.querySelector("summary") ?? undefined);
    await screen.click(screen.q("finance-collective-target"));
    await screen.click(screen.q("finance-payment-save"));
    await screen.until(() => expect(screen.all("finance-shared")).toHaveLength(2));
    const balances = () => screen.all("finance-balance").map((node) => node.textContent);
    await screen.until(() => expect(balances()).toEqual(["Zu klären", "Zu klären"]));
    expect(
      new Set(screen.all("finance-movement").map((node) => node.dataset["movementId"])).size,
    ).toBe(1);
    await screen.click(rowAction(1, "finance-resolve-payment"));
    await choose(screen.q("finance-payment-source"), sourceId);
    await screen.click(screen.q("finance-payment-save"));
    await screen.until(() =>
      expect(rowAction(1, "finance-balance")?.textContent).toContain("250,00"),
    );
    await screen.until(() =>
      expect(rowAction(2, "finance-balance")?.textContent).toContain("300,00"),
    );
  });

  it("withdraws a previously calculated balance when only the posting body changes", async () => {
    const setup = await enter();
    const [raw] = await seedPostings(setup, [40000]);
    if (!raw) throw new Error("Missing test posting");
    await pay(setup);
    const saved = await setup.runtime.runPromise(NoteStore.use((store) => store.list));
    const movement = saved.find(
      ({ frontmatter }) => frontmatter["schema"] === "weg-manager.bank-transaction/v1",
    );
    if (!movement) throw new Error("Missing test movement");
    const screen = await openRoute(
      { name: "invoice-balance", matterId: matterId(1) },
      "invoice-balance-screen",
      {
        seed: (notes) => {
          seed(notes);
          notes.seed(postingPath(1), raw);
          notes.seed(movement.path, movement.frontmatter);
        },
      },
    );
    await screen.until(() => expect(screen.text("finance-balance")).toContain("250,00"));
    screen.notes.seed(postingPath(1), raw, "Geänderte leistungsbezogene Angaben.");
    await screen.until(() => expect(screen.text("finance-balance")).toContain("Zu klären"));
  });

  it("keeps a prepared payment separate from its evidence and shows an overpayment until cancellation", async () => {
    const screen = await enter();
    await seedPostings(screen, [10000]);
    await screen.click(screen.q("finance-add-payment"));
    await screen.type("finance-payment-amount", "-150");
    await choose(screen.q("finance-payment-receipt"), "available");
    await choose(screen.q("finance-payment-source"), sourceId);
    await choose(screen.q("finance-payment-assignment"), "additional");
    await screen.click(screen.q("finance-payment-save"));
    await screen.until(() => expect(screen.text("finance-movement")).toContain("Vorbereitet"));
    expect(screen.text("finance-movement")).toContain("Beleg vorhanden");
    await screen.until(() =>
      expect(revisionBalance(screen, "Erstfassung")).toBe("Rest · 100,00 €"),
    );
    await screen.click(screen.q("finance-correct-payment"));
    await choose(screen.q("finance-payment-status"), "reported_paid");
    await screen.type("finance-payment-date", "2026-12-02");
    await screen.click(screen.q("finance-payment-save"));
    await screen.until(() =>
      expect(screen.text("finance-balance")).toContain("Überzahlung · 50,00"),
    );
    await screen.click(screen.q("finance-cancel-payment"));
    await screen.click(screen.q("finance-review-save"));
    await screen.until(() => expect(screen.text("finance-balance")).toContain("100,00"));
    expect(screen.all("finance-movement")).toHaveLength(3);
  });

  it("focuses an invalid amount and retains input and focus after a refused payment write", async () => {
    const screen = await enter();
    await seedPostings(screen, [10000]);
    await screen.click(screen.q("finance-add-payment"));
    await screen.click(screen.q("finance-payment-save"));
    const amount = screen.input("finance-payment-amount");
    expect(amount.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(amount);
    await screen.type("finance-payment-amount", "-10,25");
    screen.notes.holdWrites();
    try {
      screen
        .q("finance-payment-form")
        ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await screen.until(() => expect(screen.notes.heldWrites()).toBeGreaterThan(0));
      expect(amount.readOnly).toBe(true);
      screen.notes.setFailWrites(true);
    } finally {
      screen.notes.releaseWrites();
    }
    await screen.until(() => expect(amount.readOnly).toBe(false));
    expect(screen.q("finance-payment-form")?.querySelector("[role=alert]")).toBeInstanceOf(
      HTMLElement,
    );
    expect(amount.value).toBe("-10,25");
    expect(document.activeElement).toBe(amount);
  });
});
