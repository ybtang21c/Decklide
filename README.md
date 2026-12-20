# Decklide

Decklide（旧工作名 DeckUp）是一个本地优先、可离线的只读 Markdown/Deckset 幻灯片查看器。你在外部 Markdown 编辑器中写作，Decklide 负责实时查看、全片网格、单页/放映、演讲者窗口与离线导出；默认不上传文件，也不需要账号。

> **当前公开预览：v0.7.0。** 最新 GitHub Pre-release 为 [Decklide v0.7.0 预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview)；上一版 [v0.6.1 公开预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview)、[v0.6.0 公开预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview) 与更早的 [v0.5.2 公开预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview) 及其源码、资产继续保留。
>
> **v0.7.0 补齐完整需求基线 v0.15.0。** 新增本地 `.pdf` 第一页作为图片源（P0，FR-22），并实现演示可靠性（P1，FR-23）：放映期间保持屏幕唤醒、Chrome/Edge 多屏自动打开演讲者视图、结束自动关闭。内置示例更新为 01 `01-快速开始.md` 23 页 / 02 `02-命令与版式地图.md` 37 页，新增项目自制的 2 页 PDF 首页，共 19 个本地资源、22 个示例文件。
>
> 本版与 v0.6.x 都是 **预览版，不是稳定版**：Gate 0 未通过，完整 P0-B/P0 未关闭；安装器未签名（macOS app 仅 ad-hoc 签名）。v0.7.0 的 macOS arm64 安装版已验证内置示例、PDF 与桌面 SSE 生命周期；Windows x64 与 Linux x64 安装包尚未在对应实机运行。所有者此前只对 FR-23 阶段（PDF 补齐前）的 Chrome Web 候选做过手工试用并反馈“测试结果没问题”（未附逐项清单）；PDF/最终候选逐项人工验收、AC-40–AC-43、真实双屏/长期屏保、跨平台与 Deckset PDF 参考验证仍待补。浏览器本地数据改为 `deckup.v0.7.0.*`，不迁移 v0.6.1 及更早版本数据。

![](screenshot-Decklide-20261218.png)

![Decklide v0.7.0 内置示例界面](./versions/v0.7.0/public/examples/decklide-tour/slides/media/screenshots/04-single.png)

## 下载

### v0.7.0 公开预览

[GitHub Release v0.7.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview) 提供：

- Windows x64 安装器：`Decklide-0.7.0-preview-windows-x64-setup.exe`
- macOS Apple Silicon 安装器：`Decklide-0.7.0-preview-macos-arm64.dmg`、`.pkg`
- Linux x64 安装器：`Decklide-0.7.0-preview-linux-x64.deb`、`.rpm`
- macOS arm64 便携包：`decklide-portable_0.7.0-preview_darwin_arm64.zip`
- 源码归档：`decklide-v0.7.0-preview-source.tar.gz`（含对应验收证据）
- 上述资产的 `.sha256` 校验文件与 `Decklide-v0.7.0-preview-SHA256SUMS.txt`

**内置示例：** 开始页的 **内置示例** 直接打开完整的 `01-快速开始.md` 工作区，顶部 **文档菜单** 可切到 `02-命令与版式地图.md`。完整示例源码位于 [`versions/v0.7.0/public/examples/decklide-tour/`](./versions/v0.7.0/public/examples/decklide-tour/)，并随安装版安装到 app/安装目录的 `examples/decklide-tour/`；便携包中位于 `examples/decklide-tour/`。使用说明和 10 张实机截图见 [示例 README](./versions/v0.7.0/public/examples/decklide-tour/README.md)。

安装版不内置浏览器，需要目标系统已有 Chrome/Edge/Chromium；安装器均为未签名预览，运行前请阅读 [v0.7.0 安装器说明](./versions/v0.7.0/installers/README.md) 与 [v0.7.0 便携包说明](./versions/v0.7.0/portable/README.md)。

### 早期公开预览

- [v0.6.1-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview)：v0.6.0 兼容性补丁，完整入门示例内置。
- [v0.6.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview)：Deckset 2.1.1 图片命令兼容、宽度感知与可选深度自动缩放、首版跨系统安装器；Windows x64 曾由所有者手工测试反馈基本达到要求。
- [v0.5.2-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)：macOS arm64 便携包与源码归档。

只从本仓库的官方 Release 下载并核对 `.sha256`；不要对来源不明的未签名包执行 Gatekeeper/SmartScreen 放行。

## 目录

