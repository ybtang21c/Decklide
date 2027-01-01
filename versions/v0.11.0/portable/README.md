# Decklide v0.11.0 Portable Launcher（公开预览）

本目录是 **Decklide v0.11.0 公开预览**的便携启动器与打包源码：Go 静态启动器只读提供随包 Web 资源，并通过固定回环来源 `http://127.0.0.1:47831/` 打开浏览器。启动器源码版本为 **0.11.0-preview**；完整需求基线为 **v0.19.0**（新增 P1 FR-27 渲染场景复用与首帧稳定、FR-28 文件访问权限状态与显式重新授权，并将 Vivaldi 纳入 macOS/Windows/Linux 正式支持目标；继承 v0.18.0 的 FR-26、v0.17.0 的 FR-25/FR-02、v0.16.0 的 FR-24 与 v0.15.0 的 FR-22/FR-23）。

**本版状态：** v0.11.0 已作为未签名 GitHub **Pre-release** [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布；便携包 E2E 在隔离端口 47832 上 **70/70** 通过（默认端口 47831 当时被运行中的实例占用）。v0.10.0 为上一版公开预览，其已构建产物保持不变。

## 源码与验证

- `main.go`：启动器与只读服务器，`launcherVersion = 0.11.0-preview`，命令行帮助列出 Chrome/Edge/Chromium/Vivaldi。
- `desktop.go` / `desktop_events.go`：桌面模式、浏览器和 SSE 关闭生命周期。v0.11.0 的安装版 `--desktop` 按固定顺序 **Chrome → Edge → Chromium → Vivaldi** 查找浏览器；在 macOS 的 `open -na` 兜底列表中加入 Vivaldi；四者均不可用时回退默认浏览器。
- `VERSION`：`0.11.0-preview`。
- `desktop_test.go`：新增三平台浏览器家族顺序与 Vivaldi 路径测试；`main_test.go`/`desktop_test.go` 应用版本与基线已更新为 0.11.0 / 0.19.0。
- Go 验证：`go test ./...`、`go vet ./...` 通过（14 个顶层测试）。构建后的便携包 E2E **70/70**（隔离端口 47832）通过；Windows/Linux 与 Vivaldi 全平台实机验证仍未完成。
- 兼容性：Go 静态构建，无 CGO；支持 darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64（构建目标与 v0.10.0 相同，实际仅本次本地 Go 测试）。

## 本版浏览器与权限行为

- 系统没有 Chrome/Edge/Chromium 而安装有 Vivaldi 时，安装版会使用 Vivaldi 应用窗口（`--app`、系统正常 profile）并保持桌面 SSE 生命周期；不再仅依赖默认浏览器回退。
- Vivaldi 的真实文件选择器、读取权限收回与“重新授权”、快速重开、自动刷新、本机字体、媒体/PDF、导出与 PWA/离线行为仍待 AC-52 平台验收；Go 路径测试只证明优先级与路径构造。
- 页面内权限状态、当前/最近工作区重新授权和失败不静默属于 FR-28，见 [实现记录](../docs/FR-28.md) 与需求 v0.19.0。

## 文件与入口

- `main.go`、`desktop.go`、`desktop_events.go`、`VERSION`；
- `scripts/build-launchers.sh`：使用项目 `.tooling` 的 Go 缓存构建启动器二进制；`scripts/package.sh` 使用 `versions/v0.11.0/dist` 与 README 生成便携包；
- `scripts/PACKAGE-README.txt`：包内用户说明，已按 v0.11.0 基线更新并随发布包分发；
- `tests/portable-smoke.mjs`：便携包冒烟脚本；本阶段以完整便携 E2E 作为包级验证，未单独运行该冒烟脚本。

## 打包与运行

```bash
cd versions/v0.11.0
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
  ./portable/scripts/build-launchers.sh
# 便携包按 scripts/package.sh 说明构建；默认端口固定 47831
```

本版不改变默认原生端口，也不把浏览器运行时打进包。发布包已完成构建、校验与包级 E2E；v0.11.0 已作为未签名 GitHub Pre-release [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布。真实文件选择/权限与 Vivaldi 全平台实机走查仍未完成。

## 许可

v0.11.0 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`。第三方声明见 [第三方声明](../docs/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`。Go 许可证见 `GO-LICENSE.txt`。源码/Web 验证见 [验证记录](../docs/TESTING.md)、[FR-27 实现](../docs/FR-27.md)、[FR-28 实现](../docs/FR-28.md)、[Vivaldi 支持](../docs/VIVALDI.md)。
