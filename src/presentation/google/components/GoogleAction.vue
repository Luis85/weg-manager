<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, onMounted, shallowRef, useId } from "vue";
import { googleConnection } from "../../../application/google";
import { useMessages, useQuery } from "../../shell";

const props = defineProps<{ service: "gmail" | "drive" }>();
const t = useMessages().google;
const panel = useId();
const connection = useQuery(() => googleConnection);
const account = computed(() => connection.value.value?.account);
const allowed = computed(() => account.value?.services.includes(props.service) === true);
const open = shallowRef(false);
onMounted(() => void connection.run());
</script>

<template>
  <div v-if="allowed" class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-3">
    <UButton
      type="button"
      variant="outline"
      :label="service === 'gmail' ? t.prepareGmail : t.prepareDrive"
      :aria-expanded="open"
      :aria-controls="panel"
      :data-testid="`google-${service}-open`"
      @click="open = !open"
    />
    <div v-if="open" :id="panel" class="wm:w-full wm:min-w-0">
      <slot />
    </div>
  </div>
</template>
