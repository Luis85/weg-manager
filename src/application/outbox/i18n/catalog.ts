type Text = { readonly title: string; readonly detail: string };

export type OutboxCatalog = {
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
    Record<"occasion" | "selection" | "scope" | "stale" | "attachment" | "missing-text", Text>
  >;
};
