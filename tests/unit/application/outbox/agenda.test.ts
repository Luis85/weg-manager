import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore } from "../../../../src/application/notes";
import {
  previewAgenda,
  readAgendaChoices,
  saveAgenda,
} from "../../../../src/application/outbox/agenda";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityId,
  communityNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

const cardId = (n: number) =>
  `decision-card-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sourceId = (n: number) => `source-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const communityPath = "WEG Manager/Gemeinschaften/A.md";
const cardPath = (n: number) => `WEG Manager/Entscheidungskarten/Karte ${String(n)}.md`;
const sourcePath = (n: number) => `WEG Manager/Quellen/Beleg ${String(n)}.md`;
const agendaRequest = { communityId: AW, cardIds: [cardId(2), cardId(1)] };
const previewOne = () => previewAgenda({ ...agendaRequest, cardIds: [cardId(1)] });
const foreign = communityId(102);

const card = (n: number, patch: Record<string, unknown> = {}) => ({
  schema: "weg-manager.decision-card/v1",
  id: cardId(n),
  community_id: AW,
  matter_ids: [matterId(n)],
  title: n === 1 ? "Beleuchtung" : `Karte ${String(n)}`,
  status: "open",
  ...patch,
});

const source = (n: number, subject: string, patch: Record<string, unknown> = {}) => ({
  schema: "weg-manager.source/v1",
  id: sourceId(n),
  subject,
  kind: "mail",
  origin: "Email",
  community_id: AW,
  matter_ids: [matterId(1)],
  ...patch,
});

const fixture = (language: "de" | "en" = "de") => {
  const { adapters, notes, files, clipboard } = testAdapters({ today: "2026-12-02" });
  notes.seed(communityPath, communityNote(101, { name: "Gemeinschaft A" }));
  for (const n of [1, 2, 3, 5]) notes.seed(`${FOLDER}/Fall ${String(n)}.md`, matterNote(n));
  notes.seed(`${FOLDER}/Fall 4.md`, matterNote(4, { community_id: foreign }));
  notes.seed(
    cardPath(1),
    card(1, {
      context: "Die Beleuchtung ist zu schwach.\n![[Privates Original]]",
      context_source_ids: [sourceId(1), sourceId(4)],
      option_1_label: "Lampe tauschen",
      option_1_consequences: "Schnellere Umsetzung",
      option_4_label: "Vorhandene Lampe umstellen",
      option_4_detail: "Kabel prüfen",
      option_4_consequences: "Weniger Kosten",
      recommendation: "option_4",
      recommendation_source_ids: [sourceId(2), sourceId(5)],
      draft: "Erst den günstigeren Weg besprechen.",
      resolution_draft: "Die Beleuchtung soll besser werden.",
      resolution_source_id: sourceId(3),
      status: "open",
    }),
  );
  notes.seed(cardPath(2), card(2, { status: "deferred" }));
  notes.seed(cardPath(3), card(3, { status: "decided" }));
  notes.seed(cardPath(4), card(4, { community_id: foreign }));
  notes.seed(cardPath(5), card(5, { matter_ids: [matterId(4)] }));
  notes.seed(sourcePath(1), source(1, "Zustandsbericht"), "Text nur in der Quelle.");
  notes.seed(sourcePath(2), source(2, "Kostenvergleich"));
  notes.seed(sourcePath(3), source(3, "Protokoll"));
  notes.seed(sourcePath(4), source(4, "Quelle fremde Gemeinschaft", { community_id: foreign }));
  notes.seed(sourcePath(5), source(5, "Quelle anderer Vorgang", { matter_ids: [matterId(2)] }));
  return {
    files,
    clipboard,
    layer: appServicesLayer(adapters, { language, developmentMode: false }),
  };
};

