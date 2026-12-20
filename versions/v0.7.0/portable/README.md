# Decklide v0.7.0 Portable Launcher（公开预览）

这是 v0.7.0 的 **FR-15 便携离线包**入口。启动器由 Go 静态编译，只读提供随包 Web 资源，并在固定回环来源 `http://127.0.0.1:47831/` 打开浏览器；候选 C 的运行模式与安全边界沿用 v0.6.0。

本目录只负责便携包装、启动和分发。**完整需求基线为 v0.15.0**：在 v0.6.x 基础上补齐 FR-22 本地 PDF 第一页（P0）与 FR-23 演示可靠性（P1）。应用能力、PDF/FR-23 实现、许可证和本地数据说明见 [v0.7.0 应用目录](../README.md)、[FR-22](../docs/FR-22.md) 与 [FR-23](../docs/FR-23.md)。

v0.7.0 已作为 GitHub Pre-release `v0.7.0-preview` 发布；上一版公开发布是 v0.6.1。v0.7.0 的便携包在 macOS arm64 上构建、通过 53 项便携 E2E 和含 PDF 的冒烟；Windows/Linux 的便携启动器可交叉编译，但尚未实机验证。Windows x64 轻量安装器上一版 v0.6.0 曾由所有者手工测试并反馈基本达到要求（未附逐项清单）；v0.7.0 的 Windows x64 与 Linux x64 安装器只完成构建和结构/内容检查。跨系统安装器说明见 [installers/README.md](../installers/README.md)。

## 产物与包内容

- `main.go`：启动器与只读服务器；`desktop.go`/`desktop_events.go`：桌面模式、浏览器选择与 SSE 关闭生命周期。
- `scripts/build-launchers.sh`：Go 交叉编译脚本（darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64）。
- `scripts/package.sh`：打包当前平台启动器、`../dist`、`examples/decklide-tour`、许可与第三方声明，并生成 ZIP 与 `.sha256`；ZIP 使用 `bsdtar` 生成以避免 Apple Info-ZIP 丢失中文文件名的 UTF-8 标志。
- `packages/decklide-portable_darwin_arm64/`：macOS arm64 包目录；其中 `web/` 是应用，`examples/decklide-tour/` 是完整示例源码（22 个文件）。`web/examples/` 内另有应用运行所需的示例副本。
- `packages/decklide-portable_0.7.0-preview_darwin_arm64.zip` 与 `.sha256`：v0.7.0 Release 归档与校验值。
- `tests/portable-smoke.mjs`：全新浏览器配置、外网阻止、CSP/Service Worker、内置示例（23/37 页）、PDF 首页、媒体组/视频、MathJax、主题持久化与自动打开探针。
- `VERSION`：启动器版本 `0.7.0-preview`。

## 构建与打包

```bash
cd versions/v0.7.0
npm ci
npm run build
cd portable
GO_BIN="/path/to/go" \
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

构建使用 Go 1.27.4（或兼容版本），`CGO_ENABLED=0`、`-trimpath`、静态链接，无第三方 Go 模块。ZIP 包含包目录、应用代码、启动器、`examples/decklide-tour/`、LICENSE/NOTICE、第三方声明和 README.txt；ZIP 旁 `.sha256` 是归档校验值。所有目标镜像的启动器构建已通过；仅 macOS arm64 包做了真实运行验证。

## 运行与验证

包内 `README.txt` 面向最终用户，包含 macOS 未签名预览的 Gatekeeper 放行方法、PDF/FR-23 说明与内置示例说明。开发/验收可直接运行：

```bash
cd packages/decklide-portable_darwin_arm64
./decklide-portable_darwin_arm64 --no-open
# 打开 http://127.0.0.1:47831/
```

服务只接受 GET/HEAD，绑定 `127.0.0.1`，无目录列表，拒绝路径遍历和 symlink 越界，Host 只接受 `127.0.0.1`，并返回 CSP、nosniff、Referrer-Policy、X-Frame-Options。CSP 的 `connect-src 'self' http: https:` 与应用 FR-16 远程图片离线准备保持一致；远程 PDF 即使允许远程图片也拒绝加载。

便携包默认使用系统默认浏览器打开；显式传入 `--desktop` 时优先用系统 Chrome/Edge/Chromium 的应用窗口打开 `http://127.0.0.1:47831/?desktop=1`，在最后一个带桌面标记的主窗口/演讲者窗口关闭后约 4 秒停止本地服务；可用 `--browser` 指定浏览器、用 `--profile-dir` 指定临时 profile。安装器默认采用桌面模式。

v0.7.0 最终验证（2026-12-20，macOS arm64）：

- Vitest **202 / 202**；标准 Web E2E **53 / 53**；便携包 E2E **53 / 53**；Go 测试与 `go vet` 通过；生产构建 706 个 PWA 预缓存条目。
- 全新配置、外部网络阻断、内置示例（23 页 01 + 37 页 02）、PDF 首页（4096×2304）、本地媒体（含视频）、MathJax、主题持久化与自动打开探针通过；无外部网络请求。
- ZIP 中文文件名 UTF-8 标志验证通过，774 个 ZIP 条目；启动器 `--version`/健康端点报告启动器 `0.7.0-preview`、应用 `0.7.0`、需求基线 `0.15.0`；示例源码 22 个文件（两层副本一致）。
- 详细记录见 [v0.7.0 验证记录](../docs/TESTING.md)、[便携包证据](../docs/evidence/v0.7.0/README.md) 与 [便携包 manifest](../docs/evidence/v0.7.0/portable-package-manifest.txt)。

## 许可

v0.7.0 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`（版权署名 `Blueband21c`）。Apache-2.0 范围自 v0.5.1 起；历史版本 v0.1.0–v0.5.0 目录未修改、不重新声明。第三方声明见 `../docs/THIRD_PARTY_NOTICES.md` 与 `web/licenses/`（含 PDF.js/CMap/Foxit/ICC/Arimo）；Go 许可证见 `GO-LICENSE.txt`。对应源码为 [v0.7.0 版本目录](../README.md)，并随同一发布提供源码归档。
