import type { DriveTransferResult, GoogleFile } from "../../../application/google";
import {
  googleAddress,
  googleFiles,
  googleIdResult,
  googleObject,
  googlePost,
  googleRecipients,
  googleRequest,
  rejectedWrite,
  unknownWrite,
  type GoogleRequest,
} from "./google-transfer-http";

interface DriveInput {
  readonly owner: string;
  readonly recipients: readonly string[];
  readonly files: readonly GoogleFile[];
}

const DRIVE_API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const unverified = { status: "failed", reason: "unverified-target" } as const;
const notAttempted = { status: "not-attempted" } as const;

function permissionsUrl(fileId: string, search: Record<string, string>): string {
  return `${DRIVE_API}/${fileId}/permissions?${new URLSearchParams(search)}`;
}

async function permissionPage(
  request: GoogleRequest,
  fileId: string,
  pageToken: string | undefined,
) {
  const search = {
    fields: "nextPageToken,permissions(id,type,role,emailAddress,deleted,view,expirationTime)",
    includePermissionsForView: "published",
    ...(pageToken === undefined ? {} : { pageToken }),
  };
  const result = await request(permissionsUrl(fileId, search));
  if (result.status !== "confirmed") return undefined;
  const body = googleObject(result.value);
  if (!Array.isArray(body?.permissions)) return undefined;
  return { entries: body.permissions as unknown[], next: body.nextPageToken };
}

async function readPermissions(request: GoogleRequest, fileId: string, expectedCount: number) {
  const permissions: unknown[] = [];
  const seen = new Set<string>();
  let pageToken: string | undefined;
  // There can be at most one owner and 25 approved readers. Reject incomplete or anomalous lists.
  for (let page = 0; page < 30; page += 1) {
    // oxlint-disable-next-line no-await-in-loop -- The preceding page supplies the next token.
    const result = await permissionPage(request, fileId, pageToken);
    if (result === undefined) return undefined;
    permissions.push(...result.entries);
    if (permissions.length > expectedCount) return undefined;
    const { next } = result;
    if (next === undefined) return permissions;
    if (typeof next !== "string" || next.length === 0 || seen.has(next)) return undefined;
    seen.add(next);
    pageToken = next;
  }
  return undefined;
}

function permissionEmail(value: unknown, role: "owner" | "reader"): string | undefined {
  const permission = googleObject(value);
  if (permission?.type !== "user" || permission.role !== role || permission.deleted === true)
    return undefined;
  if (permission.view !== undefined || permission.expirationTime !== undefined) return undefined;
  return typeof permission.emailAddress === "string"
    ? permission.emailAddress.toLowerCase()
    : undefined;
}

async function matchesPermissions(
  request: GoogleRequest,
  fileId: string,
  owner: string,
  readers: readonly string[],
) {
  const permissions = await readPermissions(request, fileId, readers.length + 1);
  if (permissions?.length !== readers.length + 1) return false;
  if (
    !permissions.some((permission) => permissionEmail(permission, "owner") === owner.toLowerCase())
  )
    return false;
  const actual = new Set(permissions.map((permission) => permissionEmail(permission, "reader")));
  return readers.every((reader) => actual.has(reader.toLowerCase()));
}

function personalDestination(value: unknown): boolean {
  const folder = googleObject(value);
  return (
    folder?.mimeType === FOLDER_MIME && folder.ownedByMe === true && folder.driveId === undefined
  );
}

async function createTarget(request: GoogleRequest) {
  // With no explicit parent, Drive creates this empty folder in the signed-in user's My Drive.
  const response = await request(
    `${DRIVE_API}?fields=id,mimeType,ownedByMe,driveId`,
    googlePost({ name: "WEG Manager Pilot", mimeType: FOLDER_MIME }),
  );
  const receipt = googleIdResult(response);
  const id =
    response.status === "confirmed" &&
    receipt.status === "confirmed" &&
    personalDestination(response.value)
      ? receipt.value.id
      : undefined;
  return { receipt, id };
}

