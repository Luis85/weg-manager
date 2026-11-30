import { promiseAge, type MatterStatus } from "../matters";
import type { PartialValues } from "../notes";
import type { CalendarDay, Weekday } from "../shell";
import { addDays, weekStartOf } from "./briefing";
import { canChooseDecision, type DecisionCardFields } from "./decision-card";

type SchedulingValues = Pick<
  PartialValues<DecisionCardFields>,
  "community_id" | "matter_ids" | "status" | "review_on"
>;

/** What the selection is computed from: matters, saved decisions, the day and the week settings. */
export type SelectionInput = {
  readonly today: CalendarDay;
  readonly weekStart: Weekday;
  /** A due date this many days ahead or fewer is urgent (setting `acuteDays`). */
  readonly acuteDays: number;
  /** The regular decisions of the week (setting `weekDecisions`, K-05). */
  readonly budget: number;
  /** The persisted cards can keep an otherwise eligible matter out of this week's selection. */
  readonly decisionCards?: readonly { readonly values: SchedulingValues }[] | undefined;
  readonly focuses?:
    readonly { readonly communityId: string; readonly matterId?: string }[] | undefined;
  readonly matters: readonly {
    readonly id: string | undefined;
    readonly values: {
      readonly status?: MatterStatus | undefined;
      readonly community_id?: string | undefined;
      readonly due_on?: string | undefined;
      readonly promised_on?: string | undefined;
    };
  }[];
};

/** Why a matter is put forward: urgent ones by their date, regular ones by date or by age. */
export type SelectionReason = "overdue" | "due-this-week" | "focus" | "due" | "age" | "age-unknown";

/** One candidate: the matter, why it is put forward, its due date and its age in days. */
export type Candidate = {
  readonly id: string;
  readonly reason: SelectionReason;
  readonly due: CalendarDay | undefined;
  /** Days since the promise; undefined when the day of the promise is unknown, never 0. */
  readonly age: number | undefined;
};

export type Selection = {
  /** Outside the budget, all of them visible (DF-09). */
  readonly urgent: readonly Candidate[];
  /** At most `budget`, over every community together. */
  readonly selected: readonly Candidate[];
  /** The regular work not chosen this week, still visible (criterion 4). */
  readonly backlog: readonly Candidate[];
  readonly budget: number;
};

/** The day by which a due date makes a matter urgent: the acute deadline or the week's end. */
const urgentUntil = (input: SelectionInput): CalendarDay => {
  const acute = addDays(input.today, input.acuteDays);
  const weekEnd = addDays(weekStartOf(input.today, input.weekStart), 6);
  return acute > weekEnd ? acute : weekEnd;
};

/** The candidate of a matter: urgent ones first by date, regular ones by date, then by age. */
const candidateOf = (
  id: string,
  values: SelectionInput["matters"][number]["values"],
  input: SelectionInput,
  until: CalendarDay,
  focused: boolean,
): Candidate => {
  const due = values.due_on;
  const age = promiseAge(values.promised_on, input.today);
  if (due !== undefined && due < input.today) return { id, reason: "overdue", due, age };
  if (due !== undefined && due <= until) return { id, reason: "due-this-week", due, age };
  if (focused) return { id, reason: "focus", due, age: due === undefined ? age : undefined };
  if (due !== undefined) return { id, reason: "due", due, age: undefined };
  return { id, reason: age === undefined ? "age-unknown" : "age", due, age };
};

/** Nearest due date first; without one, the oldest promise first; an unknown age last. */
const byUrgency = (a: Candidate, b: Candidate): number => {
  if (a.due !== undefined || b.due !== undefined) {
    return (a.due ?? "9999").localeCompare(b.due ?? "9999");
  }
  return (b.age ?? -1) - (a.age ?? -1);
};

/** Whether a candidate is urgent: outside the budget. */
const isUrgent = (candidate: Candidate) =>
  candidate.reason === "overdue" || candidate.reason === "due-this-week";

const byRegularPriority = (a: Candidate, b: Candidate) =>
  Number(b.reason === "focus") - Number(a.reason === "focus") || byUrgency(a, b);

const matterKey = (community: string | undefined, id: string): string =>
  JSON.stringify([community, id]);

const focusKeys = (focuses: SelectionInput["focuses"]): ReadonlySet<string> =>
  new Set(
    focuses?.flatMap(({ communityId, matterId }) =>
      matterId === undefined ? [] : [matterKey(communityId, matterId)],
    ),
  );

const excludesMatter = (card: SchedulingValues, day: CalendarDay): boolean =>
  card.status === "decided" ||
  card.status === "parked" ||
  (card.status === "deferred" && card.review_on !== undefined && !canChooseDecision(card, day));

const excludedMatters = ({ decisionCards, today }: SelectionInput): ReadonlySet<string> =>
  new Set(
    decisionCards?.flatMap(({ values }) =>
      values.community_id !== undefined && excludesMatter(values, today)
        ? (values.matter_ids ?? []).map((id) => matterKey(values.community_id, id))
        : [],
    ),
  );

/**
 * The decisions of the week (PBI-14, DF-09, K-05; owner decision 26.11.2026): every open or
 * unclear matter is a candidate, computed on opening and never stored. Overdue ones and those due
 * by the acute deadline or the end of the week are urgent: outside the budget and all shown. Of
 * the rest, the `budget` candidates are selected, first by the confirmed handover's linked
 * focuses, then by due date and age. The others stay visible as backlog. An unknown age stays unknown.
 */
export const decisionSelection = (input: SelectionInput): Selection => {
  const until = urgentUntil(input);
  const excluded = excludedMatters(input);
  const focused = focusKeys(input.focuses);
  const candidates = input.matters
    .flatMap((matter) =>
      matter.id !== undefined &&
      !excluded.has(matterKey(matter.values.community_id, matter.id)) &&
      (matter.values.status === "open" || matter.values.status === "unclear")
        ? [
            candidateOf(
              matter.id,
              matter.values,
              input,
              until,
              focused.has(matterKey(matter.values.community_id, matter.id)),
            ),
          ]
        : [],
    )
    .toSorted(byUrgency);
  const regular = candidates
    .filter((candidate) => !isUrgent(candidate))
    .toSorted(byRegularPriority);
  return {
    urgent: candidates.filter(isUrgent),
    selected: regular.slice(0, input.budget),
    backlog: regular.slice(input.budget),
    budget: input.budget,
  };
};
