import type { RetentionReason } from "../../../domain/matters";

type Text = { readonly title: string; readonly detail: string };

export type PrivateContentCatalog = {
  readonly open: Readonly<Record<"source-text" | "history-text" | "original", string>>;
  readonly title: string;
  readonly description: string;
  readonly loading: string;
  readonly cancel: string;
  readonly choose: string;
  readonly text: string;
  readonly textHint: string;
  readonly selection: string;
  readonly original: string;
  readonly references: string;
  readonly noReferences: string;
  readonly kinds: Readonly<Record<"reference" | "copy" | "unsupported", string>>;
  readonly trashWarning: string;
  readonly copyWarning: string;
  readonly blocked: string;
  readonly decision: string;
  readonly reason: string;
  readonly decisions: Readonly<Record<"retain" | "remove", string>>;
  readonly reasons: Readonly<Record<RetentionReason, string>>;
  readonly confirmation: Readonly<Record<"retain" | "remove", string>>;
  readonly save: Readonly<Record<"retain" | "remove", string>>;
  readonly saved: string;
  readonly issues: Readonly<Record<"decision" | "reason" | "confirmation", string>>;
  readonly errors: Readonly<Record<"invalid" | "stale" | "blocked" | "history" | "recovery", Text>>;
  readonly targets: Readonly<Record<"source-text" | "history-text" | "original", string>>;
  audit(target: string, decision: string, day: string, reason: string): string;
  removedOriginals(count: number): string;
};

export const privateContentDe: PrivateContentCatalog = {
  open: {
    "source-text": "Private Stellen im Quelltext prüfen",
    "history-text": "Private Stellen im Eintrag prüfen",
    original: "Aufbewahrung der Anlage prüfen",
  },
  title: "Aufbewahrung prüfen",
  description: "Entscheide, ob der gewählte Inhalt aufbewahrt oder entfernt werden soll.",
  loading: "Auswahl und Verweise werden geprüft …",
  cancel: "Abbrechen",
  choose: "Bitte wählen",
  text: "Aktueller Text",
  textHint: "Markiere im Text genau die Stelle, die du entfernen möchtest.",
  selection: "Ausgewählte Stelle",
  original: "Ausgewählte Anlage",
  references: "Betroffene Verweise und bekannte Ausgaben",
  noReferences: "Keine weiteren Verweise oder Ausgaben erkannt.",
  kinds: {
    reference: "Betroffener Verweis",
    copy: "Gespeicherte Ausgabe separat prüfen",
    unsupported: "Verweis manuell prüfen",
  },
  trashWarning:
    "Eine entfernte Anlage kommt in den Papierkorb des Vaults. Dort bleibt eine wiederherstellbare Kopie.",
  copyWarning: "Prüfe vorhandene Exporte und Sicherungen separat auf Kopien des Inhalts.",
  blocked: "Mindestens ein erkannter Verweis lässt sich nicht sicher bereinigen.",
  decision: "Entscheidung",
  reason: "Grundkategorie",
  decisions: { retain: "Aufbewahren", remove: "Entfernen" },
  reasons: {
    unnecessary: "Nicht mehr benötigt",
    incorrect: "Fehlerhafter Inhalt",
    required: "Aufbewahrung erforderlich",
    other: "Anderer Grund",
  },
  confirmation: {
    retain: "Ich bestätige, dass der Inhalt aufbewahrt werden soll.",
    remove: "Ich bestätige, dass die Auswahl entfernt werden soll.",
  },
  save: { retain: "Aufbewahrung festhalten", remove: "Auswahl entfernen" },
  saved: "Aufbewahrungsentscheidung gespeichert.",
  issues: {
    decision: "Wähle, ob der Inhalt aufbewahrt oder entfernt werden soll.",
    reason: "Wähle eine Grundkategorie.",
    confirmation: "Bestätige deine Entscheidung.",
  },
  errors: {
    invalid: {
      title: "Die Aufbewahrungsentscheidung ist unvollständig.",
      detail: "Prüfe die Auswahl und bestätige die Entscheidung mit einer Grundkategorie.",
    },
    stale: {
      title: "Die Auswahl hat sich geändert.",
      detail: "Schließe den Dialog und prüfe die aktuelle Fassung erneut.",
    },
    blocked: {
      title: "Ein Verweis lässt sich nicht sicher bereinigen.",
      detail: "Prüfe die betroffenen Stellen und öffne die Auswahl erneut.",
    },
    history: {
      title: "Der Aufbewahrungsvermerk lässt sich nicht ergänzen.",
      detail: "Prüfe die vorhandenen Vermerke in der Notiz und versuche es erneut.",
    },
    recovery: {
      title: "Die ursprünglichen Verweise konnten nicht vollständig wiederhergestellt werden.",
      detail: "Prüfe das Original und die angezeigten Vault-Notizen, bevor du es erneut versuchst.",
    },
  },
  targets: { "source-text": "Quelltext", "history-text": "Verlaufseintrag", original: "Anlage" },
  audit: (target, decision, day, reason) => `${target} · ${decision} · ${day} · ${reason}`,
  removedOriginals: (count) => (count === 1 ? "Eine Anlage entfernt" : `${count} Anlagen entfernt`),
};

