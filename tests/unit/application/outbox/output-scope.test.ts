import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { createHash } from "node:crypto";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import { NoteStore, VaultFiles } from "../../../../src/application/notes";
import {
  readOutputChoices,
  readOutputOptions,
} from "../../../../src/application/outbox/output-scope";
import { testAdapters } from "../../../support/adapters";
import { originalClassificationHistory } from "../../../support/matters/classification";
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
} from "../../../support/matters/fixture";

const GARAGE = communityId(102);
const DEPUTY = contactId(202);
const OTHER = contactId(203);
const INACTIVE = contactId(204);
const ORIGINAL = "WEG Manager/Quellen/AW/Beleg.pdf";
const OTHER_ORIGINAL = "WEG Manager/Quellen/AW/Ungeprueft.pdf";
const MANAGER_PATH = "WEG Manager/Kontakte/Verwaltung.md";
const FACTS = "Erste Sachinformation.\r\n\r\nZweite Sachinformation.";
const FACT_PATH = "WEG Manager/Quellen/Fakten.md";
const ASSESSMENT_PATH = "WEG Manager/Quellen/Bewertung.md";
const PRIVATE_PATH = "WEG Manager/Quellen/Privat.md";
const MIXED_PATH = "WEG Manager/Quellen/Gemischt.md";
const ANCHOR = matterId(1);
const scope = { anchorId: ANCHOR, matterIds: [ANCHOR] } as const;
const owners = { ...scope, audience: { kind: "owners" } } as const;

