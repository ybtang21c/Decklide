# Decklide v0.7.0 轻量安装器（公开预览）

本目录为 v0.7.0 公开预览提供跨系统安装器，依据 [需求 v0.15.0](../../../deckset-web-requirements-prompt-v0.15.0.md) 的 7.7.1 节。产物为未签名预览安装器，已随 GitHub Pre-release `v0.7.0-preview` 发布；上一版公开发布是 v0.6.1。Gate 0、完整 P0-B 与正式平台验收仍未关闭；本轮在 macOS arm64 上完成构建/结构/内容检查、安装版 app 运行验证，Windows x64 与 Linux x64 只完成构建/结构/内容检查，未在对应实机安装运行。

## 交付物

目录 `packages/` 中生成以下文件、各自的 `.sha256` 旁文件和汇集五个安装包校验值的 `SHA256SUMS.txt`：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `Decklide-0.7.0-preview-windows-x64-setup.exe` |
| macOS Apple Silicon | `Decklide-0.7.0-preview-macos-arm64.dmg`、`Decklide-0.7.0-preview-macos-arm64.pkg` |
| Linux x64 | `Decklide-0.7.0-preview-linux-x64.deb`、`Decklide-0.7.0-preview-linux-x64.rpm` |

应用版本为 **0.7.0**，启动器版本为 **0.7.0-preview**，完整需求基线为 **v0.15.0**（FR-22 本地 PDF 第一页 + FR-23 演示可靠性）。Linux AppImage 本轮未提供；非 Debian/RPM 系发行版可使用 v0.7.0 便携 ZIP。`SHA256SUMS.txt` 已在 v0.7.0 构建后核对。

每个平台包内的用户说明分别为 `macos/README.txt`、`windows/README.txt`、`linux/README.txt`；安装包还会带上 `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`（含 PDF.js/CMap/Foxit/ICC/Arimo 许可说明）、`GO-LICENSE.txt` 和 `VERSION.txt`。Windows 包额外包含 `NSIS-COPYING.txt`（NSIS 运行时许可）。

每个安装包还在安装目录的 `examples/decklide-tour/` 附带完整可读示例源码（README、两份 Markdown、SVG/MP4/GIF/PDF 与 10 张截图，共 22 个文件）；应用内默认示例位于包内 `web/examples/decklide-tour/`。macOS 位于 app 的 `Contents/Resources/examples/`，Windows 默认安装为 `%LOCALAPPDATA%\Programs\Decklide\examples\decklide-tour\`，Linux 为 `/opt/decklide/examples/decklide-tour/`。

## 行为

- 安装版启动器默认开启 `--desktop`：优先查找系统 Chrome / Edge / Chromium，以浏览器应用窗口（`--app=http://127.0.0.1:47831/?desktop=1`）打开安装包内的只读 Web 应用；找不到时回退默认浏览器。macOS 上若标准路径没有 Chrome/Edge，还会尝试 LaunchServices 的应用名解析（继承 v0.6.0 验证）。
- 浏览器默认使用用户正常 profile，不另建专用 profile；`--browser` 可指定浏览器可执行文件，`--profile-dir` 可指定隔离 profile 做测试。
- 安装版通过同源 SSE（`/_deckup/desktop/events`）保持本地服务生命周期。主窗口和从它打开的演讲者窗口都带 `desktop=1` 标记；最后一个这样的窗口关闭后，服务在约 4 秒宽限后退出。普通刷新会重连。便携包默认不启用该模式，仍可使用 `--desktop` 手动启用。
- 本地服务只绑定 `127.0.0.1:47831`，只提供只读静态资源，不写用户 Markdown/媒体；安装和卸载不删除浏览器站点数据。远程 PDF 不会被请求（PDF 只接受本地文件）。
- Windows 安装器是 per-user NSIS 安装，默认目录 `%LOCALAPPDATA%\Programs\Decklide`，包含开始菜单/桌面快捷方式、Add/Remove Programs 条目和卸载程序；`decklide.exe` 是 GUI 子系统，另有 `decklide-console.exe` 用于带控制台诊断。
- macOS 安装到 `/Applications/Decklide.app`；app 使用 `LSUIElement` 作为后台辅助进程，不显示 Dock 图标。DMG 提供拖入 Applications 的布局，PKG 提供安装到 Applications 的包。
- Linux 安装到 `/opt/decklide`，提供 `/usr/bin/decklide`、菜单 `.desktop` 文件和图标；DEB/RPM 由包管理器安装与卸载。

