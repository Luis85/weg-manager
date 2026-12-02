import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  createOffer,
  preferOffer,
  readOfferComparison,
} from "../../../../src/application/matters/offers";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import type { Frontmatter } from "../../../../src/domain/notes";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityId,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const MATTER = matterId(1);
const OTHER = matterId(2);
const MATTER_PATH = `${FOLDER}/Vergleich.md`;
const SUPPLIER = contactId(202);
const SECOND_SUPPLIER = contactId(203);
const SUPPLIER_PATH = "WEG Manager/Kontakte/Dienst.md";
const SOURCE = "source-00000000-0000-4000-8000-000000000001";
const WRONG_SOURCE = "source-00000000-0000-4000-8000-000000000002";
const MIXED_SOURCE = "source-00000000-0000-4000-8000-000000000003";
const SOURCE_PATH = "WEG Manager/Quellen/Beleg.md";

const seedSource = (id: string, matterIds: readonly string[]): Frontmatter => ({
  schema: "weg-manager.source/v1",
  id,
  community_id: AW,
  subject: "Beleg",
  origin: "Ablage",
  kind: "document",
  matter_ids: matterIds,
});

const make = () => {
  const { adapters, notes } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102));
  notes.seed(MATTER_PATH, matterNote(1));
  notes.seed(`${FOLDER}/Außerhalb.md`, matterNote(2, { community_id: communityId(102) }));
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  notes.seed(SUPPLIER_PATH, contactNote(202, AW, { roles: [`${AW}:third_party`], name: "Dienst" }));
  notes.seed(SOURCE_PATH, seedSource(SOURCE, [MATTER]));
  notes.seed("WEG Manager/Quellen/Andere Quelle.md", seedSource(WRONG_SOURCE, [OTHER]));
  notes.seed("WEG Manager/Quellen/Gemischt.md", seedSource(MIXED_SOURCE, [MATTER, OTHER]));
  return appServicesLayer(adapters, { language: "de", developmentMode: false });
};

const initial = {
  community_id: "",
  matter_id: "",
  supplier_id: SUPPLIER,
  source_id: SOURCE,
  version: "V1",
  scope_version: "Stand A",
  amount_eur: "0",
  price_basis: "net",
  execution_on: "",
  valid_until: "",
  exclusions: "",
  supersedes_id: "",
} as const;

const createFirst = Effect.gen(function* () {
  yield* ready;
  const shown = yield* readOfferComparison(MATTER);
  const created = yield* createOffer(shown, initial);
  const live = yield* readOfferComparison(MATTER);
  const [offer] = live.offers;
  assert.isDefined(offer);
  return { created, live, offer };
});

