# Page 模块 E2E 测试

这组场景覆盖文稿列表和编辑器。直接打开场景文件可查看当前断言。

| 场景文件                                         | 测试内容             |
| ------------------------------------------------ | -------------------- |
| [crud.feature](crud.feature)                     | 创建、打开和删除文稿 |
| [editor-meta.feature](editor-meta.feature)       | 文稿标题及头部操作   |
| [editor-content.feature](editor-content.feature) | 富文本输入及编辑行为 |

在 `e2e/` 目录运行：

```sh
BASE_URL=http://localhost:3006 bunx cucumber-js --config cucumber.config.js --tags '@page'
```

启动方式和调试选项见 [E2E 指南](../../../README.md)。
