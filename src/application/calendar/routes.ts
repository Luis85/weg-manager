import { Schema } from "effect";
import { parseRecordId } from "../../domain/notes";

export const CalendarExportRoute = Schema.Struct({
  name: Schema.Literal("calendar-export"),
  recordId: Schema.String.check(
    Schema.makeFilter((id) => {
      const type = parseRecordId(id)?.type;
      return type === "matter" || type === "todo";
    }),
  ),
});
