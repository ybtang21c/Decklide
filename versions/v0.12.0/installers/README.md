# Decklide v0.12.0 轻量安装器（公开预览）

本目录是 **Decklide v0.12.0 公开预览**的跨系统安装器源码和构建脚本。启动器/打包脚本的版本参数为 **0.12.0-preview**；完整需求基线为 **v0.20.0**（新增 P1 FR-29 保存后的按页增量渲染与复用；继承 FR-27/FR-28/Vivaldi 与更早功能）。

**本版状态：** v0.12.0 已作为未签名 GitHub **Pre-release** [`v0.12.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview) 发布，五个安装器随 Release 提供。当前公开预览为 v0.12.0，上一版公开预览为 v0.11.0；v0.11.0 及更早安装器、DMG/PKG、DEB/RPM 与 Release 资产保持不变。五个安装器均未签名，macOS 应用仅 ad-hoc 签名；Windows/Linux 尚未实机安装/运行。

## 产物与脚本

| 平台 | 目标产物 |
| --- | --- |
| Windows x64 | 轻量 NSIS setup（GUI/console 启动器） |
| macOS Apple Silicon | DMG 与 PKG |
| Linux x64 | DEB 与 RPM |

- [installers/scripts](./scripts) 负责交叉编译桌面模式启动器并构建各平台安装器；需要 Go 1.27.4、NSIS/nfpm（或 PATH 中的等效工具），macOS 包还需要 `codesign`/`hdiutil`/`pkgbuild`。
- 安装器入口默认 `--desktop`，打开固定来源 `http://127.0.0.1:47831/?desktop=1` 并在最后一个带桌面标记的窗口关闭后退出本地服务；便携包默认不启用桌面模式。浏览器选择顺序固定为 **Chrome → Edge → Chromium → Vivaldi**，四者均不可用时回退系统默认浏览器。
- 本版安装器使用新的 `deckup.v0.12.0.*` 浏览器本地数据命名空间；不迁移 v0.11.0 及更早版本的主题、设置、最近工作区或远程缓存。包内 README、版本标记与校验文件已按 v0.12.0 更新。

## 当前验证

- 自动测试：Vitest **238/238**、标准 Web E2E **77/77**、构建后的便携包 E2E **77/77**（隔离端口 47832）、TypeScript、Vite 构建 **706** 项预缓存、Go 测试/vet/gofmt；证据见 [验证记录](../docs/TESTING.md) 与 [v0.12.0 证据](../docs/evidence/v0.12.0/README.md)。
- 安装器/便携包：五个安装器与 macOS arm64 便携 ZIP 已构建，全部 `.sha256` 与汇总校验通过；六个 Web 容器各含 708 个文件并与 `dist` 逐文件一致，22 个示例文件与源示例一致。
- macOS：DMG 通过 `hdiutil verify`、只读挂载、应用版本/签名与包内健康检查；PKG 展开、应用 ad-hoc 签名与包内健康检查通过；PKG 本身未签名，未做 Developer ID 签名/公证。
- Windows NSIS 与 Linux DEB/RPM：完成构建、解压结构/内容、版本、数据命名空间与校验检查；**未在对应实机安装或运行**。DEB/RPM 元数据版本为 `0.12.0-preview1`；NSIS 解压 743 个文件。
- 未执行：五个安装器在目标平台的实机安装/卸载、完整可见桌面应用窗口、真实文件选择器/权限提示/快速重开、Windows/Linux 实机、Vivaldi 三平台、macOS Developer ID 签名/公证、Firefox/Safari、自动更新器。
- 相关包内说明：[macOS](./macos/README.txt)、[Windows](./windows/README.txt)、[Linux](./linux/README.txt)。

## 相关记录

- [需求 v0.20.0 的 7.7 节](../../../deckset-web-requirements-prompt-v0.20.0.md)、[需求 v0.19.0](../../../deckset-web-requirements-prompt-v0.19.0.md)
- [GitHub Pre-release v0.12.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview)
- [v0.12.0 说明](../README.md)、[验证记录](../docs/TESTING.md)、[FR-29](../docs/FR-29.md)、[FR-27](../docs/FR-27.md)、[Vivaldi](../docs/VIVALDI.md)
- [v0.12.0 证据](../docs/evidence/v0.12.0/README.md)
- [上一版 v0.11.0 说明](../../v0.11.0/README.md)、[v0.11.0 发布记录](../../../release/v0.11.0-preview/README.md)
