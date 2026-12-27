# Desktop Developer Docs

For end-user setup, see the [main README](../README.md). This directory covers architecture, debugging, protocol sync, and releases for the Electron + React + TypeScript monorepo.

## Debugging map

| Symptom | Where to look | Notes |
| --- | --- | --- |
| Local engine fails to start | [localServer.ts](../apps/desktop/src/main/localServer.ts) | Check `~/Library/Logs/Ollupi/local-server.log`. Runner (`59191`) must pass authenticated `/health` before engine (`59188`) starts |
| Remote connection fails | [remote-mac-mini.md](remote-mac-mini.md), [backend/](../apps/desktop/src/main/backend/) | Verify URL, Host/Origin, Cloudflare Access, and gateway token scope |
| Unexpected files in workspace | [workspaces.ts](../apps/desktop/src/renderer/src/domains/workspaces.ts) | Check server, identity, workspace, environment, and resolved path (local folders edit files in place) |
| Duplicate or dropped sends | [submission.ts](../apps/desktop/src/renderer/src/domains/conversation/submission.ts), [session.ts](../apps/desktop/src/renderer/src/gateway/session.ts) | First message uses thread UUID; follow-ups use idempotency keys |
| Blank timeline during reconnect | [threads.ts](../apps/desktop/src/renderer/src/domains/threads.ts), [timeline.ts](../packages/core/src/timeline.ts) | Cached rows stay visible while reconciling sequence numbers |
| Attachment preview errors | [attachments.ts](../apps/desktop/src/renderer/src/domains/attachments.ts) | Inspect upload, server record, and preview cache (evicts past 64 MiB / 256 items) |

## Module boundaries

- [Gateway session](../apps/desktop/src/renderer/src/gateway/session.ts) coordinates domain lifecycles. A reconnect keeps the current identity. Switching servers or profiles invalidates outstanding work before restoring the next identity’s history.
- [Threads](../apps/desktop/src/renderer/src/domains/threads.ts) owns the sidebar. [Page reconciliation](../packages/core/src/threadPages.ts) compares each page’s sequence with live updates. [Conversation](../apps/desktop/src/renderer/src/domains/conversation/) owns the timeline, synchronization, submission and actions within a thread.
- [IPC](../apps/desktop/src/main/ipc/) routes requests by service. [Tabs](../apps/desktop/src/main/browser/tabs.ts) owns the window’s pages and permissions. [Automation](../apps/desktop/src/main/browser/automation.ts) runs device actions against those pages.

## Local development

Run from the repository root with `OLLUPI_DIR` pointing at the engine checkout:

```sh
export OLLUPI_DIR="$(cd ../ollupi && pwd)"
pnpm install --frozen-lockfile
pnpm protocol:check
pnpm typecheck
pnpm test
```

- **Protocol changes**: Update the engine's `gateway/protocol.schema.json`, then run `pnpm protocol:generate`.
- **Bundled binaries**: With a sibling `ollupi-sandbox-macos` checkout (`OLLUPI_MAC_RUNNER_DIR`), run `pnpm engine:release`.
- **Dev app**: Run `pnpm dev` (or run `pnpm -C apps/desktop dev:renderer` with a mock WebSocket gateway to avoid single-instance lock conflicts with an installed production app).

## References

- [Releases & update channel](releases.md)
- [Product overview](../apps/desktop/PRODUCT.md) · [Design language (Dusk)](../packages/ui/DESIGN.md)
- [Bilingual docs site](https://github.com/ollupi/ollupi-docs)
