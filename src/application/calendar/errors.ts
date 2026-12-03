import { Schema } from "effect";

export class InvalidCalendarExportError extends Schema.TaggedError<InvalidCalendarExportError>()(
  "InvalidCalendarExportError",
  { reason: Schema.Literals(["record", "date", "title", "stale"]) },
) {}

export const invalidCalendarExport = (reason: InvalidCalendarExportError["reason"]) =>
  new InvalidCalendarExportError({ reason });
