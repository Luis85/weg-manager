import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  cancelBankTransaction,
  correctBankTransaction,
  createCostPosting,
  readInvoiceLedger,
  recordBankTransaction,
  reviewBankTransaction,
} from "../../../../src/application/finance";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

const MATTER = matterId(1);
const OTHER = matterId(2);
const SOURCE = "source-00000000-0000-4000-8000-000000000001";
const OTHER_SOURCE = "source-00000000-0000-4000-8000-000000000002";
const RECEIPT = "source-00000000-0000-4000-8000-000000000003";
const SUPPLIER = contactId(202);
const make = () => {
  const { adapters, notes } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    "WEG Manager/Kontakte/Dienst.md",
    contactNote(202, AW, { roles: [`${AW}:third_party`], name: "Dienst" }),
  );
  for (const [i, id] of [SOURCE, OTHER_SOURCE].entries()) {
    notes.seed(`${FOLDER}/Fall ${i}.md`, matterNote(i + 1));
    notes.seed(`WEG Manager/Quellen/Beleg ${i}.md`, {
      schema: "weg-manager.source/v1",
      id,
      community_id: AW,
      subject: `Beleg ${i}`,
      origin: "Ablage",
      kind: "document",
      matter_ids: [matterId(i + 1)],
    });
  }
  notes.seed("WEG Manager/Quellen/Zahlungsbeleg.md", {
    schema: "weg-manager.source/v1",
    id: RECEIPT,
    community_id: AW,
    subject: "Beleg der Zuordnung",
    matter_ids: [MATTER],
    origin: "Ablage",
    kind: "document",
  });
  return appServicesLayer(adapters, { language: "de", developmentMode: false });
};
const input = {
  paying_community_id: "",
  matter_id: "",
  supplier_id: SUPPLIER,
  source_id: SOURCE,
  invoice_number: "R-123",
  posted_on: "2026-12-01",
  version: "Original",
  invoice_kind: "final",
  amount_cents: "500",
  credited_cents: "100",
  payable_cents: "400",
  due_on: "",
  review_note: "Geprüft",
  supersedes_id: "",
};
const movement = {
  community_id: "",
  cost_posting_ids: [],
  assignments: [],
  amount_cents: "-150",
  payment_status: "reported_paid",
  value_date: "2026-12-02",
  receipt_state: "missing",
  source_id: "",
  payment_ref: "Teilzahlung",
  corrects_id: "",
};
const required = <T>(value: T | undefined): T => {
  assert.isDefined(value);
  return value;
};
const read = () => readInvoiceLedger(MATTER);
const makePosting = Effect.gen(function* () {
  yield* ready;
  const empty = yield* read();
  assert.isEmpty(empty.postings);
  yield* createCostPosting(empty, input);
  const view = yield* read();
  const [posting] = view.postings;
  assert.isDefined(posting);
  return { view, posting };
});

