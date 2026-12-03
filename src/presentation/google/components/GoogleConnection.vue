<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, onMounted, shallowRef } from "vue";
import { connectGoogle, disconnectGoogle, googleConnection } from "../../../application/google";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";

const t = useMessages().google;
const connection = useQuery(() => googleConnection);
const connect = useCommand(connectGoogle);
const disconnect = useCommand(() => disconnectGoogle);
const last = shallowRef<"connect" | "disconnect">();
const controls = { connect, disconnect };
const current = computed(() => connection.value.value);
const account = computed(() => current.value?.account);
const services = ["gmail", "drive"] as const;
const accountServices = computed(() =>
  account.value?.services.map((service) => t.services[service]).join(", "),
);
const busy = computed(
  () => connection.pending.value || connect.pending.value || disconnect.pending.value,
);
const message = computed(() =>
  last.value === undefined
    ? connection.message.value
    : (controls[last.value].message.value ?? connection.message.value),
);
const form = useForm({
  defaultValues: { gmail: false, drive: false },
  onSubmit: async ({ value }) => {
    const selection = services.filter((service) => value[service]);
    if (busy.value || selection.length === 0) return;
    last.value = "connect";
    await connect.run(selection);
    await connection.run();
  },
});
const selected = form.useSelector(({ values }) => values.gmail || values.drive);
const connectDisabled = computed(() => !selected.value || busy.value);
const disconnectAccount = async () => {
  if (busy.value) return;
  last.value = "disconnect";
  await disconnect.run();
  await connection.run();
};
onMounted(() => void connection.run());
</script>

<template>
  <ErrorNotice v-if="message" :message="message" />
  <p v-if="connection.pending.value" role="status" class="wm:text-sm wm:text-muted">
    {{ t.loading }}
  </p>
  <div v-if="account" class="wm:flex wm:flex-wrap wm:items-center wm:gap-3">
    <p data-testid="google-account">{{ account.email }} · {{ accountServices }}</p>
    <UButton
      type="button"
      variant="outline"
      :disabled="busy"
      :loading="disconnect.pending.value"
      :label="t.disconnect"
      data-testid="google-disconnect"
      @click="disconnectAccount"
    />
  </div>
  <template v-else-if="current?.available">
    <form class="wm:flex wm:flex-col wm:items-start wm:gap-3" @submit.prevent="form.handleSubmit">
      <p class="wm:text-sm">{{ t.disconnected }} {{ t.scopeNotice }}</p>
      <fieldset :disabled="busy" class="wm:flex wm:flex-col wm:gap-1">
        <legend class="wm:mb-1 wm:text-sm wm:font-medium">{{ t.chooseServices }}</legend>
        <form.Field v-for="service in services" :key="service" :name="service">
          <template #default="{ field }">
            <label class="wm:flex wm:items-center wm:gap-2">
              <input
                type="checkbox"
                :checked="field.state.value"
                :data-testid="`google-connect-${service}`"
                @change="field.handleChange(($event.target as HTMLInputElement).checked)"
              />
              {{ t.services[service] }}
            </label>
          </template>
        </form.Field>
      </fieldset>
      <UButton
        type="submit"
        :label="t.connect"
        :disabled="connectDisabled"
        :loading="connect.pending.value"
        data-testid="google-connect"
      />
    </form>
  </template>
  <p v-else-if="current" data-testid="google-unavailable">{{ t.unavailable }}</p>
</template>
