# Decklide v0.5.2 Portable Launcher

这是 v0.5.2 公开预览的 **FR-15 便携离线包**入口。候选 C 由 Gate 0 选定：Go 启动器启动只读本地静态服务器，服务随包 Web 资源，并在固定回环来源 `http://127.0.0.1:47831/` 打开默认浏览器。

本目录只负责包装、启动和分发说明；应用能力、FR-16 远程资源离线准备、许可证与本地数据说明位于 [v0.5.2 应用目录](../README.md)。本版按需求 v0.12.2（继承 v0.12.1 的 7.7 节）作为**公开预览**；Gate 0 尚未通过，完整 P0-B 未关闭。Windows/Edge/Linux、Firefox/Safari、签名等延期项见 [v0.5.2 验证记录](../docs/TESTING.md)。

## 产物

- `main.go`：启动器与只读服务器；
- `scripts/build-launchers.sh`：Go 交叉编译脚本（darwin/arm64、darwin/amd64、windows/amd64、windows/arm64、linux/amd64、linux/arm64）；
- `scripts/package.sh`：打包当前平台启动器、`../dist`、许可与第三方声明，并生成 ZIP 与 `.sha256`；
- `packages/decklide-portable_darwin_arm64/`：macOS arm64 包目录；
- `packages/decklide-portable_0.5.2-preview_darwin_arm64.zip` 与 `.sha256`：可分发归档与校验值；
- `tests/portable-smoke.mjs`：全新浏览器配置、外部网络阻止、版本/CSP/Service Worker/离线能力冒烟；
- `VERSION`：启动器版本 `0.5.2-preview`。

## 构建与打包

```bash
cd versions/v0.5.2
npm ci
npm run build
cd portable
GO_BIN="/path/to/go" \
GOCACHE="/path/to/go-cache" GOPATH="/path/to/go-work" \
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
```

构建使用 Go 1.27.4（或系统中兼容版本），`CGO_ENABLED=0`、`-trimpath`、静态链接，无第三方 Go 模块。归档 ZIP 包含包目录、应用代码、启动器、LICENSE/NOTICE、第三方声明和 README.txt；`zip.sha256` 是归档校验值。

## 运行与验证

包内 `README.txt` 面向最终用户，包含 macOS 未签名预览的 Gatekeeper 放行方法。开发/验收可直接运行：

```bash
cd packages/decklide-portable_darwin_arm64
./decklide-portable_darwin_arm64 --no-open
# 打开 http://127.0.0.1:47831/
```

服务只接受 GET/HEAD，绑定 `127.0.0.1`，无目录列表，拒绝路径遍历/symlink 越界，Host 只接受 `127.0.0.1`，并返回 CSP、nosniff、Referrer-Policy、X-Frame-Options。CSP 的 `connect-src 'self' http: https:` 与应用的 FR-16 远程图片离线准备保持一致。

本版未签名/未公证。若解压后 macOS 阻止运行，请核对官方发布页的 SHA-256，再按包内 README 的 Gatekeeper 说明操作；正式公开稳定版前应完成 Developer ID 签名/公证。

最终验收（2026-12-18，macOS arm64）：真实 Google Chrome 稳定版 159.0.8154.108 上，R1 与便携包 E2E 各 29 项通过；全新配置/外部网络阻止冒烟通过；Go 8 个测试与 `go vet` 通过；公网 CORS 与仓库外 ZIP 解压验收通过。详细记录见 [v0.5.2 验证记录](../docs/TESTING.md)、[v0.5.2 证据](../docs/evidence/v0.5.2/) 与 [release 验收](../../../release/v0.5.2-preview/ACCEPTANCE.md)。

## 许可

v0.5.2 应用代码按 Apache License 2.0 提供，见版本根目录与包内 `LICENSE`/`NOTICE`（版权署名 `Blueband21c`）。Apache-2.0 范围自 v0.5.1 起；历史版本 v0.1.0–v0.5.0 目录未修改、不重新声明。第三方声明见 `THIRD_PARTY_NOTICES.md` 与 `web/licenses/`；Go 许可证见 `GO-LICENSE.txt`。对应源码通过同一发布渠道提供（不含 node_modules 和构建产物）：[GitHub Releases/公开仓库](https://github.com/ybtang21c/Decklide)（由所有者上传，当前尚未公开发布）。
