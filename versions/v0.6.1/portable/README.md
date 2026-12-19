# Decklide v0.6.1 Portable Launcher（公开预览）

这是 v0.6.1 的 **FR-15 便携离线包**入口。启动器由 Go 静态编译，只读提供随包 Web 资源，并在固定回环来源 `http://127.0.0.1:47831/` 打开浏览器。候选 C 的运行模式与安全边界沿用 v0.6.0。

本目录只负责便携包装、启动和分发。应用能力、FR-16 远程资源离线准备、许可证和本地数据说明见 [v0.6.1 应用目录](../README.md)；v0.6.0 的图片兼容实现与参考验证记录见 [v0.6.0 应用说明](../../v0.6.0/README.md)。本版以需求 **v0.13.0** 为基线，**不实现** v0.14.0 的本地 PDF 第一页。

v0.6.1 是 v0.6.0 的兼容性补丁：开始页的 **内置示例** 会直接打开完整示例工作区（`01-快速开始.md`，文档菜单可切到 `02-命令与版式地图.md`）；便携包同时附带完整可读源文件 `examples/decklide-tour/`。本版继续使用 `deckup.v0.6.0.*` 浏览器本地数据，升级后主题、字体和设置保留。

本版于 **2026-12-19** 作为公开预览（GitHub Pre-release）发布：[Decklide v0.6.1 公开预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview)。Gate 0 尚未通过，完整 P0-B 与正式平台验收仍未关闭，不是稳定发行版。v0.6.1 的便携包在 macOS arm64 上构建、测试和实机冒烟；Windows/Linux 的便携启动器可交叉编译，但仍未实机验证。Windows x64 轻量安装器在上一版 v0.6.0 已由所有者手工测试并反馈基本达到要求（未附逐项清单）；v0.6.1 的 Windows/Linux 安装包尚未实机验证。本目录的跨系统安装器说明见 [installers/README.md](../installers/README.md)。

## 产物与包内容

- `main.go`：启动器与只读服务器；
- `scripts/build-launchers.sh`：Go 交叉编译脚本（darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64）；
- `scripts/package.sh`：打包当前平台启动器、`../dist`、`examples/decklide-tour`、许可与第三方声明，并生成 ZIP 与 `.sha256`；ZIP 使用 `bsdtar` 生成以避免 Apple Info-ZIP 丢失中文文件名的 UTF-8 标志；本版已实测 `unzip` 解压后的中文文件名和可执行位；
- `packages/decklide-portable_darwin_arm64/`：macOS arm64 包目录；其中 `web/` 是应用，`examples/decklide-tour/` 是完整示例源码；
- [decklide-portable_0.6.1-preview_darwin_arm64.zip](https://github.com/ybtang21c/Decklide/releases/download/v0.6.1-preview/decklide-portable_0.6.1-preview_darwin_arm64.zip) 与同目录 `.sha256`：公开预览归档与校验值；
- `tests/portable-smoke.mjs`：全新浏览器配置、外部网络阻止、版本/CSP/Service Worker/离线能力、内置示例、本地媒体、MathJax、主题持久化与自动打开探针；
- `VERSION`：启动器版本 `0.6.1-preview`。

## 构建与打包

```bash
cd versions/v0.6.1
npm ci
npm run build
cd portable
GO_BIN="/path/to/go" \
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

构建使用 Go 1.27.4（或兼容版本），`CGO_ENABLED=0`、`-trimpath`、静态链接，无第三方 Go 模块。ZIP 包含包目录、应用代码、启动器、`examples/decklide-tour/`、LICENSE/NOTICE、第三方声明和 README.txt；`zip.sha256` 是归档校验值。

## 运行与验证

包内 `README.txt` 面向最终用户，包含 macOS 未签名预览的 Gatekeeper 放行方法和内置示例说明。开发/验收可直接运行：

```bash
cd packages/decklide-portable_darwin_arm64
./decklide-portable_darwin_arm64 --no-open
# 打开 http://127.0.0.1:47831/
```

服务只接受 GET/HEAD，绑定 `127.0.0.1`，无目录列表，拒绝路径遍历和 symlink 越界，Host 只接受 `127.0.0.1`，并返回 CSP、nosniff、Referrer-Policy、X-Frame-Options。CSP 的 `connect-src 'self' http: https:` 与应用 FR-16 远程图片离线准备保持一致。

便携包默认使用系统默认浏览器打开；显式传入 `--desktop` 时优先用系统 Chrome/Edge/Chromium 的应用窗口打开 `http://127.0.0.1:47831/?desktop=1`，在最后一个带桌面标记的主窗口/演讲者窗口关闭后约 4 秒停止本地服务；可用 `--browser` 指定浏览器、用 `--profile-dir` 指定临时 profile。安装器默认采用桌面模式。

本版最终验证（2026-12-19，macOS arm64）：

- Vitest **179 / 179**；
- 真实 Chrome stable 159.0.8154.108 标准 Web E2E **39 / 39**；
- 便携包 E2E **39 / 39**；Go 测试与 `go vet` 通过；
- 全新配置、外部网络阻断、内置示例（23 页 01 + 36 页 02）、本地媒体（含视频）、MathJax、主题持久化与自动打开探针通过；
- ZIP 使用 UTF-8 文件名校验，并实际解压运行启动器的 `--version`；示例源码共 21 个文件；
- 详细记录见 [v0.6.1 验证记录](../docs/TESTING.md) 与 [v0.6.1 证据](../docs/evidence/v0.6.1/)。

安装版还通过了 DMG 挂载、ad-hoc 签名、PKG 载荷与从安装版 Web 载荷加载内置示例的验证；macOS 安装版使用 `?desktop=1` 的 SSE 生命周期在最后一个桌面页面关闭后约 5 秒退出。详见 [安装器说明](../installers/README.md)。

## 许可

v0.6.1 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`（版权署名 `Blueband21c`）。Apache-2.0 范围自 v0.5.1 起；历史版本 v0.1.0–v0.5.0 目录未修改、不重新声明。第三方声明见 `../docs/THIRD_PARTY_NOTICES.md` 与 `web/licenses/`；Go 许可证见 `GO-LICENSE.txt`。对应源码为 [v0.6.1 版本目录](../README.md)，并随同一 [GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview) 提供源码归档；历史公开版本 v0.6.0、v0.5.2 保留在各自 Release。
