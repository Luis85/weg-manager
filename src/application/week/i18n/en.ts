import type { WeekCatalog } from "./catalog";
import { handoverEn } from "./handover";

/** "1 matter is" / "3 matters are": the count with its noun and verb. */
const matters = (count: number, one: string, many: string) =>
  count === 1 ? `1 matter ${one}` : `${count} matters ${many}`;

/** English, sentence case: first the cause, then the action. */
const choiceIssues = {
  "choice.required": "You have yet to choose an option. Choose a complete option.",
  "choice.option-missing": "This option is incomplete. Choose a complete option.",
};
const reviewIssues = {
  "review-on.invalid": "The review date is missing or invalid. Enter a date.",
  "review-on.past": "The review date is too early. Choose a date after today.",
};

export const weekEn: WeekCatalog = {
  route: "Week",
  handover: handoverEn,
  screen: {
    title: (weekOf) => `Week from ${weekOf}`,
    intro:
      "This week's briefing from your matters, to-dos and sources. It is computed when you open it.",
    computed: (day, time) => `As of ${day}, ${time}, computed on opening`,
    timeTarget: (minutes) => `Time target: ${minutes} minutes`,
    loading: "Loading the week …",
  },
  briefing: {
    title: "Briefing",
    computedTitle: "Computed",
    savedTitle: "Your briefing",
    edit: "Edit",
    editTitle: "Edit briefing",
    hint: "Add to or shorten the text. It is saved in the week note.",
    save: "Save",
    cancel: "Cancel",
    sentences: {
      overdue: (count, refs) => `${matters(count, "is overdue", "are overdue")}: ${refs}.`,
      acute: (count, refs) => `${matters(count, "is acutely due", "are acutely due")}: ${refs}.`,
      "due-soon": (count, refs) =>
        `${matters(count, "is due in the next 14 days", "are due in the next 14 days")}: ${refs}.`,
      "ask-date": (count, refs) =>
        `${matters(count, "has no due date", "have no due date")}; ask for one: ${refs}.`,
      "todos-open": (count, refs) =>
        count === 1
          ? `1 to-do of your own is open: ${refs}.`
          : `${count} to-dos of your own are open: ${refs}.`,
      clarify: (count, refs) =>
        `${matters(count, "has no to-do for its next step", "have no to-do for their next step")}: ${refs}.`,
      "sources-new": (count, refs) =>
        count === 1
          ? `1 source came in this week: ${refs}.`
          : `${count} sources came in this week: ${refs}.`,
      "source-gaps": (count, refs) =>
        `${matters(count, "has no known source", "have no known source")}: ${refs}.`,
      quiet: () => "Nothing is due and nothing is open this week.",
    },
  },
  deadlines: {
    title: "Deadlines of the next 14 days",
    none: "Nothing is due in the next 14 days.",
    states: { overdue: "overdue", acute: "acute", soon: "soon" },
  },
  todos: { title: "Your to-dos", none: "No to-do is open." },
  coverage: {
    title: "Basis",
    sources: (count, thisWeek) =>
      `${count} sources taken into account, ${thisWeek} of them this week`,
    unchecked: (count) => `${count} unchecked (assigned to no matter)`,
    withoutSource: (count) => `${count} matters without a source`,
    withoutDate: (count) => `${count} matters without a due date`,
    noGaps: "no known gaps",
    scope:
      "The basis is the captured sources. The plugin reads no mailbox and does not know every message.",
  },
  decisions: {
    title: "Decisions",
    budget: (selected, budget) => `${selected}/${budget} regular decisions`,
    hint: "Across all communities. Regular decisions favour focus items from the last relevant handover, followed by deadline and promise age.",
    none: "No regular decision is pending.",
    urgentTitle: "Urgent · on top",
    urgentHint:
      "Overdue, or due by the end of the week or the deadline for acute problems. Not counted in the budget.",
    backlogTitle: (count) => `Backlog (${count})`,
    reasons: {
      overdue: (day) => `overdue since ${day}`,
      "due-this-week": (day) => `due ${day}`,
      due: (day) => `next date ${day}`,
      age: (days) => `promised ${days} days ago`,
      "age-unknown": () => "no due date, age of the promise unknown",
      focus: () => "focus item from the last handover",
    },
    nextStep: (step) => `Next step: ${step}`,
  },
  decisionCard: {
    review: "Review draft",
    title: "Decision draft",
    save: "Save",
    cancel: "Cancel",
    readOnly: "This card is read-only. Open its note to review it.",
    options: "Options and consequences",
    optionsIncomplete: "Add an option and its consequences to complete the draft.",
    none: "No selection",
    noSource: "No source assigned.",
    missingSource: "The source is missing or unavailable for this card.",
    reviewFor: (title) => `Review draft for ${title}`,
    option: (number) => `Option ${number}`,
    unchecked: (count) => `${count} unchecked and unassigned in this community`,
    record: {
      fields: {
        confirmation_revision: "Confirmation revision",
        community_id: "Community",
        matter_ids: "Matters",
        title: "Question",
        context: "Context",
        context_source_ids: "Sources for the context",
        uncertainty: "Open questions and uncertainty",
        recommendation: "Recommended option",
        recommendation_source_ids: "Sources for the recommendation",
        draft: "Recommendation draft",
        resolution_draft: "Resolution draft",
        resolution_source_id: "Resolution evidence",
        choice: "Choice",
        note: "Context note",
        decided_at: "Confirmation time",
        review_on: "Review date",
        status: "Card status",
        option_1_label: "Option 1: Label",
        option_1_detail: "Option 1: Details",
        option_1_consequences: "Option 1: Consequences",
        option_2_label: "Option 2: Label",
        option_2_detail: "Option 2: Details",
        option_2_consequences: "Option 2: Consequences",
        option_3_label: "Option 3: Label",
        option_3_detail: "Option 3: Details",
        option_3_consequences: "Option 3: Consequences",
        option_4_label: "Option 4: Label",
        option_4_detail: "Option 4: Details",
        option_4_consequences: "Option 4: Consequences",
      },
      issues: {
        "choice.required": () => choiceIssues["choice.required"],
        "choice.option-missing": () => choiceIssues["choice.option-missing"],
        "review-on.invalid": () => reviewIssues["review-on.invalid"],
        "review-on.past": () => reviewIssues["review-on.past"],
        "choice.unknown": () => "This choice is unknown. Choose an available option.",
        "decided-at.invalid": () => "The confirmation time is invalid. Check the card note.",
        "decision.action-unavailable": () =>
          "This action is unavailable in the current state. Reopen the card.",
        "decision.confirmed-option-locked": () =>
          "The selected option’s wording is retained. Add another option if needed.",
        "title.invalid": () => "The question does not fit on one line. Use up to 300 characters.",
        "option.label-required": () => "This option is missing a label. Give it a name.",
        "option.consequences-required": () =>
          "This option has no consequences listed. Describe what would change.",
        "recommendation.unknown": () => "This option does not exist. Choose an existing option.",
        "recommendation.option-missing": () =>
          "The recommended option is incomplete. Add its label and consequences or change the recommendation.",
        "decision.reference-unavailable": () =>
          "This reference is unavailable for the card. Choose a source that belongs to the matter.",
        "status.unknown": () => "The card status is unknown. Correct it in the note.",
      },
    },
  },
  decisionAction: {
    title: "Personal decision on how to proceed",
    choose: "Choose an option",
    saveDraft: "Save the draft to stage your choice or defer the decision.",
    saveFirst: "Save your changes to the draft first.",
    stage: "Stage choice",
    defer: "Defer",
    reopen: "Reopen",
    editLocked: "This option keeps the wording of the previous decision.",
    confirmedAt: (at) => `Confirmed on ${at}`,
    deferredUntil: (day) => `Review again on ${day}`,
    history: "Decision history",
    batchTitle: "Staged decisions",
    batchResults: "Confirmation results",
    confirm: (count) => (count === 1 ? "Confirm 1 decision" : `Confirm ${count} decisions`),
    removeFor: (title) => `Remove the staged choice for ${title}`,
    remove: "Remove",
    confirmed: "Confirmed",
    failed: "Not confirmed",
    states: {
      open: "Open",
      decided: "Confirmed",
      deferred: "Deferred",
      parked: "Parked",
      withdrawn: "Withdrawn",
    },
    choiceIssues,
    reviewIssues,
  },
  followUp: {
    action: "Prepare follow-up work",
    preview: "Follow-up preview",
    todo: "To-do",
    message: "Message draft",
    internal: "Internal context note",
    includeMessage: "Also prepare a message draft",
    recipient: "Recipient",
    chooseRecipient: "Choose a contact",
    noRecipients: "There are no active contacts in this community.",
    body: "Message text",
    messageHint:
      "The text is based on the chosen option. Open existing draft notes to edit their text.",
    stage: "Approve preview",
    staged: "Staged follow-up work",
    remove: "Remove",
    results: "Preparation results",
    existing: "Existing follow-up work",
    withdraw: "Withdraw decision",
    withdrawTitle: "Withdraw this decision?",
    withdrawDetail:
      "Earlier follow-up work will be marked as superseded. The decision card remains in the history.",
    cancel: "Cancel",
    recipientRequired: "Choose a contact in this community.",
    messageRequired: "Enter text for the draft.",
    prepare: (count) =>
      count === 1 ? "Prepare follow-up for 1 decision" : `Prepare follow-up for ${count} decisions`,
    removeFor: (title) => `Remove the preview for ${title}`,
    states: {
      current: "Current",
      "needs-review": "Review again",
      superseded: "Superseded",
    },
    outcomes: {
      prepared: "Prepared",
      partial: "Partially prepared",
      failed: "Preparation failed",
    },
  },
  escalation: {
    title: "Follow up",
    none: "No open management promises to review.",
    promiseOn: "Promise date",
    currentDue: "Current matter date",
    assignedStage: "Step assigned for this assessment",
    communicatedDue: "Communicated reply date",
    unknownDate: "Date unknown",
    noAssignment: "No step assigned",
    noDue: "No date recorded",
    unknownMeaning: "Date purpose unknown",
    unknownCheck: "Review status unknown",
    evidence: "Evidence",
    gaps: "Known gaps",
    sources: "Linked sources",
    noSources: "No sources linked to the matter.",
    receipts: "Actual dispatch records",
    currentReceipt: "Used for this assessment",
    noReceipts: "No actual dispatch to the responsible management contact recorded.",
    correction: "Dispatch record correction",
    review: "I reviewed the sources and know of no relevant reply.",
    proposal: "Working proposal",
    reviewNeeded: "Review the available information again.",
    assign: "Assign escalation step",
    edit: "Edit step assignment",
    chooseStage: "Choose a step",
    stage: "Step actually taken",
    assignSave: "Save assignment",
    unassigned: "No step assigned",
    approvals: {
      select: "Select for weekly approval",
      approve: "Approve",
      approved: "Approved",
      stale: "Review and approval required again",
      loadingBasis: "Checking the basis for approval …",
      approveScope: "Approval records your decision to prepare the proposed step.",
      approvedResult: "Approval recorded",
      failedResult: "Approval pending",
      acute: "Approve acute exception",
      acuteReason: "Reason for the acute exception",
      acuteSave: "Approve exception",
      acuteMissing: "Enter the reason for the acute exception.",
      pause: "Pause follow-up",
      editPause: "Change pause",
      pauseReason: "Reason for the pause",
      resumeOn: "Resume date",
      pauseSave: "Save pause",
      pauseMissing: "Enter a reason for the pause.",
      resumeInvalid: "Enter a valid resume date.",
      resumeFuture: "Choose a resume date after today.",
      critical: "Critical deadlines",
      history: "Approval and pause history",
      resumeReview: "Review the sources again to resume follow-up.",
      unknownCommunity: "Unknown community",
      weeklyEntry: "Weekly approval",
      acuteEntry: "Acute approval",
      pauseEntry: "Pause",
      count: (count) => (count === 1 ? "1 proposal selected" : `${count} proposals selected`),
      pausedUntil: (day) => `Pause · Resume on ${day}`,
      week: (weekOf) => `Week of ${weekOf}`,
    },
    notEscalation: "No escalation step",
    wordingForReceipt: (day, recipient) => `Dispatched on ${day} · ${recipient}`,
    proposedDate: (day) => `Suggested new reply date ${day}`,
    stages: {
      ask_for_date: "Ask for a date",
      request_reply: "Propose a reply date",
      formal_follow_up: "Follow up formally",
      report: "Flag for a report or owners’ meeting",
    },
    gapsText: {
      "unknown-matter-source": "The source of the promise is unknown.",
      "no-linked-sources": "No source is linked to the matter.",
      "undated-source": "At least one linked source has no date.",
      "unconfirmed-promise-date": "The promised date still needs review.",
      "responsible-contact-unconfirmed": "The responsible management contact is unconfirmed.",
      "unassigned-sources": "Some sources in this community have yet to be linked to a matter.",
      "receipt-unconfirmed": "A possibly relevant dispatch record still needs review.",
    },
    clarification: {
      "unassigned-receipt": "Assign the step actually taken to the latest dispatch record.",
      "reply-date": "Check which reply date you actually communicated.",
      "ambiguous-receipt": "Several records could be the latest dispatch. Check the assignment.",
      "ambiguous-assignment":
        "The dispatch record has conflicting step assignments. Check the notes.",
      "responsible-contact":
        "Check the responsible contact and their management role in this community.",
      "receipt-unconfirmed": "Check the unresolved dispatch record in the notes.",
    },
    issues: {
      "stage.invalid": "Choose the step actually taken.",
      "response-date.invalid": "Enter a valid reply date.",
      "response-date.before-dispatch": "Choose the communicated reply date on or after dispatch.",
      "response-date.not-applicable":
        "Remove the reply date for this dispatch without an escalation step.",
    },
    wait: {
      promise: (day) => `The promised date holds until the end of ${day}.`,
      reply: (day) => `The reply date holds until the end of ${day}.`,
      "seven-days": (day) => `Check again from ${day}.`,
    },
  },
  errors: {
    followUp: {
      confirmation: {
        title: "Follow-up work unavailable",
        detail: "Reopen the card and check its current confirmation.",
      },
      recipient: {
        title: "Recipient unavailable",
        detail: "Choose an active contact in this community.",
      },
      message: { title: "Message text missing", detail: "Enter text for the draft." },
      duplicate: {
        title: "Duplicate follow-up notes",
        detail: "Resolve the duplicate notes in the vault and reopen the card.",
      },
    },
    decisionChanged: {
      title: "Decision card changed",
      detail: "Reopen the draft, review its current state and try again.",
    },
    decisionAssociation: {
      title: "The card's links are inconsistent",
      detail: "Check the community and matters in the note, then reopen the draft.",
    },
    decisionInvalid: {
      title: "Decision draft could not be saved",
      detail: "Check the marked fields and save again.",
    },
    decisionDuplicate: {
      title: "Decision draft could not be opened or saved",
      detail:
        "This matter already has one or more drafts. Reopen the draft. If there are duplicates, resolve them in the vault.",
    },
    decisionUnavailable: {
      title: "Decision draft unavailable",
      detail:
        "The notes are unavailable. Check Data issues or try again once the notes have loaded.",
    },
    changed: {
      title: "Briefing not saved",
      detail:
        "The week note was changed outside the plugin in the meantime. Open the briefing again and edit the current text.",
    },
  },
};
