<script setup lang="ts">
import { CHAT } from "../../application/chat";
import { HelpRouteLink, useMessages } from "../shell";

const t = useMessages().chat;
</script>

<template>
  <HelpRouteLink
    :title="t.title"
    :description="t.help"
    :label="t.open"
    test-id="help-open-chat"
    :route="CHAT"
  />
</template>
