type UserMessage = { readonly title: string; readonly detail: string };

export type OutputCatalog = {
  readonly open: string;
  readonly loading: string;
  readonly chooseRecipient: string;
  readonly matters: string;
  readonly sections: string;
  readonly noSections: string;
  readonly attachments: string;
  readonly noAttachments: string;
  readonly preview: string;
  readonly previewText: string;
  readonly selectedAttachments: string;
  readonly noSelectedAttachments: string;
  readonly confirm: string;
  readonly save: string;
  readonly saved: string;
  readonly copy: string;
  readonly copied: string;
  readonly reload: string;
  readonly handoff: {
    readonly savedOutputs: string;
    readonly loading: string;
    readonly empty: string;
    readonly save: string;
    readonly saved: string;
    readonly download: string;
    readonly context: Readonly<Record<"manager" | "owners" | "deputy", string>>;
  };
  readonly labels: {
    readonly title: string;
    readonly community: string;
    readonly recipient: string;
    readonly asOf: string;
    readonly owners: string;
    readonly manager: string;
    readonly deputy: string;
    readonly status: string;
    readonly due: string;
    readonly nextStep: string;
    readonly sourceText: string;
    readonly assessment: string;
  };
  readonly errors: Readonly<
    Record<"selection" | "scope" | "stale" | "unreviewed" | "attachment", UserMessage>
  >;
};

export const outputDe: OutputCatalog = {
  open: "Sachstand ausgeben",
  loading: "Auswahl wird geladen …",
  chooseRecipient: "Empfänger wählen",
  matters: "Vorgänge",
  sections: "Textabschnitte auswählen",
  noSections: "Für diese Auswahl sind keine Textabschnitte verfügbar.",
  attachments: "Anlagen auswählen",
  noAttachments: "Für diese Auswahl sind keine freigegebenen Anlagen verfügbar.",
  preview: "Vorschau prüfen",
  previewText: "Ausgabetext",
  selectedAttachments: "Ausgewählte Anlagen",
  noSelectedAttachments: "Keine Anlagen ausgewählt.",
  confirm: "Ich habe diesen Text und die ausgewählten Anlagen für diesen Empfänger geprüft.",
  save: "Geprüften Ausgabestand speichern",
  saved: "Ausgabestand gespeichert.",
  copy: "Ausgabetext kopieren",
  copied: "Ausgabetext kopiert.",
  reload: "Auswahl neu laden",
  handoff: {
    savedOutputs: "Gespeicherte Ausgabestände",
    loading: "Gespeicherte Ausgabestände werden geladen …",
    empty: "Für diesen Vorgang gibt es noch keinen gespeicherten Ausgabestand.",
    save: "Übergabepaket als ZIP speichern",
    saved: "Übergabepaket gespeichert.",
    download: "ZIP-Datei herunterladen",
    context: {
      manager: "Externe Ausgabe an die Verwaltung",
      owners: "Externe Ausgabe an den Eigentümerkreis",
      deputy: "Interne Vertretung",
    },
  },
  labels: {
    title: "Sachstand",
    community: "Gemeinschaft",
    recipient: "Empfänger",
    asOf: "Stand",
    owners: "Eigentümerkreis",
    manager: "Verwaltung",
    deputy: "Vertretung",
    status: "Sachstand",
    due: "Belegte Frist",
    nextStep: "Nächster Schritt",
    sourceText: "Geprüfter Quelltext",
    assessment: "Interne Bewertung",
  },
  errors: {
    selection: {
      title: "Die Auswahl ist unvollständig",
      detail: "Wähle einen Empfänger und mindestens einen Textabschnitt oder eine Anlage.",
    },
    scope: {
      title: "Die Auswahl passt nicht zur Gemeinschaft",
      detail: "Lade die Auswahl neu und prüfe Empfänger und Vorgänge.",
    },
    stale: {
      title: "Die Vorschau ist überholt",
      detail: "Lade die Auswahl neu und prüfe die aktuelle Fassung.",
    },
    unreviewed: {
      title: "Die Vorschau ist ungeprüft",
      detail: "Bestätige die aktuelle Fassung für den gewählten Empfänger.",
    },
    attachment: {
      title: "Eine ausgewählte Anlage fehlt oder hat sich geändert",
      detail:
        "Lade die Auswahl neu und bestätige eine aktuelle Vorschau, um das Paket zu speichern.",
    },
  },
};

export const outputEn: OutputCatalog = {
  open: "Share status",
  loading: "Loading options …",
  chooseRecipient: "Choose a recipient",
  matters: "Cases",
  sections: "Select text sections",
  noSections: "No text sections are available for this selection.",
  attachments: "Select attachments",
  noAttachments: "No approved attachments are available for this selection.",
  preview: "Review preview",
  previewText: "Output text",
  selectedAttachments: "Selected attachments",
  noSelectedAttachments: "No attachments selected.",
  confirm: "I have reviewed this text and the selected attachments for this recipient.",
  save: "Save reviewed output",
  saved: "Reviewed output saved.",
  copy: "Copy output text",
  copied: "Output text copied.",
  reload: "Reload options",
  handoff: {
    savedOutputs: "Saved outputs",
    loading: "Loading saved outputs …",
    empty: "There is no saved output for this case yet.",
    save: "Save handoff package as ZIP",
    saved: "Handoff package saved.",
    download: "Download ZIP file",
    context: {
      manager: "External output for management",
      owners: "External output for owners",
      deputy: "Internal deputy handoff",
    },
  },
  labels: {
    title: "Status report",
    community: "Community",
    recipient: "Recipient",
    asOf: "As of",
    owners: "Owners",
    manager: "Management",
    deputy: "Deputy",
    status: "Status",
    due: "Confirmed deadline",
    nextStep: "Next step",
    sourceText: "Reviewed source text",
    assessment: "Internal assessment",
  },
  errors: {
    selection: {
      title: "The selection is incomplete",
      detail: "Choose a recipient and at least one text section or attachment.",
    },
    scope: {
      title: "The selection does not match the community",
      detail: "Reload the options and check the recipient and cases.",
    },
    stale: {
      title: "The preview is out of date",
      detail: "Reload the options and review the current version.",
    },
    unreviewed: {
      title: "The preview needs review",
      detail: "Confirm the current version for the selected recipient.",
    },
    attachment: {
      title: "A selected attachment is missing or has changed",
      detail: "Reload the options and confirm a current preview to save the package.",
    },
  },
};
