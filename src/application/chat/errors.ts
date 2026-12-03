import { Schema } from "effect";
import type { UserMessage } from "../shell";

export class ChatError extends Schema.TaggedError<ChatError>()("ChatError", {
  reason: Schema.Literals([
    "scope",
    "input",
    "stale",
    "unavailable",
    "limit",
    "network",
    "save",
    "busy",
    "pilot-approval",
    "pilot-used",
  ]),
}) {}

export const chatError = (reason: ChatError["reason"]) => new ChatError({ reason });

type Details = Record<ChatError["reason"], string>;

const en: Details = {
  scope: "The community or selected notes have changed. Check your selection.",
  input:
    "Check the prompt and selected notes. Shorten the conversation or start a new one if needed.",
  stale: "The notes changed since the preview. Open a new preview and review it.",
  unavailable: "The chat runtime is unavailable. You can still prepare and review a prompt.",
  limit: "The runtime reached a limit. Your prompt and any partial response remain in the chat.",
  network: "The runtime could not finish the answer. Check the connection before trying again.",
  save: "The conversation could not be saved. Check the selected community and try again.",
  busy: "The chat is answering another request. Try again once that answer is complete.",
  "pilot-approval": "Confirm the pilot setup and approve this synthetic request before sending.",
  "pilot-used":
    "This plugin session has already started its pilot request. Review or save the response.",
};

const de: Details = {
  scope: "Die Gemeinschaft oder die gewählten Notizen haben sich geändert. Prüfe deine Auswahl.",
  input:
    "Prüfe den Auftrag und die gewählten Notizen. Kürze bei Bedarf den Auftrag oder starte ein neues Gespräch.",
  stale: "Die Notizen haben sich seit der Vorschau geändert. Öffne und prüfe eine neue Vorschau.",
  unavailable:
    "Die Chat-Laufzeit ist gerade nicht verfügbar. Du kannst einen Auftrag vorbereiten und prüfen.",
  limit: "Die Laufzeit hat ein Limit erreicht. Dein Auftrag und die Teilantwort bleiben im Chat.",
  network:
    "Die Laufzeit konnte die Antwort nicht abschließen. Prüfe die Verbindung vor einem erneuten Versuch.",
  save: "Das Gespräch konnte nicht gespeichert werden. Prüfe die gewählte Gemeinschaft und versuche es erneut.",
  busy: "Der Chat beantwortet bereits einen Auftrag. Versuche es nach dieser Antwort erneut.",
  "pilot-approval": "Bestätige die Einrichtung des Piloten und gib diese synthetische Probe frei.",
  "pilot-used":
    "Diese Plugin-Sitzung hat ihre Probe bereits gestartet. Prüfe oder speichere die Antwort.",
};

export const chatErrorsEn = { title: "Chat", details: en };
export const chatErrorsDe = { title: "KI-Chat", details: de };

export const describeChatError = (
  { reason }: ChatError,
  { errors }: { readonly errors: typeof chatErrorsEn },
): UserMessage => ({
  severity: "warning",
  title: errors.title,
  detail: errors.details[reason],
});
