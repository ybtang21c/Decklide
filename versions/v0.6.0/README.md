# Decklide v0.6.0（公开预览）

**需求基线：v0.13.0（含第五、六次修订）** · **应用版本：v0.6.0** · **启动器版本：0.6.0-preview** · **日期：2026-12-18**

Decklide 是一个严格只读、本地优先、可离线的浏览器幻灯片查看器。本版基于 v0.5.2，在独立版本目录中实现需求 v0.13.0 的 Deckset 2.1.1 图片命令兼容：P0 布局/分组/可访问性修正，以及 P1 主题图片滤镜、图片滤镜、透明度、圆角和图片全局命令。**本版不新增 Decklide 专属图片语法**；在全部 Deckset 图片命令完成前，扩展门槛仍按需求 3.6.5 执行。2026-12-18 同日在需求 v0.13.0 与本版 v0.6.0 中直接修正了百分比基准、栏内媒体容器和栏内自动主题滤镜条件，不新建版本。本版还提供未签名的跨系统轻量安装器（Windows x64、macOS Apple Silicon、Linux x64）；第五次修订补齐宽度感知自动缩放：宽度与高度同时参与适配，MathJax 公式/数组与表格的内部横向溢出会继续触发缩小，达到 55% 可读性下限仍溢出时给出警告。同日第六次修订新增默认关闭、仅保存在当前浏览器的全局设置“允许内容缩小到 55% 以下”，开启后整页/分栏自动缩放下限延伸至 30%。后续需求 v0.14.0 新增本地 PDF 第一页的 P0 支持（FR-22；所有者确认只需第 1 页，后续页和页码选择不属于需求）；本版仍以 v0.13.0 为基线，未实现 PDF，也未创建 v0.7.0。

> **状态：** 本版是 **公开预览**（2026-12-18，[GitHub Pre-release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview)）。Gate 0 仍未通过，完整 P0-B/P0 未关闭。需求 3.6.5.6 要求的本机 Deckset 2.1.1 参考导出受到 macOS 自动化权限拒绝（错误 `-10004`）阻挡；当前实现依据安装的 2.1.1 官方文档、官方示例和官方截图，精确行为待参考验证项见 [图片兼容报告](./docs/IMAGE-COMPATIBILITY.md)。本版不宣称完成全部参考校准。2026-12-18 所有者提供真实样张后，百分比语义、栏内媒体容器语义与栏内自动主题滤镜条件已直接修改到需求 v0.13.0 与本版 v0.6.0 实现中（未另建版本）。本版还提供未签名的跨系统轻量安装器；macOS 安装版已做真实 Chrome 应用窗口与 SSE 生命周期验证，Windows x64 已由所有者手工测试并反馈基本达到要求（2026-12-18，未附逐项清单），Linux x64 仍待实机验证。 2026-12-18 第五、六次修订后，宽度感知自动缩放与 55% 以下可选下限已直接纳入 v0.13.0/v0.6.0。全部验证、构建、便携包与安装器按该构建重新打包，并在发布前仅更新包内公开预览说明后重建；v0.14.0 的 PDF 图片仍不在本版实现（所有者确认仅需第一页，后续页不在需求内）。

**下载：** [GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview) 提供 Windows x64 安装器、macOS arm64 DMG/PKG、Linux x64 DEB/RPM、macOS 便携 ZIP、对应源码归档及 SHA-256 校验文件。安装器说明见 [installers/README.md](./installers/README.md)，便携包说明见 [portable/README.md](./portable/README.md)。

## v0.6.0 变更

