import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { TestClock } from "effect/testing";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  NoteStore,
  NoteWriteError,
  rebuildNoteIndex,
  type Note,
} from "../../../../src/application/notes";
import {
  confirmDecisions,
  decisionFollowUpPreview,
  findDecisionCard,
  prepareDecisionFollowUps,
  reopenDecision,
  withdrawDecision,
} from "../../../../src/application/week";
import { todoList, updateTodo } from "../../../../src/application/matters";
import { todoType } from "../../../../src/domain/matters";
import { formInput } from "../../../../src/domain/notes";
import { followUpState } from "../../../../src/domain/week";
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

const CARD = "decision-card-00000000-0000-4000-8000-000000000009";
const CONFIRMED_AT = "2026-11-29T12:00:00.000Z";
const CONTEXT = "Vertrauliche Kontextnotiz";
const DRAFT = "Die zweite Firma um Rückmeldung bitten.";
const OTHER_CONTACT = contactId(202);
const PRIVATE_CONTACT = contactId(205);
const OWNER_CONTACT = contactId(206);
const OTHER_COMMUNITY = communityId(102);
const INACTIVE_CONTACT = contactId(203);
const RELATED_CONTACT = contactId(204);
const MATTER = matterId(5);
const DATA_FOLDER = "WEG Manager";
const SENDING = DATA_FOLDER + "/Versand.md";

