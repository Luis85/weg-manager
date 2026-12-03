import type { CalendarCatalog } from "./catalog";

export const calendarEn: CalendarCatalog = {
  open: "Prepare calendar file",
  title: "Export to calendar",
  choose: "Choose a date",
  date: "Date",
  dateKind: "Date type",
  dateKinds: { due: "Due date", "follow-up": "Follow-up" },
  matterLabel: (number) => `Matter ${number}`,
  todoLabel: (shortId) => `To-do ${shortId}`,
  addition: "Title addition (optional)",
  eventTitle: "Calendar title",
  empty: "This record has no saved date for calendar export.",
  loading: "Checking dates…",
  reload: "Reload dates",
  requiredDate: "Choose a date.",
  prepare: "Create preview",
  preview: "Calendar preview",
  save: "Save ICS file",
  saved: (path) => `Calendar file saved: ${path}`,
  dateChanged:
    "An earlier export for this event has a different date. Check any previously imported entry in your calendar manually.",
  manualImport:
    "Import the ICS file manually as an all-day event. Keep your calendar entry current if the matter or to-do changes.",
  errors: {
    record: { title: "Record unavailable", detail: "Open the matter or to-do again." },
    date: { title: "Date unavailable", detail: "Choose a currently saved date." },
    title: { title: "Check the title addition", detail: "Enter up to 160 characters on one line." },
    stale: {
      title: "Date details changed",
      detail: "Create and check a new preview before saving.",
    },
  },
};
