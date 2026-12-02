import { LABEL_MAX_LENGTH, NAME_MAX_LENGTH } from "../../../domain/communities";
import type { CommunitiesCatalog } from "./catalog";

const oneLine = (label: string, max: number) =>
  `Enter one line of at most ${max} characters for “${label}”.`;

/** English, sentence case as in Obsidian: first the cause, then the action. */
export const communitiesEn: CommunitiesCatalog = {
  route: "Communities",
  screen: {
    title: "Communities",
    intro: (folder) => `Each community is a note in the folder “${folder}”.`,
    add: "Add community",
    loading: "Loading communities…",
    empty:
      "Your communities appear here, such as a homeowners' association (WEG) and its underground car park.",
    edit: "Edit",
    remove: "Delete",
    editLabel: (name) => `Edit ${name}`,
    removeLabel: (name) => `Delete ${name}`,
    readOnly: "Read-only",
    selected: "Current",
    summary: (kind, unitLabel) => `${kind} (${unitLabel})`,
  },
  fields: {
    name: "Name",
    short_code: "Short code",
    color: "Color",
    kind: "Kind",
    unit_label: "Unit label",
    board_name: "Board member name",
    board_role: "Board role",
    closing_de: "German closing",
    closing_en: "English closing",
  },
  boardProfile: "Board profile for new message bundles",
  noShortCode: "?",
  shortCodeHint: "2–5 letters or digits, e.g. AW.",
  unitLabelHelp: "What the units are called, e.g. units or parking spaces.",
  colors: {
    teal: "Teal",
    violet: "Violet",
    blue: "Blue",
    rust: "Rust red",
    slate: "Slate gray",
    amber: "Amber",
    pink: "Pink",
    olive: "Olive",
  },
  colorTaken: (color) => `${color}, already in use`,
  preview: "Preview",
  builtInKinds: [
    { kind: "WEG", unit_label: "Units" },
    { kind: "Underground car park", unit_label: "Parking spaces" },
  ],
  suggestions: "Suggestions:",
  suggestion: ({ kind, unit_label }) => `${kind} · ${unit_label}`,
  form: {
    createTitle: "New community",
    editTitle: "Edit community",
    save: "Save",
    cancel: "Cancel",
  },
  deletion: { title: "Delete community" },
  switcher: {
    label: "Community",
    loading: "Loading…",
    choose: "Choose the community you work in.",
    none: "No community yet",
    unavailable:
      "No community can be chosen while its entries are wrong. Fix them under “Communities”.",
  },
  missing: {
    name: "Enter a name.",
    short_code: "Enter a short code.",
    color: "Choose a color.",
    kind: "Enter a kind or choose a suggestion.",
    unit_label: "Enter what the units are called.",
  },
  issues: {
    "name.invalid": (_, label) => oneLine(label, NAME_MAX_LENGTH),
    "board-profile.invalid": (_, label) => oneLine(label, NAME_MAX_LENGTH),
    "name.too-long": (_, label) =>
      `“${label}” makes a file name that is too long, because some characters take more space. Shorten the name.`,
    "name.taken": () => "A note with that name already exists. Choose a different name.",
    "short-code.invalid": () => "The short code needs 2–5 letters (A–Z) or digits.",
    "short-code.taken": ({ value, other }) =>
      `“${other}” already uses ${value}. Choose another short code.`,
    "short-code.duplicate": ({ value, other }) =>
      `“${other}” has the same short code ${value}. Give one of them a different short code.`,
    "color.unknown": ({ value }) => `The saved color “${value}” isn't available. Choose a color.`,
    "color.taken": () => "Another community already uses this color. Choose another one.",
    "kind.invalid": (_, label) => oneLine(label, LABEL_MAX_LENGTH),
    "unit-label.invalid": (_, label) => oneLine(label, LABEL_MAX_LENGTH),
  },
  errors: {
    invalid: {
      title: "Community not saved",
      detail: "Some entries are missing or invalid. Fix the marked fields and save again.",
    },
    setupReviewChanged: {
      title: "The vault has changed",
      detail: "Your entries are kept. Review the current details before creating the notes.",
    },
  },
  setup: {
    title: "Set up WEG Manager",
    intro:
      "Keep on top of board work from week to week. Everything stays in your vault as notes, with no account or AI needed.",
    progress: "Setup progress",
    entryStep: "Communities",
    reviewStep: "Review",
    entryHeading: "Which community are you on the board for?",
    reviewHeading: "Review communities",
    detailsHeading: "Change details",
    nameExample: "e.g. North Court residences",
    added: "Communities added to setup",
    more: "Add another community",
    moreHint: "For example, your underground car park.",
    review: "Review",
    back: "Back to communities",
    edit: "Change",
    editLabel: (name) => `Change details for ${name}`,
    remove: "Remove",
    removeLabel: (name) => `Remove ${name} from setup`,
    saveEntry: "Keep details",
    saveDetails: "Keep details and review",
    location: (folder) => `The notes go in “${folder}”.`,
    beforeWrite:
      "Notes are written when you create the communities. You can edit their details later.",
    create: (count) => (count === 1 ? "Create community" : `Create ${count} communities`),
    creating: "Creating communities…",
    created: "Created",
    needsReview: "Review details",
    existing: "Your vault now has a valid community.",
    overview: "Go to Overview",
    continueSetup: "Continue setup",
    broken: "Some community notes need attention.",
    openIssues: "Open Data issues",
    openCommunities: "Open communities",
  },
};