describe("documented invoice balance", () => {
  it.effect(
    "rejects a repeated submission from the same empty ledger and a stale revision fork",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const empty = yield* read();
        const twice = yield* Effect.all(
          [createCostPosting(empty, input), createCostPosting(empty, input)].map(Effect.result),
          { concurrency: 2 },
        );
        assert.equal(twice.filter(Result.isSuccess).length, 1);
        const view = yield* read();
        const previous = required(view.postings[0]);
        const revised = { ...input, version: "Fassung 2" };
        const branches = yield* Effect.all(
          [
            createCostPosting(view, revised, previous),
            createCostPosting(view, revised, previous),
          ].map(Effect.result),
          { concurrency: 2 },
        );
        assert.equal(branches.filter(Result.isSuccess).length, 1);
        assert.lengthOf((yield* read()).postings, 2);
      }).pipe(Effect.provide(make())),
  );
  it.effect("keeps duplicate payments visible for clarification until one entry is cancelled", () =>
    Effect.gen(function* () {
      const { view, posting } = yield* makePosting;
      yield* recordBankTransaction(view, posting, movement, "additional");
      const stale = yield* Effect.result(
        recordBankTransaction(view, posting, movement, "additional"),
      );
      assert(Result.isFailure(stale));
      const updated = yield* read();
      yield* recordBankTransaction(updated, required(updated.postings[0]), movement, "additional");
      const duplicates = yield* read();
      const row = required(duplicates.postings[0]);
      assert.isTrue(row.movements.every((item) => item.duplicate));
      assert.deepEqual(row.balance, { state: "unclear" });
      yield* cancelBankTransaction(duplicates, row, required(row.movements[0]));
      assert.deepEqual((yield* read()).postings[0]?.balance, { state: "open", cents: 25000 });
    }).pipe(Effect.provide(make())),
  );
  it.effect("keeps the document payable, additional payments and corrections distinct", () =>
    Effect.gen(function* () {
      const { view, posting } = yield* makePosting;
      assert.deepEqual(posting.balance, { state: "open", cents: 40000 });
      yield* recordBankTransaction(view, posting, movement, "additional");
      const paid = yield* read();
      const [row] = paid.postings;
      assert.isDefined(row);
      assert.deepEqual(row.balance, { state: "open", cents: 25000 });
      const [entry] = row.movements;
      assert.isDefined(entry);
      yield* correctBankTransaction(
        paid,
        row,
        entry,
        { ...movement, amount_cents: "-420" },
        "additional",
      );
      const corrected = yield* read();
      const current = required(corrected.postings[0]);
      assert.deepEqual(current.balance, { state: "overpaid", cents: -2000 });
      assert.isTrue(current.movements.find(({ id }) => id === entry.id)?.superseded);
      yield* cancelBankTransaction(
        corrected,
        current,
        required(current.movements.find((item) => !item.superseded)),
      );
      assert.deepEqual((yield* read()).postings[0]?.balance, { state: "open", cents: 40000 });
    }).pipe(Effect.provide(make())),
  );
  it.effect("keeps the prior basis and requires each payment to be reassessed explicitly", () =>
    Effect.gen(function* () {
      const { view, posting } = yield* makePosting;
      yield* recordBankTransaction(view, posting, movement, "additional");
      yield* createCostPosting(
        yield* read(),
        { ...input, version: "Korrektur", payable_cents: "250" },
        posting,
      );
      const revised = yield* read();
      const current = required(revised.postings.find((item) => !item.previous));
      assert.deepEqual(current.balance, { state: "unclear" });
      assert.equal(revised.postings.find((item) => item.previous)?.values.review_note, "Geprüft");
      assert.isTrue(current.movements[0]?.needsReview);
      yield* reviewBankTransaction(revised, current, required(current.movements[0]), "included");
      assert.deepEqual((yield* read()).postings.find((item) => !item.previous)?.balance, {
        state: "open",
        cents: 25000,
      });
    }).pipe(Effect.provide(make())),
  );
  it.effect("links one collective movement across matters and holds every affected balance", () =>
    Effect.gen(function* () {
      const { posting } = yield* makePosting;
      const other = yield* readInvoiceLedger(OTHER);
      yield* createCostPosting(other, {
        ...input,
        source_id: OTHER_SOURCE,
        invoice_number: "R-124",
        payable_cents: "",
      });
      const shown = yield* read();
      const target = required((yield* readInvoiceLedger(OTHER)).postings[0]);
      assert.deepEqual(target.balance, { state: "unclear" });
      yield* recordBankTransaction(shown, posting, movement, "unclear", [target.id]);
      const a = required((yield* read()).postings[0]);
      const b = required((yield* readInvoiceLedger(OTHER)).postings[0]);
      assert.equal(a.movements[0]?.id, b.movements[0]?.id);
      assert.deepEqual(a.balance, { state: "unclear" });
      assert.deepEqual(b.balance, { state: "unclear" });
      const stored = yield* NoteStore.use((store) => store.list);
      assert.lengthOf(
        stored.filter((note) => note.frontmatter?.["schema"] === "weg-manager.bank-transaction/v1"),
        1,
      );
    }).pipe(Effect.provide(make())),
  );
  it.effect("rejects foreign source assignment and a changed invoice source before writing", () =>
    Effect.gen(function* () {
      const { view, posting } = yield* makePosting;
      const wrong = yield* Effect.result(
        createCostPosting(view, { ...input, source_id: OTHER_SOURCE }),
      );
      assert(Result.isFailure(wrong));
      yield* NoteStore.use((store) =>
        store.update(
          "WEG Manager/Quellen/Beleg 0.md",
          () => Result.succeed({}),
          () => "Neue Grundlage",
        ),
      );
      const stale = yield* Effect.result(
        recordBankTransaction(view, posting, movement, "additional"),
      );
      assert(Result.isFailure(stale));
      const afterEdit = yield* read();
      assert.isEmpty(afterEdit.postings[0]?.movements);
      assert.deepEqual(afterEdit.postings[0]?.balance, { state: "unclear" });
      yield* createCostPosting(
        afterEdit,
        { ...input, version: "Berichtigt", payable_cents: "390" },
        afterEdit.postings[0],
      );
      assert.deepEqual((yield* read()).postings.find((item) => !item.previous)?.balance, {
        state: "open",
        cents: 39000,
      });
    }).pipe(Effect.provide(make())),
  );
  it.effect(
    "requires a fresh assignment after an externally edited amount and preserves the reported status",
    () =>
      Effect.gen(function* () {
        const { view, posting } = yield* makePosting;
        yield* recordBankTransaction(view, posting, movement, "additional");
        const opened = yield* read();
        const path = required(required(opened.postings[0]).movements[0]).path;
        yield* NoteStore.use((store) =>
          store.update(path, () => Result.succeed({ set: { amount_cents: -23000 } })),
        );
        const updated = yield* read();
        const current = required(updated.postings[0]);
        assert.deepEqual(current.balance, { state: "unclear" });
        assert.equal(current.movements[0]?.values.payment_status, "reported_paid");
        yield* reviewBankTransaction(
          updated,
          current,
          required(current.movements[0]),
          "additional",
        );
        assert.deepEqual((yield* read()).postings[0]?.balance, { state: "open", cents: 17000 });
      }).pipe(Effect.provide(make())),
  );
  it.effect(
    "exposes malformed associations and refuses a partial allocation of a collective payment",
    () =>
      Effect.gen(function* () {
        const { posting } = yield* makePosting;
        const other = yield* readInvoiceLedger(OTHER);
        yield* createCostPosting(other, {
          ...input,
          source_id: OTHER_SOURCE,
          invoice_number: "R-124",
        });
        const target = required((yield* readInvoiceLedger(OTHER)).postings[0]);
        yield* recordBankTransaction(yield* read(), posting, movement, "unclear", [target.id]);
        const shown = yield* read();
        const current = required(shown.postings[0]);
        const old = required(current.movements[0]);
        const proof = { ...movement, source_id: RECEIPT, receipt_state: "available" };
        const partial = yield* Effect.result(
          correctBankTransaction(
            shown,
            current,
            old,
            { ...proof, amount_cents: "-50" },
            "additional",
          ),
        );
        assert(Result.isFailure(partial));
        yield* correctBankTransaction(shown, current, old, proof, "additional");
        const resolved = required((yield* read()).postings[0]);
        assert.deepEqual(resolved.balance, { state: "open", cents: 25000 });
        assert.deepEqual((yield* readInvoiceLedger(OTHER)).postings[0]?.balance, {
          state: "open",
          cents: 40000,
        });
        const correction = required(resolved.movements.find((item) => !item.superseded));
        yield* NoteStore.use((store) =>
          store.update(
            "WEG Manager/Quellen/Zahlungsbeleg.md",
            () => Result.succeed({}),
            () => "Geänderter Zuordnungsbeleg",
          ),
        );
        assert.deepEqual((yield* read()).postings[0]?.balance, { state: "unclear" });
        assert.deepEqual((yield* readInvoiceLedger(OTHER)).postings[0]?.balance, {
          state: "unclear",
        });
        yield* NoteStore.use((store) =>
          store.update(correction.path, () =>
            Result.succeed({ set: { cost_posting_ids: posting.id } }),
          ),
        );
        assert.deepEqual((yield* read()).postings[0]?.balance, { state: "unclear" });
        assert.deepEqual((yield* readInvoiceLedger(OTHER)).postings[0]?.balance, {
          state: "unclear",
        });
      }).pipe(Effect.provide(make())),
  );
  it.effect(
    "holds a balance when an external ID edit duplicates another payment before indexing",
    () =>
      Effect.gen(function* () {
        const { view, posting } = yield* makePosting;
        yield* recordBankTransaction(view, posting, movement, "additional");
        const one = yield* read();
        const current = required(one.postings[0]);
        yield* recordBankTransaction(
          one,
          current,
          { ...movement, amount_cents: "-10", payment_ref: "Zweite Zahlung" },
          "additional",
        );
        yield* rebuildNoteIndex;
        const two = required((yield* read()).postings[0]);
        const first = required(two.movements.find((item) => item.values.amount_cents === -15000));
        const last = required(two.movements.find((item) => item.values.amount_cents === -1000));
        yield* NoteStore.use((store) =>
          store.update(last.path, () => Result.succeed({ set: { id: first.id } })),
        );
        const ambiguous = required((yield* read()).postings[0]);
        assert.deepEqual(ambiguous.balance, { state: "unclear" });
        assert.isTrue(ambiguous.movements.every((item) => !item.valid));
      }).pipe(Effect.provide(make())),
  );
});
