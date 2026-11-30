import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { contactList } from "../../../../src/application/contacts";
import { matterList, recordReaction, sourceList } from "../../../../src/application/matters";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  assignEscalationStep,
  dispatchCorrectionList,
  dispatchList,
  escalationAssignmentList,
  escalationCases,
  recordDispatchCorrection,
} from "../../../../src/application/outbox";
import { assessEscalation } from "../../../../src/domain/outbox";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const NOW = "2026-11-23";
const MATTER_PATH = FOLDER + "/Offen.md";
const DISPATCH_PATH = "WEG Manager/Versandnachweise/Terminanfrage.md";
const ANOTHER = contactId(202);
const planned = { stage: "ask_for_date", responseDueOn: "2026-11-30" };

const receipt = (suffix: string, values = {}) => ({
  schema: "weg-manager.dispatch/v1",
  id: "dispatch-00000000-0000-4000-8000-00000000000" + suffix,
  title: "Rückfrage",
  community_id: AW,
  message_bundle_id: "message-bundle-00000000-0000-4000-8000-000000000001",
  sent_on: "2026-11-16",
  channel: "mail",
  matter_ids: [matterId(5)],
  recipient_id: MANAGER,
  recipient_label: "Verwaltung",
  text: "Bitte bestätigen Sie den Termin.",
  ...values,
});

const fixture = (extra?: "same-day" | "later") => {
  const { adapters, notes } = testAdapters({ today: NOW });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, {
      roles: [AW + ":manager"],
    }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Andere.md",
    contactNote(202, AW, {
      roles: [AW + ":manager"],
    }),
  );
  notes.seed(
    MATTER_PATH,
    matterNote(5, {
      source: "unknown",
      due_on: "2026-11-29",
      due_checked: "proposed",
      follow_up_on: "2026-11-24",
    }),
  );
  notes.seed(DISPATCH_PATH, receipt("1"));
  notes.seed(
    "WEG Manager/Versandnachweise/Falscher Kontakt.md",
    receipt("2", {
      recipient_id: ANOTHER,
      sent_on: "2026-11-22",
    }),
  );
  notes.seed(
    "WEG Manager/Versandnachweise/Verteiler.md",
    receipt("3", {
      message_bundle_id: undefined,
      recipient_id: undefined,
      text: undefined,
      owner_information_id: "owner-information-00000000-0000-4000-8000-000000000001",
      recipient_label: "Verteiler",
      text_de: "Info an Eigentümer",
      sent_on: "2026-11-22",
    }),
  );
  if (extra !== undefined) {
    const sent_on = extra === "same-day" ? "2026-11-16" : "2026-11-22";
    notes.seed("WEG Manager/Versandnachweise/Zweite Anfrage.md", receipt("4", { sent_on }));
  }
  notes.seed("WEG Manager/Nachrichtenbündel/Entwurf.md", {
    schema: "weg-manager.message-bundle/v1",
    id: "message-bundle-00000000-0000-4000-8000-000000000002",
    title: "Entwurf",
    community_id: AW,
    recipient_id: MANAGER,
    draft_ids: ["message-draft-00000000-0000-4000-8000-000000000001"],
    matter_ids: [matterId(5)],
    language: "de",
  });
  notes.seed("WEG Manager/Quellen/Undatiert.md", {
    schema: "weg-manager.source/v1",
    id: "source-00000000-0000-4000-8000-000000000001",
    community_id: AW,
    matter_ids: [matterId(5)],
    subject: "Rückfrage",
    kind: "mail",
    origin: "Postfach",
  });
  notes.seed("WEG Manager/Quellen/Ohne Zuordnung.md", {
    schema: "weg-manager.source/v1",
    id: "source-00000000-0000-4000-8000-000000000002",
    community_id: AW,
    subject: "Neuer Eingang",
    kind: "portal",
    origin: "Portal",
  });
  return appServicesLayer(adapters, { language: "de", developmentMode: false });
};

