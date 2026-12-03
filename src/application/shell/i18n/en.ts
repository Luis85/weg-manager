import { PRODUCT_NAME, type ShellCatalog } from "./catalog";

/** English, sentence case as in Obsidian: first the cause, then the action. */
export const shellEn: ShellCatalog = {
  language: "en",
  areaHints: {
    week: {
      title: "Weekly overview",
      detail: "Review this week's deadlines, to-dos and open decisions here.",
    },
    capture: {
      title: "Text and originals",
      detail: "Record the source's content and attach the original files as needed.",
    },
    matter: {
      title: "Matter history",
      detail: "Review earlier entries and record the next step on this matter.",
    },
  },
  weekHints: {
    dismiss: "Got it",
    dismissAll: "Hide weekly hints",
    steps: {
      intake: "Review new submissions and link each source to an existing or new matter.",
      "follow-up":
        "Check promises that are due and review their sources. Record the next step in the matter.",
      decisions:
        "Review the options and sources before deciding. Once confirmed, you can prepare the follow-up work.",
      send: "Review the language versions and attachments. Send outside the plugin, then record what was sent.",
      handoff: "Record up to three priorities for next week. They appear in the overview.",
    },
  },
  issues: {
    "file.invalid": () => "The settings file contains no valid settings.",
    "schema.newer": ({ version }) =>
      `The settings come from a newer plugin version (schema version ${version}).`,
    "schema.invalid": () => "The schema version must be a positive whole number.",
    "migration.failed": ({ from }) =>
      `The settings from schema version ${from} couldn't be upgraded to the current version.`,
    "logLevel.unknown": ({ allowed }) => `The log level must be one of ${allowed.join(", ")}.`,
    "weekStart.unknown": () => "The start of the week must be a weekday from Monday to Sunday.",
    "weekMinutes.invalid": ({ min, max }) =>
      `The time target must be a whole number from ${min} to ${max} minutes.`,
    "weekDecisions.invalid": ({ min, max }) =>
      `The number of regular decisions must be a whole number from ${min} to ${max}.`,
    "acuteDays.invalid": ({ min, max }) =>
      `The deadline for acute problems must be a whole number from ${min} to ${max} days.`,
    "rootFolder.invalid": ({ max }) =>
      `The root folder must be a vault folder path of at most ${max} characters, with "/" between folder names, without folder names that start with "." (Obsidian hides such folders) and without the characters * " \\ < > : | ?.`,
  },
  errors: {
    storage: {
      title: "Settings not saved",
      detail: "The settings file couldn't be written. Your input is kept. Save again.",
      detailAfterClose:
        "The settings file couldn't be written, and your input was lost when the view closed. Open the view again and enter the change once more.",
    },
    readOnly: {
      title: "Settings are read-only",
      detail: {
        "newer-version": `The settings come from a newer version of ${PRODUCT_NAME}. Update the plugin to change them.`,
        unreadable:
          "The settings file can't be read. Default values apply and the file stays unchanged. Copy the diagnostics and report this on the plugin's GitHub page.",
      },
    },
    invalidSettings: { title: "Invalid input" },
    vaultRead: {
      title: "Can't read notes",
      detail: "The files in the vault couldn't be read. Try again.",
    },
    clipboard: {
      title: "Diagnostics not copied",
      detail: "The clipboard isn't available. Try again.",
    },
  },
  defect: {
    title: `Unexpected error in ${PRODUCT_NAME}`,
    detail: (incidentId) =>
      `The action was stopped (error code ${incidentId}). Copy the diagnostics and report the error with its code on the plugin's GitHub page. The report contains no content of your notes.`,
  },
  settingsReset: {
    title: "Settings partly reset",
    detail: (issues) => `${issues} Default values apply to these settings. Check the settings.`,
  },
  diagnosticsCopied: {
    title: "Diagnostics copied",
    detail:
      "Attach the report to your issue on the plugin's GitHub page. It contains no content of your notes.",
  },
  help: {
    title: "Help",
    weeklyWork: {
      title: "Your first week",
      steps: [
        "Add a community in Settings. Create your first matter with an expected outcome in Matters and attach a source to it.",
        "Open Week. Review deadlines, your to-dos and outstanding promises. Open the decision cards, check the sources and confirm your decisions and follow-up work.",
        "Review prepared messages in the Outbox. In the handover, record up to three priorities for next week.",
      ],
    },
    send: {
      title: "Send messages in your email app",
      detail:
        "Review recipients, language versions and approved attachments in the Outbox. Send the message in your email app, then record the actual dispatch in the Outbox.",
    },
    gaps: {
      title: "Resolve data gaps",
      detail:
        "Check the affected matter if a reference or original is missing. Data issues lists notes the plugin cannot read or match to a record type.",
      open: "Open data issues",
    },
    backup: {
      title: "Back up and restore",
      detail:
        "Check which files and originals are included in the ZIP and which are missing in Backup. Keep the ZIP outside your working vault.",
      restore:
        "Restore in an empty vault with the same workspace folder. Select the ZIP, review the preview and confirm the restore.",
      open: "Open backup",
    },
    hints: {
      title: "Contextual hints",
      detail: "Reset area and weekly work hints for this vault on this device.",
      restored: "The hints have been reset.",
    },
    diagnostics: {
      title: "Diagnostics",
      detail:
        "The report contains technical details and sanitised log entries. Review it before copying.",
      preview: "Show diagnostic report",
      previewLabel: "Diagnostic report preview",
      copy: "Copy reviewed report",
      copied: "Diagnostic report copied.",
    },
  },
  actions: {
    retry: "Try again",
    "open-settings": "Open settings",
    "copy-diagnostics": "Copy diagnostics",
  },
  commands: {
    openView: "Open view",
    copyDiagnostics: "Copy diagnostics",
    resetHints: "Show hints again",
  },
  settingsTab: {
    logLevel: {
      name: "Log level",
      desc: "How much the plugin writes to the developer console.",
      labels: { error: "Errors", warn: "Warnings", info: "Information", debug: "Details" },
    },
    weekStart: {
      name: "Start of the week",
      desc: "The day your weekly work begins. The week in the Week view counts from it.",
      labels: {
        monday: "Monday",
        tuesday: "Tuesday",
        wednesday: "Wednesday",
        thursday: "Thursday",
        friday: "Friday",
        saturday: "Saturday",
        sunday: "Sunday",
      },
    },
    weekMinutes: {
      name: "Time target of the week",
      desc: "How long the weekly work should take, preparation and follow-up included.",
      minutes: (n) => `${n} minutes`,
    },
    weekDecisions: {
      name: "Regular decisions per week",
      desc: "How many decisions the week puts forward at most. Urgent ones come on top and stay visible.",
    },
    acuteDays: {
      name: "Deadline for acute problems",
      desc: "How many days before its date a matter counts as acute and appears beyond the regular selection.",
      days: (n) => (n === 0 ? "on the day itself" : n === 1 ? "1 day before" : `${n} days before`),
    },
  },
  frame: {
    navigation: "Views",
    settings: "Settings",
    content: "Content",
    back: "Back",
    forward: "Forward",
    settingsSections: "Settings sections",
  },
  notFound: {
    title: "Not found",
    detail: "What you wanted to open no longer exists. It may have been deleted or renamed.",
    back: "Go to the start page",
  },
};
