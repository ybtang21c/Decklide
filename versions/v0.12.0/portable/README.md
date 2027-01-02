# Decklide v0.12.0 Portable Launcher（公开预览）

本目录是 **Decklide v0.12.0 公开预览**的便携启动器与打包源码：Go 静态启动器只读提供随包 Web 资源，并通过固定回环来源 `http://127.0.0.1:47831/` 打开浏览器。启动器源码版本为 **0.12.0-preview**；完整需求基线为 **v0.20.0**（新增 P1 FR-29 保存后的按页增量渲染与复用；继承 FR-27/FR-28/Vivaldi 与更早功能）。

**本版状态：** v0.12.0 已作为未签名 GitHub **Pre-release** [`v0.12.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview) 发布，macOS arm64 便携 ZIP 随 Release 提供。构建后的便携包 E2E **77/77** 通过（构建后 ZIP 解压目录，隔离端口 47832；本机 v0.11.0 实例占用默认 47831，默认端口最终包冒烟未重跑）。当前公开预览为 v0.12.0，上一版公开预览为 v0.11.0。

## 源码与验证

- `main.go`：启动器与只读服务器，`launcherVersion = 0.12.0-preview`，命令行帮助列出 Chrome/Edge/Chromium/Vivaldi。
- `desktop.go` / `desktop_events.go`：桌面模式、浏览器和 SSE 关闭生命周期，保持 Chrome → Edge → Chromium → Vivaldi 的固定顺序与默认浏览器回退。
- `VERSION`：`0.12.0-preview`。
- `desktop_test.go` / `main_test.go`：版本与基线更新为 0.12.0 / 0.20.0；Vivaldi 候选顺序测试保持。
- Go 验证：`go test ./...`（14 个测试）、`go vet ./...`、`gofmt -l .` 通过。
- 便携包：构建 6 个平台启动器；macOS arm64 ZIP 解压后 738 个文件（Web 708、示例 22 等），Web 与示例逐文件匹配最终 `dist`/源示例；详见 [安装器验证](../docs/evidence/v0.12.0/installer-validation.txt) 与 [包校验](../docs/evidence/v0.12.0/checksums.txt)。
- 兼容性：Go 静态构建，无 CGO；支持 darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64。

## 文件与入口

- `main.go`、`desktop.go`、`desktop_events.go`、`VERSION`；
- `scripts/build-launchers.sh`：使用项目 `.tooling` 的 Go 缓存构建启动器二进制；
- `scripts/package.sh`：以 `versions/v0.12.0/dist`、文档与包内说明生成便携包；
- `scripts/PACKAGE-README.txt`：v0.12.0 包内用户说明，已随便携包分发；
- `tests/portable-smoke.mjs`：便携包冒烟脚本；本轮使用完整便携 E2E 作为主要包级验证，未单独执行该冒烟脚本；
- `playwright.portable.config.cjs`：便携包 E2E；支持 `DECKUP_PORTABLE_PORT` 在默认端口被占用时使用隔离端口。

## 打包与运行

```bash
cd versions/v0.12.0
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
  ./portable/scripts/build-launchers.sh
cd portable
./scripts/package.sh darwin arm64
# 默认端口固定 47831；隔离测试可传 --port 47832
```

本版不改变默认原生端口，也不把浏览器运行时打进包。发布页见 [GitHub Pre-release v0.12.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview)。真实文件选择、权限提示、Vivaldi 三平台与 Windows/Linux 实机走查仍未完成。

## 许可

v0.12.0 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`。第三方声明见 [第三方声明](../docs/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`。Go 许可证见 `GO-LICENSE.txt`。源码/Web 验证见 [验证记录](../docs/TESTING.md) 与 [FR-29 实现](../docs/FR-29.md)。
