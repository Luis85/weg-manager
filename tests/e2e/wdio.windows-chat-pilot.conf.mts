import { config as desktop } from "./wdio.conf.mjs";

export const config = {
  ...desktop,
  specs: ["./tests/e2e/windows-chat-pilot.e2e.ts"],
  outputDir: `${desktop.outputDir}/windows-chat-pilot`,
  capabilities: desktop.capabilities.map((capability) => ({
    ...capability,
    "wdio:obsidianOptions": {
      ...capability["wdio:obsidianOptions"],
      plugins: ["reports/windows-chat-pilot/weg-manager", "tests/e2e/probe-plugin/dist"],
    },
  })),
} satisfies WebdriverIO.Config;
