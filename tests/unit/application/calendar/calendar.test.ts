import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  previewCalendarEvent,
  readCalendarDates,
  saveCalendarEvent,
} from "../../../../src/application/calendar";
import { NoteStore } from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";
import {
  FOLDER,
  TODO_FOLDER,
  communityId,
  communityNote,
  matterId,
  matterNote,
  ready,
  todoNote,
} from "../../../support/matters/fixture";

const ID = matterId(1);
const TODO = "todo-00000000-0000-4000-8000-000000000002";
const MATTER_PATH = `${FOLDER}/Fall.md`;
const DUE = "2026-12-10";
const FOLLOW_UP = "2026-12-11";
const MOVED = "2026-12-12";
const FOLDER_PATH = "WEG Manager/Kalender";

const fixture = () => {
  const { adapters, notes, files } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { name: "Privatgemeinschaft" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102));
  notes.seed(
    MATTER_PATH,
    matterNote(1, {
      outcome: "Internes Ergebnis",
      source: "Interne Quelle",
      due_on: DUE,
      follow_up_on: FOLLOW_UP,
    }),
    "Interne Notiz mit [[Privat.pdf]]",
  );
  notes.seed(`${FOLDER}/Ohne Termin.md`, matterNote(3, { due_on: "2026-02-31" }));
  notes.seed(
    `${TODO_FOLDER}/Privat.md`,
    todoNote(2, "Privater To-do-Titel", { due_on: DUE, follow_up_on: FOLLOW_UP }),
  );
  return {
    files,
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
  };
};

const changeMatter = (set: { due_on: string } | { community_id: string } | { id: string }) =>
  NoteStore.use((store) => store.update(MATTER_PATH, () => Result.succeed({ set })));

describe("calendar snapshot (PBI-40)", () => {
  it.effect(
    "selects just the stored due date or follow-up on the matter and due date on a to-do",
    () => {
      const { files, layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        assert.deepEqual(yield* readCalendarDates(ID), [
          { kind: "due", day: DUE },
          { kind: "follow-up", day: FOLLOW_UP },
        ]);
        assert.deepEqual(yield* readCalendarDates(TODO), [{ kind: "due", day: DUE }]);
        assert.deepEqual(yield* readCalendarDates(matterId(3)), []);
        assert.deepInclude(yield* Effect.flip(previewCalendarEvent(TODO, "follow-up")), {
          _tag: "InvalidCalendarExportError",
          reason: "date",
        });
        assert.deepInclude(yield* Effect.flip(readCalendarDates(matterId(7))), {
          _tag: "InvalidCalendarExportError",
          reason: "record",
        });
        assert.isEmpty(files.paths());
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "saves the reviewed all-day event with a neutral summary and opaque event identifier",
    () => {
      const { files, layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const neutral = yield* previewCalendarEvent(TODO, "due");
        assert.include(neutral.summary, "00000002");
        assert.notInclude(neutral.summary, "Privater To-do-Titel");
        const shown = yield* previewCalendarEvent(ID, "due", "  Prüftermin  ");
        assert.match(shown.summary, /Fälligkeit.*Vorgang 001.*Prüftermin/u);
        assert.match(shown.uid, /^[a-f0-9]{64}@weg-manager\.local$/u);
        assert.isFalse(shown.dateChanged);
        assert.isEmpty(files.paths());
        const { path } = yield* saveCalendarEvent(shown);
        const bytes = files.bytes(path);
        assert.isDefined(bytes);
        const text = new TextDecoder().decode(bytes).replace(/\r\n /gu, "");
        assert.isTrue(path.startsWith(`${FOLDER_PATH}/`));
        assert.include(text, "DTSTART;VALUE=DATE:20261210\r\n");
        assert.include(text, `UID:${shown.uid}\r\n`);
        assert.include(text, `SUMMARY:${shown.summary}\r\n`);
        assert.notMatch(text, /Intern|Privat|matter-00000000|ATTACH:|VALARM/u);
        assert.lengthOf(text.match(/BEGIN:VEVENT/gu) ?? [], 1);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "keeps the identifier across re-exports, warns about earlier dates and rejects the old preview",
    () => {
      const { files, layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const first = yield* previewCalendarEvent(ID, "due");
        const one = yield* saveCalendarEvent(first);
        const second = yield* previewCalendarEvent(ID, "due", "Anderer Zusatz");
        assert.equal(first.uid, second.uid);
        assert.isFalse(second.dateChanged);
        const two = yield* saveCalendarEvent(second);
        assert.notEqual(one.path, two.path);
        yield* changeMatter({ due_on: MOVED });
        assert.deepInclude(yield* Effect.flip(saveCalendarEvent(first)), {
          _tag: "InvalidCalendarExportError",
          reason: "stale",
        });
        const current = yield* previewCalendarEvent(ID, "due");
        assert.equal(current.uid, first.uid);
        assert.equal(current.day, MOVED);
        assert.isTrue(current.dateChanged);
        const independent = yield* previewCalendarEvent(ID, "follow-up");
        assert.notEqual(independent.uid, current.uid);
        assert.isFalse(independent.dateChanged);
        yield* saveCalendarEvent(current);
        assert.lengthOf(files.paths(), 3);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("refuses altered displayed data, unsafe titles and stale community or identity", () => {
    const { files, layer } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      assert.deepInclude(
        yield* Effect.flip(previewCalendarEvent(ID, "due", "Name\r\nATTACH:extern")),
        { _tag: "InvalidCalendarExportError", reason: "title" },
      );
      const shown = yield* previewCalendarEvent(ID, "due");
      for (const edited of [
        { ...shown, summary: "Nicht geprüfter Titel" },
        { ...shown, uid: "forged@example.test" },
        { ...shown, dateChanged: true },
      ]) {
        assert.deepInclude(yield* Effect.flip(saveCalendarEvent(edited)), {
          _tag: "InvalidCalendarExportError",
          reason: "stale",
        });
      }
      yield* changeMatter({ community_id: communityId(102) });
      assert.deepInclude(yield* Effect.flip(saveCalendarEvent(shown)), {
        _tag: "InvalidCalendarExportError",
        reason: "stale",
      });
      const current = yield* previewCalendarEvent(ID, "due");
      yield* changeMatter({ id: matterId(4) });
      assert.deepInclude(yield* Effect.flip(saveCalendarEvent(current)), {
        _tag: "InvalidCalendarExportError",
        reason: "stale",
      });
      assert.isEmpty(files.paths());
    }).pipe(Effect.provide(layer));
  });
});
