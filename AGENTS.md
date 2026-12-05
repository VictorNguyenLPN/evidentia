# Evidentia Development Guidelines

Evidentia is a trimmed fork of LobeHub. Work against this checkout, not assumptions about upstream LobeHub or its private Cloud deployment. Upstream history is preserved on branch `legacy`.

## Codex and skills

- `AGENTS.md` owns repository-wide architecture and workflow. Task-specific instructions live in `.agents/skills/<name>/SKILL.md`; read the relevant skill before editing that domain.
- Codex discovers repository skills directly from `.agents/skills`. Keep one canonical copy here; a `.codex/skills` symlink or global skill installation is unnecessary. Invoke a skill explicitly with `$skill-name` when needed.
- `agents/openai.yaml` holds Codex metadata and invocation policy. Preserve explicit-only policies; do not translate another agent's metadata into different behavior.
- Use the user's language for discussion. Keep code identifiers and shared technical documentation in English.
- Inspect `git status` before editing. Preserve unrelated uncommitted changes. Do not switch branches, reset, or overwrite them to perform setup.
- Keep credentials in ignored environment files; never copy local secrets into instructions or reports. Repository setup must not change global Codex permissions, model settings, or MCP connections.

## Current scope

- Primary delivery: Evidentia Web, using `dev:evidentia` and `build:evidentia`.
- `apps/desktop` and upstream Desktop release/security workflows have been removed. Electron-named components, bridge packages and `.desktop` variants remain as inherited code; their presence does not make Electron a supported build target.
- Mobile web, auth, share, workbench, CLI, bot adapters, agent runtimes and database packages still exist. Keep their shared contracts intact when touched. Existence does not mean they are enabled in the Evidentia preset.
- The Evidentia scripts disable canvas, mobile auth/TRPC, excluded webhooks/workflows/device routes, share SPA and workbench SPA through `DISABLE_*` flags. Check `package.json`, `.env.example`, and the actual route/build gates before changing these boundaries. Do not restore excluded features as a side effect of a fix.
- Only `.github/workflows/ci.yml` is currently installed. Do not assume upstream translation, release, deployment, or Cloud workflows exist.
- Keep inherited `@lobechat/*`, `@lobehub/*`, `LOBE*` names where code or configuration still uses them. Do not rename runtime contracts merely to match branding.

## Tech stack

- Next.js 16, React 19, TypeScript; SPA routing uses `react-router`.
- UI atoms come from `@lobehub/ui`; new SPA styles use StyleX and the existing theme tokens. Read `react` before editing TSX, component state or render boundaries. Follow the existing migration rules for legacy styles.
- react-i18next for text, Zustand for state, `local-replica` for new server-backed UI data; SWR remains in legacy fetch paths. Read `data-fetching-architecture` and `zustand` for data work.
- tRPC, Drizzle/PostgreSQL and Vitest. Exact versions live in `package.json`.

## Code ownership

Read `project-overview` when locating a code layer, and `source-layout` before adding, moving or splitting files.

- `apps/server/src`: backend services, routers and runtime, imported as `@/server/*`. `src/app/(backend)` contains Next.js route shells, not backend business logic.
- Business Redis access goes through domain methods in `apps/server/src/services/redis`. `modules/Redis` owns transport and connections; generic cache/claim helpers stay inside the service boundary.
- `src/app`: Next.js HTML/auth shells. Web shell helpers belong under `src/libs` or the relevant app segment.
- `src/spa`: SPA entries and router configuration. `src/routes` contains thin segments composing `src/features`; never create a `features` directory inside `src/routes`.
- Read `spa-routes` before route changes. Web content routes live in `desktopRouter.shared.tsx` and its subtree modules; the historical filename refers to the wide-screen Web layout. Check mobile parity and existing router tests for affected paths.
- `src/services`, `src/store`: client API services and Zustand state.
- `apps/auth`, `apps/share`, `apps/workbench`: retained micro apps. Read `split-micro-app` only when touching those surfaces.
- `apps/cli`: separately installed CLI, excluded from the root pnpm workspace. Do not assume its default server is Evidentia.
- `packages`: shared runtime, database, model, locale and tool code. `e2e`: Cucumber/Playwright tests.
- Read `compose-atoms` when splitting a heavy domain across multiple hosts; ordinary component splits use `react`.

