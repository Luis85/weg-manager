import { describe, expect, it, vi } from "vitest";
import {
  sendGmail,
  shareDrive,
} from "../../../../src/infrastructure/obsidian/google/google-transfer";

const owner = "pilot@example.test";
const recipient = "reader@example.test";
const secondRecipient = "other@example.test";
const attachment = { name: "Übersicht.pdf", bytes: Uint8Array.of(0xff, 0x00, 0x0d, 0x0a) };
const mail = {
  from: owner,
  to: [recipient],
  cc: ["copy@example.test"],
  bcc: ["hidden@example.test"],
  subject: "Geprüfter Sachstand",
  text: "Grüße\nZweite Zeile",
  attachments: [attachment],
  messageId: "<wm-123@example.test>",
};
const drive = { owner, recipients: [recipient], files: [attachment] };

const json = (body: object, status = 200) => Response.json(body, { status });
const ownerPermission = { id: "owner-1", type: "user", role: "owner", emailAddress: owner };
const recipientPermission = {
  id: "reader-1",
  type: "user",
  role: "reader",
  emailAddress: recipient,
};

function verifiedTarget(request: ReturnType<typeof mockRequests>) {
  return request
    .mockResolvedValueOnce(
      json({ id: "target-1", mimeType: "application/vnd.google-apps.folder", ownedByMe: true }),
    )
    .mockResolvedValueOnce(json({ permissions: [ownerPermission] }));
}

function mockRequests() {
  return vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected request"));
}

function requestAt(request: ReturnType<typeof mockRequests>, index: number) {
  const [url, options] = request.mock.calls[index] ?? [];
  if (typeof url !== "string" || options === undefined) throw new Error("Missing request");
  return { url, options };
}

function requestJson(options: RequestInit): Record<string, unknown> {
  if (typeof options.body !== "string") throw new Error("Expected a JSON body");
  return JSON.parse(options.body) as Record<string, unknown>;
}

function rawMail(request: ReturnType<typeof mockRequests>): string {
  const { raw } = requestJson(requestAt(request, 0).options);
  if (typeof raw !== "string" || !/^[a-zA-Z0-9_-]+$/u.test(raw))
    throw new Error("Expected Base64url mail");
  return Buffer.from(raw, "base64url").toString("utf8");
}

