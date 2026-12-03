<script setup lang="ts">
import { useRoute } from "../../shell";
import CalendarExport from "./CalendarExport.vue";

const route = useRoute();
</script>

<template>
  <CalendarExport
    v-if="route.name === 'calendar-export'"
    :key="route.recordId"
    :record-id="route.recordId"
  />
</template>