## Development

Use `pnpm` to manage dependencies, `bun run` for package scripts and `bunx` for executables. Match CI's Node version in `.github/actions/setup-env/action.yml` and the pnpm version in `package.json`.

```bash
pnpm install
# Configure ignored .env files from the applicable examples before starting services.
bun run dev:docker
pnpm db:migrate
bun run dev:evidentia
```

- `dev:docker` starts PostgreSQL, Redis, RustFS and SearXNG from `docker-compose/dev/docker-compose.yml`; that stack has its own `.env` example. Reuse existing configuration without overwriting it.
- `dev:evidentia` starts Next.js and Vite, builds the file-parse worker first, and prints the selected ports. Next.js starts scanning at 3010 and Vite at 9876 unless ports are supplied; use the printed local Next.js URL.
- For frontend-only work against an already configured local backend, use `bun run dev:spa:evidentia`. Keep backend target and preset flags consistent.
- `bun run dev` is the broader inherited preset. Prefer the Evidentia preset for this product. Do not use the LobeHub production debug proxy as a verification surface.
- The standalone Hono server does not build the parse worker. Before using it, build `bun run build:file-parse-worker`, set `FILE_PARSE_WORKER_PATH` to the absolute `dist/file-parse-worker/fileParseWorker.mjs`, and inspect `apps/server/package.json` for its current runner requirements.
- `dev:docker:reset` deletes PostgreSQL data. Use it only when the user explicitly authorizes that reset.

## Git workflow

- Evidentia's integration and PR target is `main` (as configured in CI), not upstream `canary`. `legacy` is a historical reference, not a merge source for restoring whole configurations.
- For new work, branch from current `main` when the task calls for a branch; preserve an in-progress checkout. Use `codex/<type>-<feature>` for Codex-created branches unless the user specifies another name.
- Use rebase for pulls. Commit messages use a gitmoji prefix. Do not commit, push, publish or merge unless requested or already authorized.
- New PRs default to draft. Read `pr` for PR creation and `deep-review` for code reviews. Full multi-agent deep review requires an explicit request; ordinary editing does not trigger it.

## Quality checks

Use `bun run check [changed-files...]` with explicit paths when unrelated changes already exist.

- Default: lint plus related tests. `--lint`, `--test`, `--type` compose. `--type` checks the full repo using `tsrs` over `tsconfig.type-check.json`.
- Lint autofixes files; inspect its resulting diff. Tests use the nearest owning Vitest config. Never run `bun run test` for a focused change: it runs the full suite.
- Bug fixes need a regression test that fails before the fix and passes after it. Pure style fixes may skip tests that would only assert stylesheet source strings.
- Read `testing` for tests and mocks. Run package tests from their owning package. Keep source/test files at or below 1200 lines; an already oversized file must not grow.
- `--alint` is optional and needs a configured provider. Do not provision one or incur model costs just for instruction changes.
- CI checks lint, types, circular imports and PR conventions; the Web build runs on manual dispatch. Do not claim a build or tests passed from reading CI configuration.

## Product verification

Read `acceptance` to decide whether product verification is needed. Instruction-only changes, tooling changes and pure refactors without behavior changes do not need a new product run.

For behavior changes, verify the affected outcome on this checkout's local Evidentia app or an explicitly selected Evidentia deployment. Reuse evidence that still covers it. Rendered copy and tool-card/reply changes are UI behavior: inspect them in the browser, not only through API calls or unit tests. Record failures, missing credentials and untested paths accurately.

Local reports and evidence are sufficient. Publishing to LobeHub Cloud, signing in to upstream services or provisioning upstream acceptance infrastructure is not part of Evidentia's default workflow. See `.agents/acceptance/PROJECT.md` for the local adapter.

