import type { AgendaCatalog } from "./agenda";
import type { OutputCatalog } from "./output";
import type { QuarterlyCatalog } from "./quarterly";

type Text = { readonly title: string; readonly detail: string };

export type OutboxCatalog = {
  readonly agenda: AgendaCatalog;
  readonly output: OutputCatalog;
  readonly quarterly: QuarterlyCatalog;
  readonly route: string;
  readonly suggestions: string;
  readonly noSuggestions: string;
  readonly bundles: string;
  readonly noBundles: string;
  readonly loading: string;
  readonly build: string;
  readonly compose: string;
  readonly occasion: string;
  readonly drafts: string;
  readonly originals: string;
  readonly noOriginals: string;
  readonly preview: string;
  readonly review: string;
  readonly read: string;
  readonly hide: string;
  readonly save: string;
  readonly cancel: string;
  readonly attachments: string;
  readonly originalPaths: string;
  readonly noAttachments: string;
  readonly removedAttachments: (count: number) => string;
  readonly disclosureTitle: string;
  readonly disclosureLoading: string;
  readonly disclosureUnavailable: string;
  readonly noEligibleAttachments: string;
  readonly disclosureReasons: Readonly<
    Record<"unreviewed" | "private" | "internal" | "stale", string>
  >;
  readonly copy: string;
  readonly copyAttachments: string;
  readonly copied: string;
  readonly attachmentsCopied: string;
  readonly recipient: string;
  readonly community: string;
  readonly language: string;
  readonly unknownCommunity: string;
  readonly unknownRecipient: string;
  readonly readOnly: string;
  readonly occasionIssue: string;
  readonly selectionIssue: string;
  buildFor(community: string, recipient: string): string;
  openOriginal(name: string): string;
  readonly languages: Readonly<Record<"de" | "en", string>>;
  readonly escalationDecision: {
    readonly errors: Readonly<
      Record<"field" | "scope" | "stale" | "ineligible" | "unreviewed" | "paused", Text>
    >;
  };
  readonly escalation: {
    readonly errors: Readonly<Record<"field" | "scope" | "stale" | "duplicate", Text>>;
  };
  readonly dispatch: {
    readonly section: string;
    readonly empty: string;
    readonly record: string;
    readonly resend: string;
    readonly duplicateHint: string;
    readonly formTitle: string;
    readonly scopeNote: string;
    readonly date: string;
    readonly channel: string;
    readonly chooseChannel: string;
    readonly recipient: string;
    readonly distribution: string;
    readonly language: string;
    readonly chooseLanguage: string;
    readonly both: string;
    readonly reference: string;
    readonly comment: string;
    readonly save: string;
    readonly open: string;
    readonly hide: string;
    readonly correct: string;
    readonly correctionTitle: string;
    readonly correctionScope: string;
    readonly correctionRemark: string;
    readonly correctionSave: string;
    readonly corrections: string;
    readonly history: string;
    readonly frozen: string;
    readonly sentText: string;
    readonly approvedAttachments: string;
    readonly resendMarker: string;
    confirmFor(recipient: string): string;
    resendFor(date: string, recipient: string): string;
    readonly channels: Readonly<Record<"mail" | "letter" | "portal" | "phone" | "other", string>>;
    readonly issues: Readonly<
      Record<
        | "date.invalid"
        | "date.future"
        | "channel.invalid"
        | "recipient.confirmation-required"
        | "recipient.invalid"
        | "versions.invalid"
        | "correction.required",
        string
      >
    >;
    readonly errors: Readonly<
      Record<"field" | "scope" | "stale" | "unreviewed" | "attachment" | "duplicate", Text>
    >;
  };
  readonly owner: {
    readonly section: string;
    readonly empty: string;
    readonly add: string;
    readonly edit: string;
    readonly title: string;
    readonly chooseCommunity: string;
    readonly association: string;
    readonly facts: string;
    readonly deadlines: string;
    readonly actions: string;
    readonly matters: string;
    readonly noMatters: string;
    readonly loadOriginals: string;
    readonly selectedOriginals: string;
    readonly noShared: string;
    readonly textDe: string;
    readonly textEn: string;
    readonly reviewHint: string;
    readonly incomplete: string;
    readonly reviewed: string;
    readonly pending: string;
    readonly save: string;
    readonly removeAttachment: string;
    readonly fieldIssue: string;
    readonly titleIssue: string;
    readonly communityIssue: string;
    reviewVersion(language: string): string;
    copyVersion(language: string): string;
    versionCopied(language: string): string;
    removeFor(path: string): string;
    readonly errors: Readonly<
      Record<"field" | "scope" | "attachment" | "stale" | "incomplete" | "unreviewed", Text>
    >;
  };
  readonly errors: Readonly<
    Record<
      "occasion" | "selection" | "scope" | "stale" | "attachment" | "disclosure" | "missing-text",
      Text
    >
  >;
};
