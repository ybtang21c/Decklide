# Decklide v0.9.0 轻量安装器（本地实现候选；未重建）

本目录是 **Decklide v0.9.0 本地实现候选**的跨系统安装器源码和构建脚本。安装器启动器/打包脚本的版本参数已更新为 **0.9.0-preview**；完整需求基线为 **v0.17.0**（新增 P1 FR-25 多屏默认布局、双窗口 Esc 退出与 X 交换，以及 FR-02 单张视图 Esc 返回；继承 FR-24/FR-23/FR-22）。

**本版状态：** 尚未按 v0.9.0 构建或发布安装器，也没有 v0.9.0 安装版验证结果。当前公开预览仍为 v0.7.0；v0.8.0 本地候选保留。v0.7.0 的五个安装器构建、macOS 安装版运行验证与 Windows/Linux 结构/内容检查记录见 [v0.7.0 安装器说明](../../v0.7.0/installers/README.md) 与 [v0.7.0 安装器证据](../../v0.7.0/docs/evidence/v0.7.0/installers/installer-validation.txt)；这些不能当作 v0.9.0 结果。安装器/包内用户说明模板需要在发布准备阶段按 v0.9.0 更新。

## 计划产物与脚本

按 v0.7.0 的平台目标，安装器源码包含：

| 平台 | 目标产物 |
| --- | --- |
| Windows x64 | 轻量 NSIS setup（GUI/console 启动器） |
| macOS Apple Silicon | DMG 与 PKG |
| Linux x64 | DEB 与 RPM |

- [installers/scripts](../installers/scripts) 负责交叉编译桌面模式启动器并构建各平台安装器；需要 Go 1.27.4、NSIS/nfpm（或 PATH 中的等效工具），macOS 包还需要 `codesign`/`hdiutil`/`pkgbuild`。
- 安装器入口默认 `--desktop`，打开固定来源 `http://127.0.0.1:47831/?desktop=1` 并在最后一个带桌面标记的窗口关闭后退出本地服务；便携包默认不启用桌面模式。详见 [架构说明](../docs/ARCHITECTURE.md) 的安装器小节。
- 本轮未执行安装器构建、安装/卸载、macOS 安装版运行或 Windows/Linux 实机。后续必须重新验证安装版服务生命周期、SSE 关闭、只读边界、示例/许可/第三方声明、安装器未签名状态和 SHA 校验值。

## 当前验证边界

- 已执行：v0.9.0 源码、Vitest 208/208、标准 Web E2E 59/59、Vite 构建、Go 便携启动器测试/vet。
- 未执行：v0.9.0 安装器构建/安装/跨平台实机、便携包 E2E/冒烟、Windows/Linux 实机、签名/公证、自动更新器。
- v0.9.0 仍未公开发布；v0.8.0/v0.7.0 的本地候选/公开预览、源码和 Release 资产未修改。见 [v0.9.0 说明](../README.md)、[验证记录](../docs/TESTING.md) 与 [FR-25](../docs/FR-25.md)。

## 相关记录

- [需求 v0.17.0 的 7.7 节](../../../deckset-web-requirements-prompt-v0.17.0.md)
- [v0.7.0 安装器说明](../../v0.7.0/installers/README.md)
- [v0.7.0 验证记录](../../v0.7.0/docs/TESTING.md)
