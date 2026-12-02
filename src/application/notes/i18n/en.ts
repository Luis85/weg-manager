import type { NotesCatalog } from "./catalog";

/** English, sentence case as in Obsidian: first the cause, then the action. */
export const notesEn: NotesCatalog = {
  fileContracts: {
    title: "File contracts",
    detail:
      "Save the Markdown contracts and guide in your vault. They explain how to read and edit the notes with a regular text editor.",
    save: "Save file contracts as ZIP",
    saving: "Packing file contracts …",
    saved: "ZIP saved.",
  },
  errors: {
    emptyBackup: {
      title: "No files to back up",
      detail: "The workspace is empty. Add a record or check the workspace folder.",
    },
    changedBackup: {
      title: "Backup selection changed",
      detail: "The files or an original reference changed. Check a fresh preview.",
    },
    workspaceRestore: {
      title: "Couldn't restore the backup",
      detail: {
        archive: "The backup could not be verified. Choose a readable ZIP backup from WEG Manager.",
        root: "The destination vault's workspace folder differs from the backup. Use a vault configured with the same workspace folder.",
        destination:
          "The destination vault contains files or folders that conflict with this restore. Open an empty vault or choose the same backup to resume a restore you started.",
        changed: "The destination changed after you reviewed it. Preview the backup again.",
        unconfirmed:
          "You haven't confirmed the preview. Review the backup and confirm the restore.",
        interrupted:
          "The restore was interrupted. Preview the same ZIP backup again before continuing with the remaining files.",
      },
    },
    invalidArchive: {
      title: "ZIP could not be created",
      detail:
        "The selection contains unsupported paths or exceeds ZIP limits. Check the selected files.",
    },
    notFound: {
      title: "Note not found",
      detail: "The note was moved or deleted. Check that it's still in the vault.",
    },
    pathTaken: {
      title: "Name already taken",
      detail: "The folder already has a note with this name. Choose another name.",
    },
    invalidName: {
      title: "Can't use this name",
      detail: {
        empty: "The name is empty. Enter a name.",
        "forbidden-character":
          "The name contains a character that file names can't hold, such as a slash or a colon. Remove it.",
        "leading-dot":
          "The name starts with a dot, so Obsidian would hide the note. Remove the dot.",
      },
    },
    unreadable: {
      title: "Can't read properties",
      detail:
        "The properties at the top of the note are malformed, so WEG Manager can't change them. Open the note, fix its properties, then save again.",
    },
    write: {
      title: "Note not saved",
      detail: "Obsidian couldn't write the note. Try again.",
    },
    trash: {
      title: "Note not deleted",
      detail: "Obsidian couldn't move the note to the trash. Try again.",
    },
    localRemove: {
      title: "Original not removed",
      detail:
        "The file is now in the vault, but its original outside could not be removed. Delete it yourself if you no longer need it.",
    },
    open: {
      title: "Note not opened",
      detail: "Obsidian couldn't open the note in a tab. Try again.",
    },
    editConflict: {
      title: "Note changed while you were editing",
      detail:
        "The note was also changed outside this form, in fields you edited. Choose the value to keep for each, then save again.",
    },
    writeRefused: {
      title: "Can't save the note",
      detail: {
        "other-type":
          "The note is no longer a record of this type. Check its schema property in Obsidian.",
        "newer-version":
          "The note was saved by a newer version of WEG Manager in the meantime, for example on another device. Update WEG Manager, then open the note again.",
        identity:
          "The note's id was changed, so it now belongs to another record. Close the form and open it again.",
        "duplicate-id":
          "Another note has the same id, so it's unclear which one is meant. Delete the duplicate note in Obsidian, then try again.",
        "migration-failed":
          "The note couldn't be converted to the current version. Open the note and check its properties.",
        layout:
          "The note's properties are written in a form WEG Manager can't change without changing other lines too. In Obsidian, write each property on a line of its own as key: value between two --- lines, then save again.",
      },
    },
    indexRead: {
      title: "Couldn't read notes",
      detail: "Obsidian couldn't read every note, so the list may be incomplete. Try again.",
    },
  },
  openNote: {
    label: "Open in Obsidian",
    labelFor: (name) => `Open ${name} in Obsidian`,
  },
  conflict: {
    title: "Note changed while you were editing",
    detail:
      "These fields were also changed outside this form, for example on another device. Choose the value to keep for each, then save.",
    loaded: (value) => `When you opened it: ${value}`,
    mine: (value) => `Your entry: ${value}`,
    theirs: (value) => `Now in the note: ${value}`,
    apply: "Save choice",
    empty: "(empty)",
    checked: "Yes",
    unchecked: "No",
  },
  deletion: {
    detail: (name) => `“${name}” will be moved to Obsidian's trash, where you can restore it.`,
    confirm: "Move to trash",
    cancel: "Cancel",
  },
  discard: {
    title: "Discard your input?",
    detail: "Your input in this form isn't saved yet. If you discard it, it's lost.",
    confirm: "Discard",
    keep: "Keep editing",
  },
  backup: {
    title: "Backup",
    intro:
      "Back up your workspace as a local ZIP. Check the files and any missing originals first.",
    scope:
      "Keep this archive for your own records. Create recipient packages from a reviewed output.",
    preview: "Preview backup selection",
    loading: "Checking the workspace …",
    selection: (root, count) =>
      `Workspace folder ${root} · ${count} ${count === 1 ? "file" : "files"}`,
    files: "Included files",
    missing: "Missing originals",
    empty: "There are no files to back up in this workspace.",
    save: "Save backup",
    saveIncomplete: "Save backup without missing originals",
    saved: "Backup saved",
  },
  restore: {
    title: "Restore a backup",
    chooseFile: "Choose ZIP backup",
    targetHint:
      "Select the ZIP file from outside the destination vault. Use an empty vault with the same workspace folder or resume the same interrupted restore. WEG Manager adds missing files at their original paths.",
    preview: "Preview restore",
    reading: "Checking the backup …",
    applying: "Restoring files …",
    root: "Workspace folder",
    createdOn: "Backed up on",
    total: "Files in the backup",
    present: "Already present",
    pending: "To restore",
    missing: "Originals missing from the backup",
    confirm: "I reviewed the preview and want to restore the files to their original paths.",
    confirmIncomplete:
      "I want to restore the available files with the missing originals listed above.",
    apply: "Restore files",
    done: (count) =>
      count === 0
        ? "All files from the backup are present."
        : `${count} ${count === 1 ? "file" : "files"} restored.`,
  },
  dataIssues: {
    title: "Data issues",
    intro:
      "WEG Manager notes the plugin can't read or assign to a type are listed here. Open a note in Obsidian to fix it there.",
    loading: "Checking notes…",
    none: "Every WEG Manager note can be read.",
    otherNotes: "Other WEG Manager notes",
    count: (notes) => (notes === 1 ? "1 note" : `${notes} notes`),
  },
  notices: {
    created: (name) => `“${name}” created`,
    saved: (name) => `“${name}” saved`,
    deleted: (name) => `“${name}” moved to the trash`,
  },
  recordIssues: {
    "schema.malformed": () =>
      "The schema property is malformed, so the note is read-only. Open the note and fix its schema property.",
    "schema.newer": () =>
      "The note was saved by a newer version of WEG Manager, for example on another device, so it's read-only here. Update WEG Manager to edit it.",
    "migration.failed": () =>
      "The note couldn't be converted to the current version, so it's read-only. Open the note and check its properties.",
    "id.missing": () =>
      "The note has no id property, so it's read-only. Restore the id in Obsidian, for example from a backup.",
    "id.malformed": () =>
      "The note's id property isn't valid, so it's read-only. Restore the original id in Obsidian.",
    "id.other-type": () =>
      "The note's id belongs to another type, so it's read-only. Check schema and id in Obsidian.",
    "id.duplicate": ({ other }) =>
      `The note “${other}” has the same id, so both are read-only. Delete the duplicate note in Obsidian.`,
  },
  fieldIssues: {
    "field.missing": (label) => `“${label}” is missing. Enter a value.`,
    "field.text": (label) => `“${label}” isn't text. Enter text.`,
    "field.number": (label) => `“${label}” isn't a number. Enter a number.`,
    "field.checkbox": (label) => `“${label}” isn't a checkbox value. Check or uncheck it.`,
    "field.date": (label) => `“${label}” isn't a valid date. Enter a date as YYYY-MM-DD.`,
    "field.list": (label) => `“${label}” isn't a list of text. Enter a list.`,
    "field.reference": (label) =>
      `“${label}” isn't a valid reference to a record. Choose the record again.`,
    "field.references": (label) =>
      `“${label}” holds a reference to a record that isn't valid. Choose the records again.`,
  },
  referenceIssues: {
    "reference.missing": ({ id }, label) =>
      `“${label}” refers to a record that doesn't exist (“${id}”). Restore its note or remove the reference.`,
  },
  unindexedIssues: {
    "schema.malformed": () =>
      "The schema property is malformed, so WEG Manager can't tell the note's type. Open the note and fix its schema property.",
    "schema.unknown-type": ({ type }) =>
      `The note is marked as type “${type}”, which this version of WEG Manager doesn't know. Update WEG Manager or fix the schema property in Obsidian.`,
    "frontmatter.unreadable": () =>
      "The properties at the top of the note are malformed, so WEG Manager can't read them. Open the note and fix its properties.",
  },
};
