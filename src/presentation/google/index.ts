import { defineAsyncComponent } from "vue";

export const GoogleGmailAction = defineAsyncComponent(
  () => import("./components/GoogleGmailAction.vue"),
);
export const GoogleDriveAction = defineAsyncComponent(
  () => import("./components/GoogleDriveAction.vue"),
);
