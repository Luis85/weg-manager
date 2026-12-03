import { defineModule } from "../module";
import type { UserMessage } from "../shell";
import type { InvalidCalendarExportError } from "./errors";
import type { CalendarCatalog } from "./i18n/catalog";
import { calendarDe } from "./i18n/de";
import { calendarEn } from "./i18n/en";
import { CalendarExportRoute } from "./routes";

const describeCalendarError = (
  error: InvalidCalendarExportError,
  catalog: CalendarCatalog,
): UserMessage => ({ severity: "warning", ...catalog.errors[error.reason] });

export const calendarModule = defineModule({
  name: "calendar",
  catalog: { de: calendarDe, en: calendarEn },
  errors: { tags: { InvalidCalendarExportError: true }, describe: describeCalendarError },
  routes: [CalendarExportRoute],
});
