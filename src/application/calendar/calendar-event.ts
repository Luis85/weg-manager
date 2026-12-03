import { Clock, Effect, Equal } from "effect";
import {
  renderCalendarSnapshot,
  validCalendarTitleAddition,
  type CalendarDateKind,
} from "../../domain/calendar";
import { isCalendarDate } from "../../domain/notes";
import { VaultFiles, sha256 } from "../notes";
import { Messages, SettingsService } from "../shell";
import { readCalendarRecord } from "./calendar-record";
import { invalidCalendarExport } from "./errors";

export type CalendarPreview = {
  readonly recordId: string;
  readonly kind: CalendarDateKind;
  readonly day: string;
  readonly title: string;
  readonly summary: string;
  readonly uid: string;
  readonly dateChanged: boolean;
  readonly basis: string;
};

const utf8 = new TextEncoder();
const digest = (data: unknown) => sha256(utf8.encode(JSON.stringify(data)));
const localExportName = /^(\d{4}-\d{2}-\d{2})(?: \(\d+\))?\.ics$/iu;

const hasEarlierDifferentDate = (
  paths: readonly string[],
  namespace: string,
  day: string,
): boolean =>
  paths.some((path) => {
    if (!path.startsWith(namespace)) return false;
    const date = localExportName.exec(path.slice(namespace.length))?.[1];
    return date !== undefined && date !== day && isCalendarDate(date);
  });

const calendarEvent = (recordId: string, kind: CalendarDateKind, input: string) =>
  Effect.gen(function* () {
    if (!validCalendarTitleAddition(input))
      return yield* Effect.fail(invalidCalendarExport("title"));
    const title = input.trim();
    const { rootFolder } = yield* SettingsService.use(({ current }) => current);
    const vault = yield* VaultFiles;
    const folder = yield* vault.folderPath(`${rootFolder}/Kalender`);
    const paths = yield* vault.listPaths;
    const hash = yield* digest([recordId, kind]);
    const record = yield* readCalendarRecord(recordId);
    const selected = record.dates.find((date) => date.kind === kind);
    if (selected === undefined) return yield* Effect.fail(invalidCalendarExport("date"));
    const { day } = selected;
    const t = (yield* Messages).calendar;
    const reference =
      record.type === "matter" ? t.matterLabel(record.reference) : t.todoLabel(record.reference);
    const summary = [t.dateKinds[kind], reference, title].filter(Boolean).join(" · ");
    const uid = `${hash}@weg-manager.local`;
    const dateChanged = hasEarlierDifferentDate(paths, `${folder}/${hash}-`, day);
    const basis = yield* digest([
      record.communityId,
      folder,
      kind,
      day,
      summary,
      title,
      uid,
      dateChanged,
    ]);
    const preview: CalendarPreview = {
      recordId,
      kind,
      day,
      title,
      summary,
      uid,
      dateChanged,
      basis,
    };
    return { preview, folder, name: `${hash}-${day}.ics` };
  });

export const previewCalendarEvent = (recordId: string, kind: CalendarDateKind, title = "") =>
  Effect.map(calendarEvent(recordId, kind, title), (event) => event.preview);

/** Rebuild the preview before exposing exactly the reviewed calendar event to a file. */
export const saveCalendarEvent = (shown: CalendarPreview) =>
  Effect.gen(function* () {
    const event = yield* calendarEvent(shown.recordId, shown.kind, shown.title).pipe(
      Effect.catchTag("InvalidCalendarExportError", () =>
        Effect.fail(invalidCalendarExport("stale")),
      ),
    );
    if (!Equal.equals(shown, event.preview))
      return yield* Effect.fail(invalidCalendarExport("stale"));
    const stamp = new Date(yield* Clock.currentTimeMillis);
    const { uid, day, summary } = event.preview;
    const bytes = renderCalendarSnapshot({ uid, day, summary, stamp });
    const path = yield* VaultFiles.use((vault) => vault.write(event.folder, event.name, bytes));
    return { path };
  });
