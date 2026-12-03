import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import { contactType } from "../../domain/contacts";
import {
  googleRecipients,
  uniqueGoogleRecipients,
  validGoogleRecipients,
  validGoogleSubject,
} from "../../domain/google";
import { matterType } from "../../domain/matters";
import { noteSnapshot, readOptionalRecord, sha256, VaultFiles } from "../notes";
import {
  attachmentDisclosure,
  readOutputForHandoff,
  withDispatchSource,
  type DispatchPreview,
} from "../outbox";
import { googleError } from "./errors";
import type { GoogleDriveInput, GoogleGmailInput, GooglePreview, PreparedSource } from "./ports";

type FileProof = { readonly path: string; readonly name: string; readonly proof: string };
const utf8 = new TextEncoder();
const maxFile = 5_000_000;

const original = ({ path, name, proof }: FileProof) =>
  Effect.gen(function* () {
    const contents = yield* VaultFiles.use((vault) => vault.read(path));
    if (contents === undefined || contents.byteLength > maxFile) {
      return yield* Effect.fail(googleError("attachment"));
    }
    const bytes = contents.slice();
    if ((yield* sha256(bytes)) !== proof) return yield* Effect.fail(googleError("attachment"));
    return { path, name, digest: proof, bytes };
  });

const chosenOriginals = (paths: readonly string[], options: readonly FileProof[]) =>
  Effect.gen(function* () {
    const distinct = new Set(paths);
    if (paths.length > 5 || distinct.size !== paths.length) {
      return yield* Effect.fail(googleError("attachment"));
    }
    return yield* Effect.forEach(paths, (path) => {
      const file = options.find((option) => option.path === path);
      return file === undefined ? Effect.fail(googleError("attachment")) : original(file);
    });
  });

const approvedOriginals = (
  community: string,
  matters: readonly string[],
  allowed: readonly string[],
) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(matterType);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const files = yield* attachmentDisclosure(community, matters, index);
    return files.flatMap(({ path, proof, name, disclosure }) =>
      proof === undefined || disclosure !== undefined || !allowed.includes(path)
        ? []
        : [{ path, proof, name }],
    );
  });

const communityName = (id: string) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(communityType);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const reference = index.byId.get(id);
    const live =
      reference === undefined
        ? undefined
        : yield* readOptionalRecord(communityType, { id, path: reference.path });
    const name = live?.values.name;
    return name === undefined ? yield* Effect.fail(googleError("review")) : name;
  });

const contactEmail = (id: string, community: string) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(contactType);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const reference = index.byId.get(id);
    const live =
      reference === undefined
        ? undefined
        : yield* readOptionalRecord(contactType, { id, path: reference.path });
    if (
      live === undefined ||
      live.values.inactive === true ||
      !live.values.roles?.some((role) => role.startsWith(community + ":"))
    )
      return undefined;
    return live.values.email;
  });

export const googleGmailRecipient = ({ recipient, communityId }: DispatchPreview) =>
  recipient.kind === "contact"
    ? contactEmail(recipient.id, communityId)
    : Effect.succeed(undefined);

const matchesContact = (email: string | undefined, recipients: readonly string[]): boolean =>
  email !== undefined &&
  recipients.length === 1 &&
  recipients[0]?.toLowerCase() === email.toLowerCase();

const ownerText = (dispatch: Pick<DispatchPreview, "text" | "texts">, input: GoogleGmailInput) => {
  if (dispatch.text !== undefined) return dispatch.text;
  const picked = dispatch.texts.filter(({ language }) => input.languages.includes(language));
  return picked.length === input.languages.length
    ? picked.map(({ text }) => text).join("\n\n---\n\n")
    : "";
};

const validGmail = ({ to, cc, bcc, subject }: GoogleGmailInput) =>
  validGoogleSubject(subject) &&
  validGoogleRecipients(to, true) &&
  validGoogleRecipients(cc, false) &&
  validGoogleRecipients(bcc, false);

type Basis = {
  readonly sourceId: string;
  readonly communityId: string;
  readonly details: Omit<GooglePreview, "id" | "service" | "account" | "files" | "messageId">;
  readonly files: readonly Effect.Success<ReturnType<typeof original>>[];
};

