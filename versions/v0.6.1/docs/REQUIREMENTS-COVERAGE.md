# 需求覆盖矩阵 — Decklide v0.6.1（继承 v0.6.0）/ 需求 v0.13.0

**需求基线：** v0.13.0（2026-12-18）  
**应用版本：** v0.6.1（补丁；继承 v0.6.0 实现）  
**结论：** 已实现 v0.13.0 的 P0/P1 图片命令集合并补上自动化测试；2026-12-18 根据真实 Deckset 样例修正了图片百分比语义（原始逻辑尺寸/DPI、固定布局槽、正文栏独立）和栏内媒体容器语义（未写布局的图片以所在栏为槽、未结束栏组延伸到内容区底部），并修正栏内背景图片的自动主题滤镜按所在栏文字触发，补充回归测试；同日第五次修订修复了自动缩放只检查高度的缺口，宽度与 MathJax 内部横向溢出现在参与适配；第六次修订新增默认关闭的全局设置“允许内容缩小到 55% 以下”，开启后整页/分栏自动缩放允许到 30%。**尚未完成需求 3.6.5.6 的全部 Deckset 2.1.1 参考输出比对**，且 Gate 0、完整 P0-B/P0 与延期平台验收均未关闭。本表覆盖 v0.13.0；后续需求 v0.14.0 的本地 PDF 第一页（FR-22）不在本版实现与覆盖范围。本表不宣称完整通过。

> **v0.6.1 补丁（2026-12-19）：** 不新增或修改需求条款；下面的 v0.6.0 覆盖矩阵、既有待验证项和 P0/P1 范围继续适用。v0.6.1 的增量属于打包与入门体验：
>
> - **内置默认示例：** 开始页的“内置示例”改为内置 01/02 工作区，从 `web/examples/decklide-tour/slides` 加载；删除旧 8 页快速示例。
> - **示例分发：** 完整示例源码随公开仓库、源码归档、安装目录和便携包提供；PWA 预缓存覆盖所需 Markdown、PNG、SVG、MP4、GIF。
> - **版本/数据：** 应用 0.6.1 / 启动器 0.6.1-preview；继续使用 `deckup.v0.6.0.*`，不从更早版本迁移。
> - **验证：** 179 个单元测试、标准 Web E2E 39/39、便携 E2E 39/39、Go 测试/vet、便携冒烟和 macOS 安装版示例/SSE 验证通过；Windows/Linux 的 v0.6.1 安装包只完成构建与内容检查。详见 [v0.6.1 验证记录](./TESTING.md)。
>
状态图例：

- **自动通过**：有自动化断言且本版最后验证通过。
- **已实现**：实现存在，未独立完成参考输出或端到端验收。
- **近似/待验证**：实现存在，但与 Deckset 的精确视觉/行为可能不同；有明确待验证项。
- **未实现**：本版没有对应能力。
- **范围外**：按所有者决定不纳入本轮。

## 1. v0.6.0 图片增量

