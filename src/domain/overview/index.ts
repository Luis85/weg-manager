import type { HistoryEntry, HistoryLine, MatterValues } from "../matters";
import { isCalendarDate } from "../notes";
import type { CalendarDay, Weekday } from "../shell";
import { addDays, weekStartOf } from "../week";

export {
  analyzePeriod,
  validAnalysisPeriod,
  type AnalysisCandidates,
  type AnalysisChoice,
  type AnalysisEvent,
  type AnalysisMetric,
  type AnalysisRow,
  type AnalysisTimeline,
} from "./period-analysis";

/** The activity starts on the latest handover day, with a rolling fallback (PBI-24/25). */
export const overviewWindow = (
  today: CalendarDay,
  weekStart: Weekday,
  handoverDay?: CalendarDay,
) => {
  const start = weekStartOf(today, weekStart);
  return {
    today,
    activitySince: handoverDay ?? addDays(today, -6),
    nextWeek: today === start ? start : addDays(start, 7),
  };
};

/** History stores the recorded day only, so timing within the handover day stays unknown. */
export const activityPeriod = (recordedOn: CalendarDay, handoverDay: CalendarDay | undefined) => {
  if (handoverDay === undefined) return "recent";
  return recordedOn === handoverDay ? "on-handover-day" : "after-handover";
};

type Window = ReturnType<typeof overviewWindow>;
type DatedMatter = { readonly values: Partial<Pick<MatterValues, "due_on" | "follow_up_on">> };

type DateKind = "due" | "follow_up";

const dated = <Matter extends DatedMatter>(
  matter: Matter,
  kind: DateKind,
  day: string | undefined,
  window: Window,
) => {
  if (day === undefined || day > window.nextWeek) return [];
  const state = day < window.today ? ("overdue" as const) : ("upcoming" as const);
  return [{ matter, kind, day, state }];
};

/** The dates of active matters; a due date and a follow-up can both be relevant. */
export const overviewDeadlines = <Matter extends DatedMatter>(
  matters: readonly Matter[],
  window: Window,
) =>
  matters
    .flatMap((matter) => [
      ...dated(matter, "due", matter.values.due_on, window),
      ...dated(matter, "follow_up", matter.values.follow_up_on, window),
    ])
    .toSorted((left, right) => left.day.localeCompare(right.day));

const hasCalendarDates = ({ recorded_on, occurred_on }: HistoryEntry): boolean =>
  isCalendarDate(recorded_on) && (occurred_on === undefined || isCalendarDate(occurred_on));

/** Activity is selected by the day it was written; the event day is retained unaltered. */
export const recentHistory = (history: readonly HistoryLine[], window: Window) => {
  const entries: HistoryEntry[] = [];
  let malformed = false;
  for (const line of history) {
    if (line.kind === "unreadable" || !hasCalendarDates(line.entry)) {
      malformed = true;
      continue;
    }
    const day = line.entry.recorded_on;
    if (day >= window.activitySince && day <= window.today) entries.push(line.entry);
  }
  return { entries, malformed };
};
