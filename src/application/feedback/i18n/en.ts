import type { FeedbackCatalog } from "./catalog";

export const feedbackEn: FeedbackCatalog = {
  title: "Product feedback",
  help: "Record an observation locally and reassess it in a later version.",
  open: "Open product feedback",
  loading: "Loading product feedback …",
  empty: "You have not recorded any product feedback.",
  add: "Record product feedback",
  edit: "Edit observation",
  cancel: "Cancel",
  save: "Save",
  linkHelp: "Add the link here after submitting a report manually.",
  readOnly: "This note is read-only.",
  fields: {
    flow: "Affected workflow",
    observation: "Observation",
    expectation: "Expectation",
    impact: "Impact",
    version: "Observed version",
    external_ref: "Link to the submitted report",
    reassessments: "Reassessments",
  },
  issues: {
    "feedback.flow": () => "Enter the workflow on one line of up to 160 characters.",
    "feedback.text": () => "Enter up to 4,000 characters.",
    "feedback.version": () => "Enter the version on one line of up to 80 characters.",
    "feedback.link": () => "Enter a full HTTP or HTTPS link without credentials.",
    "feedback.reassessments": () => "Check the saved reassessments in the note.",
  },
  reassessment: {
    title: "Reassessment",
    version: "Version reassessed",
    text: "Result of the reassessment",
    save: "Add reassessment",
    saved: "Reassessment added.",
  },
  handoff: {
    title: "Report for sharing",
    detail:
      "Describe the workflow, observation, expectation and impact using neutral examples. Review the text for names, case details and internal assessments before copying it.",
    draft: "Sanitized report",
    showPreview: "Create preview",
    preview: "Report preview",
    approval: "I reviewed this text for external sharing.",
    copy: "Copy reviewed report",
    copied: "Report copied to the clipboard.",
  },
  errors: {
    record: { title: "Product feedback is incomplete", detail: "Check the marked fields." },
    reassessment: {
      field: {
        title: "Reassessment is incomplete",
        detail: "Enter the reassessed version and text of up to 4,000 characters.",
      },
      history: {
        title: "Saved reassessments are unreadable",
        detail: "Check the note in Obsidian before adding another reassessment.",
      },
    },
    handoff: {
      draft: {
        title: "The sanitized report is missing or too long",
        detail: "Enter a report of up to 4,000 characters.",
      },
      unreviewed: {
        title: "This version has not been reviewed",
        detail: "Check and confirm the current preview before copying.",
      },
    },
  },
};
