# Ollupi desktop icon

Edit [app-icon-dusk.svg](app-icon-dusk.svg) to change the desktop artwork. The left eye as seen by the viewer is amber (#F2C06B) and the right eye sky blue (#72C5FF). The two paws rest on a warm ledge. Keep both eyes visible and preserve their order across themes.

Run `node assets/brand/export-desktop.mjs` from the repository root on macOS with workspace dependencies, Google Chrome and iconutil installed. Commit the exports with the source.

| Output | Use |
| --- | --- |
| Ollupi.icns | Finder and Launchpad, with 16–512 pt representations at 1× and 2× |
| png/app-icon-*.png | Dock, with the artwork inset to 824/1024 of the canvas |
| app-icon.svg, app-icon-16.svg, app-icon*-small.svg, mark*.svg, favicon.svg | Full-size copies for theme and in-app imports |
| png/mark-*.png, png/favicon-*.png | Full-bleed exports for avatars and favicons |

The iOS square variants have no corner mask. The default and dark versions retain the eye colours, while the tinted version uses two different grey values. To refresh downstream assets run `node scripts/sync-brand.mjs` in ollupi-ios and `pnpm sync:assets` in ollupi-docs. The latter also copies the desktop renderer.

The animated desktop companion is drawn separately in [wolfEngine.ts](../../apps/desktop/src/renderer/src/views/common/wolf/wolfEngine.ts).