describe("internal assembly agenda (PBI-35)", () => {
  it.effect(
    "lists only live eligible cards in the requested community and refuses invalid selections",
    () => {
      const { layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const { cards, communityLabel } = yield* readAgendaChoices(AW);
        assert.strictEqual(communityLabel, "Gemeinschaft A");
        assert.sameMembers(
          cards.map(({ id }) => id),
          [cardId(1), cardId(2)],
        );
        for (const cardIds of [[], [cardId(1), cardId(1)], [cardId(3)], [cardId(4)], [cardId(5)]]) {
          assert.deepInclude(yield* Effect.flip(previewAgenda({ communityId: AW, cardIds })), {
            _tag: "InvalidOutputError",
            reason: "selection",
          });
        }
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "renders an ordered overview, item-specific options, and each eligible evidence role separately",
    () => {
      const { layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const { text } = yield* previewAgenda(agendaRequest);
        assert.match(text, /Interner Arbeitsentwurf für den Beirat/);
        assert.match(
          text,
          /Tagesordnung[\s\S]*1\. Karte 2\n2\. Beleuchtung[\s\S]*Anlass[\s\S]*Die Beleuchtung ist zu schwach/,
        );
        assert.match(text, /^## 1\. Karte 2$/m);
        assert.match(text, /^## 2\. Beleuchtung$/m);
        assert.match(
          text,
          /Optionen[\s\S]*Lampe tauschen[\s\S]*Schnellere Umsetzung[\s\S]*Vorhandene Lampe umstellen[\s\S]*Kabel prüfen[\s\S]*Weniger Kosten/,
        );
        assert.match(
          text,
          /Empfehlung[\s\S]*Vorhandene Lampe umstellen[\s\S]*Erst den günstigeren Weg besprechen/,
        );
        assert.match(
          text,
          /Quellen zum Anlass[\s\S]*Zustandsbericht[\s\S]*Quellen zur Empfehlung[\s\S]*Kostenvergleich/,
        );
        assert.match(
          text,
          /Beschlussentwurf[\s\S]*Die Beleuchtung soll besser werden[\s\S]*Nachweis eines gefassten Beschlusses[\s\S]*Protokoll/,
        );
        assert.notMatch(
          text,
          /Quelle fremde Gemeinschaft|Quelle anderer Vorgang|Text nur in der Quelle|^!\[\[/m,
        );
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "saves the exact reviewed Markdown under Berichte without overwriting an earlier file",
    () => {
      const { layer, files, clipboard } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const preview = yield* previewOne();
        const first = yield* saveAgenda(preview);
        const second = yield* saveAgenda(preview);
        assert.match(first.path, /^WEG Manager\/Berichte\/Versammlungsvorlage .*\.md$/);
        assert.notEqual(first.path, second.path);
        assert.strictEqual(new TextDecoder().decode(files.bytes(first.path)), preview.text);
        assert.strictEqual(new TextDecoder().decode(files.bytes(second.path)), preview.text);
        assert.isEmpty(clipboard.writes());
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "requires renewed review after a live card edit, source edit, or modified preview",
    () => {
      const { layer, files } = fixture("en");
      return Effect.gen(function* () {
        yield* ready;
        const store = yield* NoteStore;
        let preview = yield* previewOne();
        assert.match(preview.text, /Internal working draft for the advisory board/);
        const assertStale = (shown: typeof preview) =>
          Effect.map(Effect.flip(saveAgenda(shown)), (error) =>
            assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "stale" }),
          );
        yield* assertStale({ ...preview, text: "changed by caller" });
        yield* store.update(cardPath(1), () =>
          Result.succeed({ set: { resolution_draft: "Neuer Entwurf" } }),
        );
        yield* assertStale(preview);
        preview = yield* previewOne();
        yield* store.update(
          sourcePath(3),
          () => Result.succeed({}),
          () => "Aktualisierte Quelle",
        );
        yield* assertStale(preview);
        assert.isUndefined(files.bytes("WEG Manager/Berichte/Assembly agenda draft 2026-12-02.md"));
      }).pipe(Effect.provide(layer));
    },
  );
});
