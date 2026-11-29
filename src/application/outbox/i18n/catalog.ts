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
  readonly errors: Readonly<
    Record<"occasion" | "selection" | "scope" | "stale" | "attachment" | "missing-text", Text>
  >;
};
