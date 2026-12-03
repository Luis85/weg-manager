<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { shallowRef } from "vue";
import { SETTINGS, resetHints } from "../../../application/shell";
import { useNavigate, useRouting } from "../navigation";
import { useCommand, useMessages } from "../runtime/use-runtime";
import HelpDiagnostics from "./HelpDiagnostics.vue";

const { help: t, commands } = useMessages().shell;
const navigate = useNavigate();
const { help } = useRouting();
const { run: reset, pending } = useCommand(() => resetHints);
const resetDone = shallowRef(false);
const showHints = async () => {
  if (pending.value) return;
  resetDone.value = false;
  resetDone.value = (await reset())._tag === "success";
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-4" data-testid="help-screen">
    <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>

    <section class="wm:flex wm:flex-col wm:gap-1">
      <h3 class="wm:text-base wm:font-semibold">{{ t.weeklyWork.title }}</h3>
      <ol class="wm:list-decimal wm:ps-5 wm:text-sm">
        <li v-for="step in t.weeklyWork.steps" :key="step">{{ step }}</li>
      </ol>
    </section>

    <section class="wm:flex wm:flex-col wm:gap-1">
      <h3 class="wm:text-base wm:font-semibold">{{ t.send.title }}</h3>
      <p class="wm:text-sm">{{ t.send.detail }}</p>
    </section>

    <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
      <h3 class="wm:text-base wm:font-semibold">{{ t.gaps.title }}</h3>
      <p class="wm:text-sm">{{ t.gaps.detail }}</p>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.gaps.open"
        data-testid="help-open-data-issues"
        @click="navigate({ name: SETTINGS, section: 'data-issues' })"
      />
    </section>

    <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
      <h3 class="wm:text-base wm:font-semibold">{{ t.backup.title }}</h3>
      <p class="wm:text-sm">{{ t.backup.detail }}</p>
      <p class="wm:text-sm">{{ t.backup.restore }}</p>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.backup.open"
        data-testid="help-open-backup"
        @click="navigate({ name: SETTINGS, section: 'backup' })"
      />
    </section>

    <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
      <h3 class="wm:text-base wm:font-semibold">{{ t.hints.title }}</h3>
      <p class="wm:text-sm">{{ t.hints.detail }}</p>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="commands.resetHints"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="help-reset-hints"
        @click="showHints"
      />
      <p v-if="resetDone" role="status" class="wm:text-sm" data-testid="help-hints-status">
        {{ t.hints.restored }}
      </p>
    </section>

    <component :is="section" v-for="(section, index) in help" :key="index" />
    <HelpDiagnostics />
  </div>
</template>
