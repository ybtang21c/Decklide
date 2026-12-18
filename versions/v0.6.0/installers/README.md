# Decklide v0.6.0 轻量安装器（公开预览）

本目录为 v0.6.0 公开预览提供的跨系统安装器，依据需求 v0.13.0 的 7.7.1 节。它们随 v0.6.0 公开预览（GitHub Pre-release）发布；Gate 0、完整 P0-B 与正式平台验收仍未关闭。Windows x64 安装/运行已由所有者手工测试并反馈基本达到要求（2026-12-18，未附逐项清单）；Linux x64 仍待实机验证。

## 交付物

目录 `packages/` 中生成（或应生成）以下文件、各自的 `.sha256` 旁文件，以及汇集五个包校验值的 `SHA256SUMS.txt`：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `Decklide-0.6.0-preview-windows-x64-setup.exe` |
| macOS Apple Silicon | `Decklide-0.6.0-preview-macos-arm64.dmg`、`Decklide-0.6.0-preview-macos-arm64.pkg` |
| Linux x64 | `Decklide-0.6.0-preview-linux-x64.deb`、`Decklide-0.6.0-preview-linux-x64.rpm` |

应用版本为 **0.6.0**，启动器版本为 **0.6.0-preview**，需求基线为 **0.13.0**。Linux AppImage 本轮未提供；非 Debian/RPM 系发行版可使用 v0.6.0 便携 ZIP。

每个平台包内的用户说明分别为 `macos/README.txt`、`windows/README.txt`、`linux/README.txt`；安装包还会带上 `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md`、`GO-LICENSE.txt` 和 `VERSION.txt`。Windows 包额外包含 `NSIS-COPYING.txt`（NSIS 运行时许可）。

## 行为

- 安装版启动器默认开启 `--desktop`：优先查找系统 Chrome / Edge / Chromium，以浏览器应用窗口（`--app=http://127.0.0.1:47831/?desktop=1`）打开安装包内的只读 Web 应用。macOS 上若标准路径中没有 Chrome/Edge，还会尝试 LaunchServices 的应用名解析；找不到时回退系统默认浏览器。
- 浏览器默认使用用户正常的 profile（不另建专用 profile），因此本地数据仍在固定来源 `http://127.0.0.1:47831/` 对应的浏览器存储中。可以用 `--profile-dir` 指定隔离 profile 做测试；`--browser` 可指定浏览器可执行文件。
- 安装版通过同源 SSE（`/_deckup/desktop/events`）保持本地服务生命周期。主窗口和从它打开的演讲者窗口都带 `desktop=1` 标记；最后一个这样的窗口关闭后，服务在约 4 秒宽限后退出。普通刷新会重连。便携包默认不启用该模式，仍可使用 `--desktop` 手动启用。
- 本地服务仍只绑定 `127.0.0.1:47831`，只提供只读静态资源，不写用户 Markdown/媒体；安装和卸载不删除浏览器站点数据。
- Windows 安装器是 per-user NSIS 安装，默认目录 `%LOCALAPPDATA%\Programs\Decklide`，包含开始菜单/桌面快捷方式、Add/Remove Programs 条目和卸载程序；`decklide.exe` 是 GUI 子系统，另有 `decklide-console.exe` 用于带控制台诊断。
- macOS 安装到 `/Applications/Decklide.app`；app 使用 `LSUIElement` 作为后台辅助进程，不显示 Dock 图标。DMG 提供拖入 Applications 的布局，PKG 提供安装到 Applications 的包。
- Linux 安装到 `/opt/decklide`，提供 `/usr/bin/decklide`、菜单 `.desktop` 文件和图标；DEB/RPM 由包管理器安装与卸载。

## 签名状态

- macOS app 只做了 ad-hoc 签名；DMG 与 PKG 本身未签名；PKG 内的 app 仍是 ad-hoc 签名。
- Windows 安装器与其中的程序未做 Authenticode 签名。
- Linux 包未签名。
- 本预览按所有者决定以未签名形式公开发布；Gate 0/P0-B 与正式平台验收仍未关闭。正式稳定版前应补签名/公证。每个平台的用户说明都写明了 Gatekeeper/SmartScreen 的预览放行方式。

## 构建

构建脚本只使用标准 shell、Node（读取版本）、Go 与平台工具。当前工作区的可用工具：

- Go：`../../.tooling/go/bin/go`（脚本也支持 PATH 中的 `go` 或 `GO_BIN`）。
- NSIS：`../../.tooling/nsis/makensis/3.13/bin/makensis`（脚本也支持 `NSIS_BIN`/PATH；NSISDIR 自动指向对应 share 目录）。NSIS 只用于 Windows 安装器。
- nfpm：`../../.tooling/bin/nfpm`（脚本也支持 `NFPM_BIN`/PATH）。nfpm 只用于生成 DEB/RPM。
- macOS 打包需要 macOS 自带的 `codesign`、`hdiutil`、`pkgbuild`、`iconutil`、`sips` 与 Python/Pillow（仅重新生成图标时需要）。

