---
name: project-overview
description: Locate Evidentia code layers, apps, packages, shared business stubs and preset boundaries.
---

# Evidentia Project Overview

Evidentia is a trimmed LobeHub fork at `VictorNguyenLPN/evidentia`. Upstream history is on `legacy`. Package names still use `@lobehub/*` and `@lobechat/*`; these are real imports, not names to replace during branding work.

The primary target is Web. Mobile web and popup routes remain; `apps/desktop` has been removed. Remaining Electron components, IPC packages and `.desktop` variants are inherited dependencies, not an Electron release target. There is no React Native application in this checkout.

## Ownership map

| Layer                                            | Location                                                  |
| ------------------------------------------------ | --------------------------------------------------------- |
| Next.js HTML, auth and endpoint shells           | `src/app`                                                 |
| SPA entry points, router, metadata, lazy loaders | `src/spa`                                                 |
| Thin page segments                               | `src/routes`                                              |
| Domain UI and hooks                              | `src/features`                                            |
| Shared UI components                             | `src/components`                                          |
| Global providers                                 | `src/layout`                                              |
| Client API calls                                 | `src/services`                                            |
| Zustand state and replica projections            | `src/store`                                               |
| Backend services and runtime                     | `apps/server/src/services`, `modules`, `workflows`        |
| tRPC routers                                     | `apps/server/src/routers`                                 |
| Hono routing and standalone runtime              | `apps/server/src/router-hono`                             |
| Auth / share / workbench micro apps              | `apps/auth`, `apps/share`, `apps/workbench`               |
| Separately installed CLI                         | `apps/cli` (not in the root workspace)                    |
| Database schemas, models, repositories           | `packages/database/src`                                   |
| Model adapters and metadata                      | `packages/model-runtime`, `packages/model-bank`           |
| Agent runtime and external CLI adapters          | `packages/agent-runtime`, `packages/heterogeneous-agents` |
| Builtin tools                                    | `packages/builtin-tool-*`, `packages/builtin-tools`       |
| English locale source                            | `packages/locales/src/default`                            |
| Runtime environment schemas                      | `packages/env/src`                                        |
| Inherited business stubs                         | `src/business`, `packages/business`                       |
| Product docs                                     | `docs/development`, `docs/self-hosting`                   |
| Local infrastructure                             | `docker-compose/dev`                                      |
| CI                                               | `.github/workflows/ci.yml`                                |

`@/server/*` resolves to `apps/server/src/*`; `@/envs/*` resolves to `packages/env/src/*`. Read `tsconfig.json` and the relevant build config for other aliases. Do not create a parallel `src/server` business layer.

Typical flow: UI → store action / replica → client service → tRPC → server service → database model → PostgreSQL. Use `data-fetching-architecture` and `zustand` before adding data paths.

## Retained code vs enabled product

`dev:evidentia` / `build:evidentia` in root `package.json` and `.env.example` define the current `DISABLE_*` preset. Canvas, mobile auth/TRPC, excluded webhooks/workflows/device routes, share and workbench SPA delivery are gated off. Their source and shared packages may still be used elsewhere; inspect imports and gates before deleting anything.

The wider inherited `dev`, micro-app and CLI scripts are not proof of Evidentia support or deployment. Only the current checkout and CI describe this fork. No private LobeHub Cloud overlay, CDN, gateway or release credentials are assumed. Keep existing business stubs unless the task explicitly replaces them.

Use `rg --files` and directory listings for the current module set; this map is intentionally not an exhaustive inventory.
