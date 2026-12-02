import type { MattersCatalog } from "./catalog";
import { lineIssues } from "./line-issues";
import { offersDe } from "./offers";
import { reactionsDe } from "./reactions";
import { privateContentDe } from "./private-content";
import { sourcesDe } from "./sources-de";
import { todosDe } from "./todos-de";

const oneLine = (label: string, max: number) =>
  `Gib für „${label}“ eine Zeile mit höchstens ${max} Zeichen ein.`;

/** German, du-form: first the cause, then the action (handoff HO-06). */
export const mattersDe: MattersCatalog = {
  route: "Vorgänge",
  offers: offersDe,
  reactions: reactionsDe,
  privateContent: privateContentDe,
  screen: {
    title: "Vorgänge",
    intro: (folder) => `Jeder Vorgang ist eine Notiz im Ordner „${folder}“.`,
    add: "Vorgang erfassen",
    loading: "Vorgänge werden geladen …",
    empty:
      "Hier erscheinen deine Vorgänge: jede Zusage, Frist, Frage oder Aufgabe mit einem Ergebnis.",
    edit: "Bearbeiten",
    editLabel: (name) => `${name} bearbeiten`,
    readOnly: "Schreibgeschützt",
    search: "Suchen",
    allTopics: "Alle Themen",
    allStatuses: "Alle Stände",
    allCommunities: "Alle Gemeinschaften",
    allResponsible: "Alle Verantwortlichen",
    shown: (count, total) => `${count} von ${total} Vorgängen`,
    noMatch: "Kein Vorgang passt zu Suche und Filtern.",
    due: (day) => `bis ${day}`,
    noDue: "ohne Termin",
    followUp: (day) => `Wiedervorlage ${day}`,
    responsible: (name) => `Wer: ${name}`,
    nextStep: (step) => `Nächster Schritt: ${step}`,
    sourceGap: "Quelle unbekannt",
  },
  fields: {
    number: "Nummer",
    community_id: "Gemeinschaft",
    kind: "Art",
    topic: "Thema",
    outcome: "Erwartetes Ergebnis",
    responsible_id: "Wer",
    promised_on: "Zugesagt am",
    due_on: "Bis wann",
    reply_date_accepted_on: "Neuen Termin akzeptiert am",
    due_kind: "Art des Termins",
    due_source: "Herkunft des Termins",
    due_checked: "Prüfstand",
    follow_up_on: "Wiedervorlage",
    status: "Bearbeitungsstand",
    done_on: "Erledigt am",
    source: "Quelle",
    next_step: "Nächster Schritt",
    message_ref: "Nachrichtenreferenz",
    link: "Link",
    urgency: "Dringlichkeit",
    urgency_reason: "Dringlichkeitsgrund",
    urgency_note: "Begründung zur Dringlichkeit",
    split_from_id: "Aufgeteilt aus",
    split_into_ids: "Aufgeteilt in",
    merged_into_id: "Zusammengeführt in",
    merged_from_ids: "Zusammengeführt aus",
    preferred_offer_id: "Bevorzugte Angebotsfassung",
    preferred_offer_reason: "Begründung zur Angebotspräferenz",
    preferred_offer_basis: "Prüfstand der Angebotspräferenz",
  },
  kinds: {
    manager_promise: "Zusage Verwaltung",
    third_party_promise: "Zusage Dritter",
    board_deadline: "Frist Beirat",
    legal_deadline: "Frist gesetzlich",
    question: "Frage",
    board_task: "Aufgabe Beirat",
  },
  statuses: { open: "offen", unclear: "ungeklärt", done: "erledigt", obsolete: "hinfällig" },
  checkMarks: { overdue: "überfällig", ask_for_date: "Termin erfragen" },
  dueKinds: {
    promise: "Zusage",
    contractual: "vertraglich",
    formal_deadline: "formelle Frist",
    requested_reply: "gewünschte Antwort",
  },
  dueChecks: { confirmed: "bestätigt", proposed: "vorgeschlagen", unknown: "Prüfstand unbekannt" },
  lineage: {
    splitInto: (numbers) => `aufgeteilt in ${numbers}`,
    splitFrom: (number) => `aufgeteilt aus ${number}`,
    mergedInto: (number) => `zusammengeführt in ${number}`,
    mergedFrom: (numbers) => `zusammengeführt aus ${numbers}`,
  },
  promisedAgo: (days) => (days === 1 ? "zugesagt vor 1 Tag" : `zugesagt vor ${days} Tagen`),
  locked: {
    title: "Stand und Termin",
    hint: "Ändere sie über „Verlauf“ mit „Stand ändern“ oder „Termin ändern“; so steht der Anlass im Verlauf.",
  },
  form: {
    createTitle: "Neuer Vorgang",
    editTitle: "Vorgang bearbeiten",
    save: "Speichern",
    cancel: "Abbrechen",
    choose: "Bitte wählen",
    numberHint: "Die Nummer wird beim Speichern vergeben.",
    sourceHint: "Etwa Mail, Protokoll, Versammlung oder Gespräch.",
    sourceUnknown: "Quelle unbekannt",
    followUpHint: "Dein eigenes Datum zum erneuten Ansehen. Es ändert keinen Termin.",
    noContacts: "Lege zuerst unter „Kontakte“ einen Kontakt an.",
    noCommunities: "Lege zuerst unter „Einstellungen“ eine Gemeinschaft an.",
  },
  history: {
    show: "Verlauf",
    hide: "Verlauf schließen",
    showLabel: (name) => `Verlauf von ${name}`,
    title: "Verlauf",
    loading: "Verlauf wird gelesen …",
    empty: "Noch kein Eintrag. Halte Anfragen, Antworten und Zusagen hier fest.",
    escalation: {
      heading: "Eskalationsentscheidungen",
      actions: {
        weekly_approval: "Wochenfreigabe",
        acute_approval: "Akute Einzelfreigabe",
        pause: "Eskalation pausiert",
      },
      resumeOn: (day) => `Erneut prüfen ab ${day}`,
    },
    kinds: {
      request: "Anfrage",
      acknowledgement: "Empfangsbestätigung",
      reply: "Antwort",
      new_date: "Neuer Termin",
      partial: "Teillieferung",
      fulfilment: "Erfüllung",
      dispatch: "Versand",
      status_change: "Statuswechsel",
      assessment: "Bewertung",
      note: "Notiz",
      split: "Aufteilung",
      merge: "Zusammenführung",
    },
    board: "Beirat",
    unknownDay: "Tag unbekannt",
    meta: (kind, actor, source, recorded) =>
      [kind, actor, source === undefined ? undefined : `Quelle: ${source}`, `erfasst ${recorded}`]
        .filter((part) => part !== undefined)
        .join(" · "),
    statusTo: (status) => `Stand: ${status}`,
    corrected: "korrigiert",
    correction: (of) => `Korrektur von „${of}“`,
    unreadable: "Diese Zeile kann das Plugin nicht lesen; sie bleibt, wie sie ist.",
    add: "Eintrag hinzufügen",
    addTitle: "Neuer Eintrag",
    kind: "Art",
    text: "Was geschah",
    day: "Am",
    dayHint: "Leer lassen, wenn der Tag unbekannt ist.",
    actor: "Von",
    source: "Quelle",
    corrects: "Korrigiert",
    noCorrection: "Keinen Eintrag",
    save: "Eintrag speichern",
    change: "Stand ändern",
    changeTitle: "Bearbeitungsstand ändern",
    to: "Neuer Stand",
    reason: "Anlass",
    reasonHint: "Warum sich der Stand ändert; das steht im Verlauf.",
    sourceForClosing: "Quelle (Pflicht bei erledigt und hinfällig)",
    doneOn: "Erledigt am",
    apply: "Stand ändern",
    cancel: "Abbrechen",
    changeDue: "Termin ändern",
    dueTitle: "Termin ändern",
    dueOn: "Neuer Termin",
    dueOnHint: "Leer lassen, wenn kein Termin gilt; dann zeigt der Vorgang „Termin erfragen“.",
    dueReasonHint: "Warum sich der Termin ändert; der bisherige bleibt im Verlauf.",
    dueApply: "Termin ändern",
    previous: (day) => `vorher: ${day}`,
    previousNone: "vorher: kein Termin",
    split: "Aufteilen",
    splitTitle: "In einzelne Vorgänge aufteilen",
    splitPart: (n) => `Teil ${n}`,
    addPart: "Teil hinzufügen",
    removePart: (n) => `Teil ${n} entfernen`,
    splitHint:
      "Jeder Teil wird ein eigener Vorgang mit neuer Nummer und erbt Gemeinschaft, Art, Thema und Quelle. Dieser Vorgang wird hinfällig.",
    splitApply: "Aufteilen",
    merge: "Zusammenführen",
    mergeTitle: "Dublette zusammenführen",
    mergeWith: "Dublette",
    mergeHint:
      "Die Dublette wird hinfällig und verweist auf diesen Vorgang; ihr Verlauf bleibt in ihrer Notiz.",
    noCandidates: "In dieser Gemeinschaft gibt es keinen anderen offenen Vorgang.",
    noConflicts: "Die Angaben widersprechen sich nicht.",
    keepTarget: "Wert dieses Vorgangs",
    takeDuplicate: "Wert der Dublette",
    mergeApply: "Zusammenführen",
    emptyValue: "leer",
    splitIssues: {
      "reason.missing": "Gib den Anlass an.",
      "split.closed": "Dieser Vorgang ist schon aufgeteilt oder zusammengeführt.",
      "parts.too-few": "Teile in mindestens zwei Vorgänge auf.",
      "outcome.missing": "Gib das Ergebnis dieses Teils an.",
      "responsible.missing": "Wähle, wer für diesen Teil verantwortlich ist.",
      "due-on.invalid":
        "Das ist kein gültiger Tag. Gib ihn als JJJJ-MM-TT ein oder lass das Feld leer.",
      "next-step.missing": "Gib den nächsten Schritt dieses Teils an.",
    },
    mergeIssues: {
      "merge.same-matter": "Wähle einen anderen Vorgang als Dublette.",
      "merge.other-community":
        "Vorgänge verschiedener Gemeinschaften lassen sich nicht zusammenführen.",
      "merge.already-merged": "Einer der Vorgänge ist schon zusammengeführt.",
      "reason.missing": "Gib den Anlass an.",
    },
    related: (numbers) => `betrifft ${numbers}`,
    dueIssues: {
      "reason.missing": "Gib den Anlass an.",
      "due-on.invalid":
        "Das ist kein gültiger Tag. Gib ihn als JJJJ-MM-TT ein oder lass das Feld leer.",
    },
    entryIssues: {
      "text.missing": "Beschreibe, was geschah.",
      "text.invalid": "Fasse den Eintrag in höchstens 500 Zeichen.",
      "occurred-on.invalid":
        "Das ist kein gültiger Tag. Gib ihn als JJJJ-MM-TT ein oder lass das Feld leer.",
    },
    statusIssues: {
      "status.unchanged": "Der Vorgang hat diesen Stand schon. Wähle einen anderen.",
      "reason.missing": "Gib den Anlass an.",
      "source.missing": "Gib die Quelle an, auf die sich erledigt oder hinfällig stützt.",
      "done-on.missing": "Gib an, wann der Vorgang erledigt wurde.",
      "done-on.invalid": "Das ist kein gültiger Tag. Gib ihn als JJJJ-MM-TT ein.",
    },
  },
  todos: todosDe,
  sources: sourcesDe,
  missing: {
    community_id: "Wähle eine Gemeinschaft.",
    kind: "Wähle eine Art.",
    topic: "Gib ein Thema ein.",
    outcome: "Gib das erwartete Ergebnis in einem Satz ein.",
    responsible_id: "Wähle, wer verantwortlich ist.",
    status: "Wähle einen Bearbeitungsstand.",
    source: "Gib eine Quelle an oder wähle „Quelle unbekannt“.",
    next_step: "Gib den nächsten Schritt ein.",
  },
  issues: {
    ...lineIssues(oneLine),
    "number.invalid": () => "Die Nummer muss eine ganze Zahl ab 1 sein.",
    "number.taken": () => "Diese Nummer hat schon ein anderer Vorgang. Wähle eine andere.",
    "number.duplicate": () =>
      "Ein anderer Vorgang hat dieselbe Nummer, etwa nach einem Sync. Gib einem der beiden eine neue Nummer.",
    "kind.unknown": () => "Diese Art kennt das Plugin nicht. Wähle eine aus der Liste.",
    "status.unknown": () =>
      "Diesen Bearbeitungsstand kennt das Plugin nicht. Wähle einen aus der Liste.",
    "outcome.too-long": (_, label) =>
      `„${label}“ ergibt einen zu langen Dateinamen, weil manche Zeichen mehr Platz brauchen. Kürze den Text.`,
    "due-kind.unknown": () =>
      "Diese Art des Termins kennt das Plugin nicht. Wähle eine aus der Liste.",
    "due-source.invalid": (_, label) => oneLine(label, 100),
    "due-checked.unknown": () =>
      "Diesen Prüfstand kennt das Plugin nicht. Wähle einen aus der Liste.",
    "urgency.invalid": () => "Diese Dringlichkeit ist unbekannt. Korrigiere sie in der Lage.",
    "urgency-reason.invalid": () => "Dieser Grund ist unbekannt. Wähle einen Grund in der Lage.",
    "urgency-note.invalid": (_, label) => oneLine(label, 300),
    "done-on.missing": () => "Ein erledigter Vorgang braucht das Datum, an dem er erledigt wurde.",
    "done-on.not-done": () =>
      "Ein Erledigt-Datum gibt es nur bei „erledigt“. Leere das Datum oder setze den Stand auf erledigt.",
  },
  errors: {
    invalid: {
      title: "Vorgang nicht gespeichert",
      detail:
        "Einige Angaben fehlen oder passen nicht. Korrigiere die markierten Felder und speichere erneut.",
    },
    invalidEntry: {
      title: "Eintrag nicht gespeichert",
      detail: "Einige Angaben fehlen oder passen nicht. Korrigiere sie und speichere erneut.",
    },
    invalidSplit: {
      title: "Vorgang nicht aufgeteilt",
      detail: "Für die Aufteilung fehlen Angaben. Ergänze sie und teile erneut auf.",
    },
    invalidMerge: {
      title: "Vorgänge nicht zusammengeführt",
      detail:
        "Diese Vorgänge lassen sich so nicht zusammenführen. Prüfe die Angaben und versuche es erneut.",
    },
    invalidDueChange: {
      title: "Termin nicht geändert",
      detail: "Für diese Änderung fehlen Angaben. Ergänze sie und ändere den Termin erneut.",
    },
    invalidStatusChange: {
      title: "Stand nicht geändert",
      detail: "Für diesen Wechsel fehlen Angaben. Ergänze sie und ändere den Stand erneut.",
    },
    invalidUrgency: {
      field: {
        title: "Dringlichkeit nicht gespeichert",
        detail: "Einige Angaben fehlen oder passen nicht. Korrigiere die markierten Felder.",
      },
      scope: {
        title: "Dringlichkeit nicht gespeichert",
        detail:
          "Der Vorgang ist nicht mehr offen oder kann nicht bearbeitet werden. Öffne den Vorgang und prüfe seinen Stand.",
      },
      stale: {
        title: "Dringlichkeit nicht gespeichert",
        detail:
          "Der Vorgang hat sich geändert. Öffne die Lage des Vorgangs erneut und prüfe die Angaben.",
      },
    },
    invalidPortalReview: {
      scope: {
        title: "Quellenprüfung nicht gespeichert",
        detail:
          "Die Quelle ist keine bearbeitbare Portalquelle. Öffne die Quelle und prüfe ihre Angaben.",
      },
      stale: {
        title: "Quellenprüfung nicht gespeichert",
        detail: "Die Quelle hat sich geändert. Öffne sie erneut und prüfe sie vor der Bestätigung.",
      },
    },
  },
};
