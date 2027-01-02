# Decklide

Decklide（旧工作名 DeckUp）是一个本地优先、可离线的只读 Markdown/Deckset 幻灯片查看器。你在外部 Markdown 编辑器中写作，Decklide 负责实时查看、全片网格、单页/放映、演讲者窗口与离线导出；默认不上传文件，也不需要账号。

> **当前公开预览：v0.12.0。** 最新 GitHub Pre-release 为 [Decklide v0.12.0 预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview)。当前公开仓库保留 v0.5.2–v0.12.0 的源码；v0.8.0/v0.9.0 是未单独发布的源码历史，上一版公开预览为 [v0.11.0](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)，更早的 v0.10.0、v0.7.0、v0.6.1、v0.6.0、v0.5.2 发布及源码继续保留。
>
> **v0.12.0 基于完整需求基线 v0.20.0。** 在 v0.11.0 的 FR-27 渲染场景复用与首帧稳定、FR-28 文件访问权限恢复与显式重新授权、Vivaldi 支持目标基础上，新增 **FR-29 源文件保存后的按页增量渲染与复用**：外部保存后只重新准备可见源、页面设置或实际文档依赖变化的页面，未变页复用已准备的 Markdown/MathJax/页脚/自动缩放与分栏结果；插入、删除、重排与交换不因索引变化使内容未变页重渲染，锚点、脚注、页码与警告行号保持正确。应用继续严格只读、离线优先、无账号；本地数据使用 `deckup.v0.12.0.*`，不迁移旧版本数据。
>
> v0.12.0 与更早版本一样是 **未签名预览版，不是稳定版**：Gate 0 未通过，完整 P0-B/P0 未关闭；安装器未签名（macOS app 仅 ad-hoc 签名）。Vitest **238/238**、标准 Web E2E **77/77**、构建后的便携包 E2E **77/77**（隔离端口 47832；默认端口被运行中的 v0.11.0 占用）、生产构建 **706** 项 PWA 预缓存、Go 测试/vet 与安装包结构/内容检查通过。五个安装器与便携 ZIP、源码归档与校验文件已构建；macOS DMG/PKG 检查通过。Windows x64 与 Linux x64 安装器尚未在对应实机安装或运行；真实文件选择器/权限提示、快速重开与长时间闲置、Vivaldi 三平台、五个安装器在目标平台的完整可见窗口走查仍未完成。所有者于 2027-01-02 确认功能实现完成后授权：“如果功能都实现了，就打包发布吧。”该授权未附逐项 AC 人工验收清单。

![](screenshot-Decklide-20261218.png)

![Decklide v0.12.0 内置示例界面](./versions/v0.12.0/public/examples/decklide-tour/slides/media/screenshots/04-single.png)

## 下载

### v0.12.0 公开预览

[GitHub Release v0.12.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview) 提供 15 个资产：

- Windows x64 安装器：`Decklide-0.12.0-preview-windows-x64-setup.exe`
- macOS Apple Silicon 安装器：`Decklide-0.12.0-preview-macos-arm64.dmg`、`.pkg`
- Linux x64 安装器：`Decklide-0.12.0-preview-linux-x64.deb`、`.rpm`
- macOS arm64 便携包：`decklide-portable_0.12.0-preview_darwin_arm64.zip`
- 源码归档：`decklide-v0.12.0-preview-source.tar.gz`（包含 `versions/v0.12.0` 与对应验证证据）
- 7 个主要资产的 `.sha256` 校验文件与 `Decklide-v0.12.0-preview-SHA256SUMS.txt`

只从本仓库的官方 Release 下载并核对 `.sha256`；不要对来源不明的未签名包执行 Gatekeeper/SmartScreen 放行。安装器不内置浏览器，需要目标系统已有 Chrome/Edge/Chromium/Vivaldi；运行前请阅读 [v0.12.0 安装器说明](./versions/v0.12.0/installers/README.md) 与 [v0.12.0 便携包说明](./versions/v0.12.0/portable/README.md)。

**内置示例：** 开始页的 **内置示例** 直接打开完整的 `01-快速开始.md` 工作区，顶部 **文档菜单** 可切到 `02-命令与版式地图.md`。完整示例源码位于 [`versions/v0.12.0/public/examples/decklide-tour/`](./versions/v0.12.0/public/examples/decklide-tour/)，并随安装版安装到 app/安装目录的 `examples/decklide-tour/`；便携包中位于 `examples/decklide-tour/`。使用说明和 10 张实机截图见 [示例 README](./versions/v0.12.0/public/examples/decklide-tour/README.md)。

