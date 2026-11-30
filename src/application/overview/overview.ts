import { Effect, Result } from "effect";
import {
  UNKNOWN_SOURCE,
  canSetMatterUrgency,
  effectiveMatterUrgency,
  matterType,
  parseHistory,
  type HistoryEntry,
} from "../../domain/matters";
import {
  activityPeriod,
  overviewDeadlines,
  overviewWindow,
  recentHistory,
} from "../../domain/overview";
import { matterList, sourceList, type Matter, type Source } from "../matters";
import { readCurrentNote } from "../notes";
import { SettingsService, today } from "../shell";
import { readLatestHandover, type ScopedHandover } from "../week";

type Window = ReturnType<typeof overviewWindow>;
type Deadline = ReturnType<typeof overviewDeadlines<Matter>>[number];
type HistoryGap = { readonly matter: Matter; readonly reason: "unreadable" | "malformed" };
type Activity = {
  readonly matter: Matter;
  readonly entry: HistoryEntry;
  readonly period: ReturnType<typeof activityPeriod>;
};

type Coverage = {
  readonly state: "loading" | "incomplete" | "known";
  readonly indexUnavailable: boolean;
  readonly historyGaps: readonly HistoryGap[];
  readonly unreviewedPortalSources: readonly Source[];
  readonly unknownMatterSources: readonly Matter[];
  readonly unlinkedSources: readonly Source[];
};

export type OverviewData = Window & {
  readonly communityId: string | undefined;
  readonly activity: readonly Activity[];
  readonly handover?: ScopedHandover;
  readonly handoverUnavailable: boolean;
  readonly deadlines: readonly Deadline[];
  readonly activeMatters: readonly Matter[];
  readonly urgent: readonly Matter[];
  readonly coverage: Coverage;
};

const scoped = <T extends Matter | Source>(
  records: readonly T[],
  communityId: string | undefined,
) =>
  records.filter(
    (row) =>
      row.values.community_id !== undefined &&
      (communityId === undefined || row.values.community_id === communityId),
  );

type History = { readonly entries: readonly Activity[]; readonly gap?: HistoryGap };

const readableHistory = (matter: Matter, window: Window) =>
  Effect.gen(function* () {
    const current = yield* readCurrentNote(matter.path);
    const actual = matterType.decode(current);
    if (
      actual.kind === "not-this-type" ||
      actual.id !== matter.id ||
      actual.values.community_id !== matter.values.community_id
    )
      return undefined;
    return recentHistory(parseHistory(current.body), window);
  });

const historyOf = (matter: Matter, window: Window, handoverDay: string | undefined) =>
  readableHistory(matter, window).pipe(
    Effect.map((history): History => {
      if (history === undefined) return { entries: [], gap: { matter, reason: "unreadable" } };
      return {
        entries: history.entries.map((entry) => ({
          matter,
          entry,
          period: activityPeriod(entry.recorded_on, handoverDay),
        })),
        ...(history.malformed ? { gap: { matter, reason: "malformed" } } : {}),
      };
    }),
    Effect.catch(() =>
      Effect.succeed<History>({ entries: [], gap: { matter, reason: "unreadable" } }),
    ),
  );

const sourceGaps = (matters: readonly Matter[], sources: readonly Source[], day: string) => {
  const knownMatters = new Map(matters.map((matter) => [matter.id, matter.values.community_id]));
  return {
    unreviewedPortalSources: sources.filter(
      ({ values }) =>
        values.kind === "portal" &&
        (values.portal_reviewed_on === undefined || values.portal_reviewed_on > day),
    ),
    unlinkedSources: sources.filter(
      ({ values }) =>
        !values.matter_ids?.some((id) => knownMatters.get(id) === values.community_id),
    ),
  };
};

const lacksSource = ({ values }: Matter) =>
  values.source === undefined || values.source === UNKNOWN_SOURCE;

const coverageState = (
  loading: boolean,
  indexUnavailable: boolean,
  hasGaps: boolean,
): Coverage["state"] => {
  if (indexUnavailable) return "incomplete";
  if (loading) return "loading";
  return hasGaps ? "incomplete" : "known";
};

/** The captured state of one selected community, or scoped rows for all known communities. */
export const readOverview = (communityId?: string) =>
  Effect.gen(function* () {
    const { weekStart } = yield* (yield* SettingsService).current;
    const handoverResult = yield* Effect.result(readLatestHandover(communityId));
    const handover = Result.isSuccess(handoverResult) ? handoverResult.success : undefined;
    const handoverUnavailable = Result.isFailure(handoverResult) || handover?.incomplete === true;
    const window = overviewWindow(yield* today, weekStart, handover?.endedOn);
    const matterRows = yield* matterList;
    const sourceRows = yield* sourceList;
    const matters = scoped(matterRows.records, communityId);
    const sources = scoped(sourceRows.records, communityId);
    const activeMatters = matters.filter(({ values }) => canSetMatterUrgency(values));
    const histories = yield* Effect.forEach(
      matters,
      (matter) => historyOf(matter, window, handover?.endedOn),
      {
        concurrency: 4,
      },
    );
    const activity = histories
      .flatMap(({ entries }) => entries)
      .toSorted((left, right) => right.entry.recorded_on.localeCompare(left.entry.recorded_on));
    const historyGaps = histories.flatMap(({ gap }) => (gap === undefined ? [] : [gap]));
    const gaps = {
      historyGaps,
      unknownMatterSources: activeMatters.filter(lacksSource),
      ...sourceGaps(matters, sources, window.today),
    };
    const indexUnavailable = matterRows.failure !== undefined || sourceRows.failure !== undefined;
    const state = coverageState(
      !matterRows.ready || !sourceRows.ready,
      indexUnavailable,
      handoverUnavailable || Object.values(gaps).some((each) => each.length > 0),
    );
    const data: OverviewData = {
      ...window,
      communityId,
      activity,
      ...(handover === undefined ? {} : { handover }),
      handoverUnavailable,
      deadlines: overviewDeadlines(activeMatters, window),
      activeMatters,
      urgent: activeMatters.filter(({ values }) => effectiveMatterUrgency(values) === "urgent"),
      coverage: { state, indexUnavailable, ...gaps },
    };
    return data;
  });