| 需求条目 | 状态 | 本版实现与证据 |
| --- | --- | --- |
| 3.6.5.1 布局：默认/`background`/`inline`/`left`/`right`/旧组合 | 自动通过 | 单元测试 `mediaV013.test.ts`、`render.test.ts`；E2E `media-compat.spec.ts`；旧 `left+right` 组合覆盖 |
| 3.6.5.1 尺寸：`fit`/`fill`/百分比/`inline fill`、inline 默认几何 | 自动通过 | 单元测试断言类和 CSS；Chrome 视觉/几何检查；inline 默认适配剩余高度、行内适配文字行高、居中；`media-percent.spec.ts` 验证 150 DPI 右 160%、inline 50%、背景 50%、右 300% 裁切 |
| 百分比基准、DPI 与固定布局槽（v0.13.0 同日修订） | 自动通过 | `intrinsic.test.ts` 验证 PNG/JPEG DPI；`mediaV013.test.ts` 验证原始逻辑尺寸、固定布局槽与 fallback；Chrome E2E 验证图片尺寸、右半幅中心、正文 padding 668px、裁切；需求与兼容报告已修正 |
| 3.6.3 / 3.6.5.1 分栏内默认/背景媒体容器（v0.13.0 同日第二次修订） | 自动通过（已复核子集） | 真实样张确认未写布局的图片是右栏背景、按栏宽裁切、组高延伸到内容区底部；`features.test.ts` 验证尾部未结束组的 open 标记；`columns.spec.ts` 验证 3:2 分栏、图片等于右栏、组高等于内容区高度、整页 padding 不变，以及打印/放映者窗口；夹具 `tests/fixtures/columns-media/` |
| 3.6.3 栏内 `left`/`right`/百分比/`fit`/`fill`、显式 `[.end-columns]` 组与栏高 | 近似/待验证 | 实现按“当前栏为媒体容器”原则处理（`columns.spec.ts` 验证栏内 `right` 不缩窄整页内容区），本轮 Deckset 截图只直接确认默认/背景图片；精确槽与显式结束组的栏高仍列在兼容报告第 5 节 |
| 3.6.5.2 inline 按源码行分行、行内独立列数 | 自动通过 | `mediaV013.test.ts`（行数/列数）；`media-compat.spec.ts` 验证 2 行、列数 2/1；`p0-layout.spec.ts` 回归 |
| 3.6.5.2 背景图按数量横向分栏 | 自动通过 | `mediaV013.test.ts` 4 张背景图 → 4 列；不再使用旧的 2/3/4 分桶 |
| 3.6.5.2 `left`+`right` 同页组合 | 自动通过 | `mediaV013.test.ts`、`render.test.ts`、`media-compat.spec.ts`；不转为背景网格 |
| 3.6.5.2 混合布局保留并报告 | 自动通过 | 单元测试验证 `MEDIA_GROUP_UNVERIFIED`、无强制背景网格；保留源码顺序 |
| 3.6.5.3 可访问性默认、意图 last-wins、decorative+alt 冲突、缺 alt 警告 | 自动通过 | `render.test.ts`、`mediaV013.test.ts`；背景默认 decorative、前景缺 alt 报告、decorative 时隐藏 alt |
| 3.6.5.4 主题图片滤镜 | 近似/待验证（触发条件已按容器复核） | 由有效主题背景/文字颜色推导的 CSS 滤镜 + 半透明主题色叠层；`themes.test.ts` 覆盖变量生成；未做 Deckset 逐主题参考比对；无新主题 JSON 字段/schema 版本；2026-12-18 已由真实栏内样张确认“其他栏文字不触发本栏背景自动滤镜”。`mediaV013.test.ts` 与 `columns.spec.ts` 覆盖该条件 |
| 3.6.5.4 `filtered`/`original`、预设与函数滤镜 | 自动通过（解析/组合） | `mediaV013.test.ts`：主题滤镜强制/关闭、显式滤镜替换、饱和度覆盖、范围钳制；精确滤镜顺序/数值映射待参考验证 |
| 滤镜的 Deckset 精确视觉/顺序 | 近似/待验证 | 固定 CSS 顺序、预设 CSS 近似、`blur` 像素换算、`exposure`/`brightness` 映射、`sharpen` 用对比度近似、`vignette` 用径向叠层；见兼容报告 |
| 3.6.5.4 `alpha`、`corner-radius` | 自动通过 | 单元/E2E 验证 span/CSS 变量与显式覆盖；GIF/SVG/视频例外待参考验证 |
| 3.6.5.5 `background-image` 全局背景 | 自动通过（功能） | 命令与 YAML 解析；每页注入且不占构建步骤；全局背景的远程引用、缺失警告、导出 DOM 参与；E2E 验证实际加载/主题滤镜；alt/informative 语法与覆盖顺序待验证 |
| 3.6.5.5 `image-corner-radius` 默认圆角 | 自动通过 | 命令/YAML 解析；Chrome E2E 验证全局背景计算圆角 12px、显式 `corner-radius(20)` 覆盖 |
| 3.6.5 未在完整图片兼容前新增 Decklide 专属语法 | 已保持 | 本轮只实现已有 Deckset 命令；没有新增图片语法扩展 |
| 3.6.5.6 本机参考验证清单 | **部分完成 / 未全部完成** | 百分比基准与栏内默认背景媒体容器已用所有者真实样张、Deckset 2.1.1 截图对照确认并实现；栏内其它布局组合、滤镜/全局命令/格式例外等仍待参考输出；Deckset AppleScript 导出仍返回 `-10004`，未验证项完整列在兼容报告 |
| 3.6.5 范围排除：logo、暂停页/富页脚图片、图片文件类型矩阵 | 范围外 | 按所有者确认，本轮不纳入；SVG/GIF 既有支持保持 |

