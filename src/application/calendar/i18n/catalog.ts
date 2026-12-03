import type { CalendarDateKind } from "../../../domain/calendar";

type Message = { readonly title: string; readonly detail: string };

export type CalendarCatalog = {
  readonly open: string;
  readonly title: string;
  readonly choose: string;
  readonly date: string;
  readonly dateKind: string;
  readonly dateKinds: Readonly<Record<CalendarDateKind, string>>;
  readonly matterLabel: (number: string) => string;
  readonly todoLabel: (shortId: string) => string;
  readonly addition: string;
  readonly eventTitle: string;
  readonly empty: string;
  readonly loading: string;
  readonly reload: string;
  readonly requiredDate: string;
  readonly prepare: string;
  readonly preview: string;
  readonly save: string;
  readonly saved: (path: string) => string;
  readonly dateChanged: string;
  readonly manualImport: string;
  readonly errors: Readonly<Record<"record" | "date" | "title" | "stale", Message>>;
};