describe("PBI-38 offer comparison", () => {
  it.effect(
    "starts empty and only accepts a source and third party of the same matter's scope",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const shown = yield* readOfferComparison(MATTER);
        assert.deepEqual(shown.offers, []);
        assert.deepEqual(
          shown.sources.map(({ value }) => value),
          [SOURCE],
        );
        assert.deepEqual(
          shown.suppliers.map(({ value }) => value),
          [SUPPLIER],
        );
        for (const patch of [
          { source_id: WRONG_SOURCE },
          { source_id: MIXED_SOURCE },
          { supplier_id: MANAGER },
        ]) {
          const rejected = yield* Effect.result(createOffer(shown, { ...initial, ...patch }));
          assert(Result.isFailure(rejected));
          assert.equal(rejected.failure._tag, "InvalidOfferError");
          if (rejected.failure._tag === "InvalidOfferError") {
            assert.equal(rejected.failure.reason, "scope");
          }
        }
        assert.deepEqual((yield* readOfferComparison(MATTER)).offers, []);
        const saved = yield* createOffer(shown, initial);
        assert.deepInclude((yield* stored(saved.path)).frontmatter, {
          schema: "weg-manager.offer/v1",
          community_id: AW,
          matter_id: MATTER,
          source_id: SOURCE,
          supplier_id: SUPPLIER,
          amount_eur: 0,
          price_basis: "net",
        });
      }).pipe(Effect.provide(make())),
  );

  it.effect("keeps the previous file and preference when a new revision is recorded", () =>
    Effect.gen(function* () {
      const { created, live, offer } = yield* createFirst;
      yield* preferOffer(live, offer, "Leistung ist belegt.");
      const shown = yield* readOfferComparison(MATTER);
      const second = yield* createOffer(
        shown,
        { ...initial, version: "V2", scope_version: "Stand B", amount_eur: "", price_basis: "" },
        offer,
      );
      assert.notEqual(created.path, second.path);
      assert.deepEqual((yield* stored(created.path)).frontmatter, created.frontmatter);
      const updated = yield* readOfferComparison(MATTER);
      assert.equal(updated.preference?.id, offer.id);
      assert.equal(updated.preference?.reason, "Leistung ist belegt.");
      assert.equal(updated.preference?.current, true);
      assert.equal(updated.offers.find(({ id }) => id === offer.id)?.previous, true);
      const latest = updated.offers.find(({ values }) => values.version === "V2");
      assert.isDefined(latest);
      assert.equal(latest.values.supersedes_id, offer.id);
      assert.isUndefined(latest.values.amount_eur);
      yield* preferOffer(updated, latest, "Angepasster Leistungsstand.");
      assert.equal((yield* readOfferComparison(MATTER)).preference?.id, latest.id);
    }).pipe(Effect.provide(make())),
  );

  it.effect(
    "serializes two submissions from the same predecessor without needing the index to catch up",
    () =>
      Effect.gen(function* () {
        const { live, offer } = yield* createFirst;
        const outcomes = yield* Effect.all(
          [
            Effect.result(createOffer(live, { ...initial, version: "V2" }, offer)),
            Effect.result(createOffer(live, { ...initial, version: "V3" }, offer)),
          ],
          { concurrency: 2 },
        );
        assert.equal(outcomes.filter(Result.isSuccess).length, 1);
        const failed = outcomes.find(Result.isFailure);
        assert.isDefined(failed);
        assert.equal(failed.failure._tag, "InvalidOfferError");
        assert.equal((yield* readOfferComparison(MATTER)).offers.length, 2);
      }).pipe(Effect.provide(make())),
  );

  it.effect("rejects changes to displayed facts and a concurrently changed preference", () =>
    Effect.gen(function* () {
      const { created, live, offer } = yield* createFirst;
      const store = yield* NoteStore;
      yield* store.update(created.path, () => Result.succeed({ set: { amount_eur: 20 } }));
      const changed = yield* Effect.result(preferOffer(live, offer, "Veralteter Betrag."));
      assert(Result.isFailure(changed));
      const fresh = yield* readOfferComparison(MATTER);
      const [current] = fresh.offers;
      assert.isDefined(current);
      yield* preferOffer(fresh, current, "Aktueller Betrag.");
      const overlap = yield* Effect.result(preferOffer(fresh, current, "Überholte Auswahl."));
      assert(Result.isFailure(overlap));
      assert.equal(
        (yield* stored(MATTER_PATH)).frontmatter["preferred_offer_reason"],
        "Aktueller Betrag.",
      );
      yield* store.update(SOURCE_PATH, () =>
        Result.succeed({ set: { community_id: communityId(102) } }),
      );
      const stale = yield* readOfferComparison(MATTER);
      assert.equal(stale.preference?.current, false);
      assert.equal(stale.offers[0]?.comparable, false);
      assert.isUndefined(stale.offers[0]?.sourceLabel);
      assert.isUndefined(stale.offers[0]?.sourcePath);
    }).pipe(Effect.provide(make())),
  );

  it.effect("keeps a pinned preference with a stale marker after its source text changes", () =>
    Effect.gen(function* () {
      const { live, offer } = yield* createFirst;
      yield* preferOffer(live, offer, "Leistung ist belegt.");
      const preferred = yield* readOfferComparison(MATTER);
      assert.equal(preferred.preference?.current, true);
      const store = yield* NoteStore;
      yield* store.update(
        SOURCE_PATH,
        () => Result.succeed({}),
        () => "Berichtigter Beleg.",
      );
      const stale = yield* readOfferComparison(MATTER);
      assert.equal(stale.preference?.id, offer.id);
      assert.equal(stale.preference?.current, false);
      const result = yield* Effect.result(preferOffer(preferred, offer, "Überholter Beleg."));
      assert(Result.isFailure(result));
      assert.deepInclude(result.failure, { _tag: "InvalidOfferError", reason: "stale" });
    }).pipe(Effect.provide(make())),
  );

  it.effect("refuses a previously reviewed source changed under the same id before creation", () =>
    Effect.gen(function* () {
      yield* ready;
      const shown = yield* readOfferComparison(MATTER);
      const store = yield* NoteStore;
      yield* store.update(
        SOURCE_PATH,
        () => Result.succeed({}),
        () => "Neuer Preis im Beleg.",
      );
      const result = yield* Effect.result(createOffer(shown, initial));
      assert(Result.isFailure(result));
      assert.deepInclude(result.failure, { _tag: "InvalidOfferError", reason: "stale" });
      assert.isEmpty((yield* readOfferComparison(MATTER)).offers);
    }).pipe(Effect.provide(make())),
  );

  it.effect("refuses to overwrite a malformed preference externally added after review", () =>
    Effect.gen(function* () {
      const { live, offer } = yield* createFirst;
      const store = yield* NoteStore;
      yield* store.update(MATTER_PATH, () => Result.succeed({ set: { preferred_offer_id: 7 } }));
      const result = yield* Effect.result(
        preferOffer(live, offer, "Präferenz aus älterer Ansicht."),
      );
      assert(Result.isFailure(result));
      assert.deepInclude(result.failure, { _tag: "InvalidOfferError", reason: "stale" });
      assert.equal((yield* stored(MATTER_PATH)).frontmatter["preferred_offer_id"], 7);
    }).pipe(Effect.provide(make())),
  );

  it.effect("keeps a valid revision current despite an invalid claim by another supplier", () =>
    Effect.gen(function* () {
      const { created, offer } = yield* createFirst;
      const store = yield* NoteStore;
      yield* store.create({
        folder: "WEG Manager/Kontakte",
        name: "Zweiter Dienst",
        frontmatter: contactNote(203, AW, { roles: [`${AW}:third_party`], name: "Zweiter Dienst" }),
      });
      const other = yield* store.create({
        folder: "WEG Manager/Angebote",
        name: "Andere Fassung",
        frontmatter: {
          ...created.frontmatter,
          id: "offer-00000000-0000-4000-8000-000000000022",
          supplier_id: SECOND_SUPPLIER,
          version: "Andere Fassung",
          supersedes_id: offer.id,
        },
      });
      yield* rebuildNoteIndex;
      const shown = yield* readOfferComparison(MATTER);
      assert.equal(shown.offers.find(({ path }) => path === other.path)?.comparable, false);
      assert.equal(shown.offers.find(({ id }) => id === offer.id)?.previous, false);
      yield* createOffer(shown, { ...initial, version: "V2" }, offer);
      assert.equal((yield* readOfferComparison(MATTER)).offers.length, 3);
    }).pipe(Effect.provide(make())),
  );
});
