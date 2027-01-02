Decklide v0.12.0 预览 — macOS Apple Silicon 轻量安装包
====================================================================

本安装包属于 Decklide v0.12.0 预览（2027-01-02 发布）。它是未签名的预览安装器，不是稳定发行物；Gate 0 / P0-B 与正式平台验收仍未关闭。macOS arm64 构建与 DMG/PKG 检查已在本机完成；安装器未完成 Developer ID 签名与公证。

官方发布页：https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview

下载与校验
----------
每个主要资产旁有同名 `.sha256` 文件；下载后可在资产目录运行：
    shasum -a 256 -c Decklide-0.12.0-preview-macos-arm64.dmg.sha256
    shasum -a 256 -c Decklide-0.12.0-preview-macos-arm64.pkg.sha256
全部资产的汇总校验文件为 `Decklide-v0.12.0-preview-SHA256SUMS.txt`。只从官方 GitHub Release 下载，不要对来源不明的未签名包放行 Gatekeeper。

安装
----
- 推荐 DMG：打开 Decklide-*.dmg，将 Decklide 拖入 Applications。
- 或 PKG：双击安装包并按提示操作（macOS 可能要求管理员密码）。PKG 安装包本身也没有签名；如果下载后被 Gatekeeper 拦截，可在 Finder 中右键打开，或改从 DMG 安装。

首次启动（未签名预览）
------------------------
本 app 仅做了 ad-hoc 签名，未做 Developer ID 签名/公证。首次打开可能提示“无法验证开发者”：
1. 在 Applications 中右键 Decklide → 打开；如仍被拦截，进入 系统设置 → 隐私与安全性，选择“仍要打开”。
2. 或在终端执行：
     xattr -dr com.apple.quarantine /Applications/Decklide.app
   然后重新打开。
这些步骤用于未签名预览的首次启动；正式稳定版前需由发布方完成签名/公证。

浏览器要求与启动行为
--------------------
- 需要 macOS 13 或更新版本、Apple Silicon。
- 需要已安装 Google Chrome、Microsoft Edge、Chromium 或 Vivaldi 之一。安装版按固定顺序 Chrome → Edge → Chromium → Vivaldi 选择，并使用所选浏览器的应用窗口（app mode）打开：
    http://127.0.0.1:47831/?desktop=1
- 如果四者都没有找到，会回退到你系统的默认浏览器。非 Chromium 浏览器可能缺少文件夹访问、持久权限或自动刷新等能力；Vivaldi 的正式支持仍需按 AC-52 完成真实平台验收。也可以从终端指定浏览器：
    /Applications/Decklide.app/Contents/MacOS/decklide --browser "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
- 本地服务只监听 127.0.0.1:47831，只从内置 web/ 提供只读静态文件。请保持端口 47831 可用，不要占用该端口；它同时决定了浏览器数据（主题、字体、工作区记录、文件夹授权）的来源。
- 安装版在 Chrome/Edge/Chromium/Vivaldi 中默认使用你正常的浏览器配置文件，不另建独立 profile。因此在同一浏览器中直接访问 http://127.0.0.1:47831/ 仍可看到相同的本地应用数据（取决于浏览器存储）。
- 关闭所有带桌面标记的 Decklide 窗口（主窗口及从它打开的演讲者窗口）后，本地服务器会在约 4 秒内自动退出。正常的刷新会重新连接，不会触发退出。
- 如果服务未按预期退出，可在“活动监视器”中结束 decklide 进程，或在终端执行：
    pkill -f '/Applications/Decklide.app/Contents/MacOS/decklide'
- 应用不会写入你的 Markdown 或媒体目录；不会把你选择的文件夹整体复制进应用。

内置示例与示例源文件
--------------------
- 开始页的“内置示例”会打开完整的入门示例 `01-快速开始.md`；顶部 **文档菜单** 可在 `01-快速开始.md` 与 `02-命令与版式地图.md` 之间切换。它从应用包内的只读 Web 资源加载，不从外部磁盘读取。
- 完整可读示例源码位于 app 的 Resources 目录：
    /Applications/Decklide.app/Contents/Resources/examples/decklide-tour/
  其中包含 README.md、slides/ 与 media/。要练习修改，请先把该目录复制到自己的位置，再用外部编辑器编辑，并通过 Decklide 的“打开文件夹”选择副本的 slides/。
- v0.12.0 使用新的 `deckup.v0.12.0.*` 浏览器本地数据命名空间；不迁移 v0.11.0 及更早版本的主题、设置或工作区记录。
- 内置示例继续包含项目自制的 2 页 PDF `media/pdf-sample.pdf`（只显示第一页），设置中保留“演示 → 多屏时自动打开演讲者视图”。
- v0.10.0 起：演讲者底部缩略图导航与“全部幻灯片”浮层（FR-24）；多屏默认 OS 主显示器演讲者、扩展显示器原生全屏投影片、双窗口 Esc、X 本次放映内换屏与单张视图 Esc 返回（FR-25）；整篇画幅由源文件 `aspect-ratio` 指定，支持 3:4 与任意正整数 `宽:高`（1:4–4:1，不支持小数），应用内不提供画幅选择器（FR-26）。
- v0.12.0 新增：保存后的按页增量渲染与复用，只重新准备受影响页面并保持锚点/脚注/结构编辑身份与页码（FR-29）；
- v0.12.0 继承：可见层不显示未渲染 Markdown/TeX、首帧最终缩放、网格/单张/放映复用已准备场景（FR-27）；当前文件/工作区与最近文件夹工作区的显式“重新授权”、取消/失败可见、仅保存文件夹工作区（FR-28）；安装版固定按 Chrome → Edge → Chromium → Vivaldi 选择（AC-52 待真实平台验收）。

数据与卸载
----------
- 卸载：将 /Applications/Decklide.app 移到废纸篓即可。浏览器内的主题、缓存和文件夹句柄保存在对应浏览器配置中，不会随 app 删除。
- 如需重置应用本地数据：可在应用中清除本地数据，或在浏览器中清除 127.0.0.1:47831（及端口变化后的来源）站点数据。
- 本地数据保存在浏览器 profile 中；换到另一个 Chrome/Edge/Chromium/Vivaldi profile、另一个浏览器或另一个端口，看不到原来的数据。

诊断
----
- 可以在终端运行 /Applications/Decklide.app/Contents/MacOS/decklide --no-open --desktop，按终端打印的地址手动打开 Chrome。--no-open 仅用于排查；此时关闭页面仍会通过 SSE 停止服务。
- 如果端口被其他程序占用，启动器会报错退出；如果被另一个 Decklide 实例占用，会尝试打开已有实例。
- 本安装包不含浏览器运行时；不使用内嵌 Chromium/Electron。

许可
----
应用代码按 Apache License 2.0 提供。许可证、NOTICE、第三方声明与 Go 许可证文件随 app 的 Resources/legal 目录提供。对应源码为仓库 versions/v0.12.0 目录；源码归档随同一 GitHub Release（https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview）及公开仓库提供。