- **P0 图片布局与尺寸：** 支持默认背景、显式 `background`、`inline`、`left`/`right`、`inline` 与 `left`/`right` 的 2.1.1 旧组合、`fit`、`fill`、`1–1000%`、`inline fill`；默认 inline 适配剩余可用空间，位于正文行内时适配文字行高；背景/半幅继续保持居中 cover/fit 几何。
- **百分比语义修正（2026-12-18 同日直接修订）：** 依据所有者真实样张与本机 Deckset 2.1.1 截图，`x%` 改为按媒体原始逻辑尺寸缩放（位图按像素与 DPI 换算为 72-dpi 逻辑点；无 DPI 数据按 72）；`left`/`right` 固定半幅槽，正文栏与布局槽不随图片尺寸变化；媒体在槽内居中，超出槽的部分裁切。
- **栏内媒体容器修正（2026-12-18 同日再次直接修订）：** `[.column]` 的每个栏框是媒体的布局/裁切容器；栏内未写布局的图片是所在栏背景，不再铺满整页；未用 `[.end-columns]` 结束的最后一组分栏延伸到内容区底部。栏内 `left`/`right` 槽与正文避让只在所在栏生效，整页内容区 padding 不被栏内媒体改变。
- **栏内自动主题滤镜修正（2026-12-18 同日第三次直接修订）：** 自动主题滤镜只在图片所在媒体容器有可见前景文字时应用；栏内背景图片只看本栏，其他栏的标题/正文/列表/公式不触发，栏内只有媒体时保持原图。`filtered` 强制、`original` 关闭，显式预设/函数滤镜仍替换主题滤镜。
- **自动缩放横向判定修正（2026-12-18 同日第五次直接修订）：** 适配判定除高度外同时检查内容宽度与 MathJax 容器内部的横向滚动宽度；MathJax/表格内部溢出不再被内部滚动条掩盖，会继续缩小到可读性下限；达到 55% 下限仍溢出时保留现有可见警告。不降低可读性下限，不修改用户内容或语法；新增 `tests/fixtures/autoscale-overflow/` 与 `tests/e2e/autoscale-overflow.spec.ts`。
- **可选自动缩放下限（2026-12-18 同日第六次直接修订）：** “设置 > 自动缩放”新增默认关闭的全局开关“允许内容缩小到 55% 以下（最低 30%）”，仅保存在当前浏览器，不写 Markdown；开启后整页正文与分栏适配可从 55% 继续缩小到 30%，关闭后恢复 55%；达到有效下限仍溢出时保留现有警告。新增 `tests/fixtures/deep-autoscale/` 与 `tests/e2e/deep-autoscale.spec.ts`（默认 55%、开启后 0.45/0.30、设置持久化、HTML 导出与演讲者窗口）。
- **P0 图片组：** inline 组按源码行分行，每一行独立网格；多张背景图按图片数量横向分栏；同页 `left`+`right` 两图作为左右分栏保留；混合布局保留源码顺序并报告未验证，不再回退为背景网格。
- **P0 可访问性：** `alt(...)`、`informative`/`decorative` 采用 last-wins；无显式意图时按 Deckset 2.1.1 默认（背景无 alt 为 decorative，前景无 alt 为 informative）；decorative 与 alt 并存时报告且不向辅助技术公开描述。
- **P1 主题图片滤镜：** 每个有效主题获得由有效背景/文字颜色确定性推导的浏览器近似滤镜；不新增 `.theme.json` 字段、不提升主题 JSON schema。
- **P1 图片滤镜：** `filtered`/`original`、`bn`/`bw`、`vivid`、`noir`/`chrome`/`fade`、`saturation`、`blur`、`contrast`、`brightness`、`exposure`、`vignette`、`sepia`、`sharpen`；显式 preset/function 替换主题滤镜，显式 `saturation(...)` 覆盖 `bn`/`vivid` 的饱和度。
- **P1 其他图片命令：** `alpha(...)`、`corner-radius(...)`、`image-corner-radius` 默认圆角、顶层 `background-image` 全局背景。全局背景作为所有页的底层图片，默认 decorative，并按现有远程资源、离线预检、HTML/PDF 导出路径参与。
- **版本与本地数据：** 版本 `0.6.0`、启动器 `0.6.0-preview`、需求基线 `0.13.0`；本地数据切换为 `deckup.v0.6.0.*`，不迁移 v0.5.2 或更早数据。
- **跨系统轻量安装器（2026-12-18 同日追加）：** 在现有 v0.6.0 内提供 Windows x64（NSIS per-user EXE）、macOS Apple Silicon（DMG/PKG）与 Linux x64（DEB/RPM）安装器；不内置浏览器，安装版启动器默认 `--desktop`，优先用系统 Chrome/Edge/Chromium 的应用窗口打开固定来源 `http://127.0.0.1:47831/?desktop=1`，找不到时回退默认浏览器。安装版用 SSE 在最后一个主窗口/演讲者窗口关闭后约 4 秒停止本地服务。安装器和 DMG/PKG 未签名，macOS app 仅 ad-hoc 签名；Windows x64 已由所有者手工测试并反馈基本达到要求，Linux x64 仍待实机验证；AppImage 本轮未生成。需求 v0.13.0 已加入 7.7.1 安装器条款；安装器随本版公开预览发布，Gate 0/完整 P0-B 未关闭。
- **明确不在本版范围：** `logo`、暂停页/富页脚图片、图片文件类型兼容矩阵；SVG/GIF 既有支持保持。
- **后续需求 v0.14.0（本版未实现）：** 新增本地 PDF 第一页作为图片源（P0，仅本地、仅第一页；所有者确认不显示后续页、不需要页码选择；多页 PDF 不视为错误，兼容性报告可作信息记录；远程 PDF/矢量文本留待后续）。本版继续以 v0.13.0 为基线，不含 PDF 实现。