function uploadRequest(file: GoogleFile, parent: string): RequestInit {
  const boundary = `wm-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name: file.name, parents: [parent] });
  return {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body: new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      Uint8Array.from(file.bytes),
      `\r\n--${boundary}--\r\n`,
    ]),
  };
}

function residesInTarget(value: unknown, target: string): boolean {
  const entry = googleObject(value);
  if (entry?.ownedByMe !== true || entry.driveId !== undefined) return false;
  return Array.isArray(entry.parents) && entry.parents.length === 1 && entry.parents[0] === target;
}

async function grantReader(request: GoogleRequest, fileId: string, recipient: string) {
  const response = await request(
    permissionsUrl(fileId, {
      sendNotificationEmail: "false",
      fields: "id,type,role,emailAddress,deleted,view,expirationTime",
    }),
    googlePost({ type: "user", role: "reader", emailAddress: recipient }),
  );
  if (response.status !== "confirmed") return response;
  if (permissionEmail(response.value, "reader") !== recipient.toLowerCase()) return unknownWrite;
  return googleIdResult(response);
}

function unsharedFile(
  name: string,
  upload: DriveTransferResult["upload"],
  recipients: readonly string[],
): DriveTransferResult {
  return {
    name,
    upload,
    permissions: recipients.map((recipient) => ({ recipient, result: notAttempted })),
    accessVerified: false,
  };
}

async function verifyAndGrant(
  request: GoogleRequest,
  fileId: string,
  owner: string,
  recipients: readonly string[],
  file: DriveTransferResult,
): Promise<DriveTransferResult> {
  const permissions = [...file.permissions];
  const acknowledged: string[] = [];
  for (const [index, recipient] of recipients.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- Verify the current ACL after the previous grant.
    if (!(await matchesPermissions(request, fileId, owner, acknowledged))) break;
    // oxlint-disable-next-line no-await-in-loop -- Drive requires sequential permission changes on a file.
    const result = await grantReader(request, fileId, recipient);
    permissions[index] = { recipient, result };
    if (result.status !== "confirmed") break;
    acknowledged.push(recipient);
  }
  const accessVerified =
    acknowledged.length === recipients.length &&
    (await matchesPermissions(request, fileId, owner, acknowledged));
  return {
    ...file,
    permissions,
    accessVerified,
    ...(accessVerified ? { link: `https://drive.google.com/file/d/${fileId}/view` } : {}),
  };
}

async function uploadPrivateCopy(
  request: GoogleRequest,
  target: string,
  { owner, recipients }: DriveInput,
  file: GoogleFile,
): Promise<DriveTransferResult> {
  if (!(await matchesPermissions(request, target, owner, [])))
    return unsharedFile(file.name, unverified, recipients);
  const response = await request(
    `${UPLOAD_API}?uploadType=multipart&fields=id,parents,ownedByMe,driveId`,
    uploadRequest(file, target),
  );
  const upload = googleIdResult(response);
  const uploaded = unsharedFile(file.name, upload, recipients);
  if (response.status !== "confirmed" || upload.status !== "confirmed") return uploaded;
  if (!residesInTarget(response.value, target)) return uploaded;
  return verifyAndGrant(request, upload.value.id, owner, recipients, uploaded);
}

function eligibleDrive(input: DriveInput): boolean {
  const names = new Set(input.recipients.map((address) => address.toLowerCase()));
  return (
    googleAddress(input.owner) &&
    googleRecipients(input.recipients) &&
    names.size === input.recipients.length &&
    !names.has(input.owner.toLowerCase()) &&
    googleFiles(input.files)
  );
}

export async function shareDrive(token: string, input: DriveInput, request: typeof fetch) {
  if (input.files.length === 0) return [];
  if (!eligibleDrive(input))
    return input.files.map((file) => unsharedFile(file.name, rejectedWrite, input.recipients));
  const send = googleRequest(token, request);
  const { receipt, id } = await createTarget(send);
  const results: DriveTransferResult[] = [];
  let nextFileAllowed: boolean = true;
  for (const [index, file] of input.files.entries()) {
    const skipped = index === 0 && receipt.status === "confirmed" ? unverified : notAttempted;
    const result: DriveTransferResult =
      nextFileAllowed && id !== undefined
        ? // oxlint-disable-next-line no-await-in-loop -- An unresolved write blocks later uploads.
          await uploadPrivateCopy(send, id, input, file)
        : unsharedFile(file.name, skipped, input.recipients);
    nextFileAllowed = result.accessVerified;
    results.push(index === 0 ? { ...result, target: receipt } : result);
  }
  return results;
}
