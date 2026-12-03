import type { CalendarCatalog } from "./catalog";

export const calendarDe: CalendarCatalog = {
  open: "Kalenderdatei vorbereiten",
  title: "Termin in Kalender übernehmen",
  choose: "Termin wählen",
  date: "Datum",
  dateKind: "Terminart",
  dateKinds: { due: "Fälligkeit", "follow-up": "Wiedervorlage" },
  matterLabel: (number) => `Vorgang ${number}`,
  todoLabel: (shortId) => `To-do ${shortId}`,
  addition: "Titelzusatz (optional)",
  eventTitle: "Kalendertitel",
  empty: "Für diesen Eintrag ist kein Datum für die Kalenderübernahme gespeichert.",
  loading: "Termine werden geprüft …",
  reload: "Termine neu laden",
  requiredDate: "Wähle einen Termin aus.",
  prepare: "Vorschau erstellen",
  preview: "Kalendervorschau",
  save: "ICS-Datei speichern",
  saved: (path) => `Kalenderdatei gespeichert: ${path}`,
  dateChanged:
    "Für diesen Termin gibt es einen früheren Export mit anderem Datum. Gleiche einen bereits importierten Kalendereintrag manuell ab.",
  manualImport:
    "Importiere die ICS-Datei manuell als Ganztagstermin. Änderungen am Vorgang oder To-do gleichst du im Kalender selbst ab.",
  errors: {
    record: {
      title: "Eintrag nicht verfügbar",
      detail: "Öffne den Vorgang oder das To-do erneut.",
    },
    date: { title: "Termin nicht verfügbar", detail: "Wähle einen aktuell gespeicherten Termin." },
    title: { title: "Titelzusatz prüfen", detail: "Gib höchstens 160 Zeichen in einer Zeile ein." },
    stale: {
      title: "Terminstand geändert",
      detail: "Erstelle eine neue Vorschau und prüfe sie vor dem Speichern.",
    },
  },
};