## 构建与验证

```bash
cd versions/v0.6.0
npm ci
npm test
npm run build

# 真实 Chrome stable（本机路径示例）
DECKUP_CHROMIUM_PATH="$PWD/../../.tooling/chrome-stable/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx playwright test
DECKUP_CHROMIUM_PATH="$PWD/../../.tooling/chrome-stable/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx playwright test --config portable/playwright.portable.config.cjs
```

本版最终自动化结果见 [验证记录](./docs/TESTING.md) 与 [证据目录](./docs/evidence/v0.6.0/)：

- Vitest：**177 / 177** 通过；
- 真实 Chrome stable 159.0.8154.108 标准 E2E：**38 / 38** 通过（含图片兼容、百分比回归、分栏媒体及自动滤镜断言、横向宽公式自动缩放、55% 以下可选下限、打印/导出阶段和放映者窗口）；
- 便携包 E2E：**38 / 38** 通过；Go 测试与 `go vet` 通过；全新配置/外网阻断冒烟通过；
- `npm run build`：TypeScript + Vite + PWA 构建通过；
- 便携包：macOS arm64 归档 [decklide-portable_0.6.0-preview_darwin_arm64.zip](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/decklide-portable_0.6.0-preview_darwin_arm64.zip)（未签名预览）；
- 跨系统安装器（未签名）：[Windows x64 NSIS](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/Decklide-0.6.0-preview-windows-x64-setup.exe)、[macOS arm64 DMG](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/Decklide-0.6.0-preview-macos-arm64.dmg)、[macOS arm64 PKG](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/Decklide-0.6.0-preview-macos-arm64.pkg)、[Linux x64 DEB](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/Decklide-0.6.0-preview-linux-x64.deb)、[Linux x64 RPM](https://github.com/ybtang21c/Decklide/releases/download/v0.6.0-preview/Decklide-0.6.0-preview-linux-x64.rpm)；详见 [安装器说明](./installers/README.md)；
- 生产依赖 `npm audit --omit=dev`：0 漏洞；全量审计本次因 npm registry 超时未返回，未记为通过。

## 跨系统轻量安装器（需求 v0.13.0 7.7.1）

本版按需求 7.7.1 提供未签名的跨系统轻量安装器，并随公开预览的 GitHub Release 发布；它们不改变 PWA/FR-15 便携离线包、最终 P0-B 范围、Gate 0 或平台验收。

- **产物：** Windows x64 的 `Decklide-0.6.0-preview-windows-x64-setup.exe`；macOS Apple Silicon 的 `Decklide-0.6.0-preview-macos-arm64.dmg` 与 `.pkg`；Linux x64 的 `Decklide-0.6.0-preview-linux-x64.deb` 与 `.rpm`；均作为 [GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview) 资产提供，并附 `.sha256` 与 `SHA256SUMS.txt`。
- **启动行为：** 安装版启动器默认桌面模式，使用 `http://127.0.0.1:47831/?desktop=1` 作为应用地址，并在 Chrome/Edge/Chromium 应用窗口中打开；找不到时回退默认浏览器。浏览器默认使用正常 profile；`--browser`、`--profile-dir` 和 `--no-open` 可用于测试。主窗口和演讲者窗口均带桌面标记；最后一个窗口关闭后经 SSE 约 4 秒退出本地服务。
- **平台包：** Windows 为 per-user NSIS 安装器（开始菜单/桌面快捷方式、Add/Remove Programs、卸载程序；GUI 启动器加诊断用的 `decklide-console.exe`）；macOS app 安装在 `/Applications` 并作为 `LSUIElement` 后台辅助进程；Linux DEB/RPM 安装 `/opt/decklide`、`/usr/bin/decklide`、菜单项与图标。AppImage 本轮未生成。
- **验证状态：** macOS arm64：DMG 挂载校验、app ad-hoc 签名、PKG 载荷展开、真实 Chrome 159.0.8154.108 应用窗口启动与 SSE 生命周期通过。Windows x64：NSIS 构建和 7-Zip 内容检查通过，并已由所有者手工测试反馈基本达到要求（2026-12-18，未附逐项清单）；Linux x64：DEB/RPM 构建、元数据和载荷检查通过，尚未实机安装/运行。安装器均未签名（DMG/PKG/Windows EXE/Linux 包）。详见 [安装器说明](./installers/README.md) 与 [验证记录](./docs/TESTING.md)。

## 未验证与边界

- 本机 Deckset 2.1.1 的 AppleScript/参考导出被 macOS 拒绝（`-10004`），因此以下精确行为尚未用参考输出确认：滤镜固定顺序与多预设组合、filtered/original 的完整优先级矩阵、`background-image` 的可访问性语法与覆盖顺序、`alpha`/`corner-radius` 在 GIF/SVG/视频上的例外范围。
- 图片百分比语义已于 2026-12-18 根据真实 Deckset 样张修正并直接更新需求 v0.13.0：媒体按原始逻辑尺寸（位图按 DPI 换算）缩放，`left`/`right` 固定半幅，正文栏不被挤压，超出槽的部分裁切。分栏内默认/背景媒体容器同日根据真实截图修正：未写布局的图片以所在栏为槽，未结束栏组延伸到内容区底部；栏内 `left`/`right`/百分比/`fit`/`fill` 的精确槽几何和显式 `[.end-columns]` 组仍待参考确认。栏内自动主题滤镜同日按所有者反馈修正：只有所在栏有可见文字时才自动应用，其他栏文字不触发。无 DPI 数据、文字行内 inline 百分比、视频与远程未缓存资源的回退细节仍记录在 [图片兼容报告](./docs/IMAGE-COMPATIBILITY.md)，未宣称全部参考验证通过。
- `logo`、暂停页/富页脚图片和图片文件类型矩阵仍留待后续；其余 P0/P1 功能范围沿用 v0.5.2 基线。
- Gate 0、完整 P0-B/P0 验收，以及 Firefox/Safari、Linux x64 实机、Windows/Edge 正式平台验收、签名/公证等延期项仍未关闭。Windows x64 已收到所有者手工测试反馈（基本达到要求，未附逐项清单）；安装器未签名、AppImage 本轮未生成。

## 文档

- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)
- [图片兼容报告](./docs/IMAGE-COMPATIBILITY.md)
- [需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [验证记录](./docs/TESTING.md)
- [架构说明](./docs/ARCHITECTURE.md) · [主题说明](./docs/THEMES.md)
- [跨系统安装器说明](./installers/README.md)
- 本版需求基线：[deckset-web-requirements-prompt-v0.13.0.md](../../deckset-web-requirements-prompt-v0.13.0.md)
- 后续需求（PDF，本版未实现）：[deckset-web-requirements-prompt-v0.14.0.md](../../deckset-web-requirements-prompt-v0.14.0.md)
- v0.12.2 需求原文件（保留）：[deckset-web-requirements-prompt.md](../../deckset-web-requirements-prompt.md)

## 许可与版权

应用代码按 **Apache License 2.0** 提供，版权署名为 **Copyright 2026 Blueband21c**；LICENSE 与 NOTICE 随版本目录分发。第三方依赖/字体/数学字体许可见 [THIRD_PARTY_NOTICES.md](./docs/THIRD_PARTY_NOTICES.md)、[public/THIRD_PARTY_NOTICES.md](./public/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`。`AEM3.1.dstheme` 是用户提供的参考样本，不被应用构建或打包。