### 以往公开预览

- [v0.11.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)：渲染场景复用与首帧稳定、文件权限恢复与显式重新授权、Vivaldi 支持目标。
- [v0.10.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)：源文件画幅预设与自定义比例。
- [v0.7.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview)：本地 PDF 首页、演示可靠性与跨系统安装器。
- [v0.6.1-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview)：v0.6.0 兼容性补丁，完整入门示例内置。
- [v0.6.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview)：Deckset 2.1.1 图片命令兼容与首版跨系统安装器。
- [v0.5.2-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)：macOS arm64 便携包与源码归档。

## 目录

- `versions/v0.12.0/`：当前公开预览源码、测试/夹具、内置示例、安装器与便携包脚本及版本文档（完整需求基线 v0.20.0；FR-29 + 继承 FR-27/FR-28/Vivaldi 与 FR-22–FR-26）。
- `versions/v0.11.0/`：上一版公开预览（需求基线 v0.19.0；FR-27/FR-28 + Vivaldi + 继承 FR-22–FR-26）。
- `versions/v0.10.0/`：更早公开预览（需求基线 v0.18.0；FR-26 画幅 + 继承 FR-22–FR-25）。
- `versions/v0.9.0/`：未单独发布的源码历史（需求基线 v0.17.0；FR-25 多屏布局/Esc/X 与 FR-02 增补）。
- `versions/v0.8.0/`：未单独发布的源码历史（需求基线 v0.16.0；FR-24 演讲者幻灯片导航）。
- `versions/v0.7.0/`：更早公开预览（完整需求基线 v0.15.0；FR-22/FR-23）。
- `versions/v0.6.1/`、`versions/v0.6.0/`、`versions/v0.5.2/`：更早公开预览。
- `LICENSE` / `NOTICE`：Apache License 2.0 与版权/第三方声明说明。

本仓库保留 **v0.5.2、v0.6.0、v0.6.1、v0.7.0、v0.8.0、v0.9.0、v0.10.0、v0.11.0、v0.12.0** 的源码、文档、许可证和项目自制测试夹具。v0.12.0 的 `public/examples/` 是官方入门示例；v0.1.0–v0.5.1 历史版本、`example/` 顶层用户参考素材、`.tooling`、构建/测试产物（`dist`、`node_modules`、安装器/便携包二进制、`docs/evidence`）与项目内部治理记录（需求/Gate 0/发布决策等）不在此仓库中；版本文档中的 `docs/evidence` 或其他项目级链接可能指向这些未随本仓库公开的记录。Release 源码归档包含 v0.12.0 的 `docs/evidence` 验收证据。

## 构建与测试

v0.12.0：

