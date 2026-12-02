import { Effect, Equal } from "effect";
import { validAgendaSelection, type AgendaRequest } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { sha256, VaultFiles } from "../notes";
import { Messages, SettingsService, today } from "../shell";
import { formatAgenda } from "./agenda-markdown";
import { readAgendaItems } from "./agenda-records";
import { invalidOutput } from "./output-preview";

export type { AgendaRequest } from "../../domain/outbox";
export { readAgendaChoices } from "./agenda-records";

const utf8 = new TextEncoder();

const agendaContent = (input: AgendaRequest) =>
  Effect.gen(function* () {
    if (!validAgendaSelection(input)) return yield* Effect.fail(invalidOutput("selection"));
    const request = { communityId: input.communityId, cardIds: [...input.cardIds] };
    const { communityLabel, items } = yield* readAgendaItems(request.communityId, request.cardIds);
    const { rootFolder } = yield* (yield* SettingsService).current;
    const folder = `${rootFolder}/Berichte`;
    const asOf = yield* today;
    const { agenda } = (yield* Messages).outbox;
    const text = formatAgenda({ communityLabel, items, asOf, folder }, agenda);
    const basisHash = yield* sha256(utf8.encode(JSON.stringify({ request, items, folder, text })));
    return { request, text, basisHash, fileName: `${agenda.title} ${asOf}.md`, folder };
  });

export const previewAgenda = (input: AgendaRequest) =>
  agendaContent(input).pipe(withOriginalRetentionPermit);

export type AgendaPreview = Effect.Success<ReturnType<typeof previewAgenda>>;

export const saveAgenda = (shown: AgendaPreview) =>
  Effect.gen(function* () {
    const current = yield* agendaContent(shown.request).pipe(
      Effect.catchTag("InvalidOutputError", () => Effect.fail(invalidOutput("stale"))),
    );
    if (!Equal.equals(shown, current)) return yield* Effect.fail(invalidOutput("stale"));
    const vault = yield* VaultFiles;
    const path = yield* vault.write(current.folder, current.fileName, utf8.encode(current.text));
    return { path };
  }).pipe(withOriginalRetentionPermit);
