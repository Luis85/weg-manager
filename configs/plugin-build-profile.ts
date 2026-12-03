import { WINDOWS_CHAT_PILOT_MARKER } from "../scripts/check-dist.mjs";

export const pluginBuildProfile = (mode: string, manifest: string) => {
  if (mode !== "windows-chat-pilot") {
    return { manifest, outDir: "dist", recordPackages: mode !== "development" };
  }
  const parsed = JSON.parse(manifest) as Record<string, unknown>;
  return {
    manifest: `${JSON.stringify({ ...parsed, name: "WEG Manager (Windows Chat Pilot)", isDesktopOnly: true }, null, 2)}\n`,
    outDir: "reports/windows-chat-pilot/weg-manager",
    recordPackages: false,
    banner: `/*! ${WINDOWS_CHAT_PILOT_MARKER} */`,
  };
};