const fixture = (options: { readonly failMessage?: boolean; readonly lag?: boolean } = {}) => {
  const { adapters, notes } = testAdapters();
  notes.seed(DATA_FOLDER + "/Gemeinschaften/A.md", communityNote(101));
  notes.seed(DATA_FOLDER + "/Gemeinschaften/B.md", communityNote(102));
  notes.seed(FOLDER + "/Vorgang.md", matterNote(5));
  notes.seed(FOLDER + "/Anderer Vorgang.md", matterNote(6, { community_id: OTHER_COMMUNITY }));
  notes.seed(DATA_FOLDER + "/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  notes.seed(DATA_FOLDER + "/Kontakte/Andere.md", contactNote(202, communityId(102)));
  notes.seed(DATA_FOLDER + "/Kontakte/Inaktiv.md", contactNote(203, AW, { inactive: true }));
  notes.seed(DATA_FOLDER + "/Kontakte/Zuständig.md", contactNote(204, AW));
  notes.seed(DATA_FOLDER + "/Kontakte/Intern.md", contactNote(205, AW, { private: true }));
  notes.seed(
    DATA_FOLDER + "/Kontakte/Eigentümer.md",
    contactNote(206, AW, {
      roles: [AW + ":owner"],
      private: false,
    }),
  );
  notes.seed(DATA_FOLDER + "/Entscheidungskarten/Fassade.md", {
    schema: "weg-manager.decision-card/v1",
    id: CARD,
    community_id: AW,
    matter_ids: [MATTER],
    title: "Weiteres Angebot",
    status: "decided",
    recommendation: "option_1",
    draft: "Text für die empfohlene erste Option",
    option_1_label: "Aufschub",
    option_1_consequences: "Mehr Zeit",
    option_2_label: "Vergleichsangebot einholen",
    option_2_detail: DRAFT,
    option_2_consequences: "Eine Vergleichsgrundlage",
    choice: "option_2",
    note: CONTEXT,
    decided_at: CONFIRMED_AT,
  });
  notes.seed(SENDING, {
    schema: "weg-manager.sending/v1",
    id: "sending-00000000-0000-4000-8000-000000000017",
    actual_delivery: "2026-11-17",
  });
  let failMessage = options.failMessage === true;
  let hidePrepared = options.lag === true;
  let frozen: readonly Note[] | undefined;
  const store = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (original) =>
      NoteStore.of({
        ...original,
        create: (note) => {
          if (failMessage && note.frontmatter["schema"] === "weg-manager.message-draft/v1") {
            failMessage = false;
            return Effect.fail(new NoteWriteError({ cause: "first message write fails" }));
          }
          return original.create(note);
        },
        list: Effect.map(original.list, (list) => {
          if (!hidePrepared && frozen === undefined) return list;
          return [
            ...list.filter(({ frontmatter }) => frontmatter["decision_card_id"] !== CARD),
            ...(frozen ?? []),
          ];
        }),
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return {
    layer: appServicesLayer(
      { ...adapters, noteStore: store },
      { language: "de", developmentMode: false },
    ),
    freezeArtifacts: (artifacts: readonly Note[]) => {
      frozen = artifacts;
    },
    exposePrepared: () => {
      hidePrepared = false;
    },
  };
};

const card = Effect.gen(function* () {
  const found = yield* findDecisionCard(MATTER);
  assert.isDefined(found);
  return found;
});

const message = { recipientId: MANAGER, body: DRAFT };

type Outcome = Effect.Success<ReturnType<typeof prepareDecisionFollowUps>>[number];

const requirePrepared = (outcome: Outcome | undefined) => {
  if (outcome?.outcome !== "prepared") throw new Error("Expected prepared follow-up.");
  return outcome;
};

const savedDraft = (outcome: Outcome | undefined) => {
  const { message: draft } = requirePrepared(outcome);
  assert.isDefined(draft);
  return draft;
};

describe("preparing internal follow-up work (PBI-17)", () => {
  it.effect(
    "previews the actual choice, retains private context in the to-do, and requires explicit message consent",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const confirmed = yield* card;
        const preview = decisionFollowUpPreview(confirmed);
        assert.deepStrictEqual(preview, {
          todoTitle: "Vergleichsangebot einholen",
          internalContext: CONTEXT,
          messageBody: DRAFT,
        });
        const prepared = (yield* prepareDecisionFollowUps([{ card: confirmed }]))[0];
        if (prepared?.outcome !== "prepared") throw new Error("Expected prepared follow-up.");
        assert.isUndefined(prepared.message);
        assert.deepInclude(prepared.todo.frontmatter, {
          schema: "weg-manager.todo/v1",
          title: "Vergleichsangebot einholen",
          responsible: "board",
          matter_id: MATTER,
          community_id: AW,
          decision_card_id: CARD,
          decision_confirmed_at: CONFIRMED_AT,
          decision_choice: "option_2",
          decision_revision: 0,
          decision_context: CONTEXT,
        });
        const notes = yield* NoteStore.use((store) => store.list);
        assert.isFalse(
          notes.some((note) => note.frontmatter["schema"] === "weg-manager.message-draft/v1"),
        );
        assert.strictEqual((yield* stored(FOLDER + "/Vorgang.md")).frontmatter["status"], "open");
      }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "retries a failed message without a second to-do or draft, even while the index lags",
    () => {
      const { layer, exposePrepared } = fixture({ failMessage: true, lag: true });
      return Effect.gen(function* () {
        yield* ready;
        const confirmed = yield* card;
        const entry = { card: confirmed, message };
        const first = (yield* prepareDecisionFollowUps([entry]))[0];
        if (first?.outcome !== "partial") throw new Error("Expected only the to-do to succeed.");
        assert.strictEqual(first.error._tag, "NoteWriteError");
        const [a, b] = yield* Effect.all(
          [prepareDecisionFollowUps([entry]), prepareDecisionFollowUps([entry])],
          { concurrency: 2 },
        );
        const retried = requirePrepared(a[0]);
        const repeated = requirePrepared(b[0]);
        const draft = savedDraft(retried);
        assert.strictEqual(first.todo.path, retried.todo.path);
        assert.strictEqual(retried.todo.path, repeated.todo.path);
        assert.strictEqual(draft.path, savedDraft(repeated).path);
        const withOtherRecipient = requirePrepared(
          (yield* prepareDecisionFollowUps([
            { card: confirmed, message: { ...message, recipientId: RELATED_CONTACT } },
          ]))[0],
        );
        assert.notStrictEqual(savedDraft(withOtherRecipient).path, draft.path);
        assert.strictEqual(withOtherRecipient.todo.path, first.todo.path);
        assert.deepInclude(draft.frontmatter, {
          schema: "weg-manager.message-draft/v1",
          community_id: AW,
          matter_ids: [MATTER],
          recipient_ids: [MANAGER],
          decision_card_id: CARD,
          decision_confirmed_at: CONFIRMED_AT,
          decision_choice: "option_2",
          decision_revision: 0,
        });
        assert.isFalse(JSON.stringify(draft.frontmatter).includes(CONTEXT));
        const body = yield* NoteStore.use((store) => store.readBody(draft.path));
        assert.strictEqual(body.trim(), DRAFT);
        exposePrepared();
        const all = yield* NoteStore.use((store) => store.list);
        assert.lengthOf(
          all.filter((note) => note.frontmatter["schema"] === "weg-manager.todo/v1"),
          1,
        );
        assert.lengthOf(
          all.filter((note) => note.frontmatter["schema"] === "weg-manager.message-draft/v1"),
          2,
        );
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("refuses a recipient outside the community or inactive, and a blank message", () =>
    Effect.gen(function* () {
      yield* ready;
      const confirmed = yield* card;
      const outcomes = yield* prepareDecisionFollowUps([
        { card: confirmed, message: { ...message, recipientId: OTHER_CONTACT } },
        { card: confirmed, message: { ...message, recipientId: INACTIVE_CONTACT } },
        { card: confirmed, message: { ...message, recipientId: PRIVATE_CONTACT } },
        { card: confirmed, message: { ...message, recipientId: OWNER_CONTACT } },
        { card: confirmed, message: { ...message, body: " " } },
      ]);
      assert.deepStrictEqual(
        outcomes.map((item) =>
          item.outcome === "failed" && item.error._tag === "InvalidDecisionFollowUpError"
            ? item.error.reason
            : item.outcome,
        ),
        ["recipient", "recipient", "recipient", "recipient", "message"],
      );
      const notes = yield* NoteStore.use((store) => store.list);
      assert.isFalse(notes.some((note) => note.frontmatter["decision_card_id"] === CARD));
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "displays previous work as review-needed or superseded while preserving sent evidence and text",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const decided = yield* card;
        const made = (yield* prepareDecisionFollowUps([{ card: decided, message }]))[0];
        if (made?.outcome !== "prepared" || made.message === undefined)
          throw new Error("Expected stored work.");
        const draftPath = made.message.path;
        yield* NoteStore.use((store) =>
          store.update(
            draftPath,
            () => Result.succeed({ set: { sent_at: "2026-11-29", send_record: SENDING } }),
            () => "Geprüfte und versandte Fassung\n",
          ),
        );
        const draftsBefore = yield* stored(draftPath);
        const sendingBefore = yield* stored(SENDING);
        yield* reopenDecision(decided);
        const reopened = yield* card;
        assert.strictEqual(followUpState(made.todo.frontmatter, reopened.values), "needs-review");
        const stale = (yield* prepareDecisionFollowUps([{ card: decided }]))[0];
        assert.strictEqual(stale?.outcome, "failed");
        yield* TestClock.setTime(Date.parse(CONFIRMED_AT));
        const reconfirmed = (yield* confirmDecisions([
          { card: reopened, choice: "option_2", note: CONTEXT },
        ]))[0];
        assert.strictEqual(reconfirmed?.outcome, "confirmed");
        const current = yield* card;
        assert.strictEqual(followUpState(made.todo.frontmatter, current.values), "superseded");
        const next = (yield* prepareDecisionFollowUps([{ card: current }]))[0];
        if (next?.outcome !== "prepared") throw new Error("Expected new revision follow-up.");
        assert.notStrictEqual(next.todo.path, made.todo.path);
        assert.strictEqual(followUpState(next.todo.frontmatter, current.values), "current");
        yield* withdrawDecision(current);
        yield* rebuildNoteIndex;
        const withdrawn = yield* card;
        assert.strictEqual(withdrawn.values.status, "withdrawn");
        assert.strictEqual(followUpState(next.todo.frontmatter, withdrawn.values), "superseded");
        const fresh = (yield* confirmDecisions([
          { card: withdrawn, choice: "option_1", note: "" },
        ]))[0];
        assert.strictEqual(fresh?.outcome, "confirmed");
        assert.strictEqual(
          followUpState(next.todo.frontmatter, (yield* card).values),
          "superseded",
        );
        assert.deepStrictEqual(yield* stored(draftPath), draftsBefore);
        assert.deepStrictEqual(yield* stored(SENDING), sendingBefore);
        assert.strictEqual(
          yield* NoteStore.use((store) => store.readBody(draftPath)),
          "Geprüfte und versandte Fassung\n",
        );
      }).pipe(Effect.provide(fixture().layer)),
  );
  it.effect(
    "offers an empty message for an unrelated recommendation without selected option detail",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const confirmed = yield* card;
        const values = { ...confirmed.values };
        delete values.option_2_detail;
        assert.strictEqual(decisionFollowUpPreview({ ...confirmed, values })?.messageBody, "");
        assert.strictEqual(
          decisionFollowUpPreview({
            ...confirmed,
            values: { ...values, recommendation: "option_2" },
          })?.messageBody,
          "Text für die empfohlene erste Option",
        );
      }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("preserves provenance in the ordinary to-do form and reuses the edited task", () =>
    Effect.gen(function* () {
      yield* ready;
      const confirmed = yield* card;
      const prepared = (yield* prepareDecisionFollowUps([{ card: confirmed }]))[0];
      if (prepared?.outcome !== "prepared") throw new Error("Expected prepared task.");
      yield* rebuildNoteIndex;
      const row = (yield* todoList).records.find(
        (todo) => todo.id === prepared.todo.frontmatter["id"],
      );
      assert.isDefined(row);
      const edited = yield* updateTodo(row, {
        ...formInput(todoType, row.frontmatter),
        due_on: "2026-12-05",
        community_id: OTHER_COMMUNITY,
        matter_id: "",
      });
      assert.deepInclude(edited.frontmatter, {
        community_id: AW,
        matter_id: MATTER,
        decision_card_id: CARD,
        decision_confirmed_at: CONFIRMED_AT,
        decision_choice: "option_2",
        decision_revision: 0,
        decision_context: CONTEXT,
      });
      const retried = (yield* prepareDecisionFollowUps([{ card: confirmed }]))[0];
      if (retried?.outcome !== "prepared") throw new Error("Expected reused task.");
      assert.deepStrictEqual(retried.todo, edited);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "refuses to reuse previous work if a confirmation was reassigned externally to another community",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const confirmed = yield* card;
        const original = (yield* prepareDecisionFollowUps([{ card: confirmed }]))[0];
        if (original?.outcome !== "prepared") throw new Error("Expected a task.");
        yield* NoteStore.use((store) =>
          store.update(confirmed.path, () =>
            Result.succeed({
              set: { community_id: OTHER_COMMUNITY, matter_ids: [matterId(6)] },
            }),
          ),
        );
        yield* rebuildNoteIndex;
        const reassigned = yield* findDecisionCard(matterId(6));
        assert.isDefined(reassigned);
        assert.strictEqual(
          followUpState(original.todo.frontmatter, reassigned.values),
          "superseded",
        );
        const result = (yield* prepareDecisionFollowUps([{ card: reassigned }]))[0];
        assert.strictEqual(
          result?.outcome === "failed" && result.error._tag,
          "DecisionCardAssociationError",
        );
        assert.deepStrictEqual(yield* stored(original.todo.path), original.todo);
      }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "verifies actual provenance behind a stale vault listing and recovers after a deletion",
    () => {
      const { layer, freezeArtifacts } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const confirmed = yield* card;
        const request = [{ card: confirmed }];
        const first = (yield* prepareDecisionFollowUps(request))[0];
        if (first?.outcome !== "prepared") throw new Error("Expected original task.");
        freezeArtifacts([first.todo]);
        yield* NoteStore.use((store) =>
          store.update(first.todo.path, () =>
            Result.succeed({
              set: { community_id: OTHER_COMMUNITY },
            }),
          ),
        );
        const stale = (yield* prepareDecisionFollowUps(request))[0];
        assert.strictEqual(
          stale?.outcome === "failed" && stale.error._tag,
          "DecisionCardAssociationError",
        );
        yield* NoteStore.use((store) => store.trash(first.todo.path));
        yield* NoteStore.use((store) =>
          store.update(confirmed.path, () =>
            Result.succeed({
              set: { option_2_label: "Neue Aufgabenbezeichnung" },
            }),
          ),
        );
        yield* rebuildNoteIndex;
        const currentRequest = [{ card: yield* card }];
        const replaced = (yield* prepareDecisionFollowUps(currentRequest))[0];
        if (replaced?.outcome !== "prepared") throw new Error("Expected replacement task.");
        assert.notStrictEqual(replaced.todo.frontmatter["id"], first.todo.frontmatter["id"]);
        assert.notStrictEqual(replaced.todo.path, first.todo.path);
        assert.strictEqual(replaced.todo.frontmatter["community_id"], AW);
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const retried = requirePrepared((yield* prepareDecisionFollowUps(currentRequest))[0]);
          assert.strictEqual(retried.todo.frontmatter["id"], replaced.todo.frontmatter["id"]);
        }
      }).pipe(Effect.provide(layer));
    },
  );
});