```bash
cd versions/v0.12.0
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

便携包 E2E 默认连接端口 47831；如该端口已被运行中的 Decklide 占用，可用 `DECKUP_PORTABLE_PORT=47832` 在隔离端口运行。

便携启动器与安装器：

```bash
cd versions/v0.12.0
# 便携包（默认 darwin/arm64 示例）
cd portable
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
# 跨平台安装器（Windows/macOS/Linux 本机所用工具链）
cd ..
installers/scripts/build-all.sh
```

需要 Node.js ≥ 22.12、Go（构建验证使用 Go 1.27.4）及对应平台打包工具。v0.12.0 的安装器另需 NSIS/nfpm、macOS 的 `pkgbuild`/`hdiutil` 与 7-Zip，详见 [安装器说明](./versions/v0.12.0/installers/README.md)。v0.11.0、v0.10.0、v0.9.0、v0.8.0、v0.7.0 等使用相同步骤，将目录改为对应版本即可。

## 文档

- [v0.12.0 应用说明](./versions/v0.12.0/README.md)
- [v0.12.0 FR-29 保存后的按页增量渲染与复用](./versions/v0.12.0/docs/FR-29.md)
- [v0.12.0 继承的 FR-27 渲染场景复用与首帧稳定](./versions/v0.12.0/docs/FR-27.md)
- [v0.12.0 继承的 FR-28 文件权限状态与重新授权](./versions/v0.12.0/docs/FR-28.md)
- [v0.12.0 继承的 Vivaldi 支持记录](./versions/v0.12.0/docs/VIVALDI.md)
- [v0.12.0 验证记录](./versions/v0.12.0/docs/TESTING.md)
- [v0.12.0 需求覆盖矩阵](./versions/v0.12.0/docs/REQUIREMENTS-COVERAGE.md)
- [v0.12.0 架构说明](./versions/v0.12.0/docs/ARCHITECTURE.md)
- [v0.12.0 安装器说明](./versions/v0.12.0/installers/README.md)
- [v0.12.0 便携包说明](./versions/v0.12.0/portable/README.md)
- [v0.12.0 第三方声明](./versions/v0.12.0/docs/THIRD_PARTY_NOTICES.md)
- [v0.12.0 入门示例](./versions/v0.12.0/public/examples/decklide-tour/README.md)
- [v0.11.0 应用说明](./versions/v0.11.0/README.md)
- [v0.11.0 FR-27 渲染场景复用与首帧稳定](./versions/v0.11.0/docs/FR-27.md)
- [v0.11.0 FR-28 文件权限状态与重新授权](./versions/v0.11.0/docs/FR-28.md)
- [v0.11.0 Vivaldi 支持记录](./versions/v0.11.0/docs/VIVALDI.md)
- [v0.11.0 验证记录](./versions/v0.11.0/docs/TESTING.md)
- [v0.11.0 需求覆盖矩阵](./versions/v0.11.0/docs/REQUIREMENTS-COVERAGE.md)
- [v0.11.0 架构说明](./versions/v0.11.0/docs/ARCHITECTURE.md)
- [v0.11.0 安装器说明](./versions/v0.11.0/installers/README.md)
- [v0.11.0 便携包说明](./versions/v0.11.0/portable/README.md)
- [v0.11.0 第三方声明](./versions/v0.11.0/docs/THIRD_PARTY_NOTICES.md)
- [v0.11.0 入门示例](./versions/v0.11.0/public/examples/decklide-tour/README.md)
- [v0.10.0 应用说明](./versions/v0.10.0/README.md)
- [v0.10.0 FR-26 源文件画幅实现记录](./versions/v0.10.0/docs/FR-26.md)
- [v0.10.0 FR-25 多屏布局/键盘控制](./versions/v0.10.0/docs/FR-25.md)
- [v0.10.0 FR-24 演讲者幻灯片导航](./versions/v0.10.0/docs/FR-24.md)
- [v0.10.0 验证记录](./versions/v0.10.0/docs/TESTING.md)
- [v0.10.0 需求覆盖矩阵](./versions/v0.10.0/docs/REQUIREMENTS-COVERAGE.md)
- [v0.10.0 架构说明](./versions/v0.10.0/docs/ARCHITECTURE.md)
- [v0.10.0 安装器说明](./versions/v0.10.0/installers/README.md)
- [v0.10.0 便携包说明](./versions/v0.10.0/portable/README.md)
- [v0.10.0 第三方声明](./versions/v0.10.0/docs/THIRD_PARTY_NOTICES.md)
- [v0.10.0 入门示例](./versions/v0.10.0/public/examples/decklide-tour/README.md)
- [v0.9.0 应用说明](./versions/v0.9.0/README.md)
- [v0.8.0 应用说明](./versions/v0.8.0/README.md)
- [v0.7.0 应用说明](./versions/v0.7.0/README.md)
- [v0.7.0 验证记录](./versions/v0.7.0/docs/TESTING.md)
- [v0.6.1 应用说明](./versions/v0.6.1/README.md)
- [v0.6.0 应用说明](./versions/v0.6.0/README.md)
- [v0.5.2 应用说明](./versions/v0.5.2/README.md)

内部技术标识（例如本地存储前缀 `deckup`、主题 schema `deckup-theme`、测试夹具 `DeckUpTestMono`）按发布决定保留，以维持已有的格式与测试兼容性；用户可见产品名称为 Decklide。

## 许可

应用代码自 v0.5.1 起按 **Apache License 2.0** 提供；本仓库 v0.12.0、v0.11.0、v0.10.0、v0.9.0、v0.8.0、v0.7.0、v0.6.1、v0.6.0 与 v0.5.2 的版权署名为 **Copyright 2026 Blueband21c**。见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 与 [v0.12.0 第三方声明](./versions/v0.12.0/docs/THIRD_PARTY_NOTICES.md)。历史版本 v0.1.0–v0.5.0 不包含在本仓库中，也不在本许可声明中重新声明。

PDF.js、CMap/Foxit 标准字体、ICC 与 Arimo 等 PDF 渲染数据的许可见各版本 `public/licenses/` 与 `public/pdfjs/README.txt`；不同版本的具体声明以各版本 `docs/THIRD_PARTY_NOTICES.md` 为准。

Decklide 与 Deckset 的开发者无关联；“Deckset”仅用于说明兼容的源文件格式和产品参照，不表示官方合作、认可或完整兼容认证。
