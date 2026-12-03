import { readChatProbeReply, type ChatProcessSchedule, type SpawnChatCli } from "./probe-process";

const ready = "weg-chat-pilot-policy-v1";
const guardScript = () =>
  String.raw`
$ErrorActionPreference = 'Stop'
foreach ($hive in @([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryHive]::CurrentUser)) {
  foreach ($view in @([Microsoft.Win32.RegistryView]::Registry32, [Microsoft.Win32.RegistryView]::Registry64)) {
    $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
    try {
      $key = $base.OpenSubKey('SOFTWARE\Policies\ClaudeCode', $false)
      if ($null -ne $key) {
        try {
          if ($key.GetValueNames() -contains 'Settings') { exit 1 }
        } finally { $key.Dispose() }
      }
    } finally { $base.Dispose() }
  }
}
$signature = Get-AuthenticodeSignature -LiteralPath $env:WEGMANAGER_PILOT_EXE
if ($signature.Status -ne 'Valid' -or $null -eq $signature.SignerCertificate) { exit 1 }
$publisher = $signature.SignerCertificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
if ($publisher -cne 'Anthropic, PBC') { exit 1 }
[Console]::WriteLine('${ready}')
`.trim();

/** Read registry value names and Authenticode metadata only. The literal script takes no user input. */
export const fixedWindowsPilotPolicy =
  (spawn: SpawnChatCli, schedule: ChatProcessSchedule) =>
  async (
    powershell: string,
    executable: string,
    cwd: string,
    environment: NodeJS.ProcessEnv,
    signal: AbortSignal,
  ): Promise<boolean> => {
    if (signal.aborted) return false;
    try {
      const child = spawn(
        powershell,
        ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", guardScript()],
        {
          cwd,
          env: { ...environment, WEGMANAGER_PILOT_EXE: executable },
          shell: false,
          windowsHide: true,
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
      const result = await readChatProbeReply(child, signal, schedule, 12_000);
      return (
        result.state === "completed" && result.exitCode === 0 && result.stdout.trim() === ready
      );
    } catch {
      return false;
    }
  };