## 签名状态

- macOS app 只做了 ad-hoc 签名；DMG 与 PKG 本身未签名；PKG 内的 app 仍是 ad-hoc 签名。
- Windows 安装器与其中的程序未做 Authenticode 签名。
- Linux 包未签名。
- 本预览按所有者决定以未签名形式准备；正式发布需再次确认。Gate 0/P0-B 与正式平台验收仍未关闭。正式稳定版前应补签名/公证。每个平台的用户说明都写明了 Gatekeeper/SmartScreen 的预览放行方式。

## 构建

构建脚本只使用标准 shell、Node（读取版本）、Go 与平台工具。当前工作区的可用工具：

- Go：`../../../.tooling/go/bin/go`（脚本也支持 PATH 中的 `go` 或 `GO_BIN`）。
- NSIS：`../../../.tooling/nsis/makensis/3.13/bin/makensis`（脚本也支持 `NSIS_BIN`/PATH；NSISDIR 自动指向对应 share 目录）。
- nfpm：`../../../.tooling/bin/nfpm`（脚本也支持 `NFPM_BIN`/PATH）。
- 7-Zip：`../../../.tooling/7zip/extracted/7zz`（用于检查 Windows 安装包内容）。
- macOS 打包需要 macOS 自带的 `codesign`、`hdiutil`、`pkgbuild`、`iconutil`、`sips`；当前 DSH 受限会话中 `hdiutil create` 需要更宽文件访问权限才能调用 `newfs_apfs`。

```bash
cd versions/v0.7.0
installers/scripts/build-all.sh
```

也可以单步执行：

```bash
installers/scripts/build-desktop-launchers.sh   # 三个平台、四个启动器变体
installers/scripts/build-macos.sh               # app + DMG + PKG（需要 macOS）
installers/scripts/build-windows.sh             # NSIS EXE
installers/scripts/build-linux.sh               # DEB + RPM
```

说明：

- 所有平台脚本都从当前 `dist/` 取 Web 构建，并给安装器启动器加 `-X main.desktopDefaultMode=true`；`portable/` 的普通启动器保持默认浏览器行为。版本号来自 `dist/version.json` 与 `portable/VERSION`。
- `build-macos.sh` 会先创建 macOS app、验证 ad-hoc 签名，再生成 DMG 与 PKG。
- `build-icons.sh` 仅用于从 `public/icons/icon-512.png` 重新生成 `assets/Decklide.icns`/`Decklide.ico`；生成文件已随目录保存。
- 不要把 `.tooling` 中的构建器二进制直接放进安装包；尤其 NSIS 只把其运行时以安装器形式嵌入 EXE，并以 `NSIS-COPYING.txt` 附上许可。
- `SHA256SUMS.txt` 在当前构建后手动生成（五个安装包一行一个）；`.sha256` 由各构建脚本生成。

## 已完成的本地验证（2026-12-20）

这台构建机为 macOS 26.6.2 / 25G83（Apple Silicon），真实 Chrome 稳定版 **159.0.8154.108**。

已验证：

