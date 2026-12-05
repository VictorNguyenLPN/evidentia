---
name: split-micro-app
description: Work on retained auth, share or workbench micro apps, their SSR/SSG builds, isolation and local hosting integration.
---

# Evidentia Micro Apps

`apps/auth`, `apps/share` and `apps/workbench` remain in the root workspace. Share/workbench SPA delivery is disabled by the Evidentia preset; inspect `package.json`, `.env.example` and the relevant gates before changing delivery behavior.

- Read the target app's `package.json`, router/build config and hosting entry before editing. Reuse its existing SSR/SSG and asset-copy patterns.
- Keep the main SPA's excluded code out of the generated bundle through import boundaries; hiding a mounted feature does not remove its dependencies. Use `compose-atoms` for capability splits.
- Keep auth, API base URLs, locale loading and SSR imports explicit. Server rendering must not import browser-only globals or depend on private Cloud overlays.
- Check document HTML, locale, metadata, hydration, authenticated data and missing/error states on the actual served app. A successful bundle does not prove those outcomes.
- For asset integration, build the affected app and verify that generated HTML references files actually copied into the hosting output. Use focused tests from the owning app/config.
- The installed CI does not deploy these apps. Do not assume LobeHub CDN/R2 buckets, Workers, private gateways, production domains, preview workflows or release credentials exist for Evidentia. Configure a deployment only when requested, using the selected destination.
- Do not re-enable share/workbench in the Evidentia preset or create a new micro app as an incidental part of a Web fix.
