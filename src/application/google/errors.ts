import { Schema } from "effect";
import type { UserMessage } from "../shell";

export class GooglePilotError extends Schema.TaggedError<GooglePilotError>()("GooglePilotError", {
  reason: Schema.Literals([
    "configuration",
    "denied",
    "timeout",
    "aborted",
    "unavailable",
    "identity",
    "permissions",
    "fields",
    "review",
    "attachment",
    "unresolved",
    "journal",
  ]),
}) {}

type Reason = GooglePilotError["reason"];
export const googleError = (reason: Reason) => new GooglePilotError({ reason });

const english: Record<Reason, string> = {
  configuration: "Set up the two pilot credentials in Obsidian Secrets.",
  denied: "Google declined access. Check the pilot account and approve the selected services.",
  timeout: "The sign-in timed out. Start it again in Obsidian.",
  aborted: "Sign-in was cancelled. Start it again when ready.",
  unavailable: "The Google pilot is unavailable. Use the existing manual workflow.",
  identity: "Google did not verify the account. Sign in with an approved test account.",
  permissions: "The service is not authorised. Connect an account with the selected service.",
  fields: "Check the addresses, subject, document and language selection.",
  review: "The account or source has changed. Open and review a new preview.",
  attachment:
    "A file exceeds the pilot limit or lacks current disclosure evidence. Review the selection.",
  unresolved:
    "A previous outcome is unclear. Check it in Google and record the result before sending again.",
  journal:
    "The attempt could not be verified. Open the Google activity and check the vault record.",
};
const german: Record<Reason, string> = {
  configuration: "Hinterlege die beiden Pilot-Zugangsdaten in Obsidian Secrets.",
  denied:
    "Google hat den Zugriff verweigert. Prüfe das Pilotkonto und bestätige die gewählten Dienste.",
  timeout: "Die Anmeldezeit ist abgelaufen. Starte die Anmeldung erneut in Obsidian.",
  aborted: "Die Anmeldung wurde abgebrochen. Starte sie bei Bedarf erneut.",
  unavailable: "Der Google-Pilot ist gerade nicht verfügbar. Nutze den manuellen Ablauf.",
  identity:
    "Google hat das Konto nicht bestätigt. Melde dich mit einem freigegebenen Testkonto an.",
  permissions: "Der Dienst ist nicht freigegeben. Verbinde ein Konto für diesen Dienst.",
  fields: "Prüfe Adressen, Betreff, Dokument- und Sprachauswahl.",
  review: "Konto oder Grundlage hat sich geändert. Öffne und prüfe eine neue Vorschau.",
  attachment:
    "Eine Datei ist zu groß oder hat keinen aktuellen Freigabebeleg. Prüfe deine Auswahl.",
  unresolved:
    "Ein früherer Ausgang ist unklar. Prüfe ihn in Google und halte ihn vor einem erneuten Versand fest.",
  journal:
    "Der Versuch ließ sich nicht verifizieren. Öffne die Google-Aktivitäten und prüfe die Notiz.",
};

const texts = (title: string, byReason: Record<Reason, string>) => ({
  title,
  byReason,
});
export const googleErrorsEn = texts("Google pilot", english);
export const googleErrorsDe = texts("Google-Pilot", german);
export const describeGoogleError = (
  error: GooglePilotError,
  catalog: {
    readonly errors: typeof googleErrorsEn;
  },
): UserMessage => ({
  severity: "warning",
  title: catalog.errors.title,
  detail: catalog.errors.byReason[error.reason],
});
