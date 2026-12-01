// The second entry of the notes module's application layer (ADR 0006, amendment 22.11.2026): the
// kit the `NoteStore` adapters build on. Only `src/infrastructure/**` (and tests) import it;
// features reach the vault through `NoteStore` alone. ESLint and fallow enforce both.
export { asDefect, createNote, isFileGone, trashCommand, writeCommand } from "./command";
export { copyFrontmatter, recordNotes } from "./frontmatter";
export { bodyOfText, frontmatterOfBytes, newNoteText, updateNoteText } from "./note-text";
export { planNewFile } from "./files";
export { pathsInFolder, planRename, vaultFolder } from "./paths";