export const privateContentEn: PrivateContentCatalog = {
  open: {
    "source-text": "Review private text in the source",
    "history-text": "Review private text in the entry",
    original: "Review attachment retention",
  },
  title: "Review retention",
  description: "Decide whether to keep or remove the selected content.",
  loading: "Checking the selection and its references…",
  cancel: "Cancel",
  choose: "Choose one",
  text: "Current text",
  textHint: "Highlight the exact part of the text you want to remove.",
  selection: "Selected text",
  original: "Selected attachment",
  references: "Affected references and known outputs",
  noReferences: "No further references or outputs were found.",
  kinds: {
    reference: "Affected reference",
    copy: "Check saved output separately",
    unsupported: "Check reference manually",
  },
  trashWarning: "The file goes to the vault trash, where a recoverable copy remains.",
  copyWarning: "Check existing exports and backups separately for copies of this content.",
  blocked: "At least one reference cannot be updated safely.",
  decision: "Decision",
  reason: "Reason category",
  decisions: { retain: "Keep", remove: "Remove" },
  reasons: {
    unnecessary: "No longer needed",
    incorrect: "Incorrect content",
    required: "Retention required",
    other: "Other reason",
  },
  confirmation: {
    retain: "I confirm keeping this content.",
    remove: "I confirm removing the selection.",
  },
  save: { retain: "Record retention", remove: "Remove selection" },
  saved: "Retention decision saved.",
  issues: {
    decision: "Choose whether to keep or remove this content.",
    reason: "Choose a reason category.",
    confirmation: "Confirm your decision.",
  },
  errors: {
    invalid: {
      title: "The retention decision is incomplete.",
      detail: "Check the selection and confirm the decision with a reason category.",
    },
    stale: {
      title: "The selection has changed.",
      detail: "Close the dialog and review the current version.",
    },
    blocked: {
      title: "A reference cannot be updated safely.",
      detail: "Check the affected items and reopen the selection.",
    },
    history: {
      title: "The retention record cannot be updated.",
      detail: "Check the existing retention entries in the note and try again.",
    },
    recovery: {
      title: "Some original references could not be restored.",
      detail: "Check the original and the listed vault notes before trying again.",
    },
  },
  targets: {
    "source-text": "Source text",
    "history-text": "History entry",
    original: "Attachment",
  },
  audit: (target, decision, day, reason) => `${target} · ${decision} · ${day} · ${reason}`,
  removedOriginals: (count) =>
    count === 1 ? "One attachment removed" : `${count} attachments removed`,
};