## 2. 版本与工程

| 项目 | 状态 | 证据 |
| --- | --- | --- |
| 新建 v0.6.0 独立目录，修改 v0.5.2 源码/发布物 | 自动通过 | v0.6.0 独立目录；v0.5.2 未修改；代码/测试/文档隔离 |
| 版本/需求基线/存储键更新 | 自动通过 | 0.6.0 / 0.13.0 / 0.6.0-preview；本地数据 `deckup.v0.6.0.*`；E2E local-data 回归 |
| FR-14 横向自动缩放（v0.13.0 第五次修订） | 自动通过 | `SlideCanvas` 同时检查内容宽度和 MathJax 内部横向滚动；MathJax/表格内部溢出继续缩小，55% 下限后仍溢出则保留警告。新增 `tests/fixtures/autoscale-overflow/` 与 `tests/e2e/autoscale-overflow.spec.ts`；Web/便携 E2E 均 38/38；详见 [横向适配检查](./evidence/v0.6.0/horizontal-fit-check.txt) |
| FR-14 可选深度缩放（v0.13.0 第六次修订） | 自动通过 | 设置抽屉开关默认关闭、存于当前浏览器且重载保持；开启后整页与分栏自动缩放下限从 55% 延伸至 30%，关闭后恢复；达到 30% 仍溢出保留警告。`tests/e2e/deep-autoscale.spec.ts` 覆盖默认/开启、0.45 与 0.30 两档、持久化、HTML 导出和演讲者快照；Web/便携 E2E 均 38/38；详见 [深度缩放检查](./evidence/v0.6.0/deep-autoscale-check.txt) |
| 公开预览发布 | 已发布 | v0.6.0 作为 GitHub Pre-release 发布；v0.5.2 源码与其 Release 保持原样；源码归档与安装包随 Release 提供 |
| P0/P1 既有功能继承 | 自动通过（回归） | 旧 E2E 29 项用例回归通过；新增图片兼容/百分比 4 项、栏内媒体 3 项、横向自动缩放 1 项（media-compat 1 项、media-percent 3 项、columns 3 项、autoscale-overflow 1 项）与 55% 以下可选下限 1 项（deep-autoscale，含 HTML 导出和演讲者快照），共 38 项；单元测试 177 项全部通过（含 DPI/百分比、分栏 open 标记、分栏自动滤镜条件、桌面生命周期与演讲者 URL 桌面标记用例） |
| 跨系统轻量安装器（需求 7.7.1） | 随公开预览发布；macOS 安装版/真实 Chrome 应用窗口/SSE 生命周期通过；Windows x64 已获所有者手工测试反馈基本达到要求；Linux x64 仍待实机验证 | [installers/README.md](../installers/README.md)、[安装器验证证据](./evidence/v0.6.0/installers/installer-validation.txt)、[生命周期日志](./evidence/v0.6.0/installers/installer-macos-lifecycle.log) |
| Gate 0 / 完整 P0-B/P0 | **未关闭** | Gate 0 仍未通过；完整 P0-B 与延期平台/浏览器验收未关闭 |

