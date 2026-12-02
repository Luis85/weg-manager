import type {
  FieldIssue,
  KindIssueCode,
  MissingReference,
  NoteNameIssue,
  RecordIssue,
  UnindexedIssue,
  WriteRefusal,
} from "../../../domain/notes";
import type { WorkspaceRestoreReason } from "../errors";
import type { KeyedIssue } from "../record-list";

type Text = { readonly title: string; readonly detail: string };

/** One sentence per issue of a note as a whole; the issue's data fills the parameters. */
type RecordIssueTexts = {
  readonly [Code in RecordIssue["code"]]: (issue: Extract<RecordIssue, { code: Code }>) => string;
};

/**
 * One sentence per issue of a field, with the field's label: labels belong to the feature's
 * catalog, so the feature hands its label in.
 */
type FieldIssueTexts = { readonly [Code in FieldIssue["code"]]: (label: string) => string };

/** One sentence per issue between a reference and its target, with the issue's data and the label. */
type ReferenceIssueTexts = {
  readonly [Code in MissingReference["code"]]: (issue: MissingReference, label: string) => string;
};

/** One sentence per reason why a note belongs to no known type; the issue's data fills it. */
type UnindexedIssueTexts = {
  readonly [Code in UnindexedIssue["code"]]: (
    issue: Extract<UnindexedIssue, { code: Code }>,
  ) => string;
};

/** The issue of `Code`: with its data, or (a code that carries none) just its key and code. */
type IssueOf<Issue extends KeyedIssue, Code extends string> = [
  Extract<Issue, { readonly code: Code }>,
] extends [never]
  ? { readonly key: Issue["key"]; readonly code: Code }
  : Extract<Issue, { readonly code: Code }>;

/**
 * One sentence per code of a feature's field issues, filled with the issue's data and the field's
 * label: every code but `field.missing`, the field kinds' codes and `reference.missing`, which the
 * notes catalog words.
 */
export type IssueSentences<Issue extends KeyedIssue> = {
  readonly [
    Code in Exclude<Issue["code"], "field.missing" | KindIssueCode | MissingReference["code"]>
  ]: (issue: IssueOf<Issue, Code>, label: string) => string;
};

/**
 * The texts that word a feature's record issues, in its part of the catalog: the label of each
 * field, what a missing field asks for (else the notes catalog's sentence), and one sentence per
 * code of its own (`describeRecordIssue`).
 */
export type RecordTexts<Issue extends KeyedIssue> = {
  readonly fields: Readonly<Record<Issue["key"], string>>;
  readonly missing?: Partial<Readonly<Record<Issue["key"], string>>>;
  readonly issues: IssueSentences<Issue>;
};

/**
 * Every text of the notes module the user sees, for one language: the module's part of the app's
 * `Catalog` (`src/application/messages.ts`). Both languages are typed against it.
 */
export type NotesCatalog = {
  readonly fileContracts: {
    readonly title: string;
    readonly detail: string;
    readonly save: string;
    readonly saving: string;
    readonly saved: string;
  };
  readonly errors: {
    readonly notFound: Text;
    readonly pathTaken: Text;
    readonly invalidName: {
      readonly title: string;
      readonly detail: Readonly<Record<NoteNameIssue, string>>;
    };
    readonly unreadable: Text;
    readonly write: Text;
    readonly trash: Text;
    readonly open: Text;
    /** A moved file was copied into the vault, but its original could not be removed. */
    readonly localRemove: Text;
    readonly editConflict: Text;
    readonly writeRefused: {
      readonly title: string;
      readonly detail: Readonly<Record<WriteRefusal, string>>;
    };
    readonly indexRead: Text;
    readonly invalidArchive: Text;
    readonly emptyBackup: Text;
    readonly changedBackup: Text;
    readonly workspaceRestore: {
      readonly title: string;
      readonly detail: Readonly<Record<WorkspaceRestoreReason, string>>;
    };
  };
  /** The action that opens a note in another Obsidian tab, and its accessible name. */
  readonly openNote: { readonly label: string; labelFor(name: string): string };
  /** The per-field choice after an outside edit (ADR 0007). */
  readonly conflict: {
    readonly title: string;
    readonly detail: string;
    loaded(value: string): string;
    mine(value: string): string;
    theirs(value: string): string;
    readonly apply: string;
    /** How an unset value (and an empty list) is shown. */
    readonly empty: string;
    /** How a checkbox's value is shown: ticked, not ticked. */
    readonly checked: string;
    readonly unchecked: string;
  };
  /** The dialog that asks before a record goes to the trash; its title is the feature's. */
  readonly deletion: {
    detail(name: string): string;
    readonly confirm: string;
    readonly cancel: string;
  };
  /**
   * The question before a record's form closes with unsaved input (PBI-72): discard it, or keep
   * editing, the safe choice.
   */
  readonly discard: {
    readonly title: string;
    readonly detail: string;
    readonly confirm: string;
    readonly keep: string;
  };
  /**
   * The settings section of the notes the plugin cannot read or assign to a record type
   * (glossary: data issues): its name in the navigation and as its heading.
   */
  readonly backup: {
    readonly title: string;
    readonly intro: string;
    readonly scope: string;
    readonly preview: string;
    readonly loading: string;
    selection(root: string, count: number): string;
    readonly files: string;
    readonly missing: string;
    readonly empty: string;
    readonly save: string;
    readonly saveIncomplete: string;
    readonly saved: string;
  };
  readonly restore: {
    readonly title: string;
    readonly chooseFile: string;
    readonly targetHint: string;
    readonly preview: string;
    readonly reading: string;
    readonly applying: string;
    readonly root: string;
    readonly createdOn: string;
    readonly total: string;
    readonly present: string;
    readonly pending: string;
    readonly missing: string;
    readonly confirm: string;
    readonly confirmIncomplete: string;
    readonly apply: string;
    done(count: number): string;
  };
  readonly dataIssues: {
    readonly title: string;
    readonly intro: string;
    readonly loading: string;
    /** There are none. */
    readonly none: string;
    /** The heading of their list: WEG Manager notes that are no record. */
    readonly otherNotes: string;
    /** The badge's number in words, for screen readers. */
    count(notes: number): string;
  };
  /** The notices that confirm a record's write (handoff: Toast, only for short-lived success). */
  readonly notices: {
    created(name: string): string;
    saved(name: string): string;
    deleted(name: string): string;
  };
  readonly recordIssues: RecordIssueTexts;
  readonly fieldIssues: FieldIssueTexts;
  readonly referenceIssues: ReferenceIssueTexts;
  readonly unindexedIssues: UnindexedIssueTexts;
};