const casesAt = (day = NOW) =>
  Effect.gen(function* () {
    return escalationCases({
      matters: (yield* matterList).records,
      contacts: (yield* contactList).records,
      dispatches: (yield* dispatchList).records,
      corrections: (yield* dispatchCorrectionList).records,
      assignments: (yield* escalationAssignmentList).records,
      sources: (yield* sourceList).records,
      today: day,
    });
  });

const cases = casesAt();

const firstCase = Effect.gen(function* () {
  const item = (yield* cases)[0];
  assert.isDefined(item);
  return item;
});

describe("explicitly linking escalation evidence (PBI-21)", () => {
  it.effect(
    "uses only actual dispatches to the responsible active manager and shows coverage gaps",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const item = yield* firstCase;
        assert.deepStrictEqual(
          item.dispatches.map(({ path }) => path),
          [DISPATCH_PATH],
        );
        assert.isUndefined(item.evidence.promiseDueOn);
        assert.deepInclude(assessEscalation(item.evidence, true), {
          kind: "clarify",
          reason: "unassigned-receipt",
        });
        assert.includeMembers(
          [...item.gaps],
          [
            "unknown-matter-source",
            "undated-source",
            "unconfirmed-promise-date",
            "unassigned-sources",
          ],
        );
        assert.lengthOf(item.sources, 1);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "creates one assignment, edits it explicitly, and leaves dispatch and matter unchanged",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const { matter, dispatch } = yield* firstCase;
        assert.isDefined(dispatch);
        const beforeMatter = yield* stored(MATTER_PATH);
        const beforeDispatch = yield* stored(DISPATCH_PATH);
        const first = yield* assignEscalationStep(matter, dispatch, planned);
        const replay = yield* assignEscalationStep(matter, dispatch, planned);
        assert.deepStrictEqual(first, replay);
        assert.deepInclude(first.frontmatter, {
          schema: "weg-manager.escalation-assignment/v1",
          stage: "ask_for_date",
          community_id: AW,
          matter_id: matter.id,
          dispatch_id: dispatch.id,
          response_due_on: "2026-11-30",
        });
        yield* rebuildNoteIndex;
        const reviewed = yield* firstCase;
        assert.deepStrictEqual(assessEscalation(reviewed.evidence, true), {
          kind: "wait",
          anchor: "reply",
          until: "2026-11-30",
        });
        const shown = reviewed.assignment;
        assert.isDefined(shown);
        const replace = { stage: "request_reply", responseDueOn: "" };
        const duplicate = yield* Effect.flip(assignEscalationStep(matter, dispatch, replace));
        assert.deepInclude(duplicate, {
          _tag: "InvalidEscalationAssignmentError",
          reason: "duplicate",
        });
        const edited = yield* assignEscalationStep(matter, dispatch, replace, shown);
        assert.strictEqual(edited.path, first.path);
        assert.isUndefined(edited.frontmatter["response_due_on"]);
        yield* rebuildNoteIndex;
        assert.lengthOf((yield* escalationAssignmentList).records, 1);
        assert.deepStrictEqual(assessEscalation((yield* firstCase).evidence, true), {
          kind: "clarify",
          reason: "reply-date",
        });
        assert.deepStrictEqual(yield* stored(MATTER_PATH), beforeMatter);
        assert.deepStrictEqual(yield* stored(DISPATCH_PATH), beforeDispatch);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("refuses stale actual dispatch evidence and an actual receipt to another contact", () =>
    Effect.gen(function* () {
      yield* ready;
      const { matter, dispatch } = yield* firstCase;
      assert.isDefined(dispatch);
      const foreign = (yield* dispatchList).records.find(
        (row) => row.values.recipient_id === ANOTHER,
      );
      assert.isDefined(foreign);
      const denied = yield* Effect.flip(assignEscalationStep(matter, foreign, planned));
      assert.deepInclude(denied, { _tag: "InvalidEscalationAssignmentError", reason: "scope" });
      yield* NoteStore.use((store) =>
        store.update(DISPATCH_PATH, () =>
          Result.succeed({
            set: { recipient_id: ANOTHER },
          }),
        ),
      );
      const stale = yield* Effect.flip(assignEscalationStep(matter, dispatch, planned));
      assert.deepInclude(stale, { _tag: "InvalidEscalationAssignmentError", reason: "stale" });
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("shows both same-day receipts for review but does not pick a fictional order", () =>
    Effect.gen(function* () {
      yield* ready;
      const item = yield* firstCase;
      assert.lengthOf(item.dispatches, 2);
      assert.isUndefined(item.dispatch);
      assert.deepStrictEqual(assessEscalation(item.evidence, true), {
        kind: "clarify",
        reason: "ambiguous-receipt",
      });
    }).pipe(Effect.provide(fixture("same-day"))),
  );
  it.effect(
    "blocks on newer unclassified mail until it is explicitly excluded from the escalation",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const first = yield* firstCase;
        const older = first.dispatches.find((row) => row.path === DISPATCH_PATH);
        assert.isDefined(older);
        yield* assignEscalationStep(first.matter, older, {
          ...planned,
          responseDueOn: "2026-11-22",
        });
        yield* rebuildNoteIndex;
        const blocked = yield* firstCase;
        const newer = blocked.dispatch;
        assert.isDefined(newer);
        assert.notStrictEqual(newer.id, older.id);
        assert.deepStrictEqual(assessEscalation(blocked.evidence, true), {
          kind: "clarify",
          reason: "unassigned-receipt",
        });
        yield* assignEscalationStep(blocked.matter, newer, {
          stage: "not_escalation",
          responseDueOn: "",
        });
        yield* rebuildNoteIndex;
        const restored = yield* firstCase;
        assert.strictEqual(restored.dispatch?.id, older.id);
        assert.lengthOf(restored.dispatches, 2);
        assert.lengthOf(restored.assignments, 2);
        assert.deepInclude(assessEscalation(restored.evidence, true), {
          kind: "suggest",
          stage: "request_reply",
        });
        assert.notStrictEqual(blocked.evidenceKey, restored.evidenceKey);
      }).pipe(Effect.provide(fixture("later"))),
  );

  it.effect(
    "rechecks when a local receipt correction appears, without interpreting the comment",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const first = yield* firstCase;
        assert.isDefined(first.dispatch);
        yield* recordDispatchCorrection(first.dispatch, "Ergänzung zum Versandbeleg.");
        yield* rebuildNoteIndex;
        const changed = yield* firstCase;
        assert.deepStrictEqual(
          changed.corrections.map((row) => row.values.remark),
          ["Ergänzung zum Versandbeleg."],
        );
        assert.notStrictEqual(first.evidenceKey, changed.evidenceKey);
        assert.deepStrictEqual(
          assessEscalation(first.evidence, false),
          assessEscalation(changed.evidence, false),
        );
      }).pipe(Effect.provide(fixture())),
  );
  it.effect(
    "does not present a first step when the responsible management role is no longer valid",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const initial = yield* firstCase;
        yield* NoteStore.use((store) =>
          store.update("WEG Manager/Kontakte/Verwaltung.md", () =>
            Result.succeed({ set: { inactive: true } }),
          ),
        );
        yield* rebuildNoteIndex;
        const changed = yield* firstCase;
        assert.deepStrictEqual(assessEscalation(changed.evidence, true), {
          kind: "clarify",
          reason: "responsible-contact",
        });
        assert.notStrictEqual(changed.evidenceKey, initial.evidenceKey);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "keeps malformed otherwise matching actual receipt evidence visible as unresolved",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* NoteStore.use((store) =>
          store.update(DISPATCH_PATH, () => Result.succeed({ set: { channel: "unbekannt" } })),
        );
        yield* rebuildNoteIndex;
        const item = yield* firstCase;
        assert.deepStrictEqual(assessEscalation(item.evidence, true), {
          kind: "clarify",
          reason: "receipt-unconfirmed",
        });
        assert.include(item.gaps, "receipt-unconfirmed");
        yield* NoteStore.use((store) =>
          store.update(DISPATCH_PATH, () =>
            Result.succeed({ set: { channel: "mail", matter_ids: matterId(5) } }),
          ),
        );
        yield* rebuildNoteIndex;
        assert.deepStrictEqual(assessEscalation((yield* firstCase).evidence, true), {
          kind: "clarify",
          reason: "receipt-unconfirmed",
        });
        yield* NoteStore.use((store) =>
          store.update(DISPATCH_PATH, () =>
            Result.succeed({
              set: { matter_ids: [matterId(5)] },
              remove: ["message_bundle_id"],
            }),
          ),
        );
        yield* rebuildNoteIndex;
        assert.deepStrictEqual(assessEscalation((yield* firstCase).evidence, true), {
          kind: "clarify",
          reason: "receipt-unconfirmed",
        });
      }).pipe(Effect.provide(fixture())),
  );
  it.effect(
    "starts a fresh review after acceptance and excludes all prior or same-day receipt anchors",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const original = yield* firstCase;
        const store = yield* NoteStore;
        yield* recordReaction(original.matter, {
          kind: "new_date",
          text: "Termin akzeptiert.",
          occurredOn: NOW,
          sourceId: "",
          sourceOrigin: "Telefonnotiz",
          dueOn: NOW,
          remaining: "",
          confirmed: true,
        });
        yield* store.create({
          folder: "WEG Manager/Versandnachweise",
          name: "Gleicher Tag",
          frontmatter: receipt("8", { sent_on: NOW }),
        });
        yield* store.update(DISPATCH_PATH, () => Result.succeed({ set: { channel: "unbekannt" } }));
        yield* rebuildNoteIndex;
        const [sameDay] = yield* casesAt(NOW);
        assert.isDefined(sameDay);
        assert.deepStrictEqual(assessEscalation(sameDay.evidence, true), {
          kind: "wait",
          anchor: "promise",
          until: NOW,
        });
        const [expired] = yield* casesAt("2026-11-24");
        assert.isDefined(expired);
        assert.isUndefined(expired.dispatch);
        assert.lengthOf(expired.dispatches, 2);
        assert.deepStrictEqual(assessEscalation(expired.evidence, false), { kind: "review" });
        assert.deepStrictEqual(assessEscalation(expired.evidence, true), {
          kind: "suggest",
          stage: "ask_for_date",
        });

        const later = yield* store.create({
          folder: "WEG Manager/Versandnachweise",
          name: "Spätere unklare Anfrage",
          frontmatter: receipt("9", { sent_on: "2026-11-24", channel: "unbekannt" }),
        });
        yield* rebuildNoteIndex;
        const [unclear] = yield* casesAt("2026-11-24");
        assert.isDefined(unclear);
        assert.deepStrictEqual(assessEscalation(unclear.evidence, true), {
          kind: "clarify",
          reason: "receipt-unconfirmed",
        });

        yield* store.update(later.path, () => Result.succeed({ set: { channel: "mail" } }));
        yield* store.create({
          folder: "WEG Manager/Eskalationszuordnungen",
          name: "Neue Terminanfrage",
          frontmatter: {
            schema: "weg-manager.escalation-assignment/v1",
            id: "escalation-assignment-00000000-0000-4000-8000-000000000001",
            title: "Neue Terminanfrage",
            matter_id: matterId(5),
            community_id: AW,
            dispatch_id: later.frontmatter["id"],
            stage: "ask_for_date",
            response_due_on: "2026-11-24",
          },
        });
        yield* rebuildNoteIndex;
        const [progressed] = yield* casesAt("2026-11-25");
        assert.isDefined(progressed);
        assert.strictEqual(progressed.dispatch?.path, later.path);
        assert.deepInclude(assessEscalation(progressed.evidence, true), {
          kind: "suggest",
          stage: "request_reply",
        });
      }).pipe(Effect.provide(fixture("later"))),
  );
});
