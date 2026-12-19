# Decklide v0.6.1（公开预览）

**需求基线：v0.13.0（含第五、六次修订）** · **应用版本：v0.6.1** · **启动器版本：0.6.1-preview** · **日期：2026-12-19**

Decklide 是一个严格只读、本地优先、可离线的浏览器幻灯片查看器。本版是 **v0.6.0 的兼容性补丁**：继承 v0.6.0 的 Deckset 2.1.1 图片兼容、图片滤镜、主题、远程资源离线准备、自动缩放与导出实现，不新增 Markdown/Deckset 语法，也不改变文件解析、渲染或平台启动路径。需求 v0.14.0 的本地 PDF 第一页仍不在本版实现范围内；本版继续以 **需求 v0.13.0** 为基线。

> **状态：** 本版是 **公开预览**（2026-12-19，GitHub Pre-release `v0.6.1-preview`）。Gate 0 仍未通过，完整 P0-B/P0 未关闭；安装器和 DMG/PKG 未签名（macOS app 仅 ad-hoc 签名）。v0.6.1 的 macOS arm64 安装包已在本构建机验证；Windows/Linux 安装包完成构建与结构检查，v0.6.1 尚未在对应实机验证。上一版 v0.6.0 的 Windows x64 安装器曾由所有者手工测试并反馈基本达到要求（未附逐项清单/具体浏览器版本）。

**下载：** [Decklide v0.6.1 公开预览 Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview) 提供 Windows x64 安装器、macOS arm64 DMG/PKG、Linux x64 DEB/RPM、macOS arm64 便携 ZIP、源码归档及 SHA-256 校验文件。安装器说明见 [installers/README.md](./installers/README.md)，便携包说明见 [portable/README.md](./portable/README.md)。

## v0.6.1 变更

- **完整入门示例内置：** 开始页的 **内置示例** 现在打开完整的 `01-快速开始.md` 工作区；顶部 **文档菜单** 中同时提供 `02-命令与版式地图.md`。两份文档共享原创媒体，默认打开 01，不写磁盘、不进入最近工作区。
- **删除旧快速示例：** 8 页的 `Decklide-demo.md` 及其单文件加载路径已删除；内置示例统一使用新工作区，避免“快速示例”和“完整示例”两套内容并存。
- **示例源文件随安装包分发：** 公开仓库、源码归档、安装器和便携包都包含完整的 `examples/decklide-tour/`（两份 Markdown、原创 SVG/MP4/GIF、10 张截图和 README）。安装版同时把可读源码复制到安装目录的 `examples/decklide-tour/`；应用内只使用 `web/examples/decklide-tour/`。
- **PWA 预缓存完善：** 将 `.md`、MP4、WebM 与 GIF 纳入预缓存匹配范围，使内置示例的文档和媒体在离线安装后可用。
- **安装包说明修正：** 版本文件和 Windows 安装器描述从遗留的 “preview test build / not a public release” 修正为 public preview 文案；启动器、安装器及包名统一到 `0.6.1` / `0.6.1-preview`。
- **数据兼容：** 应用版本与启动器升级为 `0.6.1` / `0.6.1-preview`，但继续使用 `deckup.v0.6.0.*` 浏览器本地数据命名空间；从 v0.6.0 升级后主题、字体、设置、最近工作区和远程缓存保留。v0.5.2 及更早版本的浏览器键仍不迁移。
- **依赖与语法不变：** 运行期/构建期依赖与 v0.6.0 相同；Markdown、图片、主题、媒体和导出语法没有新增或改动。

## 内置入门示例

详细使用说明、截图和命令覆盖表在 [示例 README](./public/examples/decklide-tour/README.md)。

### 在应用中打开

- 开始页点击 **内置示例**；已有文档打开时使用 **文档菜单 → 打开内置示例**。
- 默认显示 `01-快速开始.md`（YAML 文档头）；顶部 **文档菜单** 切换到 `02-命令与版式地图.md`（旧式全局命令头）。
- 示例从 `web/examples/decklide-tour/slides` 读取，只读加载；它不存在文件句柄，也不写入最近工作区列表。
- 设置抽屉会显示 **内置示例（不写入，也不随磁盘更新）**。

### 安装版中的示例源文件

| 载体 | 完整示例源码 |
| :--- | :--- |
| macOS app | `/Applications/Decklide.app/Contents/Resources/examples/decklide-tour/` |
| Windows 安装版（默认安装路径） | `%LOCALAPPDATA%\Programs\Decklide\examples\decklide-tour\` |
| Linux 安装版 | `/opt/decklide/examples/decklide-tour/` |
| 便携包 | 解压目录的 `examples/decklide-tour/` |
| 公开仓库/源码归档 | `versions/v0.6.1/public/examples/decklide-tour/` |

用户可以从这些位置阅读或复制示例源文件，再用外部编辑器编辑并用 **打开文件夹** 打开其 `slides/`。应用内示例只读取应用包内副本，不读取安装目录的源文件副本。

## 构建与验证

```bash
cd versions/v0.6.1
npm ci
npm test
npm run build

