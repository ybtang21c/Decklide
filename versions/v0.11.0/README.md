# Decklide v0.11.0 — 渲染复用、权限恢复与 Vivaldi 支持（公开预览）

**应用版本：** 0.11.0（公开预览，已发布）  
**启动器源码版本：** `0.11.0-preview`  
**完整需求基线：** **v0.19.0**（新增 P1 FR-27 渲染场景复用与首帧稳定、FR-28 文件访问权限状态与显式重新授权，并将 Vivaldi 纳入 macOS/Windows/Linux 正式支持目标；继承 v0.18.0 的 FR-26、v0.17.0 的 FR-25/FR-02、v0.16.0 的 FR-24、v0.15.0 的 FR-22/FR-23）  
**日期：** 2027-01-01（需求确认、实现与发布）  
**本地数据：** 新命名空间 `deckup.v0.11.0.*`；不迁移 v0.10.0 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`

> **状态：** v0.11.0 已作为未签名 GitHub **Pre-release** [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布，发布包含五个安装器、macOS arm64 便携 ZIP、源码归档与 SHA-256 校验文件。完整需求基线为 v0.19.0；本地数据使用 `deckup.v0.11.0.*`，不迁移 v0.10.0 及更早版本的数据。当前公开预览为 v0.11.0，上一版公开预览为 v0.10.0。所有者于 2027-01-01 在本机安装候选后反馈实际效果符合要求并授权发布；该反馈未附逐项 AC 验收清单。

## 本版范围

### FR-27 渲染场景复用与可见层首帧稳定（P1）

- 页面的任何可见阶段都不得显示未渲染 Markdown 标记或原始 TeX 源码；MathJax 尚未加载、加载失败或正在排版时也不得以源码回退。普通正文保持 HTML 渲染结果。
- 新挂载页面在 MathJax、字体、媒体依赖和自动缩放/分栏测量完成前沿用主题背景但隐藏正文、页脚和页码；完成后显示最终首帧，不再先出现未缩放画面再改变字号/位置。
- 在同一浏览器窗口内，内容/主题/字体/画幅/自动缩放/远程资源策略未变时，网格↔单张、进入/退出放映、前后翻页和再次显示已准备页复用已完成的 Markdown HTML、MathJax 输出与适配测量结果；不要求保留 DOM 身份或视频播放进度。
- 单张查看和放映中预取当前页前后相邻可见页；预取在不可见层执行，不改变当前页、选中项、焦点、滚动、构建步骤或可见内容。
- 源变更、主题/字体/画幅/自动缩放下限/媒体或远程策略变化后不复用旧场景；内存缓存有界（按最近使用淘汰）。
- 实现：`src/scene/slideSceneCache.ts`、`src/components/SlideCanvas.tsx`、`src/components/SlidePrefetch.tsx`、`src/styles/slides.css`；见 [FR-27 实现记录](./docs/FR-27.md)。

### FR-28 文件访问权限状态与显式重新授权（P1）

- 对当前文档文件句柄与工作区目录句柄维护读取权限状态；加载、切换、窗口聚焦/重新可见时只做不弹窗查询，未授权时停止后台文件/资源轮询，不自动请求权限。
- 当前文件/工作区需要授权时，在标题附近和设置中显示原因和“重新授权”按钮；点击在同一次用户激活内直接请求读取权限（文件与目录按需并行），成功后刷新源/工作区资源并恢复自动监听。用户取消/拒绝/失败必须可见，不丢失最后有效画面。
- 最近工作区只保存文件夹句柄及上次文档标识；启动/列表变化时查询目录权限，需要授权的条目显示状态与“重新授权”入口；点击直接请求，成功后再扫描并打开。单文件句柄不保存到“最近文件”。
- 只请求读取权限；不增加原生文件访问桥、后台静默提权或单文件最近列表。浏览器收回一次性读取权限是预期行为，界面解释重新授权；真实权限提示和快速重开仍需平台走查。
- 实现：`src/files/fsAccess.ts`、`src/App.tsx`、`src/components/TopBar.tsx`、`EmptyState.tsx`、`SettingsPanel.tsx`；见 [FR-28 实现记录](./docs/FR-28.md)。

### FR-09 / NFR-01 Vivaldi 正式支持（P1）

- macOS/Windows/Linux 的启动器新增 Vivaldi 候选路径；安装版选择浏览器的固定顺序为 **Chrome → Edge → Chromium → Vivaldi**，四者均不可用时回退默认浏览器。
- Vivaldi 纳入正式支持目标（文件/目录工作区、自动刷新、本机字体、PWA/离线、安装版启动按 Chromium API 与真实授权验证）；不增加 Vivaldi 私有功能。应用界面中“Chrome/Edge”能力说明同步纳入 Vivaldi/Chromium。
- 实现：`portable/desktop.go`、`portable/main.go`、各平台安装器说明与 README；Go 单测覆盖候选顺序；见 [Vivaldi 支持记录](./docs/VIVALDI.md)。

### 继承范围

- **FR-26（v0.18.0，P1）：** 源文件整篇 `aspect-ratio` 预设与正整数比例（原 v0.10.0）。
- **FR-25/FR-02（v0.17.0）、FR-24（v0.16.0）、FR-23/FR-22（v0.15.0/v0.14.0）：** 多屏布局/Esc/X 与单张 Esc 返回、演讲者缩略图导航、屏幕唤醒/自动演讲者、本地 PDF 第一页继续有效；历史人工验收未关闭项保持。
- 公共 Web 功能、主题/导出/离线/工作区、既有 P0/P1 实现沿用 v0.10.0；本版不增加 Markdown 编辑/保存、写源、视频状态恢复或原生权限桥。

## 实现入口

| 文件 | 作用 |
| --- | --- |
| `src/scene/slideSceneCache.ts` | 有界 LRU 场景缓存；保存最终 Markdown HTML、页脚 HTML、fit/overflow、buildSteps、警告与侧边媒体边距 |
| `src/components/SlideCanvas.tsx` | 以渲染输入为键挂载内部场景；命中缓存时不重新解析/排版/测量；首次准备时等待 MathJax/媒体/字体后一次性测量并显示；未完成/失败不缓存 |
| `src/components/SlidePrefetch.tsx` | 单张/放映时在不可见层预取前后相邻可见页 |
| `src/styles/slides.css` | 准备完成前隐藏内容/页脚/页码；MathJax 未处理的 `[data-ds-math]` 源码保持不可见 |
| `src/files/fsAccess.ts` | 权限查询/请求辅助；只请求 `read` |
| `src/App.tsx` | 当前文档/最近目录权限状态、聚焦/可见性查询、停止未授权轮询、当前与最近重新授权流程、场景缓存预取与 `renderEnv` 稳定性 |
| `src/components/TopBar.tsx`、`EmptyState.tsx`、`SettingsPanel.tsx`、`src/styles/viewer.css` | 标题附近/设置/最近工作区的原因与显式重新授权入口；浏览器能力说明纳入 Vivaldi |
| `portable/desktop.go`、`portable/main.go`、`portable/desktop_test.go` | Vivaldi 候选路径、Chrome→Edge→Chromium→Vivaldi 优先级、macOS fallback 名称与帮助文本；顺序单测 |
| `tests/fixtures/render-stability/`、`render-stability-single/`、`tests/e2e/render-stability.spec.ts` | FIX-23：延迟/失败 MathJax、缓存复用、预取、100 页直接跳页和首帧 fit 验证 |
| `tests/e2e/permission-recovery.spec.ts` | 可控 FSA 句柄：当前文件权限丢失/取消/重新授权、当前工作区文件+目录权限同时丢失后的重新授权、跨重载最近工作区目录权限与取消不静默 |

## 验证摘要（2027-01-01，本机 macOS 26.6.2 arm64）

- `npm test`：**219/219**（23 个测试文件）。
- `npm run build`：通过；PWA 预缓存 **706** 条目（30285.70 KiB）。
- 标准 Web E2E：**70/70**（新增 8 项；使用 Chrome for Testing **159.0.8154.113**，`serviceWorkers: block` 用于延迟/中止 MathJax 与权限状态测试）。
  - `render-stability.spec.ts` 5 项：延迟 MathJax 不可见源码、失败不可见源码、网格↔单张缓存复用与排版计数、放映相邻页预取、100 页直接跳页最终首帧 fit。
  - `permission-recovery.spec.ts` 3 项：当前文件权限丢失与取消/重新授权、当前工作区文件+目录权限同时丢失后的重新授权、跨重载最近工作区目录权限与取消不静默。
- Go：`go test ./...` 与 `go vet ./...` 通过（14 个顶层测试，包含 Chrome→Edge→Chromium→Vivaldi 顺序用例）。
- 便携包 E2E（构建后的发布包，隔离端口 47832；默认端口 47831 当时被运行中的实例占用）：**70/70** 通过。
- 发布包：macOS DMG/PKG、Windows NSIS、Linux DEB/RPM 与 macOS 便携 ZIP 已构建；校验值、web/示例 708/22 文件一致性、DMG 只读挂载/健康检查和 PKG 展开检查通过；Windows/Linux 仅做结构/内容检查。
- 本阶段未执行：真实文件选择器与浏览器权限提示、Vivaldi 三平台实机、五个安装器在目标平台的可见应用窗口/安装走查、Windows/Linux 实机、macOS Developer ID 签名/公证、Firefox/Safari 与自动更新器。
- 测试证据见 [v0.11.0 证据](./docs/evidence/v0.11.0/README.md)；完整记录见 [验证记录](./docs/TESTING.md)。权限 E2E 使用受控 FSA 测试句柄，不能替代真实浏览器权限交互；真实平台验收未关闭。

## 发布结果与未关闭验收

- v0.11.0 已作为未签名 GitHub **Pre-release** [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布，包含五个安装器、macOS arm64 便携 ZIP、源码归档与 SHA-256 校验文件。v0.10.0 为上一版公开预览；公开仓库保留 v0.5.2–v0.11.0 的源码与文档，v0.8.0/v0.9.0 仅作为源码历史。
- 所有者于 2027-01-01 在本机安装 v0.11.0 候选后反馈实际效果符合要求，并明确要求最终发布；该反馈未附逐项 AC 验收清单，不等同于全部 AC 或所有平台验收关闭。
- 未关闭：AC-49 的真实字体/媒体首帧人工记录；AC-50 的音频/视频与多窗口人工回归；AC-51 的真实 Chrome/Edge/Vivaldi 文件选择、权限提示、退出后立即重开与长时间闲置；AC-52 的 Vivaldi 三平台实机；FIX-23 的真实媒体/PDF 组合；五个安装器在目标平台的实机安装/卸载与可见窗口走查；v0.10.0 继承的 AC-40–AC-48 人工验收、真实双屏/原生全屏、Windows/Linux 实机与 Gate 0/P0-B 未关闭项。
- 本版对“退出后立即重开的权限异常”提供的是可操作的状态/重新授权与 Vivaldi 正式识别，不保证浏览器一次性权限在后台永久保留；真实快速重开与闲置行为仍需按 AC-51 在 Chrome/Edge/Vivaldi 实机验证。

## 相关记录

- [需求 v0.19.0](../../deckset-web-requirements-prompt-v0.19.0.md)
- [GitHub Pre-release v0.11.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)
- [发布资产与校验](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview)
- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [FR-27 实现](./docs/FR-27.md)、[FR-28 实现](./docs/FR-28.md)、[Vivaldi 支持](./docs/VIVALDI.md)
- [验证记录](./docs/TESTING.md)、[v0.11.0 证据](./docs/evidence/v0.11.0/README.md)
- [架构说明](./docs/ARCHITECTURE.md)、[主题与导入](./docs/THEMES.md)、[第三方声明](./docs/THIRD_PARTY_NOTICES.md)
- [上一版 v0.10.0（公开预览 v0.10.0-preview）](../v0.10.0/README.md)
- [需求 v0.18.0](../../deckset-web-requirements-prompt-v0.18.0.md)、[v0.10.0 验证记录](../v0.10.0/docs/TESTING.md)

## 本地运行

```bash
cd versions/v0.11.0
npm ci
npm test
npm run build
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" npx playwright test
```

真实浏览器权限提示/文件选择器与 Vivaldi 三平台走查仍需人工执行；自动化 FSA stub 不能替代。
