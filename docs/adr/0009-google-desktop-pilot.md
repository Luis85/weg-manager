# ADR 0009 — Optional Google desktop pilot

Accepted on 2026-12-03. See [K-15](../decisions/K-15%20-%20Google-Dienste%20f%C3%BCr%20Versand%20und%20Dokumentfreigabe%20anbinden.md).

Use the system browser and Google's Desktop OAuth flow with PKCE and a temporary loopback listener. Pilot administrators supply the installed client configuration through Obsidian Secrets. Access tokens stay in the current plugin process and the connected account is scoped to one vault. The Google adapter restricts Node HTTPS requests to the documented endpoints with bounded timeouts and rejects redirects that could forward credentials. The normal local workflows have no Google dependency. The pilot has no app-supplied OAuth client and requires authorised test accounts.

Gmail uses the send scope. Drive uses per-file access and an app-created private target that the plugin can verify before uploading selected data. Both begin with existing reviewed records and write a local attempt before the first external mutation. A missing provider response calls for explicit reconciliation.

The installable bundle now includes the consent, review and result views, service adapters and local attempt contract. The previous complete build was 1,570,522 bytes. The first combined pilot build is approximately 1.63 MB. Set the checked `main.js` budget to 1,650,000 bytes. Keep the 250 KiB CSS budget, the three-file installation and the dependency set. The bundle check still rejects generic literal browser requests. The pilot transport has its own endpoint, redirect and abort tests.
