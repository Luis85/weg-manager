import type {
  CheckMark,
  MergeIssue,
  SplitIssue,
  DueCheck,
  DueChangeIssue,
  DueKind,
  EntryIssue,
  EntryKind,
  StatusChangeIssue,
  MatterFieldIssue,
  MatterKey,
  MatterKind,
  MatterStatus,
} from "../../../domain/matters";
import type { IssueSentences } from "../../notes";
import type { ReactionsCatalog } from "./reactions";
import type { PrivateContentCatalog } from "./private-content";
import type { SourcesCatalog } from "./sources-catalog";
import type { TodosCatalog } from "./todos-catalog";
import type { OffersCatalog } from "./offers";

type Text = { readonly title: string; readonly detail: string };

/**
 * Every text of the matters module the user sees, for one language: the module's part of the
 * app's `Catalog` (`src/application/messages.ts`). Both languages are typed against it.
 */
export type MattersCatalog = {
  readonly offers: OffersCatalog;
  /** The frame's navigation entry of the matters screen. */
  readonly route: string;
  readonly screen: {
    readonly title: string;
    intro(folder: string): string;
    readonly add: string;
    readonly loading: string;
    readonly empty: string;
    readonly edit: string;
    editLabel(name: string): string;
    readonly readOnly: string;
    /** The search box and the filters (PBI-05 criterion 3). */
    readonly search: string;
    readonly allTopics: string;
    readonly allStatuses: string;
    readonly allCommunities: string;
    readonly allResponsible: string;
    /** How many matters the filters show of all. */
    shown(count: number, total: number): string;
    readonly noMatch: string;
    /** A card's lines. */
    due(day: string): string;
    readonly noDue: string;
    followUp(day: string): string;
    responsible(name: string): string;
    nextStep(step: string): string;
    readonly sourceGap: string;
  };
  readonly fields: Readonly<Record<MatterKey, string>>;
  readonly kinds: Readonly<Record<MatterKind, string>>;
  readonly statuses: Readonly<Record<MatterStatus, string>>;
  readonly checkMarks: Readonly<Record<CheckMark, string>>;
  readonly dueKinds: Readonly<Record<DueKind, string>>;
  readonly dueChecks: Readonly<Record<DueCheck, string>>;
  /** A card's lineage line (PBI-06, PBI-07): numbers of the related matters. */
  readonly lineage: {
    splitInto(numbers: string): string;
    splitFrom(number: string): string;
    mergedInto(number: string): string;
    mergedFrom(numbers: string): string;
  };
  /** A card's age of the promise in days (PBI-09 criterion 4). */
  promisedAgo(days: number): string;
  /** The status and due date of a matter being edited: changed only with a reason. */
  readonly locked: {
    readonly title: string;
    readonly hint: string;
  };
  readonly form: {
    readonly createTitle: string;
    readonly editTitle: string;
    readonly save: string;
    readonly cancel: string;
    readonly choose: string;
    /** Beside the number of a new matter: it is given on save. */
    readonly numberHint: string;
    readonly sourceHint: string;
    readonly sourceUnknown: string;
    readonly followUpHint: string;
    /** No contact or no community exists yet. */
    readonly noContacts: string;
    readonly noCommunities: string;
  };
  /** The history of a matter and its status change (PBI-08, PBI-12). */
  readonly history: {
    readonly show: string;
    readonly hide: string;
    showLabel(name: string): string;
    readonly title: string;
    readonly loading: string;
    readonly empty: string;
    readonly escalation: {
      readonly heading: string;
      readonly actions: Readonly<Record<"weekly_approval" | "acute_approval" | "pause", string>>;
      resumeOn(day: string): string;
    };
    readonly kinds: Readonly<Record<EntryKind, string>>;
    readonly board: string;
    readonly unknownDay: string;
    /** An entry's line under its text: kind, who, source, when recorded. */
    meta(kind: string, actor: string, source: string | undefined, recorded: string): string;
    statusTo(status: string): string;
    readonly corrected: string;
    correction(of: string): string;
    readonly unreadable: string;
    readonly add: string;
    readonly addTitle: string;
    readonly kind: string;
    readonly text: string;
    readonly day: string;
    readonly dayHint: string;
    readonly actor: string;
    readonly source: string;
    readonly corrects: string;
    readonly noCorrection: string;
    readonly save: string;
    readonly change: string;
    readonly changeTitle: string;
    readonly to: string;
    readonly reason: string;
    readonly reasonHint: string;
    readonly sourceForClosing: string;
    readonly doneOn: string;
    readonly apply: string;
    readonly cancel: string;
    readonly entryIssues: Readonly<Record<EntryIssue, string>>;
    readonly statusIssues: Readonly<Record<StatusChangeIssue, string>>;
    readonly changeDue: string;
    readonly dueTitle: string;
    readonly dueOn: string;
    readonly dueOnHint: string;
    readonly dueReasonHint: string;
    readonly dueApply: string;
    previous(day: string): string;
    readonly previousNone: string;
    readonly dueIssues: Readonly<Record<DueChangeIssue, string>>;
    /** Split and merge (PBI-06, PBI-07). */
    readonly split: string;
    readonly splitTitle: string;
    splitPart(n: number): string;
    readonly addPart: string;
    removePart(n: number): string;
    readonly splitHint: string;
    readonly splitApply: string;
    readonly merge: string;
    readonly mergeTitle: string;
    readonly mergeWith: string;
    readonly mergeHint: string;
    readonly noCandidates: string;
    readonly noConflicts: string;
    readonly keepTarget: string;
    readonly takeDuplicate: string;
    readonly mergeApply: string;
    readonly emptyValue: string;
    readonly splitIssues: Readonly<Record<SplitIssue["code"], string>>;
    readonly mergeIssues: Readonly<Record<MergeIssue, string>>;
    related(numbers: string): string;
  };
  /** The to-dos (PBI-10). */
  readonly todos: TodosCatalog;
  /** The sources (PBI-11). */
  readonly sources: SourcesCatalog;
  readonly reactions: ReactionsCatalog;
  readonly privateContent: PrivateContentCatalog;
  readonly missing: Partial<Readonly<Record<MatterKey, string>>>;
  readonly issues: IssueSentences<MatterFieldIssue>;
  readonly errors: {
    readonly invalid: Text;
    readonly invalidEntry: Text;
    readonly invalidStatusChange: Text;
    readonly invalidDueChange: Text;
    readonly invalidSplit: Text;
    readonly invalidMerge: Text;
    readonly invalidUrgency: Readonly<Record<"field" | "scope" | "stale", Text>>;
    readonly invalidPortalReview: Readonly<Record<"scope" | "stale", Text>>;
  };
};