## 3. 未纳入或仍开放的既有范围

v0.6.0 的其余 P0/P1 需求与 v0.5.2 相同；完整的既有覆盖记录见 [v0.5.2 需求覆盖矩阵](../../v0.5.2/docs/REQUIREMENTS-COVERAGE.md)。本版没有因图片工作扩大或缩减该范围，但仍未关闭的项目包括：

- Gate 0、完整 P0-B/P0、正式 AC/DoD 签收；
- Windows/Linux 跨系统安装器的实机安装、运行、卸载与平台验收；AppImage 本轮未生成；签名/公证仍延期；
- Firefox/Safari、Windows/Edge/Linux 实机；签名/公证、浏览器层 FSA 权限撤销、真实目录选择器、系统 PDF 字体嵌入、R2 首写/低端性能等延期项；
- 本文件与兼容报告中列出的 Deckset 参考输出比对；
- 后续需求 v0.14.0 的本地 PDF 第一页（P0）不在 v0.13.0 基线内，本版不实现；详见 [需求 v0.14.0](../../../deckset-web-requirements-prompt-v0.14.0.md)。
- 以所有者确认保留在后续的 `logo`、暂停页/富页脚图片、图片文件类型兼容矩阵。

## 4. 跨系统轻量安装器（需求 v0.13.0 7.7.1）

**定位：** 这是按需求 v0.13.0 7.7.1 提供的 v0.6.0 轻量安装器通道，随公开预览发布，不新建应用/需求版本目录；它不改变 PWA/FR-15 零安装便携离线包、最终 P0-B、Gate 0 或既有平台验收。

| 项目 | 状态 | 证据/说明 |
| --- | --- | --- |
| requirements 7.7.1 安装器范围记录 | 已记录 | [需求 v0.13.0 7.7.1](../../../deckset-web-requirements-prompt-v0.13.0.md) |
| 安装版启动器：默认桌面模式、浏览器选择/回退、固定来源、可选 profile | 已实现并有单元/构建检查 | `portable` 启动器；`-X main.desktopDefaultMode=true` 安装器构建；Go 测试 |
| 主窗口与演讲者窗口 SSE 生命周期（最后窗口关闭后约 4 秒退出） | macOS 真实 Chrome 应用窗口已实测；Go 单元测试通过 | `src/desktopLifecycle.ts`、`presenterUrl.ts`、`desktop_events.go`；[生命周期日志](./evidence/v0.6.0/installers/installer-macos-lifecycle.log) |
| Windows x64 NSIS 安装器（per-user、快捷方式、卸载、诊断 console build） | 构建及 7-Zip 内容检查通过；未实机安装/运行 | [安装器验证](./evidence/v0.6.0/installers/installer-validation.txt) |
| macOS arm64 DMG/PKG（/Applications app、ad-hoc 签名） | 构建、DMG 挂载校验、PKG 载荷与签名检查通过；本机 Chrome 159 启动/关闭流程通过 | 同上；[安装器说明](../installers/README.md) |
| Linux x64 DEB/RPM（/opt、desktop entry、图标、许可文档） | 构建、元数据和载荷检查通过；未实机安装/运行 | 同上；AppImage 本轮未生成 |
| 未签名测试交付/SmartScreen/Gatekeeper 说明 | 已写入各平台安装包 README 与安装器说明 | `installers/README.md`；文档内未宣称正式签名 |

**未完成：** Windows/Linux 安装、首次启动、FSA 授权、放映/导出、窗口关闭生命周期与卸载的实机验证；正式的 Developer ID/Authenticode 签名与公证；AppImage 生成。上述测试完成前，不将本通道视为 Windows/Linux 平台验收通过。

