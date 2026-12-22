# Decklide v0.9.0 Portable Launcher（本地实现候选；未打包）

本目录是 **Decklide v0.9.0 本地实现候选**的便携启动器与打包源码：Go 静态启动器只读提供随包 Web 资源，并通过固定回环来源 `http://127.0.0.1:47831/` 打开浏览器。启动器源码版本为 **0.9.0-preview**；完整需求基线为 **v0.17.0**（新增 P1 FR-25 演示显示器布局、双窗口 Esc 退出与 X 交换，以及 FR-02 单张视图 Esc 返回；继承 v0.16.0 的 FR-24 与 v0.15.0 的 FR-22/FR-23）。

**本版状态：** 便携包尚未按 v0.9.0 重建或发布；没有 v0.9.0 ZIP、冒烟结果或便携 E2E 结果。当前公开预览仍是 v0.7.0；v0.8.0 本地候选保留。v0.7.0 的便携包构建、53 项便携 E2E、PDF 冒烟与安装版检查可从 [v0.7.0 便携说明](../../v0.7.0/portable/README.md) 与 [v0.7.0 证据](../../v0.7.0/docs/evidence/v0.7.0/README.md) 追溯，不能当作 v0.9.0 结果。`portable/scripts/PACKAGE-README.txt`、安装器模板和包内用户说明仍需在发布准备阶段按 v0.9.0 更新。

## 源码与脚本

- `main.go`：启动器与只读服务器；`desktop.go`/`desktop_events.go`：桌面模式、浏览器选择和 SSE 关闭生命周期；`VERSION`：`0.9.0-preview`。
- `scripts/build-launchers.sh`：Go 交叉编译脚本（darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64）。
- `scripts/package.sh`：按当前平台打包启动器、`../dist`、`examples/decklide-tour`、许可与第三方声明，并生成 ZIP 与 `.sha256`；使用 `bsdtar` 保留中文文件名 UTF-8 标志。
- `tests/portable-smoke.mjs`：便携包冒烟脚本；本版未在 v0.9.0 包上重跑。
- 本目录不包含 v0.9.0 的 `packages/` 产物；本轮仅验证源码/Web 候选。

## 后续构建命令（尚未执行）

```bash
cd versions/v0.9.0
npm ci
npm test
npm run build
cd portable
GO_BIN="/path/to/go" \
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

构建要求 Go 1.27.4（或兼容版本）、`CGO_ENABLED=0`、`-trimpath` 和静态链接，无第三方 Go 模块。发布准备还必须更新包内 README/版本/数据命名空间说明，运行便携 E2E、全新配置离线冒烟、ZIP/中文路径/校验值与安装版检查；这些均不在本次实现完成声明中。

## 边界

服务只接受 GET/HEAD，绑定 `127.0.0.1`，拒绝路径遍历和 symlink 越界，Host 只接受 `127.0.0.1`，并返回 CSP、nosniff、Referrer-Policy、X-Frame-Options。CSP 的 `connect-src 'self' http: https:` 以维持 FR-16 远程图片离线准备；远程 PDF 即使允许远程图片也拒绝加载。便携包默认使用系统默认浏览器；`--desktop` 使用系统 Chrome/Edge/Chromium 应用窗口并启用桌面 SSE 生命周期，`--browser`/`--profile-dir` 可用于指定浏览器/隔离 profile。

## 许可与历史验证

v0.9.0 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`。第三方声明见 [第三方声明](../docs/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`（含 PDF.js、CMap、Foxit、ICC、Arimo）；Go 许可证见 `GO-LICENSE.txt`。v0.9.0 本地源码/Web 验证见 [v0.9.0 验证记录](../docs/TESTING.md) 与 [FR-25 实现记录](../docs/FR-25.md)；发布状态与未关闭项见 [v0.9.0 说明](../README.md)。