const source = (n: number) => ({
  schema: "weg-manager.source/v1",
  id: `source-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  subject: "Quelle",
  community_id: AW,
  matter_ids: [ANCHOR],
  kind: "mail",
  origin: "Mail",
});

const seedSources = (fixture: ReturnType<typeof testAdapters>) => {
  const facts = source(1);
  fixture.notes.seed(
    FACT_PATH,
    {
      ...facts,
      files: [`[[${ORIGINAL}]]`, `[[${OTHER_ORIGINAL}]]`],
      classification_history: originalClassificationHistory(facts, ORIGINAL),
    },
    FACTS,
  );
  fixture.notes.seed(ASSESSMENT_PATH, source(2), "Bewertung nur für Vertretung.");
  fixture.notes.seed(PRIVATE_PATH, source(3), "Privater Inhalt.");
  fixture.notes.seed("WEG Manager/Quellen/Neu.md", source(4), "Ungeprüfter Inhalt.");
  fixture.notes.seed(
    MIXED_PATH,
    { ...source(5), matter_ids: [ANCHOR, matterId(3)] },
    "Mehrdeutige Zuordnung.",
  );
  fixture.files.seed(ORIGINAL);
  fixture.files.seed(OTHER_ORIGINAL);
};

const make = () => {
  const fixture = testAdapters({ today: "2026-12-01" });
  const { notes } = fixture;
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { name: "Gemeinschaft A" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { name: "Gemeinschaft B" }));
  notes.seed(MANAGER_PATH, contactNote(201, AW, { name: "Verwaltung", roles: [`${AW}:manager`] }));
  notes.seed(
    "WEG Manager/Kontakte/Vertretung.md",
    contactNote(202, AW, { name: "Vertretung", roles: [`${AW}:deputy`] }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Andere.md",
    contactNote(203, GARAGE, { name: "Andere", roles: [`${GARAGE}:manager`] }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Inaktiv.md",
    contactNote(204, AW, { name: "Inaktiv", roles: [`${AW}:manager`], inactive: true }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Unklarer Kontakt.md",
    contactNote(205, AW, { name: "Unklar", roles: [`${AW}:manager`], inactive: "unbekannt" }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Ohne Bezeichnung.md",
    contactNote(206, AW, { name: "", roles: [`${AW}:manager`] }),
  );
  notes.seed(
    `${FOLDER}/A.md`,
    matterNote(1, {
      outcome: "Terrasse",
      next_step: "Angebot prüfen",
      due_on: "2026-12-05",
      due_checked: "confirmed",
      due_source: "Schriftliche Zusage",
      urgency_note: "Interne Notiz.",
    }),
  );
  notes.seed(
    `${FOLDER}/B.md`,
    matterNote(2, { outcome: "Hof", due_on: "2026-12-09", due_checked: "proposed" }),
  );
  notes.seed(`${FOLDER}/C.md`, matterNote(3, { community_id: GARAGE, outcome: "Fremder Vorgang" }));
  seedSources(fixture);
  return {
    ...fixture,
    layer: appServicesLayer(fixture.adapters, { language: "de", developmentMode: false }),
  };
};

const classifyText = (path: string, classification: "information" | "assessment" | "private") =>
  Effect.gen(function* () {
    const row = (yield* sourceList).records.find((candidate) => candidate.path === path);
    assert.isDefined(row);
    const { text } = yield* readSourceClassification(row);
    yield* classifySourceContent(row, text, { classification, reason: "" });
    if (classification === "information") {
      const { text: classified } = yield* readSourceClassification(row);
      yield* confirmSourceClassification(row, classified);
    }
  });

describe("recipient-specific output scope (PBI-28)", () => {
  it.effect(
    "lists only matters and active management/deputy contacts in the anchor community",
    () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* ready;
        const choices = yield* readOutputChoices(ANCHOR);
        assert.strictEqual(choices.communityId, AW);
        assert.strictEqual(choices.communityLabel, "Gemeinschaft A");
        assert.sameMembers(
          choices.matters.map(({ id }) => id),
          [ANCHOR, matterId(2)],
        );
        assert.sameDeepMembers(
          choices.recipients.map(({ audience }) => audience),
          [
            { kind: "owners" },
            { kind: "manager", contactId: MANAGER },
            { kind: "deputy", contactId: DEPUTY },
          ],
        );
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect(
    "rejects foreign, inactive and reassigned recipients and cross-community case combinations",
    () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* ready;
        for (const id of [OTHER, INACTIVE, DEPUTY]) {
          const error = yield* Effect.flip(
            readOutputOptions({ ...scope, audience: { kind: "manager", contactId: id } }),
          );
          assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "scope" });
        }
        const foreign = yield* Effect.flip(
          readOutputOptions({ ...owners, matterIds: [ANCHOR, matterId(3)] }),
        );
        assert.deepInclude(foreign, { _tag: "InvalidOutputError", reason: "scope" });
        const missing = yield* Effect.flip(
          readOutputOptions({ ...owners, matterIds: [matterId(2)] }),
        );
        assert.deepInclude(missing, { _tag: "InvalidOutputError", reason: "selection" });
        yield* NoteStore.use((store) =>
          store.update(MANAGER_PATH, () =>
            Result.succeed({
              set: { roles: [`${GARAGE}:manager`] },
            }),
          ),
        );
        const reassigned = yield* Effect.flip(
          readOutputOptions({ ...scope, audience: { kind: "manager", contactId: MANAGER } }),
        );
        assert.deepInclude(reassigned, { _tag: "InvalidOutputError", reason: "scope" });
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect(
    "offers eligible sections independently, with assessments only for the selected deputy",
    () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* ready;
        yield* classifyText(FACT_PATH, "information");
        yield* classifyText(ASSESSMENT_PATH, "assessment");
        yield* classifyText(PRIVATE_PATH, "private");
        yield* classifyText(MIXED_PATH, "information");
        const external = yield* readOutputOptions({ ...owners, matterIds: [ANCHOR, matterId(2)] });
        assert.strictEqual(external.asOf, "2026-12-01");
        const text = external.sections.map((entry) => entry.text);
        assert.includeMembers(text, [
          "Angebot prüfen",
          "Erste Sachinformation.",
          "Zweite Sachinformation.",
        ]);
        assert.include(text.join(" "), "2026-12-05");
        assert.notMatch(
          text.join(" "),
          /Interne Notiz|Privater Inhalt|Bewertung nur|Ungeprüfter Inhalt|Mehrdeutige Zuordnung|2026-12-09/,
        );
        assert.deepEqual(
          external.attachments.map(({ path }) => path),
          [ORIGINAL],
        );
        assert.strictEqual(
          external.attachments[0]?.proof,
          createHash("sha256").update(Uint8Array.of(1)).digest("hex"),
        );
        const deputy = yield* readOutputOptions({
          ...scope,
          audience: { kind: "deputy", contactId: DEPUTY },
        });
        assert.include(
          deputy.sections.map((entry) => entry.text),
          "Bewertung nur für Vertretung.",
        );
        assert.notInclude(
          deputy.sections.map((entry) => entry.text),
          "Privater Inhalt.",
        );
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect("withdraws a reviewed paragraph and attachment when their bytes change", () => {
    const fixture = make();
    return Effect.gen(function* () {
      yield* ready;
      yield* classifyText(FACT_PATH, "information");
      const before = yield* readOutputOptions(owners);
      assert.include(
        before.sections.map(({ text }) => text),
        "Erste Sachinformation.",
      );
      assert.lengthOf(before.attachments, 1);
      yield* NoteStore.use((store) =>
        store.update(
          FACT_PATH,
          () => Result.succeed({}),
          (body) => `${body}\r\nNeue Zeile.`,
        ),
      );
      fixture.files.seed(ORIGINAL, Uint8Array.of(2));
      const changed = yield* readOutputOptions(owners);
      assert.notInclude(
        changed.sections.map(({ text }) => text),
        "Erste Sachinformation.",
      );
      assert.isEmpty(changed.attachments);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("rejects a recipient who is reassigned while the selected material is read", () => {
    const fixture = make();
    return Effect.gen(function* () {
      yield* ready;
      const store = yield* NoteStore;
      const files = yield* VaultFiles;
      const adapter = VaultFiles.of({
        ...files,
        read: (path) =>
          path === ORIGINAL
            ? store
                .update(MANAGER_PATH, () =>
                  Result.succeed({
                    set: { roles: [`${GARAGE}:manager`] },
                  }),
                )
                .pipe(Effect.orDie, Effect.andThen(files.read(path)))
            : files.read(path),
      });
      const request = { ...scope, audience: { kind: "manager", contactId: MANAGER } } as const;
      const error = yield* Effect.flip(
        readOutputOptions(request).pipe(Effect.provideService(VaultFiles, adapter)),
      );
      assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "scope" });
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("keeps the recipient role visible when one contact holds both roles", () => {
    const fixture = make();
    return Effect.gen(function* () {
      yield* ready;
      yield* NoteStore.use((store) =>
        store.update(MANAGER_PATH, () =>
          Result.succeed({
            set: { name: "Kontakt A", roles: [`${AW}:manager`, `${AW}:deputy`] },
          }),
        ),
      );
      const { recipients } = yield* readOutputChoices(ANCHOR);
      assert.includeMembers(
        recipients.map(({ label }) => label),
        ["Verwaltung · Kontakt A", "Vertretung · Kontakt A"],
      );
      const request = { ...scope, audience: { kind: "deputy", contactId: MANAGER } } as const;
      assert.strictEqual(
        (yield* readOutputOptions(request)).recipientLabel,
        "Vertretung · Kontakt A",
      );
    }).pipe(Effect.provide(fixture.layer));
  });
});
