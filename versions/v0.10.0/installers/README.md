# Decklide v0.10.0 轻量安装器（公开预览；已构建）

本目录是 **Decklide v0.10.0 公开预览**的跨系统安装器源码和构建脚本。安装器启动器/打包脚本的版本参数已更新为 **0.10.0-preview**；完整需求基线为 **v0.18.0**（新增 P1 FR-26 源文件画幅预设与自定义比例；继承 FR-25/FR-24/FR-23/FR-22）。

**本版状态：** 五个 v0.10.0 安装器（Windows x64 NSIS、macOS arm64 DMG/PKG、Linux x64 DEB/RPM）已构建并随 GitHub Pre-release `v0.10.0-preview` 发布；安装器校验值与结构/内容检查通过，macOS DMG 挂载/健康与 PKG 展开验证通过。Windows/Linux 尚未在对应实机安装或运行。当前公开预览为 v0.10.0；v0.9.0 与 v0.8.0 未单独发布，源码保留。

## 产物与脚本

沿用 v0.7.0 的平台目标，安装器源码包含：

| 平台 | 目标产物 |
| --- | --- |
| Windows x64 | 轻量 NSIS setup（GUI/console 启动器） |
| macOS Apple Silicon | DMG 与 PKG |
| Linux x64 | DEB 与 RPM |

- [installers/scripts](../installers/scripts) 负责交叉编译桌面模式启动器并构建各平台安装器；需要 Go 1.27.4、NSIS/nfpm（或 PATH 中的等效工具），macOS 包还需要 `codesign`/`hdiutil`/`pkgbuild`。
- 安装器入口默认 `--desktop`，打开固定来源 `http://127.0.0.1:47831/?desktop=1` 并在最后一个带桌面标记的窗口关闭后退出本地服务；便携包默认不启用桌面模式。详见 [架构说明](../docs/ARCHITECTURE.md) 的安装器小节。
- 本轮已构建全部五个安装器，完成 SHA-256、payload/示例一致性、macOS DMG/PKG 检查与桌面 SSE 生命周期验证；Windows/Linux 仅做结构/内容检查，未执行安装/卸载或运行。安装器均未签名，macOS 应用仅 ad-hoc 签名。

## 当前验证边界

- 已执行：v0.10.0 源码、Vitest 219/219、标准 Web E2E 62/62、便携 E2E 62/62（隔离端口）、Vite 构建、Go 测试/vet、五个安装器构建、校验与结构检查、macOS DMG/PKG 验证。
- 未执行：Windows/Linux 实机安装/运行、macOS 完整 Chrome 应用窗口路径（本版验证的是随包服务健康与桌面 SSE 生命周期）、Firefox/Safari、Developer ID 签名/公证、自动更新器；便携包默认端口冒烟未重跑。
- v0.10.0 已作为公开预览发布；v0.9.0/v0.8.0 未单独发布，v0.7.0 公开预览、源码和 Release 资产未修改。见 [v0.10.0 说明](../README.md)、[验证记录](../docs/TESTING.md)、[FR-26](../docs/FR-26.md) 与 [GitHub Pre-release](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)。

## 相关记录

- [需求 v0.18.0 的 7.7 节](../../../deckset-web-requirements-prompt-v0.18.0.md)
- [GitHub Pre-release v0.10.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)
- [v0.7.0 安装器说明](../../v0.7.0/installers/README.md)
- [v0.7.0 验证记录](../../v0.7.0/docs/TESTING.md)
