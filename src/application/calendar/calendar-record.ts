import { Effect, Stream } from "effect";
import type { CalendarDateKind } from "../../domain/calendar";
import { communityType } from "../../domain/communities";
import { matterType, shownNumber, todoType } from "../../domain/matters";
import { parseRecordId, type NoteFields, type NoteType } from "../../domain/notes";
import { noteChanges, noteSnapshot, readOptionalRecord } from "../notes";
import { invalidCalendarExport } from "./errors";

export type CalendarDate = { readonly kind: CalendarDateKind; readonly day: string };

const indexedRecord = <F extends NoteFields>(type: NoteType<F>, id: string) =>
  Effect.gen(function* () {
    const { byId, failure } = yield* noteSnapshot(type);
    if (failure !== undefined) return yield* Effect.fail(failure);
    const indexed = byId.get(id);
    const record =
      indexed?.kind === "editable" ? yield* readOptionalRecord(type, indexed) : undefined;
    return record ?? (yield* Effect.fail(invalidCalendarExport("record")));
  });

const dates = (due: string | undefined, followUp?: string): readonly CalendarDate[] => {
  const found: CalendarDate[] = [];
  if (due !== undefined) found.push({ kind: "due", day: due });
  if (followUp !== undefined) found.push({ kind: "follow-up", day: followUp });
  return found;
};

const readMatter = (id: string) =>
  Effect.gen(function* () {
    const { values } = yield* indexedRecord(matterType, id);
    if (values.number === undefined) return yield* Effect.fail(invalidCalendarExport("record"));
    return {
      communityId: values.community_id,
      reference: shownNumber(undefined, values.number),
      dates: dates(values.due_on, values.follow_up_on),
      type: "matter",
    } as const;
  });

const readTodo = (id: string, shortId: string) =>
  Effect.gen(function* () {
    const { values } = yield* indexedRecord(todoType, id);
    if (values.matter_id !== undefined) {
      const { values: matter } = yield* indexedRecord(matterType, values.matter_id);
      if (matter.community_id !== values.community_id)
        return yield* Effect.fail(invalidCalendarExport("record"));
    }
    return {
      communityId: values.community_id,
      reference: shortId,
      dates: dates(values.due_on),
      type: "todo",
    } as const;
  });

export const readCalendarRecord = (id: string) =>
  Effect.gen(function* () {
    const parsed = parseRecordId(id);
    if (parsed?.type !== "matter" && parsed?.type !== "todo")
      return yield* Effect.fail(invalidCalendarExport("record"));
    const record = yield* parsed.type === "matter"
      ? readMatter(id)
      : readTodo(id, parsed.uuid.slice(-8));
    if (record.communityId === undefined)
      return yield* Effect.fail(invalidCalendarExport("record"));
    yield* indexedRecord(communityType, record.communityId);
    return record;
  });

export const readCalendarDates = (recordId: string) =>
  Effect.map(readCalendarRecord(recordId), (record) => record.dates);

const signal = <F extends NoteFields>(type: NoteType<F>) =>
  Stream.map(noteChanges(type), () => undefined);

export const calendarDatesRevision = Effect.succeed(0);
export const calendarDatesChanges = Stream.mergeAll(
  [signal(matterType), signal(todoType), signal(communityType)],
  { concurrency: 3 },
).pipe(
  Stream.scan(
    () => 0,
    (n) => n + 1,
  ),
);
