<script setup lang="ts">
import { computed, useId } from "vue";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import type { DecisionForm } from "../decision-form";
import type { DecisionSource } from "../decision-sources";

const props = defineProps<{
  state: DecisionForm;
  name: "context_source_ids" | "recommendation_source_ids";
  choices: readonly DecisionSource[];
}>();
const { form, validators, errorOf } = props.state;
const t = useMessages().week.decisionCard;
const helpId = useId();
const value = form.useSelector((state) => state.values[props.name]);
const missing = computed(() =>
  value.value.filter((id) => !props.choices.some((source) => source.value === id)),
);
const meta = form.useSelector((state) => state.fieldMeta[props.name]);
const error = computed(() => (meta.value === undefined ? false : errorOf(props.name, meta.value)));
const help = computed(() => error.value || (value.value.length === 0 ? t.noSource : ""));
const toggle = (id: string, event: Event) => {
  const checked = (event.target as HTMLInputElement).checked;
  return checked ? [...value.value, id] : value.value.filter((selected) => selected !== id);
};
</script>

<template>
  <form.Field :name="name" :validators="validators(name)">
    <template #default="{ field }">
      <fieldset
        class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2"
        :data-testid="`decision-card-${name}`"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="help ? helpId : undefined"
      >
        <legend class="wm:text-sm wm:font-medium">{{ t.record.fields[name] }}</legend>
        <div
          v-for="source in choices"
          :key="source.value"
          class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2"
        >
          <label
            class="wm:flex wm:items-center wm:gap-2 wm:text-sm wm:@max-[448px]/sheet:min-h-[44px]"
          >
            <input
              type="checkbox"
              :value="source.value"
              :checked="value.includes(source.value)"
              @change="field.handleChange(toggle(source.value, $event))"
              @blur="field.handleBlur"
            />
            <span class="wm:min-w-0 wm:wrap-anywhere">{{ source.label }}</span>
          </label>
          <OpenNoteButton
            v-if="value.includes(source.value)"
            :path="source.path"
            :name="source.label"
          />
        </div>
        <label
          v-for="missingId in missing"
          :key="missingId"
          class="wm:flex wm:items-center wm:gap-2 wm:text-sm wm:text-warning wm:@max-[448px]/sheet:min-h-[44px]"
        >
          <input
            type="checkbox"
            :value="missingId"
            checked
            @change="field.handleChange(toggle(missingId, $event))"
            @blur="field.handleBlur"
          />
          <span class="wm:wrap-anywhere">{{ t.missingSource }} ({{ missingId }})</span>
        </label>
        <p
          v-if="help"
          :id="helpId"
          class="wm:text-xs"
          :class="error ? 'wm:text-error' : 'wm:text-muted'"
        >
          {{ help }}
        </p>
      </fieldset>
    </template>
  </form.Field>
</template>
