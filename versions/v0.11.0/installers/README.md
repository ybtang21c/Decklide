# Decklide v0.11.0 轻量安装器（公开预览）

本目录是 **Decklide v0.11.0 公开预览**的跨系统安装器源码和构建脚本。启动器/打包脚本的版本参数为 **0.11.0-preview**；完整需求基线为 **v0.19.0**（新增 P1 FR-27 渲染场景复用与首帧稳定、FR-28 文件权限恢复与显式重新授权，并将 Vivaldi 纳入 macOS/Windows/Linux 正式支持目标；继承 FR-26/FR-25/FR-24/FR-23/FR-22）。

**本版状态：** v0.11.0 已作为未签名 GitHub **Pre-release** [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布，五个安装器随该 Release 提供；校验值与验证记录见 [v0.11.0 证据](../docs/evidence/v0.11.0/README.md)。v0.10.0 为上一版公开预览，其安装器、DMG/PKG、DEB/RPM 与 Release 资产保持不变。

## 产物与脚本

| 平台 | 目标产物 |
| --- | --- |
| Windows x64 | 轻量 NSIS setup（GUI/console 启动器） |
| macOS Apple Silicon | DMG 与 PKG |
| Linux x64 | DEB 与 RPM |

- [installers/scripts](./scripts) 负责交叉编译桌面模式启动器并构建各平台安装器；需要 Go 1.27.4、NSIS/nfpm（或 PATH 中的等效工具），macOS 包还需要 `codesign`/`hdiutil`/`pkgbuild`。
- 安装器入口默认 `--desktop`，打开固定来源 `http://127.0.0.1:47831/?desktop=1` 并在最后一个带桌面标记的窗口关闭后退出本地服务；便携包默认不启用桌面模式。浏览器选择顺序固定为 **Chrome → Edge → Chromium → Vivaldi**，四者均不可用时回退系统默认浏览器。详见 [架构说明](../docs/ARCHITECTURE.md) 与 [Vivaldi 支持记录](../docs/VIVALDI.md)。
- 全部安装器均未签名，macOS 应用仅 ad-hoc 签名。发布包已完成 SHA-256、web/示例一致性、macOS DMG 只读挂载与健康检查、PKG 展开检查；Windows/Linux 仅完成结构/内容检查，实机安装/卸载尚未验证。桌面 SSE 生命周期本轮未重复完整走查；完整可见桌面应用窗口与原生权限走查仍待人工执行。

## 当前验证边界

- 已执行（源码/自动测试）：vitest 219/219、标准 Web E2E 70/70（Chrome for Testing 159）、构建后的便携包 E2E 70/70（隔离端口 47832）、Vite 构建 706 项预缓存、Go 测试/vet（含 Chrome→Edge→Chromium→Vivaldi 顺序）、五个安装器与便携 ZIP 构建、SHA-256、web/示例一致性、DMG/PKG 检查；证据见 [验证记录](../docs/TESTING.md) 与 [v0.11.0 证据](../docs/evidence/v0.11.0/README.md)。
- 未执行：五个安装器在目标平台的实机安装/卸载、完整可见桌面应用窗口、真实文件选择器/权限提示/快速重开、Vivaldi 三平台、Windows/Linux 实机、macOS Developer ID 签名/公证、Firefox/Safari、自动更新器。
- **已发布**为未签名 GitHub Pre-release [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)；这是一版公开预览，不是稳定版。

## 相关记录

- [需求 v0.19.0 的 7.7 节](../../../deckset-web-requirements-prompt-v0.19.0.md)
- [v0.11.0 说明](../README.md)、[验证记录](../docs/TESTING.md)、[FR-27](../docs/FR-27.md)、[FR-28](../docs/FR-28.md)、[Vivaldi](../docs/VIVALDI.md)
- [当前公开预览 v0.11.0（GitHub Pre-release）](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)
- [上一版 v0.10.0（GitHub Pre-release）](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)
- [v0.7.0 安装器说明](../../v0.7.0/installers/README.md)（历史参照）