## Internationalization

Read `i18n` for user-facing text. Add English keys in `packages/locales/src/default/`, mirror them to `locales/en-US/` and hand-translate the matching `locales/zh-CN/` keys. Preserve existing locale coverage; do not infer a Vietnamese-only product policy from the discussion language.

There is no automatic translation workflow in this fork. Other locales fall back to English for missing keys; disclose deferred translations. `bun run i18n` is an optional, slow, credentialed bulk operation, not a prerequisite for every text change.

## UI design

Use `lobe-design` as the design entry and read `.agents/ux/product.md` and `.agents/ux/components.md` for Evidentia-specific scope before its stage rules. Follow `react` for production component/styling implementation, `ux` for flows, and `DESIGN.md` for tokens and voice. The project applicability rules exclude removed targets and override generic upstream deployment assumptions.

<!-- lobe-design:begin · managed by scripts/bootstrap.mjs · 不要手动编辑本块 -->

<!-- lobe-design:mode=full lang=zh -->

## UI 设计工作指南（lobe-design）

本项目在做界面相关工作（新增页面、改交互、调视觉、统一设计系统、还原设计稿、上线前审查）时，
走 **lobe-design** 这条单入口 pipeline。安装：`https://github.com/lobehub/lobe-design-skill`（skill 版本 6.3.1）。

skill 装在本仓库的 `.agents/skills/lobe-design`，下面所有命令都相对它执行：

```bash
export LOBE_DESIGN="./.agents/skills/lobe-design"
# 改用全局安装时：export LOBE_DESIGN="${HOME}/.claude/skills/lobe-design"
```

### 项目层规范（`.agents/ux/`）

本项目的事实和补充规则放在 `.agents/ux/`，与 skill 共存：skill 管通用判据，这里管本项目。**重装 / 升级不会覆盖本目录。**

**优先级**：本项目 `product.md` 里的平台与适用性（标为「不适用」的规则、按平台限定的规则）优先于 skill 的通用规则；其余冲突以 skill 为准。项目层规则要违背通用原则（可达性、P-xx 原型）时，必须在项目层写明理由。

- `.agents/ux/product.md`：产品画像：平台、产品类型、用户、核心任务、规则适用性、文案 profile（05-init Round 1）
- `.agents/ux/components.md`：组件盘点：按平台分类（web：薄包装 / 与 lobe-ui 重复 / 业务组件；mobile：项目原子层 / 薄包装 / 业务组件）（05-init Round 2）
- `.agents/ux/lobe-design-rules.md`：项目层规则：skill 没收录的编号（`C-` / `D-` / `K-` / `E-`）按 id 查，不要整份读
- **装完或升级 skill 后**：跑 stage `05-init`（或说「初始化 / 升级后刷新」）完成两轮自迭代 ——Round 1 产品画像 → `.agents/ux/product.md`，Round 2 组件盘点 → `.agents/ux/components.md`。可用 `node "$LOBE_DESIGN/scripts/project-scan.mjs" --check` 检查是否缺失或过期。
- **日常任何 UI 任务**：先读 `.agents/ux/product.md` 与 `.agents/ux/components.md`，再按 stage 加载 skill 规则。
- 宏观指令（「整体打磨」「重做这页」）和新页面从 stage `00-brief` 开始：先读 `.agents/ux/product.md`，写出后续 stage 消费的页面简报；纯视觉或文案修正跳过。

### 1. 入口与顺序

- 唯一入口是 skill 的 `SKILL.md`。**先跑路由器，再按 stage 加载**：
  ```bash
  node "$LOBE_DESIGN/scripts/route.mjs" "<用户指令原文>"   # 场景 / 颗粒度 / stage 序列
  node "$LOBE_DESIGN/scripts/refs.mjs"  "<用户指令原文>"   # 每个 stage 该读哪些条目
  ```
