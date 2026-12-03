import type { chatEn } from "./en";

export const chatDe: typeof chatEn = {
  title: "KI-Chat",
  help: "Bereite eine Frage vor und prüfe die vorgesehenen Auszüge aus deinem Vault.",
  open: "KI-Chat öffnen",
  unavailable:
    "Die Chat-Laufzeit ist nicht verfügbar. Du kannst einen Entwurf mit Kontextvorschau vorbereiten.",
  subscription: "Die Abo-Laufzeit ist verfügbar.",
  runtimeCheck: {
    title: "Laufzeitstatus",
    check: "Claude Code lokal prüfen",
    pending: "Laufzeitstatus wird gelesen …",
    version: (version) => `Version ${version}`,
    billing: "Die Abrechnung bleibt ungeprüft.",
    states: {
      "not-supported": "Die Laufzeitprüfung ist hier nicht verfügbar.",
      "not-found":
        "Keine lokale Laufzeit gefunden. Prüfe die Installation und ob Obsidian sie erreichen kann.",
      failed:
        "Der Laufzeitstatus konnte nicht gelesen werden. Prüfe die Installation und versuche es erneut.",
    },
    auth: {
      "subscription-login": "Abo-Anmeldung erkannt.",
      "signed-out": "Keine Anmeldung erkannt. Melde dich in Claude Code an.",
      "different-login": "Andere Anmeldung oder Zugangskonfiguration erkannt.",
      expired: "Die gemeldete Anmeldung ist abgelaufen. Melde dich in Claude Code erneut an.",
      unknown: "Der Anmeldestatus bleibt unklar.",
    },
  },
  chooseCommunity: "Wähle in der Navigation eine Gemeinschaft, um eine Frage vorzubereiten.",
  prompt: "Frage",
  invalidPrompt: "Gib eine Frage mit bis zu 4.000 Zeichen ein.",
  context: "Auszüge einbeziehen",
  emptyContext: "In dieser Gemeinschaft sind keine geeigneten Auszüge vorhanden.",
  scope: "Gemeinschaft",
  review: "Frage prüfen",
  reviewTitle: "Vorschau vor dem Senden",
  reviewContext: "Ausgewählte Auszüge",
  reviewHistory: "Frühere Nachrichten in dieser Anfrage",
  cancelReview: "Vorschau schließen",
  send: "Geprüfte Frage senden",
  stop: "Antwort stoppen",
  running: "Warte auf die Antwort …",
  history: "Gespräch",
  save: "Gespräch als Markdown speichern",
  saved: "Das Gespräch ist im Vault gespeichert.",
  reset: "Neues Gespräch beginnen",
  unsaved: "In diesem Gespräch gibt es ungespeicherte Nachrichten.",
  discard: "Dieses Gespräch verwerfen",
  keep: "Dieses Gespräch behalten",
  full: "Das Gespräch umfasst zehn Fragen. Beginne ein neues Gespräch, um weiterzufragen.",
  issues: {
    limit:
      "Die Laufzeit meldet ein Nutzungslimit. Deine Frage und eine mögliche Teilantwort bleiben hier sichtbar.",
    network: "Die Verbindung wurde unterbrochen. Du kannst deine Frage erneut prüfen.",
    unavailable:
      "Die Laufzeit ist gerade nicht verfügbar. Du kannst deine Frage weiter bearbeiten.",
  },
  transcript: {
    title: "KI-Gespräch",
    prompt: "Frage",
    answer: "Antwort",
    context: "Notizbezüge",
    status: { completed: "Abgeschlossen", cancelled: "Abgebrochen", failed: "Fehlgeschlagen" },
  },
};
