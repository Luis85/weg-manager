# ADR 0010 — Offline chat pilot and bundle budget

Accepted on 2026-12-03 for the offline slice of PBI-47.

The installable plugin uses an unavailable chat runtime. Opening Chat from Help supports drafting and reviewing selected context on disk. A synthetic streaming implementation is injected only in tests to verify the native chat and explicit Markdown save. Attaching a live adapter requires a verified authentication and billing path. See [the integration research](../research/Integrationsresearch%20-%20Nativer%20AI-Chat%20mit%20Claude%20Code.md).

The previous installable bundle was 1,570,522 bytes. The first combined build of the chat route, note contract and runtime boundary was approximately 1,593,000 bytes. Set the checked `main.js` budget to 1,650,000 bytes, matching the ceiling proposed for the separate desktop integrations package. Keep the 250 KiB CSS budget, the dependency set and the three-file installation.
