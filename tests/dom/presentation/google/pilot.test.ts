import { Effect, Layer } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GoogleHost,
  GooglePilotError,
  connectGoogle,
  disconnectGoogle,
} from "../../../../src/application/google";
import { createOwnerInformation } from "../../../../src/application/outbox";
import { openRoute } from "../../../support/communities/screen";
import { AW, MANAGER, contactNote, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

const anchor = matterId(1);
const pilot = { subject: "pilot-test-id", email: "pilot@example.test" };
const seed = vault(["Dach.md", matterNote(1, { outcome: "Dach", next_step: "Termin klären." })]);
const outbox = { name: "outbox" } as const;
const output = { name: "output", matterId: anchor } as const;
await preloadSurface(outbox, output, { name: "google" });
afterEach(closeAll);

const fixture = (overrides: Partial<GoogleHost["Service"]> = {}) => {
  let configured = true;
  const authorize = vi.fn<GoogleHost["Service"]["authorize"]>(
    overrides.authorize ??
      ((services) =>
        Effect.succeed({
          ...pilot,
          services,
          accessToken: "fixture-token",
          expiresAt: Date.now() + 60_000,
        })),
  );
  const send = vi.fn<GoogleHost["Service"]["send"]>(
    overrides.send ?? (() => Effect.succeed({ status: "unknown", reason: "transport" })),
  );
  const link = "https://drive.google.com/file/d/file-fixture/view";
  const share = vi.fn<GoogleHost["Service"]["share"]>(
    overrides.share ??
      ((_token, { files, recipients }) =>
        Effect.succeed(
          files.map(({ name }) => ({
            name,
            accessVerified: true,
            upload: { status: "confirmed", value: { id: "file-fixture" } },
            permissions: recipients.map((recipient) => ({
              recipient,
              result: { status: "confirmed", value: { id: "permission-fixture" } },
            })),
            link,
          })),
        )),
  );
  return {
    googleHost: Layer.succeed(GoogleHost, {
      available: Effect.sync(() => configured),
      authorize,
      revoke: overrides.revoke ?? (() => Effect.void),
      send,
      share,
    }),
    authorize,
    send,
    share,
    link,
    setConfigured: (value: boolean) => {
      configured = value;
    },
  };
};

type Screen = Awaited<ReturnType<typeof openRoute>>;

const openOwnerDispatch = async (screen: Screen) => {
  await screen.runtime.runPromise(
    createOwnerInformation({
      title: "Dacharbeiten",
      community_id: AW,
      matter_ids: [anchor],
      attachment_paths: [],
      facts: "Beginn ist am Montag.",
      deadlines: "",
      actions: "",
      text_de: "Die Dacharbeiten beginnen am Montag.",
      text_en: "Roof work starts on Monday.",
    }),
  );
  await screen.until(() => expect(screen.q("outbox-owner-open")).toBeDefined());
  await screen.click(screen.q("outbox-owner-open"));
  await screen.until(() => expect(screen.q("outbox-owner-review-de")).toBeDefined());
  await screen.click(screen.q("outbox-owner-review-de"));
  await screen.until(() => expect(screen.text("outbox-owner-review-status-de")).toBe("Geprüft"));
  await screen.click(screen.q("outbox-owner-review-en"));
  await screen.until(() => expect(screen.q("outbox-dispatch")).toBeDefined());
  await screen.click(screen.q("outbox-dispatch"));
};

const openGoogleShare = async (screen: Screen, recipient: string) => {
  await screen.until(() => expect(screen.q("output-recipient")).toBeDefined());
  await choose(screen.q("output-recipient"), recipient);
  await screen.until(() => expect(screen.q("output-section-choice")).toBeDefined());
  await screen.click(screen.q("output-section-choice"));
  await screen.click(screen.q("output-render-preview"));
  await screen.until(() => expect(screen.q("output-confirm")).toBeDefined());
  await screen.click(screen.q("output-confirm"));
  await screen.click(screen.q("output-save"));
  await screen.until(() => expect(screen.q("google-drive-open")).toBeDefined());
  await screen.click(screen.q("google-drive-open"));
  await screen.until(() => expect(screen.q("google-to")).toBeDefined());
};

describe("Google desktop pilot", () => {
  it("opens the account page from the Outbox and explains when no pilot is configured", async () => {
    const screen = await openRoute(outbox, "outbox-screen");
    await screen.click(screen.q("google-open"));
    await screen.until(() => expect(screen.text("google-unavailable")).toContain("Desktop-Pilot"));
    expect(screen.q("google-connect")).toBeUndefined();
    expect(screen.q("google-send")).toBeUndefined();
    expect(screen.q("google-share")).toBeUndefined();
  });

  it("connects only the explicitly selected service without uploading or sending", async () => {
    const { googleHost, authorize, send, share } = fixture();
    const screen = await openRoute({ name: "google" }, "google-screen", { googleHost });
    await screen.until(() => expect(screen.q("google-connect")).toBeDefined());
    expect(screen.input("google-connect").disabled).toBe(true);
    await screen.click(screen.q("google-connect-drive"));
    await screen.click(screen.q("google-connect"));
    await screen.until(() =>
      expect(screen.text("google-account")).toBe("pilot@example.test · Google Drive"),
    );
    expect(authorize).toHaveBeenCalledExactlyOnceWith(["drive"]);
    expect(send).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
    await screen.click(screen.q("google-disconnect"));
    await screen.until(() => expect(screen.q("google-account")).toBeUndefined());
  });

  it("keeps the active account and disconnect available after configuration is removed", async () => {
    const { googleHost, setConfigured } = fixture();
    const screen = await openRoute(outbox, "outbox-screen", { googleHost });
    await screen.runtime.runPromise(connectGoogle(["gmail"]));
    setConfigured(false);
    await screen.click(screen.q("google-open"));
    await screen.until(() =>
      expect(screen.text("google-account")).toBe("pilot@example.test · Gmail-Versand"),
    );
    await screen.click(screen.q("google-disconnect"));
    await screen.until(() => expect(screen.q("google-unavailable")).toBeDefined());
  });

  it("keeps the selected services available for a new sign-in after the pilot account is denied", async () => {
    const { googleHost, authorize, send, share } = fixture({
      authorize: () => Effect.fail(new GooglePilotError({ reason: "denied" })),
    });
    const screen = await openRoute({ name: "google" }, "google-screen", { googleHost });
    await screen.until(() => expect(screen.q("google-connect-gmail")).toBeDefined());
    await screen.click(screen.q("google-connect-gmail"));
    await screen.click(screen.q("google-connect-drive"));
    await screen.click(screen.q("google-connect"));
    await screen.until(() =>
      expect(screen.root.querySelector("[role=alert]")?.textContent).toContain(
        "Zugriff verweigert",
      ),
    );
    expect(authorize).toHaveBeenCalledExactlyOnceWith(["gmail", "drive"]);
    expect(screen.input("google-connect-gmail").checked).toBe(true);
    expect(screen.input("google-connect-drive").checked).toBe(true);
    expect(screen.q("google-account")).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });

  it("sends only after fresh explicit review and records a manually checked Gmail outcome", async () => {
    const { googleHost, send } = fixture();
    const screen = await openRoute(outbox, "outbox-screen", { googleHost, seed });
    await screen.runtime.runPromise(connectGoogle(["gmail"]));
    await openOwnerDispatch(screen);
    await screen.until(() => expect(screen.q("google-gmail-open")).toBeDefined());
    await screen.click(screen.q("google-gmail-open"));
    await screen.type("google-to", "initial@example.test");
    await screen.type("google-cc", "board@example.test");
    await screen.click(screen.q("google-language-en"));
    await screen.click(screen.q("google-prepare"));
    await screen.until(() =>
      expect(screen.text("google-preview")).toContain("Roof work starts on Monday."),
    );
    expect(screen.text("google-preview")).toContain("board@example.test");
    expect(send).not.toHaveBeenCalled();
    await screen.type("google-to", "changed@example.test");
    expect(screen.q("google-send")).toBeUndefined();
    await screen.click(screen.q("google-prepare"));
    await screen.until(() =>
      expect(screen.text("google-preview")).toContain("changed@example.test"),
    );
    await screen.click(screen.q("google-send"));
    await screen.until(() => expect(screen.text("google-result-status")).toBe("Ausgang unklar"));
    expect(send).toHaveBeenCalledTimes(1);
    const [token, sent] = send.mock.calls[0] ?? [];
    expect(token).toBe("fixture-token");
    expect(sent?.to).toEqual(["changed@example.test"]);
    expect(sent?.cc).toEqual(["board@example.test"]);
    expect(sent?.text).toBe("Roof work starts on Monday.");
    await screen.click(screen.q("google-not-found"));
    await screen.until(() =>
      expect(screen.text("google-result-status")).toBe("Manuell als nicht versandt dokumentiert"),
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("shares the chosen saved output once and copies its verified Drive link separately", async () => {
    const { googleHost, share, link } = fixture();
    const screen = await openRoute(output, "output-screen", { googleHost, seed });
    await screen.runtime.runPromise(connectGoogle(["drive"]));
    await openGoogleShare(screen, "owners");
    expect(screen.input("google-document").checked).toBe(false);
    await screen.type("google-to", "owner@example.test");
    await screen.click(screen.q("google-document"));
    await screen.click(screen.q("google-prepare"));
    await screen.until(() => expect(screen.text("google-preview")).toContain("owner@example.test"));
    expect(share).not.toHaveBeenCalled();
    await screen.click(screen.q("google-share"));
    await screen.until(() =>
      expect(screen.text("google-result-status")).toBe("Vom Dienst bestätigt"),
    );
    expect(share).toHaveBeenCalledTimes(1);
    const [token, shared] = share.mock.calls[0] ?? [];
    expect(token).toBe("fixture-token");
    expect(shared?.recipients).toEqual(["owner@example.test"]);
    expect(shared?.files.map(({ name }) => name)).toEqual(["Sachstand.md"]);
    expect(screen.clipboard.writes()).toEqual([]);
    await screen.click(screen.q("google-copy-link"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual([link]));
    expect(share).toHaveBeenCalledTimes(1);
  });

  it("requires a fresh Gmail review after disconnect and displays both confirmed message references", async () => {
    const { googleHost, send } = fixture({
      send: () => Effect.succeed({ status: "confirmed", value: { id: "confirmed-reference" } }),
    });
    const screen = await openRoute(outbox, "outbox-screen", { googleHost, seed });
    await screen.runtime.runPromise(connectGoogle(["gmail"]));
    await openOwnerDispatch(screen);
    await screen.until(() => expect(screen.q("google-gmail-open")).toBeDefined());
    await screen.click(screen.q("google-gmail-open"));
    await screen.type("google-to", "incomplete");
    await screen.click(screen.q("google-prepare"));
    expect(document.activeElement).toBe(screen.q("google-to"));
    expect(screen.input("google-to").getAttribute("aria-invalid")).toBe("true");
    await screen.type("google-to", "owner@example.test");
    await screen.type("google-subject", " ");
    await screen.click(screen.q("google-prepare"));
    expect(document.activeElement).toBe(screen.q("google-subject"));
    await screen.type("google-subject", "Dacharbeiten im Test");
    await screen.type("google-bcc", "archive@example.test");
    await screen.click(screen.q("google-language-de"));
    await screen.click(screen.q("google-language-en"));
    await screen.click(screen.q("google-prepare"));
    await screen.until(() =>
      expect(screen.text("google-preview")).toContain("archive@example.test"),
    );
    expect(screen.text("google-preview")).toContain("Die Dacharbeiten beginnen am Montag.");
    expect(screen.text("google-preview")).toContain("Roof work starts on Monday.");
    await screen.runtime.runPromise(disconnectGoogle);
    await screen.click(screen.q("google-send"));
    await screen.until(() => expect(screen.q("google-preview")).toBeUndefined());
    expect(send).not.toHaveBeenCalled();
    expect(screen.input("google-bcc").value).toBe("archive@example.test");
    expect(document.activeElement).toBe(screen.q("google-prepare"));
    await screen.runtime.runPromise(connectGoogle(["gmail"]));
    await screen.click(screen.q("google-language-de"));
    await screen.click(screen.q("google-prepare"));
    await screen.until(() => expect(screen.q("google-preview")).toBeDefined());
    expect(screen.text("google-preview")).not.toContain("Die Dacharbeiten beginnen am Montag.");
    await screen.click(screen.q("google-send"));
    await screen.until(() =>
      expect(screen.text("google-result-status")).toBe("Vom Dienst bestätigt"),
    );
    expect(screen.text("google-result-reference")).toContain("@weg-manager.invalid");
    expect(screen.text("google-service-reference")).toBe("confirmed-reference");
    expect(screen.text("google-result")).toContain("Die Zustellung ist damit noch offen.");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[1].bcc).toEqual(["archive@example.test"]);
  });

  it("reports a Drive upload separately from failed permissions and permits manual checking without retrying", async () => {
    const { googleHost, share } = fixture({
      share: (_token, { files, recipients }) =>
        Effect.succeed(
          files.map(({ name }) => ({
            name,
            accessVerified: false,
            target: { status: "confirmed", value: { id: "verified-folder" } },
            upload: { status: "confirmed", value: { id: "uploaded-file" } },
            permissions: recipients.map((recipient) => ({
              recipient,
              result: { status: "failed", reason: "forbidden" },
            })),
          })),
        ),
    });
    const screen = await openRoute(output, "output-screen", {
      googleHost,
      seed: (notes) => {
        seed(notes);
        notes.seed(
          "WEG Manager/Kontakte/Verwaltung.md",
          contactNote(201, AW, {
            name: "Verwaltung",
            roles: [`${AW}:manager`],
            email: "office@example.test",
          }),
        );
      },
    });
    await screen.runtime.runPromise(connectGoogle(["drive"]));
    await openGoogleShare(screen, `manager:${MANAGER}`);
    expect(screen.input("google-to").value).toBe("office@example.test");
    await screen.click(screen.q("google-document"));
    await screen.click(screen.q("google-prepare"));
    await screen.until(() =>
      expect(screen.text("google-preview")).toContain("office@example.test"),
    );
    await screen.click(screen.q("google-share"));
    await screen.until(() =>
      expect(screen.text("google-result-status")).toBe("Teilweise ausgeführt"),
    );
    expect(screen.text("google-result")).toContain("Zielordner · Bestätigt verified-folder");
    expect(screen.text("google-result")).toContain("Upload · Bestätigt uploaded-file");
    expect(screen.text("google-result")).toContain("office@example.test · Fehlgeschlagen");
    expect(screen.q("google-copy-link")).toBeUndefined();
    await screen.click(screen.q("google-found"));
    await screen.until(() =>
      expect(screen.text("google-result-status")).toBe("Drive-Freigabe manuell bestätigt"),
    );
    expect(screen.q("google-copy-link")).toBeUndefined();
    expect(screen.clipboard.writes()).toEqual([]);
    expect(share).toHaveBeenCalledTimes(1);
  });
});