const gmailBasis = (dispatch: DispatchPreview, input: GoogleGmailInput) =>
  Effect.gen(function* () {
    if (!validGmail(input)) return yield* Effect.fail(googleError("fields"));
    const recipients = googleRecipients(input.to);
    const cc = googleRecipients(input.cc);
    const bcc = googleRecipients(input.bcc);
    const all = [...recipients, ...cc, ...bcc];
    if (!uniqueGoogleRecipients(all)) return yield* Effect.fail(googleError("fields"));
    return yield* withDispatchSource(dispatch.source, (current) =>
      Effect.gen(function* () {
        if (current.recipient.kind === "contact") {
          const email = yield* contactEmail(current.recipient.id, current.communityId);
          if (!matchesContact(email, all) || recipients.length !== 1) {
            return yield* Effect.fail(googleError("fields"));
          }
        }
        const text = ownerText(current, input);
        if (text.trim() === "" || utf8.encode(text).byteLength > 1_000_000) {
          return yield* Effect.fail(googleError("fields"));
        }
        const options =
          input.attachments.length === 0
            ? []
            : yield* approvedOriginals(
                current.communityId,
                current.matterIds,
                current.attachmentPaths,
              );
        return {
          sourceId: current.origin.id,
          communityId: current.communityId,
          details: {
            community: yield* communityName(current.communityId),
            recipientLabel: current.recipient.kind === "contact" ? current.recipient.label : "",
            title: input.subject.trim(),
            recipients,
            cc,
            bcc,
            text,
          },
          files: yield* chosenOriginals(input.attachments, options),
        } satisfies Basis;
      }),
    );
  });

const driveEmail = ({
  request,
  communityId,
}: Effect.Success<ReturnType<typeof readOutputForHandoff>>) =>
  request.audience.kind === "owners"
    ? Effect.succeed(undefined)
    : contactEmail(request.audience.contactId, communityId);

export const googleDriveChoices = (outputId: string) =>
  Effect.gen(function* () {
    const current = yield* readOutputForHandoff(outputId);
    const recipientEmail = yield* driveEmail(current);
    return {
      title: current.title,
      recipientLabel: current.recipientLabel,
      attachments: current.attachments.map(({ path, name }) => ({ path, name })),
      ...(recipientEmail === undefined ? {} : { recipientEmail }),
    };
  });

const driveBasis = (outputId: string, input: GoogleDriveInput) =>
  Effect.gen(function* () {
    if (!validGoogleRecipients(input.recipients, true))
      return yield* Effect.fail(googleError("fields"));
    const current = yield* readOutputForHandoff(outputId);
    const recipients = googleRecipients(input.recipients);
    if (
      current.request.audience.kind !== "owners" &&
      !matchesContact(yield* driveEmail(current), recipients)
    ) {
      return yield* Effect.fail(googleError("fields"));
    }
    const files = yield* chosenOriginals(input.attachments, current.attachments);
    const text = input.document ? current.text : "";
    if (input.document) {
      const bytes = utf8.encode(text);
      if (bytes.byteLength > maxFile || files.length >= 5)
        return yield* Effect.fail(googleError("attachment"));
      files.unshift({ path: "", name: "Sachstand.md", digest: yield* sha256(bytes), bytes });
    }
    if (files.length === 0) return yield* Effect.fail(googleError("fields"));
    return {
      sourceId: current.id,
      communityId: current.communityId,
      details: {
        community: current.communityLabel,
        recipientLabel: current.recipientLabel,
        title: current.title,
        recipients,
        cc: [],
        bcc: [],
        text,
      },
      files,
    } satisfies Basis;
  });

export const readGoogleBasis = (source: PreparedSource) =>
  Effect.gen(function* () {
    const basis = yield* source.service === "gmail"
      ? gmailBasis(source.dispatch, source.input)
      : driveBasis(source.outputId, source.input);
    const bytes = basis.files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
    if (bytes > 17_000_000) return yield* Effect.fail(googleError("attachment"));
    return basis;
  });

export type GoogleBasis = Effect.Success<ReturnType<typeof readGoogleBasis>>;