- `versions/v0.7.0/`：v0.7.0 源码、测试/夹具、内置示例与版本文档（完整需求基线 v0.15.0；FR-22 本地 PDF 第一页 + FR-23 演示可靠性）。
- `versions/v0.6.1/`：v0.6.1 源码、测试/夹具、内置示例与版本文档（需求基线 v0.13.0；上一版公开预览）。
- `versions/v0.6.0/`：v0.6.0 源码、测试/夹具与版本文档（需求基线 v0.13.0，含第五、六次修订）。
- `versions/v0.5.2/`：v0.5.2 源码、测试/夹具与版本文档（需求基线 v0.12.2；更早公开预览）。
- `LICENSE` / `NOTICE`：Apache License 2.0 与版权/第三方声明说明。

本仓库保留 **v0.7.0、v0.6.1、v0.6.0 与 v0.5.2** 四个公开发布版本的源码、文档、许可证和项目自制测试夹具。v0.7.0 的 `public/examples/` 是官方入门示例；v0.1.0–v0.5.1 历史版本、`example/` 顶层用户参考素材、`.tooling`、构建/测试产物（`dist`、`node_modules`、安装器/便携包二进制、`docs/evidence`）与项目内部治理记录（需求/Gate 0/发布决策等）不在此仓库中；版本文档中的项目级链接可能指向这些未随本仓库公开的记录。Release 源码归档包含对应版本的精选验收证据。

## 构建与测试

v0.7.0：

```bash
cd versions/v0.7.0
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

便携启动器与安装器：

```bash
cd versions/v0.7.0
# 便携包（默认 darwin/arm64 示例）
cd portable
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
# 跨平台安装器（Windows/macOS/Linux 本机所用工具链）
cd ..
installers/scripts/build-all.sh
```

需要 Node.js ≥ 22.12、Go（构建验证使用 Go 1.27.4）及对应平台打包工具。v0.7.0 的 E2E 与便携冒烟使用仓库内 `versions/v0.7.0/public/examples/`，不需要外部示例目录。v0.7.0 的轻量安装器另需 NSIS/nfpm，详见 [安装器说明](./versions/v0.7.0/installers/README.md)。v0.6.x/v0.5.2 使用相同步骤，将目录改为对应版本即可。

## 文档

- [v0.7.0 应用说明](./versions/v0.7.0/README.md)
- [v0.7.0 FR-22 本地 PDF 实现记录](./versions/v0.7.0/docs/FR-22.md)
- [v0.7.0 FR-23 演示可靠性记录](./versions/v0.7.0/docs/FR-23.md)
- [v0.7.0 验证记录](./versions/v0.7.0/docs/TESTING.md)
- [v0.7.0 需求覆盖矩阵](./versions/v0.7.0/docs/REQUIREMENTS-COVERAGE.md)
- [v0.7.0 架构说明](./versions/v0.7.0/docs/ARCHITECTURE.md)
- [v0.7.0 安装器说明](./versions/v0.7.0/installers/README.md)
- [v0.7.0 便携包说明](./versions/v0.7.0/portable/README.md)
- [v0.7.0 第三方声明](./versions/v0.7.0/docs/THIRD_PARTY_NOTICES.md)
- [v0.7.0 入门示例](./versions/v0.7.0/public/examples/decklide-tour/README.md)
- [v0.6.1 应用说明](./versions/v0.6.1/README.md)
- [v0.6.1 验证记录](./versions/v0.6.1/docs/TESTING.md)
- [v0.6.1 安装器说明](./versions/v0.6.1/installers/README.md)
- [v0.6.0 应用说明](./versions/v0.6.0/README.md)
- [v0.6.0 图片兼容报告](./versions/v0.6.0/docs/IMAGE-COMPATIBILITY.md)
- [v0.5.2 应用说明](./versions/v0.5.2/README.md)

内部技术标识（例如本地存储前缀 `deckup`、主题 schema `deckup-theme`、测试夹具 `DeckUpTestMono`）按发布决定保留，以维持已有的格式与测试兼容性；用户可见产品名称为 Decklide。

## 许可

应用代码自 v0.5.1 起按 **Apache License 2.0** 提供；本仓库 v0.7.0、v0.6.1、v0.6.0 与 v0.5.2 的版权署名为 **Copyright 2026 Blueband21c**。见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 与 [v0.7.0 第三方声明](./versions/v0.7.0/docs/THIRD_PARTY_NOTICES.md)。历史版本 v0.1.0–v0.5.0 不包含在本仓库中，也不在本许可声明中重新声明。

PDF.js 6.5.438、CMap/Foxit 标准字体、ICC 与 Arimo 等 PDF 渲染数据的许可见 v0.7.0 的 `public/licenses/` 与 `public/pdfjs/README.txt`；不同版本的具体声明以各版本 `docs/THIRD_PARTY_NOTICES.md` 为准。

Decklide 与 Deckset 的开发者无关联；“Deckset”仅用于说明兼容的源文件格式和产品参照，不表示官方合作、认可或完整兼容认证。
