# Decklide v0.6.0 Portable Launcher（公开预览）

这是 v0.6.0 实现候选的 **FR-15 便携离线包**入口。候选 C 由 Gate 0 选定：Go 启动器启动只读本地静态服务器，服务随包 Web 资源，并在固定回环来源 `http://127.0.0.1:47831/` 打开默认浏览器。

本目录只负责便携包装、启动和分发说明；应用能力、FR-16 远程资源离线准备、许可证与本地数据说明位于 [v0.6.0 应用目录](../README.md)。本版以需求 **v0.13.0** 为基线（含第五次修订的横向自动缩放修复和第六次修订的 55% 以下可选自动缩放下限；继承需求 v0.12.1 的 7.7 节预览通道），新增 [Deckset 图片兼容实现](../docs/IMAGE-COMPATIBILITY.md)。后续需求 v0.14.0 的本地 PDF 第一页尚未在本版实现（所有者确认只显示第一页、不显示后续页）。Gate 0 尚未通过，完整 P0-B 未关闭。本版于 2026-12-18 作为 v0.6.0 公开预览（GitHub Pre-release）发布：[https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview]。Windows/Edge/Linux 的实机验收中，Windows x64 轻量安装器已由所有者手工测试并反馈基本达到要求（未附逐项清单），Linux x64 仍待实机验证；Firefox/Safari、签名/公证等延期项仍开放。v0.6.0 另在 [installers/](../installers/README.md) 提供跨系统轻量安装器（Windows x64、macOS arm64、Linux x64；未签名），它们与本便携包共享只读核但不替代 FR-15 便携离线包。

## 产物

- `main.go`：启动器与只读服务器；
- `scripts/build-launchers.sh`：Go 交叉编译脚本（darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64）；
- `scripts/package.sh`：打包当前平台启动器、`../dist`、许可与第三方声明，并生成 ZIP 与 `.sha256`；
- `packages/decklide-portable_darwin_arm64/`：macOS arm64 包目录；
- [decklide-portable_0.6.0-preview_darwin_arm64.zip](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/decklide-portable_0.6.0-preview_darwin_arm64.zip) 与同目录 `.sha256`：公开预览归档与校验值（本地构建时生成在 `packages/`）；
- `tests/portable-smoke.mjs`：全新浏览器配置、外部网络阻止、版本/CSP/Service Worker/离线能力冒烟；
- `VERSION`：启动器版本 `0.6.0-preview`；
- [../installers/](../installers/README.md)：跨平台轻量安装器（独立于本目录；随同一公开预览提供，未签名）。

## 构建与打包

```bash
cd versions/v0.6.0
npm ci
npm run build
cd portable
GO_BIN="/path/to/go" \
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

构建使用 Go 1.27.4（或兼容版本），`CGO_ENABLED=0`、`-trimpath`、静态链接，无第三方 Go 模块。归档 ZIP 包含包目录、应用代码、启动器、LICENSE/NOTICE、第三方声明和 README.txt；`zip.sha256` 是归档校验值。

## 运行与验证

包内 `README.txt` 面向最终用户，包含 macOS 未签名预览的 Gatekeeper 放行方法。开发/验收可直接运行：

```bash
cd packages/decklide-portable_darwin_arm64
./decklide-portable_darwin_arm64 --no-open
# 打开 http://127.0.0.1:47831/
```

服务只接受 GET/HEAD，绑定 `127.0.0.1`，无目录列表，拒绝路径遍历和 symlink 越界，Host 只接受 `127.0.0.1`，并返回 CSP、nosniff、Referrer-Policy、X-Frame-Options。CSP 的 `connect-src 'self' http: https:` 与应用的 FR-16 远程图片离线准备保持一致。

便携包默认仍用系统默认浏览器打开；若显式传入 `--desktop`，启动器会优先用系统 Chrome/Edge/Chromium 的应用窗口打开 `http://127.0.0.1:47831/?desktop=1`，在最后一个带桌面标记的主窗口/演讲者窗口关闭后约 4 秒停止本地服务；可用 `--browser` 指定浏览器、用 `--profile-dir` 指定临时 profile。安装器默认采用该桌面模式。默认浏览器/应用窗口的打开逻辑、SSE 端点与相关 Go 测试见 [启动器源码](./main.go) 与 [验证记录](../docs/TESTING.md)。

v0.6.0 于 2026-12-18 直接修正图片百分比语义（原始逻辑尺寸/DPI、固定布局槽）、栏内媒体容器语义（栏内默认图片以所在栏为槽、未结束栏组延伸到内容区底部）、栏内自动主题滤镜条件（只按所在栏文字触发）、自动缩放的横向判定（宽度与 MathJax 内部横向溢出参与适配）以及 55% 以下可选自动缩放下限（默认关闭，开启后最低 30%）；便携包使用修正后的新构建重新打包。

最终验证（2026-12-18，macOS arm64）：Vitest **177 / 177** 通过；真实 Google Chrome stable 159.0.8154.108 上，标准 Web E2E 与便携包 E2E 各 **38 / 38** 通过；Go 测试与 `go vet` 通过；全新配置/外部网络阻止冒烟通过。另在安装版 app 上实测了 Chrome 应用窗口的启动、`?desktop=1` SSE 连接与最后窗口关闭后约 4 秒自动退出（使用临时 profile；直接路径与 LaunchServices 回退均验证），便携包默认浏览器自动打开的历史冒烟仍以探针为主、本轮未单独重跑。详细记录见 [v0.6.0 验证记录](../docs/TESTING.md) 与 [v0.6.0 证据](../docs/evidence/v0.6.0/)。

本预览未签名/未公证。若 macOS 阻止启动器，请核对官方 Release 页的 SHA-256 后按包内 README 的 Gatekeeper 说明操作；正式稳定版前应完成 Developer ID 签名/公证。

## 许可

v0.6.0 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`（版权署名 `Blueband21c`）。Apache-2.0 范围自 v0.5.1 起；历史版本 v0.1.0–v0.5.0 目录未修改、不重新声明。第三方声明见 `../docs/THIRD_PARTY_NOTICES.md` 与 `web/licenses/`；Go 许可证见 `GO-LICENSE.txt`。对应源码为 [v0.6.0 版本目录](../README.md)，并随同一 [GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview) 提供源码归档；历史公开版本 v0.5.2 保留在 [旧 Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)。
