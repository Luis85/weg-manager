import { Layer, Schema } from "effect";
import { conversationType } from "../../domain/chat";
import { defineModule } from "../module";
import { chatErrorsDe, chatErrorsEn, describeChatError } from "./errors";
import { chatDe } from "./i18n/de";
import { chatEn } from "./i18n/en";
import { chatPilotLayer } from "./pilot";
import { chatRuntimeLayer } from "./runtime";

export const CHAT = { name: "chat" } as const;

export const chatModule = defineModule({
  name: "chat",
  catalog: { de: { ...chatDe, errors: chatErrorsDe }, en: { ...chatEn, errors: chatErrorsEn } },
  errors: { tags: { ChatError: true }, describe: describeChatError },
  routes: [Schema.Struct({ name: Schema.Literal(CHAT.name) })],
  noteTypes: [conversationType],
  services: Layer.mergeAll(chatRuntimeLayer, chatPilotLayer),
});