- 路由器读取 `$LOBE_DESIGN/scripts/pipeline.json`（唯一事实源）。结果是默认值；结合上下文调整时要在输出里说明理由。
- **一次只进一个 stage。** 进入时才读它「只加载」列出的条目，不要一开始就把 references 读完。
- 每个 stage 只回答一个问题。看到别的问题，只记一行 `遗留 → <stage>`，不要顺手改。
- 改过代码的 stage，结束前跑 `node "$LOBE_DESIGN/scripts/lint-lobe.mjs" <改动路径>`，FAIL 必须修。
- **做界面前先读项目层**：`.agents/ux/product.md`（画像与适用性）、`.agents/ux/components.md`（用哪个组件）；缺的那份先跑 05-init 补上。

### 2. 什么时候用

| 触发                | 例子                                                        |
| ------------------- | ----------------------------------------------------------- |
| 新建界面            | 做一个控制台列表页、写一个官网落地页                        |
| 改已有界面          | 整体打磨一下、把层级理顺、把状态补齐                        |
| 统一设计系统        | 各页面风格不一致、token 收敛                                |
| 还原设计稿          | 照着这张截图做                                              |
| 上线前审查          | 能不能上线、验收一下                                        |
| 初始化 / 升级后刷新 | 把项目接上 lobe-design；升级 skill 后重跑产品画像与组件盘点 |

指令太抽象时（「体验不好」「丑」「难用」），先跑 `node "$LOBE_DESIGN/scripts/intent.mjs" "<原话>"`
把它归一化成「改哪里、看到什么算改好了」，再动手；归一化不了就先问，不要猜。

### 3. 自迭代：纠正要沉淀下来

- **何时记**：用户纠正了一次输出；80 审查发现同类问题本轮复发；60 或 lint 扫描发现可机械识别的漂移 ≥ 2 处。
- **在本项目里记**：写进 `.agents/ux/lobe-design-rules.md`，续编号，删除的编号不复用；新的产品事实写 `product.md`，组件用法写 `components.md`，一次性决定不记。
  不改 `$LOBE_DESIGN` 下的 skill 文件（重装会覆盖），也不在本项目里 bump skill 版本或写 skill 的 `learnings/LOG.md`。
- **选层（由强到弱，选当前可行的最强一层）**：`structure > lint > rule > style`
  - 能用「出现了 X」「做了 X 却没有 Y」或数数描述 → **lint**
  - 需要看渲染但要判据可写清 → **rule**（编号规则）
  - 只能主观判断 → **style**，且必须写 `why_not_code`
  - 同一现象第二次出现必须升层，不能停在 style。
- **通用经验走回流**：去掉项目名之后还成立 → 按第 4 节回流上游；不成立 → 留在项目层。
- **回流落地后（在 skill 仓库里，由维护者执行）**：先写失败用例 → 再写反例 → 加规则（默认 WARN）→ 登记 reference
  → bump 版本 + CHANGELOG → 记账（`learnings/LOG.md`）→ `node tests/run.mjs` 全绿才算完成。
  lint 落地必须有真实规则 id 和回归样例；landed 必须带版本且 CHANGELOG 有该版本。
- **版本语义**：patch 修误报・minor 加规则或 WARN 升 FAIL・major 改 stage 或路由、删除编号。删除的编号不复用。

### 4. 把经验回流到上游

通用经验（不依赖本项目品牌与业务）应该回流到 `https://github.com/lobehub/lobe-design-skill`，见其 `CONTRIBUTING.md`：

- 提之前先自检：去掉项目名之后还成立吗？场景是通用的还是本项目特有的？
- 本地先跑 `node "$LOBE_DESIGN/scripts/upstream.mjs" --from <你的 learnings/LOG.md>` 提取候选条目。
- 回流的是**判据**（可机械校验的规则、可复用的 stage 契约），不是本项目的具体取值。

> 本节由 `$LOBE_DESIGN/scripts/bootstrap.mjs` 维护。块外内容属于项目自己，不会被本脚本改写。
> 重新运行 `node "$LOBE_DESIGN/scripts/bootstrap.mjs"` 可把本块更新到最新版本。

<!-- lobe-design:end -->
