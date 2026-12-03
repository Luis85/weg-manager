<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import { communitySelection, communitySelectionChanges } from "../../application/communities";
import { useMessages, useStream } from "../shell";
import ChatConversation from "./ChatConversation.vue";
import ChatPilot from "./ChatPilot.vue";
import ChatRuntimeCheck from "./ChatRuntimeCheck.vue";

const t = useMessages().chat;
const selection = useStream(communitySelection, communitySelectionChanges);
const title = useTemplateRef<HTMLHeadingElement>("title");
onMounted(() => title.value?.focus());
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="chat-screen">
    <h2 ref="title" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
    <ChatRuntimeCheck />
    <ChatPilot />
    <p v-if="selection.ready && selection.id === undefined">{{ t.chooseCommunity }}</p>
    <KeepAlive>
      <ChatConversation v-if="selection.id" :key="selection.id" :community-id="selection.id" />
    </KeepAlive>
  </section>
</template>