```bash
cd versions/v0.6.0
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

- 所有平台脚本都从当前 `dist/` 取 Web 构建，并给启动器加 `-X main.desktopDefaultMode=true`；`portable/` 的普通启动器保持默认浏览器行为。版本号来自 `dist/version.json` 与 `portable/VERSION`。
- `build-macos.sh` 会先创建 macOS app、验证 ad-hoc 签名，再生成 DMG 与 PKG。在受限会话中 `hdiutil` 创建磁盘映像可能需要磁盘镜像/挂载权限；在本会话的沙箱中需要放宽权限，正常的 macOS 用户会话不需要。
- `build-icons.sh` 仅用于从 `public/icons/icon-512.png` 重新生成 `assets/Decklide.icns`/`Decklide.ico`；生成文件已随目录保存。
- 不要把 `.tooling` 中的构建器二进制直接放进安装包；尤其 NSIS 只把其运行时以安装器形式嵌入 EXE，并以 `NSIS-COPYING.txt` 附上许可。

## 已完成的本地验证（2026-12-18）

这台构建机为 macOS 26.6.2 / 25G83（Apple Silicon），真实 Chrome 稳定版 **159.0.8154.108**。

已验证：

- 五个安装包已在 v0.13.0 第五、六次修订（宽度感知与可选深度自动缩放）后按当前 `dist/` 重新构建；各包 web 载荷逐项对比 `dist/` 一致，`SHA256SUMS.txt` 与各自 `.sha256` 已更新。macOS DMG/PKG 载荷、DMG 挂载、app 签名与安装版 Chrome 应用窗口/SSE 生命周期重新验证；Windows/Linux 的构建与结构/内容检查通过，Windows 另有所有者手工测试反馈。公开预览发布前仅更新了包内“公开预览”说明并重建安装包，应用 Web 代码未变。
- Vitest **177 / 177**；Web E2E **38 / 38**（当前构建）；Go 测试与 `go vet` 通过。详 [验证记录](../docs/TESTING.md)。
- 安装版启动器（macOS app bundle）从 `Contents/Resources/web` 读取构建；DMG 挂载后的 app 通过 `codesign --verify --deep --strict`；PKG 的 `pkgutil --expand-full` 载荷包含 `Applications/Decklide.app`。
- 使用安装版 app 的 Web 资源路径启动服务，Chrome 应用窗口以 `?desktop=1` 连接 SSE；关闭 Chrome 应用窗口（主进程）后，启动器在约 4 秒后退出。用直接 `--browser` 指定本机 `.tooling` Chrome 和用 LaunchServices 按应用名回退两条路径都验证过；测试使用临时 profile，不触碰用户浏览器数据。
- 本机没有标准 `/Applications/Google Chrome.app`；上述测试同时验证了 macOS 的 LaunchServices 回退。
- Windows 安装器为 NSIS-3 Unicode EXE；通过 7-Zip 25.01 列出安装内容，确认包含两个 exe、web 目录、用户说明、许可/声明与图标。**Windows 已完成所有者手工测试并反馈基本达到要求（未附逐项检查表/具体浏览器版本）；这不等于正式平台验收完成。**
- Linux DEB/RPM 已生成并检查包结构/控制元数据；**尚未在 Linux 实机安装或运行**。

## 所有者跨平台测试清单

每个平台至少在真实机器或 VM 上完成以下检查，并把结果与浏览器版本、失败日志反馈：

- [ ] 安装/首次启动：按对应平台说明安装；接受未签名警告（公开预览）；确认快捷方式（开始菜单/桌面/应用菜单）。
- [ ] 浏览器要求：在已有 Chrome/Edge/Chromium 的机器上以应用窗口打开；在无这些浏览器的机器上确认回退行为与说明一致。
- [ ] 应用能力：打开含本地图片/视频的 `.md` 或文件夹；请求文件夹读取权限（FSA）并确认可刷新；切换主题；进入单页/放映/演讲者窗口；导出 HTML/PDF。
- [ ] 生命周期：关闭所有 Decklide 主窗口/演讲者窗口后，确认本地启动器在数秒内退出；重新打开应用仍正常。
- [ ] 只读不变量：应用未写入 `.md` 或媒体目录；安装/卸载后浏览器站点数据未被安装器删除。
- [ ] 卸载：按系统方式卸载，确认开始菜单/桌面快捷方式、Add/Remove 与安装目录被清理；浏览器数据保留。
- [ ] 浏览器兼容：至少在一个 Chrome/Edge/Chromium 上验证；若测试 Edge/Chromium，请记录版本与差异。
- [ ] 检查安装包 SHA-256 与随包许可/声明/版本信息。
- [ ] 如需诊断：在终端运行安装目录中的启动器（Windows 用 `decklide-console.exe`），附上 `--version` 与启动日志。

Windows 上所有者已反馈手工测试基本达到要求（2026-12-18，未附逐项清单）；Linux 实机结果尚未收到。在这些信息补齐前，本目录不宣称任何平台已完成正式验收；`docs/TESTING.md` 与证据目录记录具体收到的情况。

## 相关记录

- [需求 v0.13.0 的 7.7.1 节](../../../deckset-web-requirements-prompt-v0.13.0.md)
- [v0.6.0 验证记录](../docs/TESTING.md)
- [v0.6.0 版本说明](../README.md)
- [v0.6.0 需求覆盖矩阵](../docs/REQUIREMENTS-COVERAGE.md)
