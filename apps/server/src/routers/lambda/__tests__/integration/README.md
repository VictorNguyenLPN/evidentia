# Lambda 路由集成测试

在真实路由和测试数据库之间验证权限、查询和数据写入。适合覆盖单元测试无法证明的路由行为。

## 运行指定测试

在仓库根目录执行：

```sh
bun run check --test apps/server/src/routers/lambda/__tests__/integration/topic.integration.test.ts
```

使用该文件所属的测试配置。测试数据库的初始化方式见 [setup.ts](setup.ts)。

## 添加场景

1. 创建独立的测试用户和必要数据。
2. 使用该用户身份调用 tRPC 路由。
3. 检查返回值和数据库变化。涉及访问控制时，验证另一个用户无法访问。
4. 按现有测试的方式清理记录。

可参考 [Topic 集成测试](topic.integration.test.ts) 和 [仓库测试指南](../../../../../../../.agents/skills/testing/SKILL.md)。
