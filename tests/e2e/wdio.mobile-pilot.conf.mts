import { config as desktop } from "./wdio.conf.mjs";

export const config = {
  ...desktop,
  specs: ["./tests/e2e/mobile-pilot.e2e.ts"],
  outputDir: `${desktop.outputDir}/mobile-pilot`,
  capabilities: desktop.capabilities.map((capability) => ({
    ...capability,
    "wdio:obsidianOptions": {
      ...capability["wdio:obsidianOptions"],
      emulateMobile: true,
      plugins: ["reports/mobile-pilot/weg-manager"],
    },
    "goog:chromeOptions": {
      ...capability["goog:chromeOptions"],
      mobileEmulation: { deviceMetrics: { width: 390, height: 844, pixelRatio: 1 } },
    },
  })),
} satisfies WebdriverIO.Config;
