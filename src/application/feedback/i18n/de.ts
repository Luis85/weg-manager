import type { FeedbackCatalog } from "./catalog";

export const feedbackDe: FeedbackCatalog = {
  title: "Produktfeedback",
  help: "Halte eine Beobachtung lokal fest und beurteile sie in einer späteren Version erneut.",
  open: "Produktfeedback öffnen",
  loading: "Produktfeedback wird geladen …",
  empty: "Du hast noch kein Produktfeedback erfasst.",
  add: "Produktfeedback erfassen",
  edit: "Beobachtung bearbeiten",
  cancel: "Abbrechen",
  save: "Speichern",
  linkHelp: "Füge hier nach einer manuellen Meldung ihren Link ein.",
  readOnly: "Diese Notiz ist schreibgeschützt.",
  fields: {
    flow: "Betroffener Ablauf",
    observation: "Beobachtung",
    expectation: "Erwartung",
    impact: "Auswirkung",
    version: "Version der Beobachtung",
    external_ref: "Link zur eingereichten Meldung",
    reassessments: "Erneute Beurteilungen",
  },
  issues: {
    "feedback.flow": () => "Gib den Ablauf in einer Zeile mit höchstens 160 Zeichen an.",
    "feedback.text": () => "Gib einen Text mit höchstens 4.000 Zeichen ein.",
    "feedback.version": () => "Gib die Version in einer Zeile mit höchstens 80 Zeichen an.",
    "feedback.link": () => "Gib einen vollständigen HTTP- oder HTTPS-Link ohne Zugangsdaten ein.",
    "feedback.reassessments": () => "Prüfe die gespeicherten Beurteilungen in der Notiz.",
  },
  reassessment: {
    title: "Erneute Beurteilung",
    version: "Neu geprüfte Version",
    text: "Ergebnis der erneuten Beurteilung",
    save: "Beurteilung ergänzen",
    saved: "Beurteilung ergänzt.",
  },
  handoff: {
    title: "Bericht zur Weitergabe",
    detail:
      "Beschreibe Ablauf, Beobachtung, Erwartung und Auswirkung mit neutralen Beispielen. Prüfe den Text auf Namen, Akteninhalte und interne Bewertungen, bevor du ihn kopierst.",
    draft: "Bereinigter Bericht",
    showPreview: "Vorschau erstellen",
    preview: "Vorschau des Berichts",
    approval: "Ich habe diesen Text für die externe Weitergabe geprüft.",
    copy: "Geprüften Bericht kopieren",
    copied: "Bericht in die Zwischenablage kopiert.",
  },
  errors: {
    record: { title: "Produktfeedback ist unvollständig", detail: "Prüfe die markierten Felder." },
    reassessment: {
      field: {
        title: "Beurteilung ist unvollständig",
        detail: "Ergänze die geprüfte Version und einen Text mit höchstens 4.000 Zeichen.",
      },
      history: {
        title: "Gespeicherte Beurteilungen sind nicht lesbar",
        detail: "Prüfe die Notiz in Obsidian, bevor du eine weitere Beurteilung ergänzt.",
      },
    },
    handoff: {
      draft: {
        title: "Der bereinigte Bericht fehlt oder ist zu lang",
        detail: "Gib einen Bericht mit höchstens 4.000 Zeichen ein.",
      },
      unreviewed: {
        title: "Diese Fassung ist nicht geprüft",
        detail: "Prüfe die aktuelle Vorschau und bestätige sie vor dem Kopieren.",
      },
    },
  },
};