describe("Gmail pilot transport", () => {
  it("sends one RFC 5322 message with private recipient routing and exact attachment bytes", async () => {
    const request = mockRequests().mockResolvedValueOnce(json({ id: "message-1" }));
    await expect(sendGmail("synthetic-token", mail, request)).resolves.toEqual({
      status: "confirmed",
      value: { id: "message-1" },
    });

    expect(request).toHaveBeenCalledTimes(1);
    const { url, options } = requestAt(request, 0);
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    expect(options).toMatchObject({ method: "POST", redirect: "error" });
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer synthetic-token");
    const message = rawMail(request);
    expect(message).toContain(`Message-ID: ${mail.messageId}\r\n`);
    expect(message).toContain(`From: ${owner}\r\nTo: ${recipient}\r\n`);
    expect(message).toContain("Cc: copy@example.test\r\nBcc: hidden@example.test\r\n");
    expect(message).toContain(`=?UTF-8?B?${Buffer.from(mail.subject).toString("base64")}?=`);
    expect(message).toContain(Buffer.from("Grüße\r\nZweite Zeile").toString("base64"));
    expect(message).toContain("UTF-8''%C3%9Cbersicht.pdf");
    expect(message).toContain(Buffer.from(attachment.bytes).toString("base64"));
  });

  it("folds a long Unicode subject without splitting UTF-8 characters", async () => {
    const request = mockRequests().mockResolvedValueOnce(json({ id: "message-1" }));
    const subject = "🧱Résumé 〃".repeat(10);
    await sendGmail("synthetic-token", { ...mail, subject, attachments: [] }, request);
    const raw = rawMail(request);
    const subjectLines = /^Subject: [\s\S]*?(?=\r\nMIME-Version:)/mu.exec(raw)?.[0] ?? "";
    expect(subjectLines.split("\r\n").every((line) => line.length <= 76)).toBe(true);
    const encodedWords = [...subjectLines.matchAll(/=\?UTF-8\?B\?([a-z\d+/=]+)\?=/giu)];
    expect(encodedWords.length).toBeGreaterThan(1);
    expect(
      encodedWords.map(([, word]) => Buffer.from(word ?? "", "base64").toString("utf8")).join(""),
    ).toBe(subject);
    expect(raw).not.toContain("multipart/mixed");
  });

  it("preserves each reviewed attachment's name and bytes when two originals have the same basename", async () => {
    const request = mockRequests().mockResolvedValueOnce(json({ id: "message-1" }));
    const name = "Ä😀".repeat(18) + ".pdf";
    const files = [
      { name, bytes: Uint8Array.of(0, 1, 2, 3) },
      { name, bytes: Uint8Array.of(4, 5, 6, 7) },
    ];
    await sendGmail("synthetic-token", { ...mail, attachments: files }, request);
    const parts = rawMail(request).split("Content-Disposition: attachment;").slice(1);
    expect(parts).toHaveLength(2);
    expect(
      parts.map((part) => {
        const fragments = [...part.matchAll(/filename\*\d+\*=([^\r\n;]+)/gu)];
        return decodeURIComponent(
          fragments
            .map(([, fragment]) => fragment)
            .join("")
            .replace("UTF-8''", ""),
        );
      }),
    ).toEqual([name, name]);
    expect(parts[0]).toContain(Buffer.from(files[0]?.bytes ?? []).toString("base64"));
    expect(parts[1]).toContain(Buffer.from(files[1]?.bytes ?? []).toString("base64"));
  });

  it("rejects an injected recipient header without a network request", async () => {
    const request = mockRequests();
    await expect(
      sendGmail("synthetic-token", { ...mail, to: [`${recipient}\r\nBcc: ${owner}`] }, request),
    ).resolves.toEqual({ status: "failed", reason: "rejected" });
    expect(request).not.toHaveBeenCalled();
  });

  it.each([401, 403, 408, 429, 500, 503])(
    "classifies HTTP %s and performs no second attempt",
    async (status) => {
      const request = mockRequests().mockResolvedValueOnce(json({}, status));
      const authorization = status === 401 || status === 403;
      await expect(sendGmail("synthetic-token", mail, request)).resolves.toEqual({
        status: authorization ? "failed" : "unknown",
        reason: authorization ? "authorization" : "uncertain",
      });
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  it.each([true, false])(
    "does not retry or report success with network loss %s and no receipt",
    async (loss) => {
      const request = mockRequests();
      if (!loss) request.mockResolvedValueOnce(json({}));
      await expect(sendGmail("synthetic-token", mail, request)).resolves.toEqual({
        status: "unknown",
        reason: "uncertain",
      });
      expect(request).toHaveBeenCalledTimes(1);
    },
  );
});

describe("Drive pilot transport", () => {
  it("checks the destination, uploads exact bytes, and grants the named reader without notification", async () => {
    const request = verifiedTarget(mockRequests())
      .mockResolvedValueOnce(json({ id: "copy-1", parents: ["target-1"], ownedByMe: true }))
      .mockResolvedValueOnce(json({ permissions: [ownerPermission] }))
      .mockResolvedValueOnce(json(recipientPermission))
      .mockResolvedValueOnce(json({ permissions: [ownerPermission, recipientPermission] }));
    await expect(shareDrive("synthetic-token", drive, request)).resolves.toEqual([
      {
        name: attachment.name,
        target: { status: "confirmed", value: { id: "target-1" } },
        upload: { status: "confirmed", value: { id: "copy-1" } },
        permissions: [{ recipient, result: { status: "confirmed", value: { id: "reader-1" } } }],
        accessVerified: true,
        link: "https://drive.google.com/file/d/copy-1/view",
      },
    ]);
    expect(request.mock.calls.map(([, options]) => options?.method)).toEqual([
      "POST",
      "GET",
      "POST",
      "GET",
      "POST",
      "GET",
    ]);
    const target = requestAt(request, 0);
    expect(new URL(target.url).pathname).toBe("/drive/v3/files");
    expect(requestJson(target.options)).toEqual({
      name: "WEG Manager Pilot",
      mimeType: "application/vnd.google-apps.folder",
    });
    const { url: uploadUrl, options: uploadOptions } = requestAt(request, 2);
    expect(uploadUrl).toContain("https://www.googleapis.com/upload/drive/v3/files?");
    expect(new URL(uploadUrl).searchParams.get("uploadType")).toBe("multipart");
    if (!(uploadOptions.body instanceof Blob)) throw new Error("Expected a binary multipart body");
    const upload = Buffer.from(await uploadOptions.body.arrayBuffer());
    expect(upload.includes(Buffer.from(attachment.bytes))).toBe(true);
    expect(upload.toString("utf8")).toContain(
      JSON.stringify({ name: attachment.name, parents: ["target-1"] }),
    );
    const { url: grantUrl, options: grantOptions } = requestAt(request, 4);
    expect(new URL(grantUrl).pathname).toBe("/drive/v3/files/copy-1/permissions");
    expect(new URL(grantUrl).searchParams.get("sendNotificationEmail")).toBe("false");
    expect(requestJson(grantOptions)).toEqual({
      type: "user",
      role: "reader",
      emailAddress: recipient,
    });
  });

  it("reads every page before putting bytes in a target with broader access", async () => {
    const request = mockRequests()
      .mockResolvedValueOnce(
        json({ id: "target-1", mimeType: "application/vnd.google-apps.folder", ownedByMe: true }),
      )
      .mockResolvedValueOnce(json({ permissions: [ownerPermission], nextPageToken: "second-page" }))
      .mockResolvedValueOnce(json({ permissions: [{ type: "anyone", role: "reader" }] }));
    await expect(shareDrive("synthetic-token", drive, request)).resolves.toEqual([
      {
        name: attachment.name,
        target: { status: "confirmed", value: { id: "target-1" } },
        upload: { status: "failed", reason: "unverified-target" },
        permissions: [{ recipient, result: { status: "not-attempted" } }],
        accessVerified: false,
      },
    ]);
    expect(request).toHaveBeenCalledTimes(3);
    expect(new URL(requestAt(request, 2).url).searchParams.get("pageToken")).toBe("second-page");
    expect(request.mock.calls.slice(1).every(([, options]) => options?.method === "GET")).toBe(
      true,
    );
  });

  it("keeps an ambiguous empty target creation separate from any protected upload", async () => {
    const request = mockRequests().mockResolvedValueOnce(json({}, 504));
    await expect(shareDrive("synthetic-token", drive, request)).resolves.toEqual([
      {
        name: attachment.name,
        target: { status: "unknown", reason: "uncertain" },
        upload: { status: "not-attempted" },
        permissions: [{ recipient, result: { status: "not-attempted" } }],
        accessVerified: false,
      },
    ]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not start a copy when the Drive response cannot prove access to a folder", async () => {
    const request = mockRequests()
      .mockResolvedValueOnce(
        json({ id: "target-1", mimeType: "application/vnd.google-apps.folder", ownedByMe: true }),
      )
      .mockResolvedValueOnce(json({ permissions: [ownerPermission], nextPageToken: "unchanged" }))
      .mockResolvedValueOnce(json({ permissions: [], nextPageToken: "unchanged" }));
    const [file] = await shareDrive("synthetic-token", drive, request);
    expect(file).toMatchObject({
      target: { status: "confirmed", value: { id: "target-1" } },
      upload: { status: "failed", reason: "unverified-target" },
    });
    expect(request).toHaveBeenCalledTimes(3);
    expect(requestAt(request, 2).options.method).toBe("GET");
  });

  it("halts later copies if protected upload completion cannot be determined", async () => {
    const request = verifiedTarget(mockRequests()).mockRejectedValueOnce(
      new Error("Synthetic upload loss"),
    );
    const later = { name: "Later.md", bytes: Uint8Array.of(1) };
    const results = await shareDrive(
      "synthetic-token",
      { ...drive, files: [attachment, later] },
      request,
    );
    expect(results).toMatchObject([
      {
        target: { status: "confirmed", value: { id: "target-1" } },
        upload: { status: "unknown", reason: "uncertain" },
      },
      { name: later.name, upload: { status: "not-attempted" } },
    ]);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("retains the upload reference without granting access to a copy whose ACL is unverified", async () => {
    const request = verifiedTarget(mockRequests())
      .mockResolvedValueOnce(json({ id: "copy-1", parents: ["target-1"], ownedByMe: true }))
      .mockResolvedValueOnce(
        json({ permissions: [ownerPermission, { type: "domain", role: "reader" }] }),
      );
    const [file] = await shareDrive("synthetic-token", drive, request);
    expect(file).toEqual({
      name: attachment.name,
      target: { status: "confirmed", value: { id: "target-1" } },
      upload: { status: "confirmed", value: { id: "copy-1" } },
      permissions: [{ recipient, result: { status: "not-attempted" } }],
      accessVerified: false,
    });
    expect(request.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(2);
  });

  it("keeps ambiguous grant and later untouched recipients visible without repeating writes", async () => {
    const request = verifiedTarget(mockRequests())
      .mockResolvedValueOnce(json({ id: "copy-1", parents: ["target-1"], ownedByMe: true }))
      .mockResolvedValueOnce(json({ permissions: [ownerPermission] }))
      .mockRejectedValueOnce(new Error("Synthetic loss after request"));
    const [file] = await shareDrive(
      "synthetic-token",
      { ...drive, recipients: [recipient, secondRecipient] },
      request,
    );
    expect(file).toEqual({
      name: attachment.name,
      target: { status: "confirmed", value: { id: "target-1" } },
      upload: { status: "confirmed", value: { id: "copy-1" } },
      permissions: [
        { recipient, result: { status: "unknown", reason: "uncertain" } },
        { recipient: secondRecipient, result: { status: "not-attempted" } },
      ],
      accessVerified: false,
    });
    expect(request).toHaveBeenCalledTimes(5);
  });

  it("rechecks the permissions acknowledged so far before granting access to the next reader", async () => {
    const request = verifiedTarget(mockRequests())
      .mockResolvedValueOnce(json({ id: "copy-1", parents: ["target-1"], ownedByMe: true }))
      .mockResolvedValueOnce(json({ permissions: [ownerPermission] }))
      .mockResolvedValueOnce(json(recipientPermission))
      .mockResolvedValueOnce(
        json({ permissions: [ownerPermission, { ...recipientPermission, role: "writer" }] }),
      );
    const [file] = await shareDrive(
      "synthetic-token",
      { ...drive, recipients: [recipient, secondRecipient] },
      request,
    );
    expect(file?.permissions).toEqual([
      { recipient, result: { status: "confirmed", value: { id: "reader-1" } } },
      { recipient: secondRecipient, result: { status: "not-attempted" } },
    ]);
    expect(file?.link).toBeUndefined();
    expect(request).toHaveBeenCalledTimes(6);
  });

  it("withholds the link if the final verification reveals an unexpected grant", async () => {
    const request = verifiedTarget(mockRequests())
      .mockResolvedValueOnce(json({ id: "copy-1", parents: ["target-1"], ownedByMe: true }))
      .mockResolvedValueOnce(json({ permissions: [ownerPermission] }))
      .mockResolvedValueOnce(json(recipientPermission))
      .mockResolvedValueOnce(
        json({
          permissions: [ownerPermission, recipientPermission, { type: "anyone", role: "reader" }],
        }),
      );
    const [file] = await shareDrive("synthetic-token", drive, request);
    expect(file?.permissions[0]?.result.status).toBe("confirmed");
    expect(file?.accessVerified).toBe(false);
    expect(file?.link).toBeUndefined();
  });
});
