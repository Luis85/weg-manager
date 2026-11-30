import type { WeekCatalog } from "./catalog";
import { handoverDe } from "./handover";

/** „1 Vorgang ist“ / „3 Vorgänge sind“: the count with its noun and verb. */
const matters = (count: number, one: string, many: string) =>
  count === 1 ? `1 Vorgang ${one}` : `${count} Vorgänge ${many}`;

/** German, du-form: first the cause, then the action (handoff HO-06). */
const choiceIssues = {
  "choice.required": "Du hast noch keine Option gewählt. Wähle eine ausgearbeitete Option.",
  "choice.option-missing": "Diese Option ist unvollständig. Wähle eine ausgearbeitete Option.",
};
const reviewIssues = {
  "review-on.invalid": "Das Prüfdatum fehlt oder ist ungültig. Gib ein Datum ein.",
  "review-on.past": "Das Prüfdatum liegt zu früh. Wähle einen Tag nach heute.",
};

export const weekDe: WeekCatalog = {
  route: "Woche",
  handover: handoverDe,
  screen: {
    title: (weekOf) => `Woche ab ${weekOf}`,
    intro:
      "Die Lage dieser Woche aus deinen Vorgängen, To-dos und Quellen. Sie wird beim Öffnen berechnet.",
    computed: (day, time) => `Stand: ${day}, ${time} Uhr, beim Öffnen berechnet`,
    timeTarget: (minutes) => `Zeitziel: ${minutes} Minuten`,
    loading: "Woche wird geladen …",
  },
  briefing: {
    title: "Lage",
    computedTitle: "Berechnet",
    savedTitle: "Deine Lage",
    edit: "Bearbeiten",
    editTitle: "Lage bearbeiten",
    hint: "Ergänze oder kürze den Text. Gespeichert wird er in der Wochennotiz.",
    save: "Speichern",
    cancel: "Abbrechen",
    sentences: {
      overdue: (count, refs) => `${matters(count, "ist überfällig", "sind überfällig")}: ${refs}.`,
      acute: (count, refs) => `${matters(count, "ist akut fällig", "sind akut fällig")}: ${refs}.`,
      "due-soon": (count, refs) =>
        `${matters(count, "wird in den nächsten 14 Tagen fällig", "werden in den nächsten 14 Tagen fällig")}: ${refs}.`,
      "ask-date": (count, refs) =>
        `${matters(count, "hat keinen Termin", "haben keinen Termin")}; frag ihn nach: ${refs}.`,
      "todos-open": (count, refs) =>
        count === 1
          ? `1 eigenes To-do ist offen: ${refs}.`
          : `${count} eigene To-dos sind offen: ${refs}.`,
      clarify: (count, refs) =>
        `${matters(count, "hat kein To-do für den nächsten Schritt", "haben kein To-do für den nächsten Schritt")}: ${refs}.`,
      "sources-new": (count, refs) =>
        count === 1
          ? `1 Quelle kam diese Woche dazu: ${refs}.`
          : `${count} Quellen kamen diese Woche dazu: ${refs}.`,
      "source-gaps": (count, refs) =>
        `${matters(count, "hat keine bekannte Quelle", "haben keine bekannte Quelle")}: ${refs}.`,
      quiet: () => "Diese Woche ist nichts fällig und nichts offen.",
    },
  },
  deadlines: {
    title: "Fristen der nächsten 14 Tage",
    none: "In den nächsten 14 Tagen ist nichts fällig.",
    states: { overdue: "überfällig", acute: "akut", soon: "bald" },
  },
  todos: { title: "Eigene To-dos", none: "Kein To-do ist offen." },
  coverage: {
    title: "Grundlage",
    sources: (count, thisWeek) => `${count} Quellen berücksichtigt, ${thisWeek} davon diese Woche`,
    unchecked: (count) => `${count} ungeprüft (keinem Vorgang zugeordnet)`,
    withoutSource: (count) => `${count} Vorgänge ohne Quelle`,
    withoutDate: (count) => `${count} Vorgänge ohne Termin`,
    noGaps: "keine bekannten Lücken",
    scope:
      "Grundlage sind die erfassten Quellen. Das Plugin liest kein Postfach und kennt nicht jeden Eingang.",
  },
  decisions: {
    title: "Entscheidungen",
    budget: (selected, budget) => `${selected}/${budget} reguläre Entscheidungen`,
    hint: "Über alle Gemeinschaften zusammen. Regulär zählen Schwerpunkte der letzten passenden Übergabe, danach Frist und Alter der Zusage.",
    none: "Keine reguläre Entscheidung steht an.",
    urgentTitle: "Dringend · zusätzlich",
    urgentHint:
      "Überfällig oder bis Wochenende beziehungsweise zur Frist für akute Probleme fällig. Zählt nicht ins Budget.",
    backlogTitle: (count) => `Rückstand (${count})`,
    reasons: {
      overdue: (day) => `überfällig seit ${day}`,
      "due-this-week": (day) => `fällig ${day}`,
      due: (day) => `nächster Termin ${day}`,
      age: (days) => `Zusage vor ${days} Tagen`,
      "age-unknown": () => "ohne Termin, Alter der Zusage unbekannt",
      focus: () => "Schwerpunkt der letzten Übergabe",
    },
    nextStep: (step) => `Nächster Schritt: ${step}`,
  },
  decisionCard: {
    review: "Vorlage prüfen",
    title: "Entscheidungsvorlage",
    save: "Speichern",
    cancel: "Abbrechen",
    readOnly: "Diese Karte ist schreibgeschützt. Öffne die Notiz, um sie zu prüfen.",
    options: "Optionen und Folgen",
    optionsIncomplete: "Es fehlt eine ausgearbeitete Option mit Folgen.",
    none: "Keine Auswahl",
    noSource: "Keine Quelle zugeordnet.",
    missingSource: "Quelle fehlt oder ist für diese Karte nicht verfügbar.",
    reviewFor: (title) => `Vorlage prüfen für ${title}`,
    option: (number) => `Option ${number}`,
    unchecked: (count) => `${count} ungeprüft und ohne Vorgangszuordnung in dieser Gemeinschaft`,
    record: {
      fields: {
        confirmation_revision: "Stand der Bestätigung",
        community_id: "Gemeinschaft",
        matter_ids: "Vorgänge",
        title: "Frage",
        context: "Kontext",
        context_source_ids: "Quellen zum Kontext",
        uncertainty: "Offene Fragen und Unsicherheit",
        recommendation: "Empfohlene Option",
        recommendation_source_ids: "Quellen zur Empfehlung",
        draft: "Empfehlungsentwurf",
        resolution_draft: "Beschlussentwurf",
        resolution_source_id: "Beschlussnachweis",
        choice: "Wahl",
        note: "Kontextnotiz",
        decided_at: "Zeitpunkt der Bestätigung",
        review_on: "Prüfdatum",
        status: "Kartenstatus",
        option_1_label: "Option 1: Bezeichnung",
        option_1_detail: "Option 1: Details",
        option_1_consequences: "Option 1: Folgen",
        option_2_label: "Option 2: Bezeichnung",
        option_2_detail: "Option 2: Details",
        option_2_consequences: "Option 2: Folgen",
        option_3_label: "Option 3: Bezeichnung",
        option_3_detail: "Option 3: Details",
        option_3_consequences: "Option 3: Folgen",
        option_4_label: "Option 4: Bezeichnung",
        option_4_detail: "Option 4: Details",
        option_4_consequences: "Option 4: Folgen",
      },
      issues: {
        "choice.required": () => choiceIssues["choice.required"],
        "choice.option-missing": () => choiceIssues["choice.option-missing"],
        "review-on.invalid": () => reviewIssues["review-on.invalid"],
        "review-on.past": () => reviewIssues["review-on.past"],
        "choice.unknown": () => "Diese Wahl ist unbekannt. Wähle eine passende Option.",
        "decided-at.invalid": () =>
          "Der Zeitpunkt der Bestätigung ist ungültig. Prüfe die Kartennotiz.",
        "decision.action-unavailable": () =>
          "Die Aktion ist mit dem aktuellen Kartenstatus nicht verfügbar. Öffne die Karte erneut.",
        "decision.confirmed-option-locked": () =>
          "Der Wortlaut der gewählten Option ist geschützt. Lege bei Bedarf eine weitere Option an.",
        "title.invalid": () =>
          "Die Frage passt nicht in eine Zeile. Verwende höchstens 300 Zeichen.",
        "option.label-required": () => "Der Option fehlt ihre Bezeichnung. Gib ihr einen Namen.",
        "option.consequences-required": () =>
          "Für die Option fehlen die Folgen. Beschreibe, was sich durch sie ändert.",
        "recommendation.unknown": () => "Diese Option gibt es nicht. Wähle eine vorhandene Option.",
        "recommendation.option-missing": () =>
          "Die empfohlene Option ist unvollständig. Ergänze ihre Bezeichnung und Folgen oder ändere die Empfehlung.",
        "decision.reference-unavailable": () =>
          "Dieser Verweis ist für die Karte nicht verfügbar. Wähle eine zum Vorgang gehörende Quelle.",
        "status.unknown": () => "Der Kartenstatus ist unbekannt. Korrigiere ihn in der Notiz.",
      },
    },
  },
  decisionAction: {
    title: "Persönliche Vorgehensentscheidung",
    choose: "Wähle eine Option",
    saveDraft:
      "Speichere die Vorlage, um deine Wahl vorzumerken oder die Entscheidung zu vertagen.",
    saveFirst: "Speichere zuerst die Änderungen an der Vorlage.",
    stage: "Wahl vormerken",
    defer: "Vertagen",
    reopen: "Wieder öffnen",
    editLocked: "Der Wortlaut dieser Option bleibt für die bisherige Entscheidung erhalten.",
    confirmedAt: (at) => `Bestätigt am ${at}`,
    deferredUntil: (day) => `Wieder prüfen am ${day}`,
    history: "Entscheidungsverlauf",
    batchTitle: "Vorgemerkte Entscheidungen",
    batchResults: "Ergebnis der Bestätigung",
    confirm: (count) =>
      count === 1 ? "1 Entscheidung bestätigen" : `${count} Entscheidungen bestätigen`,
    removeFor: (title) => `Vormerkung für ${title} entfernen`,
    remove: "Entfernen",
    confirmed: "Bestätigt",
    failed: "Nicht bestätigt",
    states: {
      open: "Offen",
      decided: "Bestätigt",
      deferred: "Vertagt",
      parked: "Geparkt",
      withdrawn: "Zurückgenommen",
    },
    choiceIssues,
    reviewIssues,
  },
  followUp: {
    action: "Folgearbeit vorbereiten",
    preview: "Vorschau der Folgearbeit",
    todo: "To-do",
    message: "Nachrichtenentwurf",
    internal: "Interne Kontextnotiz",
    includeMessage: "Nachrichtenentwurf zusätzlich vorbereiten",
    recipient: "Empfänger",
    chooseRecipient: "Kontakt auswählen",
    noRecipients: "In dieser Gemeinschaft ist kein aktiver Kontakt verfügbar.",
    body: "Nachrichtentext",
    messageHint:
      "Der Text folgt der gewählten Option. Vorhandene Entwürfe bearbeitest du in ihrer Notiz.",
    stage: "Vorschau übernehmen",
    staged: "Vorgemerkte Folgearbeit",
    remove: "Entfernen",
    results: "Ergebnis der Vorbereitung",
    existing: "Vorhandene Folgearbeit",
    withdraw: "Entscheidung zurücknehmen",
    withdrawTitle: "Entscheidung zurücknehmen?",
    withdrawDetail:
      "Die bisherige Folgearbeit wird als überholt angezeigt. Die Entscheidungskarte bleibt für den Verlauf erhalten.",
    cancel: "Abbrechen",
    recipientRequired: "Wähle einen Kontakt dieser Gemeinschaft.",
    messageRequired: "Gib einen Text für den Entwurf ein.",
    prepare: (count) =>
      count === 1
        ? "Folgearbeit für 1 Entscheidung vorbereiten"
        : `Folgearbeit für ${count} Entscheidungen vorbereiten`,
    removeFor: (title) => `Vorschau für ${title} entfernen`,
    states: {
      current: "Aktuell",
      "needs-review": "Erneut prüfen",
      superseded: "Überholt",
    },
    outcomes: {
      prepared: "Vorbereitet",
      partial: "Teilweise vorbereitet",
      failed: "Vorbereitung fehlgeschlagen",
    },
  },
  escalation: {
    title: "Nachhalten",
    none: "Keine offenen Verwaltungszusagen zur Prüfung.",
    promiseOn: "Datum der Zusage",
    currentDue: "Aktueller Vorgangstermin",
    assignedStage: "Zugeordnete Stufe für die aktuelle Prüfung",
    communicatedDue: "Kommunizierter Antworttermin",
    unknownDate: "Datum unbekannt",
    noAssignment: "Keine Stufe zugeordnet",
    noDue: "Kein Termin hinterlegt",
    unknownMeaning: "Terminbedeutung offen",
    unknownCheck: "Prüfstatus offen",
    evidence: "Quellenstand",
    gaps: "Bekannte Lücken",
    sources: "Verknüpfte Quellen",
    noSources: "Keine Quelle zum Vorgang verknüpft.",
    receipts: "Tatsächliche Versandnachweise",
    currentReceipt: "Für die Prüfung maßgeblich",
    noReceipts: "Kein tatsächlicher Versand an die zuständige Verwaltung dokumentiert.",
    correction: "Korrektur zum Versandnachweis",
    review: "Quellen geprüft. Mir ist keine relevante Antwort bekannt.",
    proposal: "Arbeitsvorschlag",
    reviewNeeded: "Prüfe die vorliegenden Angaben noch einmal.",
    assign: "Stufe zuordnen",
    edit: "Zuordnung bearbeiten",
    chooseStage: "Stufe auswählen",
    stage: "Tatsächlich vollzogene Stufe",
    assignSave: "Zuordnung speichern",
    unassigned: "Ohne Stufenzuordnung",
    approvals: {
      select: "Für die Wochenfreigabe auswählen",
      approve: "Freigeben",
      approved: "Freigegeben",
      stale: "Erneute Prüfung und Freigabe erforderlich",
      loadingBasis: "Grundlage der Freigabe wird geprüft …",
      approveScope: "Die Freigabe hält deine Entscheidung zur Vorbereitung fest.",
      approvedResult: "Freigabe erfasst",
      failedResult: "Freigabe offen",
      acute: "Akuten Einzelfall freigeben",
      acuteReason: "Grund der akuten Ausnahme",
      acuteSave: "Ausnahme freigeben",
      acuteMissing: "Gib den Grund für die akute Ausnahme an.",
      pause: "Nachhalten pausieren",
      editPause: "Pause ändern",
      pauseReason: "Grund der Pause",
      resumeOn: "Wiederaufnahmedatum",
      pauseSave: "Pause speichern",
      pauseMissing: "Gib einen Grund für die Pause an.",
      resumeInvalid: "Gib ein gültiges Wiederaufnahmedatum ein.",
      resumeFuture: "Wähle ein Wiederaufnahmedatum nach heute.",
      critical: "Kritische Fristen",
      history: "Freigaben und Pausen im Verlauf",
      resumeReview: "Prüfe die Quellen zur Wiederaufnahme erneut.",
      unknownCommunity: "Gemeinschaft unbekannt",
      weeklyEntry: "Wochenfreigabe",
      acuteEntry: "Akute Einzelfreigabe",
      pauseEntry: "Pause",
      count: (count) => (count === 1 ? "1 Vorschlag ausgewählt" : `${count} Vorschläge ausgewählt`),
      pausedUntil: (day) => `Pause · Wiederaufnahme am ${day}`,
      week: (weekOf) => `Woche ab ${weekOf}`,
    },
    notEscalation: "Kein Eskalationsschritt",
    wordingForReceipt: (day, recipient) => `Versand am ${day} · ${recipient}`,
    proposedDate: (day) => `Arbeitsvorschlag für einen neuen Antworttermin am ${day}`,
    stages: {
      ask_for_date: "Termin erfragen",
      request_reply: "Antworttermin vorschlagen",
      formal_follow_up: "Förmlich nachfassen",
      report: "Für Bericht oder ETV vormerken",
    },
    gapsText: {
      "unknown-matter-source": "Die Quelle der Zusage ist unbekannt.",
      "no-linked-sources": "Zum Vorgang ist keine Quelle verknüpft.",
      "undated-source": "Mindestens einer verknüpften Quelle fehlt ein Datum.",
      "unconfirmed-promise-date": "Der Zusagetermin ist noch ungeprüft.",
      "responsible-contact-unconfirmed": "Der zuständige Verwaltungskontakt ist nicht bestätigt.",
      "unassigned-sources": "Einige Quellen dieser Gemeinschaft sind keinem Vorgang zugeordnet.",
      "receipt-unconfirmed": "Ein möglicherweise maßgeblicher Versandnachweis ist ungeklärt.",
    },
    clarification: {
      "unassigned-receipt":
        "Ordne dem jüngsten Versandnachweis die tatsächlich vollzogene Stufe zu.",
      "reply-date": "Kläre, welchen Antworttermin du tatsächlich kommuniziert hast.",
      "ambiguous-receipt":
        "Mehrere Nachweise kommen als letzter Versand infrage. Kläre die Zuordnung.",
      "ambiguous-assignment":
        "Zum Nachweis gibt es widersprüchliche Stufenzuordnungen. Prüfe die Notizen.",
      "responsible-contact":
        "Prüfe den zuständigen Kontakt und seine Verwaltungsrolle in dieser Gemeinschaft.",
      "receipt-unconfirmed": "Prüfe den ungeklärten Versandnachweis in den Notizen.",
    },
    issues: {
      "stage.invalid": "Wähle die tatsächlich vollzogene Stufe.",
      "response-date.invalid": "Gib ein gültiges Antwortdatum ein.",
      "response-date.before-dispatch": "Wähle den mitgeteilten Antworttermin ab dem Versanddatum.",
      "response-date.not-applicable":
        "Entferne den Antworttermin für diesen Versand ohne Eskalationsschritt.",
    },
    wait: {
      promise: (day) => `Der Zusagetermin gilt bis zum Tagesende am ${day}.`,
      reply: (day) => `Antworttermin gilt bis zum Tagesende am ${day}.`,
      "seven-days": (day) => `Erneut prüfen ab ${day}.`,
    },
  },
  errors: {
    followUp: {
      confirmation: {
        title: "Folgearbeit gerade nicht möglich",
        detail: "Öffne die Karte erneut und prüfe ihre aktuelle Bestätigung.",
      },
      recipient: {
        title: "Empfänger nicht verfügbar",
        detail: "Wähle einen aktiven Kontakt dieser Gemeinschaft.",
      },
      message: { title: "Nachrichtenentwurf fehlt", detail: "Gib einen Text für den Entwurf ein." },
      duplicate: {
        title: "Folgearbeit ist mehrfach vorhanden",
        detail: "Bereinige die doppelten Notizen im Vault und öffne die Karte erneut.",
      },
    },
    decisionChanged: {
      title: "Entscheidungskarte wurde geändert",
      detail: "Öffne die Vorlage erneut, prüfe den aktuellen Stand und wiederhole deine Aktion.",
    },
    decisionAssociation: {
      title: "Zuordnung der Karte passt nicht",
      detail: "Prüfe Gemeinschaft und Vorgänge in der Notiz und öffne die Vorlage erneut.",
    },
    decisionInvalid: {
      title: "Vorlage nicht gespeichert",
      detail: "Prüfe die markierten Felder und speichere erneut.",
    },
    decisionDuplicate: {
      title: "Entscheidungsvorlage konnte nicht geöffnet oder gespeichert werden",
      detail:
        "Zu diesem Vorgang gibt es bereits eine Vorlage oder mehrere Vorlagen. Öffne sie erneut. Falls sie mehrfach vorhanden ist, bereinige die doppelten Notizen.",
    },
    decisionUnavailable: {
      title: "Entscheidungsvorlage gerade nicht verfügbar",
      detail:
        "Die Notizen sind noch nicht verfügbar. Prüfe die Datenprobleme oder versuche es erneut, sobald die Notizen geladen sind.",
    },
    changed: {
      title: "Lage nicht gespeichert",
      detail:
        "Die Wochennotiz wurde inzwischen außerhalb des Plugins geändert. Öffne die Lage erneut und bearbeite den aktuellen Text.",
    },
  },
};