# 真实 Chrome stable（本机路径示例）
DECKUP_CHROMIUM_PATH="$PWD/../../.tooling/chrome-stable/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx playwright test
DECKUP_CHROMIUM_PATH="$PWD/../../.tooling/chrome-stable/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx playwright test --config portable/playwright.portable.config.cjs
```

本版验证记录见 [docs/TESTING.md](./docs/TESTING.md) 与 [证据目录](./docs/evidence/v0.6.1/)：

- Vitest：**179 / 179** 通过（新增内置示例清单/README 完整性检查）；
- 真实 Chrome stable 159.0.8154.108 标准 Web E2E：**39 / 39** 通过（新增内置示例工作区检查）；
- 便携包 E2E：**39 / 39** 通过；Go 测试与 `go vet` 通过；全新配置/外网阻断冒烟通过；
- `npm run build`：TypeScript + Vite + PWA 构建通过，PWA 预缓存 512 个条目，包含示例文档与媒体；
- 便携包：macOS arm64 归档 `decklide-portable_0.6.1-preview_darwin_arm64.zip`，包含 `web/examples/decklide-tour` 与 `examples/decklide-tour`；
- 跨系统安装器：Windows x64 NSIS、macOS arm64 DMG/PKG、Linux x64 DEB/RPM；均含内置 Web 示例与顶层示例源码；
- 生产依赖 `npm audit --omit=dev`：0 漏洞；全量审计 4 个 moderate、0 high、0 critical，全部位于构建期 PWA 插件依赖链。

## 跨系统轻量安装器（需求 v0.13.0 7.7.1）

本版继续以未签名公开预览形式提供跨系统安装器，并随 GitHub Release 发布。

- **产物：** Windows x64 的 `Decklide-0.6.1-preview-windows-x64-setup.exe`；macOS Apple Silicon 的 `Decklide-0.6.1-preview-macos-arm64.dmg` 与 `.pkg`；Linux x64 的 `Decklide-0.6.1-preview-linux-x64.deb` 与 `.rpm`；附 `.sha256` 与 `SHA256SUMS.txt`。
- **启动行为：** 安装版启动器默认桌面模式，使用 `http://127.0.0.1:47831/?desktop=1` 作为应用地址，并在 Chrome/Edge/Chromium 应用窗口中打开；找不到时回退默认浏览器。macOS app 为 `LSUIElement` 后台辅助进程；Windows 提供 GUI 与 console 两个启动器；Linux 安装 `/opt/decklide`、`/usr/bin/decklide`、菜单项和图标。
- **验证状态：** macOS arm64 已通过安装包构建、DMG 挂载/校验、app ad-hoc 签名、PKG 载荷检查，以及从安装版 Web 载荷加载内置示例的验证。v0.6.1 的 Windows x64 与 Linux x64 仅完成构建、元数据和载荷内容检查，尚未在对应实机安装/运行；上一版 v0.6.0 的 Windows x64 安装器已有所有者手工反馈（未附逐项清单）。正式平台验收、签名/公证仍未关闭。
- **安装器说明：** 见 [installers/README.md](./installers/README.md)；已知限制与测试清单见该文档。

## 未验证与边界

- Gate 0、完整 P0-B/P0、正式 Windows/Edge 平台验收、Linux x64 实机、Firefox/Safari、签名/公证、自动更新器仍未关闭。
- 需求 v0.14.0 的本地 PDF 第一页不在本版实现范围。
- 图片兼容的参考验证限制、主题近似说明和未验证组合沿用 v0.6.0，见 [图片兼容报告](./docs/IMAGE-COMPATIBILITY.md) 与 [v0.6.0 README](../v0.6.0/README.md)。
- `logo`、暂停页/富页脚图片、图片文件类型矩阵、转场、排练/时间预算、指针聚光等 Deckset 演示增强仍未实现。
- v0.6.0 的源码目录、Release、安装包与便携包未因本版修改；v0.5.2 及更早公开版本继续保留在原处。

## 文档

- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)
- [图片兼容报告](./docs/IMAGE-COMPATIBILITY.md)
- [需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [验证记录](./docs/TESTING.md)
- [架构说明](./docs/ARCHITECTURE.md) · [主题说明](./docs/THEMES.md)
- [示例说明](./public/examples/decklide-tour/README.md)
- [跨系统安装器说明](./installers/README.md) · [便携包说明](./portable/README.md)
- [v0.6.0 基础能力说明](../v0.6.0/README.md)
- 本版需求基线：[deckset-web-requirements-prompt-v0.13.0.md](../../deckset-web-requirements-prompt-v0.13.0.md)
- 后续需求（PDF，本版未实现）：[deckset-web-requirements-prompt-v0.14.0.md](../../deckset-web-requirements-prompt-v0.14.0.md)
- v0.12.2 需求原文件（保留）：[deckset-web-requirements-prompt.md](../../deckset-web-requirements-prompt.md)

## 许可与版权

应用代码按 **Apache License 2.0** 提供，版权署名为 **Copyright 2026 Blueband21c**；LICENSE 与 NOTICE 随版本目录分发。第三方依赖/字体/数学字体许可及本版原创示例素材说明见 [THIRD_PARTY_NOTICES.md](./docs/THIRD_PARTY_NOTICES.md)、[public/THIRD_PARTY_NOTICES.md](./public/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`。公开仓库和源码归档包含 `public/examples/decklide-tour/`；`example/` 顶层的旧用户参考素材仍不随公开发布。
