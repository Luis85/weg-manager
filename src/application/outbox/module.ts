import { Layer } from "effect";
import { messageBundleType, ownerInformationType } from "../../domain/outbox";
import { defineModule } from "../module";
import { OUTBOX_ERROR_TAGS } from "./errors";
import { outboxDe } from "./i18n/de";
import { outboxEn } from "./i18n/en";
import { bundleWritesLayer } from "./message-bundles";
import { ownerInformationWritesLayer } from "./owner-information-records";
import { OutboxRoute } from "./routes";
import { describeOutboxError } from "./user-messages";

export const outboxModule = defineModule({
  name: "outbox",
  catalog: { de: outboxDe, en: outboxEn },
  errors: { tags: OUTBOX_ERROR_TAGS, describe: describeOutboxError },
  noteTypes: [messageBundleType, ownerInformationType],
  routes: [OutboxRoute],
  services: Layer.merge(bundleWritesLayer, ownerInformationWritesLayer),
});
