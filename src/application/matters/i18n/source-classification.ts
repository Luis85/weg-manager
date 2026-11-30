import type { SourceClassification, SourceClassificationIssue } from "../../../domain/matters";

type Text = { readonly title: string; readonly detail: string };

export type SourceClassificationCatalog = {
  readonly text: string;
  readonly original: string;
  readonly open: string;
  readonly correct: string;
  readonly choice: string;
  readonly choose: string;
  readonly reason: string;
  readonly save: string;
  readonly share: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly privacyNote: string;
  readonly openProof: string;
  readonly history: string;
  readonly checking: string;
  readonly classificationSaved: string;
  readonly reviewSaved: string;
  readonly statuses: Readonly<
    Record<"unclassified" | "unreviewed" | "reviewed" | "stale" | "unavailable", string>
  >;
  readonly blocked: string;
  readonly types: Readonly<Record<SourceClassification, string>>;
  change(previous: string, next: string): string;
  readonly issues: Readonly<Record<SourceClassificationIssue["code"], string>>;
  readonly errors: Readonly<Record<"field" | "scope" | "stale" | "review" | "history", Text>>;
};

export const classificationDe: SourceClassificationCatalog = {
  text: "Quelltext",
  original: "Originaldatei",
  open: "Einstufen",
  correct: "Einstufung korrigieren",
  choice: "Einstufung",
  choose: "Einstufung wählen",
  reason: "Grund der Korrektur",
  save: "Einstufung speichern",
  share: "Weitergabe prüfen",
  confirm: "Weitergabeprüfung bestätigen",
  cancel: "Abbrechen",
  privacyNote: "Prüfe den Inhalt auf vertrauliche Angaben, bevor du die Weitergabe bestätigst.",
  openProof: "Aktuelles Original zur Prüfung öffnen",
  history: "Verlauf der Einstufung",
  checking: "Einstufung wird geprüft …",
  classificationSaved: "Einstufung gespeichert.",
  reviewSaved: "Weitergabeprüfung bestätigt.",
  statuses: {
    unclassified: "Noch nicht eingestuft",
    unreviewed: "Ungeprüft für die Weitergabe",
    reviewed: "Geprüft für die Weitergabe",
    stale: "Inhalt geändert. Weitergabe erneut prüfen.",
    unavailable: "Einstufung kann nicht geprüft werden",
  },
  blocked: "Weitergabe gesperrt",
  types: {
    information: "Sachinformation",
    assessment: "Interne Bewertung",
    private: "Private Unterlage",
  },
  change: (previous, next) => `${previous} → ${next}`,
  issues: {
    "classification.invalid": "Wähle eine Einstufung.",
    "reason.required": "Gib einen Grund für die Korrektur an.",
  },
  errors: {
    field: { title: "Einstufung unvollständig", detail: "Prüfe die Angaben und speichere erneut." },
    scope: {
      title: "Quelltext oder Original nicht verfügbar",
      detail: "Prüfe die Zuordnung an der Quelle.",
    },
    stale: {
      title: "Inhalt oder Einstufung wurde geändert",
      detail: "Öffne die Prüfung erneut und lies den aktuellen Inhalt.",
    },
    review: {
      title: "Weitergabeprüfung nicht möglich",
      detail: "Prüfe die Einstufung als Sachinformation.",
    },
    history: {
      title: "Einstufungsverlauf nicht lesbar",
      detail: "Prüfe den Verlauf in der Quellennotiz.",
    },
  },
};

export const classificationEn: SourceClassificationCatalog = {
  text: "Source text",
  original: "Original file",
  open: "Classify",
  correct: "Correct classification",
  choice: "Classification",
  choose: "Choose a classification",
  reason: "Reason for correction",
  save: "Save classification",
  share: "Review for sharing",
  confirm: "Confirm sharing review",
  cancel: "Cancel",
  privacyNote: "Check the content for confidential information before confirming the review.",
  openProof: "Open the current original for review",
  history: "Classification history",
  checking: "Checking classification …",
  classificationSaved: "Classification saved.",
  reviewSaved: "Sharing review confirmed.",
  statuses: {
    unclassified: "Unclassified",
    unreviewed: "Unreviewed for sharing",
    reviewed: "Reviewed for sharing",
    stale: "Content changed. Review it again before sharing.",
    unavailable: "Classification unavailable",
  },
  blocked: "Sharing blocked",
  types: {
    information: "Factual information",
    assessment: "Internal assessment",
    private: "Private document",
  },
  change: (previous, next) => `${previous} → ${next}`,
  issues: {
    "classification.invalid": "Choose a classification.",
    "reason.required": "Enter a reason for the correction.",
  },
  errors: {
    field: { title: "Classification is incomplete", detail: "Check the details and save again." },
    scope: {
      title: "Source text or original unavailable",
      detail: "Check what is linked to the source.",
    },
    stale: {
      title: "Content or classification has changed",
      detail: "Reopen the review and read the current content.",
    },
    review: {
      title: "Sharing review unavailable",
      detail: "Check that the content is classified as factual information.",
    },
    history: {
      title: "Classification history unreadable",
      detail: "Check the history in the source note.",
    },
  },
};
