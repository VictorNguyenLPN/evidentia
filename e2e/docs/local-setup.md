# 本地运行 E2E 测试

先在仓库根目录安装依赖，并确认 Docker 正在运行。Node.js、Bun 和 pnpm 版本见 [项目配置](../../README.md#local-development)。

## 新建独立的测试环境

在仓库根目录运行：

```sh
bun e2e/scripts/setup.ts --build --start
```

脚本默认使用 `postgres-e2e` 容器（端口 `5433`）和应用端口 `3006`。如果应用已经构建，可以省略 `--build`。只准备数据库时，直接运行脚本。

| 选项             | 用途                     |
| ---------------- | ------------------------ |
| `--port <port>`  | 更改测试应用端口         |
| `--skip-db`      | 使用已准备好的测试数据库 |
| `--skip-migrate` | 跳过数据库迁移           |
| `--help`         | 查看完整选项             |

> ⚠️ `--clean` 会清理测试容器和相关进程。确认目标属于当前测试环境后再使用。

## 连接已有的本地测试应用

在 `e2e/` 目录安装 Chromium，并将 `BASE_URL` 设为应用实际地址：

```sh
bunx playwright install chromium
BASE_URL=http://localhost:3006 bun run test:smoke
```

指定的应用应使用测试数据库和测试账号。更多测试命令见 [E2E 指南](../README.md)。

## 常见问题

- **Docker 无法连接**：先确认 Docker 服务已启动。
- **应用无法连接**：查看应用日志，确认端口与 `BASE_URL` 一致。
- **端口被占用**：确认占用者，或用 `--port` 为测试应用选一个空闲端口。
- **构建输出缺失**：重新运行 `--build --start`。应用启动所用的测试配置见 [setup.ts](../scripts/setup.ts)。
