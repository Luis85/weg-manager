import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { contactList } from "../../../../src/application/contacts";
import { matterList, sourceList } from "../../../../src/application/matters";
import { NoteStore, NoteWriteError, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  approveAcuteEscalation,
  approveEscalationBatch,
  dispatchCorrectionList,
  dispatchList,
  escalationAssignmentList,
  escalationCases,
  escalationDecisionList,
  escalationDecisionState,
  pauseEscalation,
  readEscalationApprovalBasis,
} from "../../../../src/application/outbox";
import { today } from "../../../../src/application/shell";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityId,
  communityNote,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const NOW = "2026-11-23";
const OTHER = communityId(102);
const MATTER_PATH = FOLDER + "/Offen.md";
const SOURCE_PATH = "WEG Manager/Quellen/Eingang.md";
const ORIGINAL = "WEG Manager/Quellen/AW/Angebot.pdf";

const fixture = (failOnce = false) => {
  const { adapters, notes, today: calendar, files } = testAdapters({ today: NOW });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    "WEG Manager/Gemeinschaften/B.md",
    communityNote(102, { name: "Zweite Gemeinschaft", short_code: "TG", color: "blue" }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, {
      id: MANAGER,
      roles: [AW + ":manager", OTHER + ":manager"],
    }),
  );
  notes.seed(MATTER_PATH, matterNote(5));
  notes.seed(FOLDER + "/Weitere Zusage.md", matterNote(6));
  notes.seed(FOLDER + "/Andere Gemeinschaft.md", matterNote(7, { community_id: OTHER }));
  notes.seed(
    SOURCE_PATH,
    {
      schema: "weg-manager.source/v1",
      id: "source-00000000-0000-4000-8000-000000000001",
      community_id: AW,
      matter_ids: [matterId(5)],
      subject: "Eingang",
      kind: "mail",
      origin: "Ablage",
      received_on: "2026-11-22",
      files: ["[[Angebot.pdf]]"],
    },
    "Vorhandener Sachstand.",
  );
  files.seed(ORIGINAL, new Uint8Array([10, 20]));

  let failing = failOnce;
  const store = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (base) =>
      NoteStore.of({
        ...base,
        create: (note) => {
          if (
            failing &&
            note.frontmatter["schema"] === "weg-manager.escalation-decision/v1" &&
            note.frontmatter["matter_id"] === matterId(6)
          ) {
            failing = false;
            return Effect.fail(new NoteWriteError({ cause: "second note unavailable" }));
          }
          return base.create(note);
        },
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return {
    layer: appServicesLayer(
      { ...adapters, noteStore: store },
      { language: "de", developmentMode: false },
    ),
    calendar,
    files,
  };
};

const scopedCase = (n = 5) =>
  Effect.gen(function* () {
    const cases = escalationCases({
      matters: (yield* matterList).records,
      contacts: (yield* contactList).records,
      dispatches: (yield* dispatchList).records,
      assignments: (yield* escalationAssignmentList).records,
      corrections: (yield* dispatchCorrectionList).records,
      sources: (yield* sourceList).records,
      today: yield* today,
    });
    const entry = cases.find((item) => item.matter.id === matterId(n));
    assert.isDefined(entry);
    return entry;
  });

const reviewed = (n = 5) =>
  Effect.gen(function* () {
    const entry = yield* scopedCase(n);
    const basis = yield* readEscalationApprovalBasis(entry);
    return { entry, basis, sourceReviewed: true };
  });

describe("local weekly approvals and pauses (PBI-22)", () => {
  it.effect(
    "binds a weekly approval to the concrete stage and week, with no duplicate or outbound change",
    () => {
      const { layer, calendar } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const before = yield* stored(MATTER_PATH);
        const first = yield* reviewed();
        const result = yield* approveEscalationBatch(AW, [first]);
        const saved = result[0];
        if (saved?.outcome !== "approved") throw new Error("Expected approval note.");
        assert.deepInclude(saved.note.frontmatter, {
          schema: "weg-manager.escalation-decision/v1",
          action: "weekly_approval",
          community_id: AW,
          matter_id: matterId(5),
          stage: "ask_for_date",
          week_of: NOW,
        });
        assert.match(String(saved.note.frontmatter["evidence_digest"]), /^[0-9a-f]{64}$/);
        const anotherMode = yield* Effect.flip(approveAcuteEscalation(first, "Neue Ausnahme"));
        assert.deepInclude(anotherMode, {
          _tag: "InvalidEscalationDecisionError",
          reason: "stale",
        });

        calendar.set("2026-11-24");
        const nextDay = yield* reviewed();
        assert.strictEqual(nextDay.basis.evidenceDigest, first.basis.evidenceDigest);
        const repeated = (yield* approveEscalationBatch(AW, [first]))[0];
        assert.deepStrictEqual(repeated, saved);
        yield* rebuildNoteIndex;
        const decisions = (yield* escalationDecisionList).records;
        assert.strictEqual(
          escalationDecisionState(nextDay.entry, decisions, nextDay.basis).kind,
          "approved",
        );
        assert.lengthOf(decisions, 1);
        assert.deepStrictEqual(yield* stored(MATTER_PATH), before);
        const records = yield* NoteStore.use((store) => store.list);
        assert.isFalse(
          records.some((record) =>
            [
              "weg-manager.todo/v1",
              "weg-manager.message-draft/v1",
              "weg-manager.dispatch/v1",
            ].includes(String(record.frontmatter["schema"])),
          ),
        );
        calendar.set("2026-11-30");
        const followingWeek = yield* reviewed();
        assert.strictEqual(
          escalationDecisionState(followingWeek.entry, decisions, first.basis).kind,
          "review-required",
        );
        assert.strictEqual(
          escalationDecisionState(followingWeek.entry, decisions, followingWeek.basis).kind,
          "review-required",
        );
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("refuses stale source body or changed original bytes before any acute approval", () => {
    const { layer, files } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const initial = yield* reviewed();
      yield* NoteStore.use((store) =>
        store.update(
          SOURCE_PATH,
          () => Result.succeed({}),
          () => "Neuere Antwort.",
        ),
      );
      const stale = yield* Effect.flip(approveAcuteEscalation(initial, "Akuter Bedarf"));
      assert.deepInclude(stale, { _tag: "InvalidEscalationDecisionError", reason: "stale" });
      const again = yield* reviewed();
      files.seed(ORIGINAL, new Uint8Array([10, 21]));
      const replaced = yield* Effect.flip(approveAcuteEscalation(again, "Akuter Bedarf"));
      assert.deepInclude(replaced, { _tag: "InvalidEscalationDecisionError", reason: "stale" });
      const fresh = yield* reviewed();
      const denied = yield* Effect.flip(
        approveAcuteEscalation({ ...fresh, sourceReviewed: false }, "Akuter Bedarf"),
      );
      assert.deepInclude(denied, { _tag: "InvalidEscalationDecisionError", reason: "unreviewed" });
      const actual = yield* approveAcuteEscalation(fresh, "  Akuter Bedarf  ");
      assert.deepInclude(actual.frontmatter, { action: "acute_approval", reason: "Akuter Bedarf" });
      assert.deepStrictEqual(yield* approveAcuteEscalation(fresh, "Akuter Bedarf"), actual);
      const anotherReason = yield* Effect.flip(approveAcuteEscalation(fresh, "Anderer Anlass"));
      assert.deepInclude(anotherReason, {
        _tag: "InvalidEscalationDecisionError",
        reason: "stale",
      });
      const weekly = (yield* approveEscalationBatch(AW, [fresh]))[0];
      if (weekly?.outcome !== "failed") throw new Error("Expected an incompatible approval.");
      assert.deepInclude(weekly.error, { _tag: "InvalidEscalationDecisionError", reason: "stale" });
      yield* rebuildNoteIndex;
      const history = (yield* escalationDecisionList).records;
      yield* NoteStore.use((store) =>
        store.update(
          SOURCE_PATH,
          () => Result.succeed({}),
          () => "Antwort heute aktualisiert.",
        ),
      );
      const reopened = yield* reviewed();
      assert.strictEqual(
        escalationDecisionState(reopened.entry, history, reopened.basis).kind,
        "review-required",
      );
      assert.deepStrictEqual(yield* stored(actual.path), actual);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "keeps a pause through the preceding day and requires a fresh review on resumption",
    () => {
      const { layer, calendar } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const initial = yield* reviewed();
        const approved = yield* approveAcuteEscalation(initial, "Zu prüfen");
        const pause = yield* pauseEscalation(initial.entry, {
          reason: "Unterlagen abwarten",
          resumeOn: "2026-11-26",
        });
        assert.deepInclude(pause.frontmatter, {
          action: "pause",
          resume_on: "2026-11-26",
          supersedes_id: approved.frontmatter["id"],
        });
        yield* rebuildNoteIndex;
        calendar.set("2026-11-25");
        const justBefore = yield* scopedCase();
        const decisions = (yield* escalationDecisionList).records;
        assert.strictEqual(escalationDecisionState(justBefore, decisions).kind, "paused");
        const pausedCapture = yield* Effect.flip(readEscalationApprovalBasis(justBefore));
        assert.deepInclude(pausedCapture, {
          _tag: "InvalidEscalationDecisionError",
          reason: "paused",
        });
        const early = yield* Effect.flip(approveAcuteEscalation(initial, "Zu früh"));
        assert.deepInclude(early, { _tag: "InvalidEscalationDecisionError", reason: "paused" });
        calendar.set("2026-11-26");
        const current = yield* reviewed();
        assert.strictEqual(
          escalationDecisionState(current.entry, decisions, current.basis).kind,
          "review-required",
        );
        const stale = yield* Effect.flip(approveAcuteEscalation(initial, "Alter Stand"));
        assert.deepInclude(stale, { _tag: "InvalidEscalationDecisionError", reason: "stale" });
        const previousDay = { ...current, basis: { ...current.basis, assessedOn: "2026-11-25" } };
        const premature = yield* Effect.flip(
          approveAcuteEscalation(previousDay, "Prüfung während der Pause"),
        );
        assert.deepInclude(premature, { _tag: "InvalidEscalationDecisionError", reason: "stale" });
        yield* approveAcuteEscalation(current, "Neu geprüft");
        yield* rebuildNoteIndex;
        assert.lengthOf((yield* escalationDecisionList).records, 3);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "rejects mixed communities and reports per-matter outcomes without duplicating a successful retry",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const first = yield* reviewed();
        const second = yield* reviewed(6);
        const foreign = yield* reviewed(7);
        const mixed = yield* Effect.flip(approveEscalationBatch(AW, [first, foreign]));
        assert.deepInclude(mixed, { _tag: "InvalidEscalationDecisionError", reason: "scope" });
        const initial = yield* approveEscalationBatch(AW, [first, second]);
        assert.deepStrictEqual(
          initial.map((row) => row.outcome),
          ["approved", "failed"],
        );
        const again = yield* approveEscalationBatch(AW, [first, second]);
        assert.deepStrictEqual(
          again.map((row) => row.outcome),
          ["approved", "approved"],
        );
        yield* rebuildNoteIndex;
        const decisions = (yield* escalationDecisionList).records;
        assert.lengthOf(decisions, 2);
        assert.strictEqual(new Set(decisions.map((row) => row.values.batch_id)).size, 1);
      }).pipe(Effect.provide(fixture(true).layer)),
  );
  it.effect(
    "keeps the exact approved suggested date when only the day within the week moved",
    () => {
      const { layer, calendar } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const store = yield* NoteStore;
        const receiptId = "dispatch-00000000-0000-4000-8000-000000000001";
        yield* store.create({
          folder: "WEG Manager/Versandnachweise",
          name: "Terminanfrage",
          frontmatter: {
            schema: "weg-manager.dispatch/v1",
            id: receiptId,
            title: "Terminanfrage",
            community_id: AW,
            matter_ids: [matterId(5)],
            message_bundle_id: "message-bundle-00000000-0000-4000-8000-000000000001",
            sent_on: "2026-11-16",
            recipient_id: MANAGER,
            recipient_label: "Verwaltung",
            channel: "mail",
            text: "Bitte nennen Sie einen Termin.",
          },
        });
        yield* store.create({
          folder: "WEG Manager/Eskalationszuordnungen",
          name: "Terminanfrage",
          frontmatter: {
            schema: "weg-manager.escalation-assignment/v1",
            id: "escalation-assignment-00000000-0000-4000-8000-000000000001",
            title: "Terminanfrage",
            community_id: AW,
            matter_id: matterId(5),
            dispatch_id: receiptId,
            stage: "ask_for_date",
          },
        });
        yield* rebuildNoteIndex;
        const shown = yield* reviewed();
        assert.strictEqual(shown.basis.stage, "request_reply");
        assert.strictEqual(shown.basis.suggestedReplyOn, "2026-12-07");
        calendar.set("2026-11-24");
        const current = yield* reviewed();
        assert.strictEqual(current.basis.suggestedReplyOn, "2026-12-08");
        assert.strictEqual(current.basis.evidenceDigest, shown.basis.evidenceDigest);
        const saved = yield* approveAcuteEscalation(shown, "Fristprüfung");
        assert.deepInclude(saved.frontmatter, {
          stage: "request_reply",
          suggested_reply_on: "2026-12-07",
          dispatch_id: receiptId,
        });
      }).pipe(Effect.provide(layer));
    },
  );
});
