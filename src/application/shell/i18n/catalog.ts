import type { LogLevel, SettingsIssue, Weekday } from "../../../domain/shell";
import type { AreaHintKind } from "../area-hints";
import type { ReadOnlySettingsError } from "../errors";
import type { UserMessageAction } from "../user-messages";
import type { WeekHintStep } from "../week-hints";

/** The UI languages of the plugin. Obsidian's language picks one (ADR 0005). */
export const LANGUAGES = ["de", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The product name. It is not translated (ADR 0005); the ribbon icon's title is just this. */
export const PRODUCT_NAME = "WEG Manager";

/**
 * Where a user reports a problem with the plugin: its GitHub issues. The one place of the URL; a
 * message that asks for a report carries it as its `link`, and every renderer shows it as a link.
 */
export const ISSUES_URL = "https://github.com/Luis85/weg-manager/issues";

type Text = { readonly title: string; readonly detail: string };

/** One sentence per domain issue code; the issue's data fills the parameters. */
type IssueTexts = {
  readonly [Code in SettingsIssue["code"]]: (
    issue: Extract<SettingsIssue, { code: Code }>,
  ) => string;
};

/**
 * Every text of the shell the user sees, for one language: the shell's part of the app's `Catalog`
 * (`src/application/messages.ts`). Both languages are typed against it, so a key missing in one
 * language fails typecheck. Texts with parameters are functions.
 */
export type ShellCatalog = {
  readonly areaHints: Readonly<Record<AreaHintKind, Text>>;
  readonly weekHints: {
    readonly dismiss: string;
    readonly dismissAll: string;
    readonly steps: Readonly<Record<WeekHintStep, string>>;
  };
  /** The UI language of this catalog; the shell owns the UI-language mechanism (ADR 0005). */
  readonly language: Language;
  readonly issues: IssueTexts;
  readonly errors: {
    /**
     * A failed save. `detailAfterClose` is the text once the view that held the user's input is
     * closed, where "your input is kept" is no longer true (`forClosedView`).
     */
    readonly storage: Text & { readonly detailAfterClose: string };
    readonly readOnly: {
      readonly title: string;
      readonly detail: Readonly<Record<ReadOnlySettingsError["reason"], string>>;
    };
    readonly invalidSettings: { readonly title: string };
    readonly vaultRead: Text;
    readonly clipboard: Text;
  };
  readonly defect: { readonly title: string; detail(incidentId: string): string };
  readonly settingsReset: { readonly title: string; detail(issues: string): string };
  readonly diagnosticsCopied: Text;
  readonly help: {
    readonly title: string;
    readonly weeklyWork: {
      readonly title: string;
      readonly steps: readonly string[];
    };
    readonly send: Text;
    readonly gaps: Text & { readonly open: string };
    readonly backup: Text & { readonly restore: string; readonly open: string };
    readonly hints: Text & { readonly restored: string };
    readonly diagnostics: Text & {
      readonly preview: string;
      readonly previewLabel: string;
      readonly copy: string;
      readonly copied: string;
    };
  };
  readonly actions: Readonly<Record<UserMessageAction, string>>;
  readonly commands: {
    readonly openView: string;
    readonly copyDiagnostics: string;
    readonly resetHints: string;
  };
  readonly settingsTab: {
    /** The weekly work (PBI-13 criterion 5). */
    readonly weekStart: {
      readonly name: string;
      readonly desc: string;
      readonly labels: Readonly<Record<Weekday, string>>;
    };
    readonly weekMinutes: {
      readonly name: string;
      readonly desc: string;
      minutes(n: number): string;
    };
    readonly weekDecisions: { readonly name: string; readonly desc: string };
    readonly acuteDays: { readonly name: string; readonly desc: string; days(n: number): string };
    readonly logLevel: {
      readonly name: string;
      readonly desc: string;
      /** Dropdown labels; the stored values stay `error`, `warn`, `info`, `debug`. */
      readonly labels: Readonly<Record<LogLevel, string>>;
    };
  };
  /** The app frame's landmarks, for screen readers. */
  readonly frame: {
    readonly navigation: string;
    /** The navigation's one entry, which opens the settings screen. */
    readonly settings: string;
    readonly content: string;
    /** The view's own history (icon buttons, so these are their accessible names). */
    readonly back: string;
    readonly forward: string;
    /** The settings screen's navigation between its sections. */
    readonly settingsSections: string;
  };
  /** A route to something that no longer exists. */
  readonly notFound: { readonly title: string; readonly detail: string; readonly back: string };
};