- 五个安装包按 `dist/` 构建；各包包含顶层 `examples/decklide-tour/` 与 `web/examples/decklide-tour/` 示例副本；22 个文件的 SHA-256 与 `public/examples/decklide-tour`/`dist` 一致；DMG、PKG、NSIS、DEB、RPM 的结构和内容检查通过。DMG 与 app 签名、PKG 载荷展开和 app ad-hoc 签名检查通过。
- Vitest **202/202**；真实 Chrome stable 159.0.8154.108 标准 Web E2E **53/53**；便携包 E2E **53/53**；Go 测试与 `go vet` 通过；便携包全新配置/外网阻断冒烟通过（含 PDF 首页）。详 [验证记录](../docs/TESTING.md) 与 [证据](../docs/evidence/v0.7.0/)。
- 从只读 DMG 启动安装版服务，`/_deckup/health` 返回 app `0.7.0`、启动器 `0.7.0-preview`、需求基线 `0.15.0`；开始页“内置示例”打开 23 页 `01-快速开始.md`，文档菜单切换到 37 页 `02-命令与版式地图.md`，PDF 首页渲染为 4096×2304；无页面错误。关闭最后一个桌面页面后，启动器约 3.6 秒退出。
- v0.7.0 的安装版没有重跑独立 Chrome 应用窗口/LaunchServices 回退矩阵；这些路径沿用 v0.6.0 的安装器实现与验证记录。
- Windows x64 安装器为 NSIS-3 Unicode EXE，7-Zip 25.01 提取 743 个条目，确认 `examples/decklide-tour/`、`web/examples/decklide-tour/`、VERSION.txt（app 0.7.0 / launcher 0.7.0-preview / requirements 0.15.0）与更新后的 README；**v0.7.0 尚未在 Windows 实机安装/运行**。上一版 v0.6.0 的 Windows x64 安装器曾由所有者手工测试并反馈基本达到要求（未附逐项检查表/具体浏览器版本）。
- Linux DEB/RPM 已生成并检查包结构、控制信息与载荷中的顶层/Web 示例目录（各 22 个文件；VERSION.txt 为 0.7.0/0.7.0-preview/0.15.0）；**尚未在 Linux 实机安装或运行**。
- 五个 `.sha256` 与 `SHA256SUMS.txt` 通过 `shasum -a 256 -c`；所有检查副本一致；详见 [安装器验证](../docs/evidence/v0.7.0/installers/installer-validation.txt)。

## 所有者跨平台测试清单

每个平台至少在真实机器或 VM 上完成以下检查，并把结果与浏览器版本、失败日志反馈：

- [ ] 安装/首次启动：按对应平台说明安装；接受未签名警告；确认快捷方式（开始菜单/桌面/应用菜单）。
- [ ] 内置示例：开始页“内置示例”打开 `01`，文档菜单可切到 `02`；安装目录的 `examples/decklide-tour/` 存在完整 README、Markdown、媒体、PDF 与截图。
- [ ] 浏览器要求：在已有 Chrome/Edge/Chromium 的机器上以应用窗口打开；在无这些浏览器的机器上确认回退行为与说明一致。
- [ ] 应用能力：打开含本地图片/视频/PDF 的 `.md` 或文件夹；按需请求文件夹读取权限（FSA）并确认可刷新；切换主题；进入单页/放映/演讲者窗口；导出 HTML/PDF；检查本地 PDF 只显示首页、远程 PDF 被拒绝。
- [ ] 演示可靠性：在支持的多屏/权限环境确认自动演讲者与屏幕唤醒；确认结束/关闭主窗口自动关闭演讲者与本地服务；在单屏/权限拒绝/不支持浏览器确认回退。
- [ ] 生命周期：关闭所有 Decklide 主窗口/演讲者窗口后，确认本地启动器在数秒内退出；重新打开应用仍正常。
- [ ] 只读不变量：应用未写入 `.md` 或媒体目录；安装/卸载后浏览器站点数据未被安装器删除。
- [ ] 卸载：按系统方式卸载，确认开始菜单/桌面快捷方式、Add/Remove 与安装目录被清理；浏览器数据保留。
- [ ] 浏览器兼容：至少在一个 Chrome/Edge/Chromium 上验证；若测试 Edge/Chromium，请记录版本与差异。
- [ ] 检查安装包 SHA-256 与随包许可/声明/版本信息。
- [ ] 如需诊断：在终端运行安装目录中的启动器（Windows 用 `decklide-console.exe`），附上 `--version` 与启动日志。

Windows 上所有者已反馈 v0.6.0 手工测试基本达到要求（2026-12-18，未附逐项清单）；Linux 实机结果尚未收到。在这些信息补齐前，本目录不宣称任何平台已完成正式验收；`docs/TESTING.md` 与证据目录记录具体收到的情况。

## 相关记录

- [需求 v0.15.0 的 7.7.1 节](../../../deckset-web-requirements-prompt-v0.15.0.md)
- [v0.7.0 验证记录](../docs/TESTING.md)
- [v0.7.0 版本说明](../README.md)
- [v0.7.0 需求覆盖矩阵](../docs/REQUIREMENTS-COVERAGE.md)
- [FR-22](../docs/FR-22.md)、[FR-23](../docs/FR-23.md)
- [安装器验证证据](../docs/evidence/v0.7.0/installers/installer-validation.txt)
