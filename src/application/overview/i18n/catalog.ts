import type { PeriodAnalysisCatalog } from "./analysis";

export type OverviewCatalog = {
  readonly route: string;
  readonly analysis: PeriodAnalysisCatalog;
  readonly loading: string;
  readonly retry: string;
  readonly allCommunities: string;
  readonly unknownCommunity: string;
  nextWeek(day: string): string;
  readonly openWeek: string;
  readonly firstSteps: {
    readonly title: string;
    progress(done: number, total: number): string;
    readonly community: string;
    readonly matter: string;
    readonly manager: string;
    readonly done: string;
    needManager(community: string): string;
    readonly createMatter: string;
    readonly complete: string;
    readonly hide: string;
    readonly restore: string;
    readonly matters: string;
    readonly handover: string;
    readonly handoverHelp: string;
  };
  readonly matters: {
    readonly title: string;
    readonly empty: string;
    readonly open: string;
    openFor(matter: string): string;
    other(count: number): string;
    readonly due: string;
    readonly follow_up: string;
    readonly overdue: string;
    readonly upcoming: string;
    readonly later: string;
    readonly uncertainDue: string;
    readonly readOnly: string;
  };
  readonly urgency: {
    readonly change: string;
    changeFor(matter: string): string;
    readonly mode: string;
    readonly automatic: string;
    readonly urgent: string;
    readonly deferred: string;
    readonly reason: string;
    readonly chooseReason: string;
    readonly note: string;
    readonly save: string;
    readonly saved: string;
    readonly cancel: string;
    readonly reasons: Readonly<Record<"signature" | "building_issue" | "cost" | "other", string>>;
    readonly issues: Readonly<
      Record<
        "urgency.invalid" | "reason.required" | "reason.invalid" | "note.required" | "note.invalid",
        string
      >
    >;
  };
  readonly activity: {
    readonly title: string;
    period(start: string, end: string): string;
    recorded(day: string): string;
    occurred(day: string): string;
    readonly empty: string;
    readonly sameDay: string;
    readonly afterHandover: string;
  };
  readonly coverage: {
    readonly title: string;
    readonly incomplete: string;
    readonly known: string;
    readonly unavailable: string;
    readonly portals: string;
    readonly checkPortal: string;
    checkPortalFor(source: string): string;
    checkedPortal(source: string): string;
    readonly reviewLoading: string;
    readonly preview: string;
    readonly noText: string;
    readonly confirmPortal: string;
    readonly cancelPortal: string;
    readonly unknownSources: string;
    readonly unlinkedSources: string;
    readonly historyGaps: string;
    readonly historyReasons: Readonly<Record<"unreadable" | "malformed", string>>;
  };
};
