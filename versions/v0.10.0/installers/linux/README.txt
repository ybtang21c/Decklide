Decklide v0.10.0 预览 — Linux x64 轻量安装包
============================================================

本安装包属于 Decklide v0.10.0 预览（2026-12-22 预览构建）。它是未签名的预览安装器，不是稳定发行物；Gate 0 / P0-B 与正式平台验收仍未关闭。Linux x64 尚未完成实机安装/运行验收。

安装
----
- Debian/Ubuntu（x86_64）：
    sudo apt install ./Decklide-0.10.0-preview-linux-x64.deb
- Fedora/openSUSE/RHEL 等：
    sudo dnf install ./Decklide-0.10.0-preview-linux-x64.rpm
  或使用你发行版的本地 RPM 安装命令。
- 包会把只读启动器和 web 资源安装到 /opt/decklide，提供 /usr/bin/decklide 命令以及 /usr/share/applications/decklide.desktop 菜单项。安装/卸载由系统包管理器管理。
- 本安装包不提供 AppImage；请使用 DEB/RPM（按你的发行版选择），或使用同版本的便携 ZIP。

浏览器要求与启动行为
--------------------
- 需要 Linux x64（glibc），以及 Google Chrome、Microsoft Edge 或 Chromium（例如 google-chrome-stable、chromium、chromium-browser、microsoft-edge-stable）。仅验证目标为 Chrome/Chromium；其他浏览器可能缺少文件夹访问、持久权限或自动刷新能力。
- 安装版优先用 Chrome/Edge/Chromium 的应用窗口（app mode）打开：
    http://127.0.0.1:47831/?desktop=1
- 如果未找到上述浏览器，会回退到 xdg-open 的系统默认浏览器。也可以指定浏览器：
    decklide --browser /usr/bin/google-chrome
- 本地服务只监听 127.0.0.1:47831，只从 /opt/decklide/web 提供只读静态文件。请保持该端口可用；它同时决定了浏览器数据来源。
- 安装版默认使用你正常的浏览器 profile，不另建独立 profile。应用本地数据（主题、字体、工作区和文件夹授权）保存在对应浏览器来源；不会写入你的 Markdown/媒体目录。
- 关闭所有带桌面标记的 Decklide 窗口（主窗口及演讲者窗口）后，本地服务器会在约 4 秒内自动退出。正常刷新会重连，不会触发退出。

内置示例与示例源文件
--------------------
- 开始页的“内置示例”会打开完整的入门示例 `01-快速开始.md`；顶部 **文档菜单** 可在 `01-快速开始.md` 与 `02-命令与版式地图.md` 之间切换。它从应用包内的只读 Web 资源加载，不从外部磁盘读取。
- 完整可读示例源码位于：
    /opt/decklide/examples/decklide-tour/
  其中包含 README.md、slides/ 与 media/。要练习修改，请先复制该目录，再用外部编辑器编辑，并通过 Decklide 的“打开文件夹”选择副本的 slides/。
- v0.10.0 使用新的 `deckup.v0.10.0.*` 浏览器本地数据命名空间；不迁移 v0.9.0 及更早版本的主题、设置或工作区记录。
- v0.10.0 的内置示例包含项目自制的 2 页 PDF `media/pdf-sample.pdf`（只显示第一页），设置中保留“演示 → 多屏时自动打开演讲者视图”。
- v0.10.0 起：演讲者底部缩略图导航与“全部幻灯片”浮层（FR-24）；多屏默认 OS 主显示器演讲者、扩展显示器原生全屏投影片、双窗口 Esc、X 本次放映内换屏与单张视图 Esc 返回（FR-25）；整篇画幅由源文件 `aspect-ratio` 指定，支持 3:4 与任意正整数 `宽:高`（1:4–4:1，不支持小数），应用内不提供画幅选择器（FR-26）。

卸载与诊断
----------
- 用包管理器卸载 decklide（例如 sudo apt remove decklide 或 sudo dnf remove decklide）。卸载不会删除浏览器 profile 中的站点数据。
- 如需重置应用本地数据：可在应用中清除本地数据，或在浏览器中清除 127.0.0.1:47831 的站点数据。
- 可在终端运行 decklide --no-open --desktop，按打印的地址手动打开 Chrome 进行排查。关闭页面后仍会通过 SSE 停止服务。
- 如果 47831 被其他程序占用，启动器会报错退出；如果被另一个 Decklide 实例占用，会尝试打开已有实例。
- 本安装包不含浏览器运行时；不使用内嵌 Chromium/Electron。

许可
----
应用代码按 Apache License 2.0 提供。LICENSE、NOTICE、THIRD_PARTY_NOTICES.md 与 GO-LICENSE.txt 位于 /usr/share/doc/decklide。对应源码为仓库 versions/v0.10.0 目录。对应源码与独立源码归档随同一 GitHub Release（https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview）提供。
