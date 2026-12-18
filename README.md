# Decklide

Decklide（旧工作名 DeckUp）是一个本地优先、可离线的只读 Markdown/Deckset 幻灯片查看器。你在外部 Markdown 编辑器中写作，Decklide 负责实时查看、全片网格、单页/放映与离线导出；默认不上传文件。

> **预览状态：** 本仓库提供 **v0.5.2 公开预览** 的源码与版本文档，详见 [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)。这不是 P0-B 稳定版；Gate 0 仍未通过，完整 P0-B 未关闭；Windows/Edge/Linux、Firefox/Safari、签名/公证、浏览器层 FSA 权限撤销、系统 PDF 与部分性能/完整 AC 验收仍未关闭。所有者已确认正式商标/域名/包名检索与 `.dstheme` 法务复核完成并批准本次公开预览。

## 目录

- `versions/v0.5.2/`：v0.5.2 源码、测试/夹具与版本文档（需求基线 v0.12.2）。
- `LICENSE` / `NOTICE`：Apache License 2.0 与版权/第三方声明说明。

本仓库只包含 **v0.5.2** 当前源码、文档、许可证与项目自制测试夹具。v0.1.0–v0.5.1 历史版本、`example/` 用户参考素材、`.tooling`、构建/测试产物（含 `docs/evidence` 日志与截图）与项目内部治理记录（需求/Gate 0/发布决策等）不在此仓库中；版本文档中的项目级链接指向这些未随本仓库公开的记录。Release 源码归档包含精选验收证据。

## 下载

构建产物在 [GitHub Releases](https://github.com/ybtang21c/Decklide/releases) 提供：

- macOS arm64 便携包 `decklide-portable_0.5.2-preview_darwin_arm64.zip`（未签名）
- 对应源码归档 `decklide-v0.5.2-preview-source.tar.gz`

只从本仓库的官方 Release 下载并核对 `.sha256`；未签名预览的 Gatekeeper 放行说明包含在包内 README 中。未签名分发没有稳定版签名保证。

## 构建与测试

```bash
cd versions/v0.5.2
npm ci
npm test
npm run build
```

真实 Chrome E2E（需要本机 Chrome）：

```bash
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" npx playwright test
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" \
  npx playwright test --config portable/playwright.portable.config.cjs
```

便携启动器：

```bash
cd versions/v0.5.2/portable
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

需要 Node.js ≥ 22.12 和 Go（构建验证使用 Go 1.27.4）。部分测试会读取项目完整工作区中的 `example/syntax-showcase`；该用户参考素材不在本仓库中，完整测试环境需要另行准备。

## 文档

- [v0.5.2 应用说明](./versions/v0.5.2/README.md)
- [v0.5.2 验证记录](./versions/v0.5.2/docs/TESTING.md)
- [v0.5.2 需求覆盖矩阵](./versions/v0.5.2/docs/REQUIREMENTS-COVERAGE.md)
- [v0.5.2 第三方声明](./versions/v0.5.2/docs/THIRD_PARTY_NOTICES.md)
- [便携包说明](./versions/v0.5.2/portable/README.md)

内部技术标识（例如本地存储前缀 `deckup`、主题 schema `deckup-theme`、测试夹具 `DeckUpTestMono`）按发布决定保留，以维持已有的格式与测试兼容性；用户可见产品名称为 Decklide。

## 许可

应用代码自 v0.5.1 起按 **Apache License 2.0** 提供；本仓库 v0.5.2 的版权署名为 **Copyright 2026 Blueband21c**。见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 与 [v0.5.2 第三方声明](./versions/v0.5.2/docs/THIRD_PARTY_NOTICES.md)。历史版本 v0.1.0–v0.5.0 不包含在本仓库中，也不在本许可声明中重新声明。

Decklide 与 Deckset 的开发者无关联；“Deckset”仅用于说明兼容的源文件格式和产品参照，不表示官方合作、认可或完整兼容认证。
