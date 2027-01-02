# Decklide v0.12.0 — 保存后的按页增量渲染与复用（公开预览）

**应用版本：** 0.12.0（公开预览，已发布）  
**启动器源码版本：** `0.12.0-preview`  
**完整需求基线：** **v0.20.0**（新增 P1 **FR-29 源文件保存后的按页增量渲染与复用**；继承 v0.19.0 的 FR-27、FR-28、Vivaldi，及 v0.18.0 的 FR-26、v0.17.0 的 FR-25/FR-02、v0.16.0 的 FR-24、v0.15.0 的 FR-22/FR-23）  
**日期：** 2027-01-02（需求确认、实现、验证与发布）  
**本地数据：** 新命名空间 `deckup.v0.12.0.*`；不迁移 v0.11.0 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`

> **状态：** v0.12.0 已作为未签名 GitHub **Pre-release** [`v0.12.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview) 发布。发布包含五个安装器、macOS arm64 便携 ZIP、源码归档与 SHA-256 校验文件；完整需求基线为 v0.20.0，本地数据使用 `deckup.v0.12.0.*`，不迁移 v0.11.0 及更早版本的数据。当前公开预览为 v0.12.0，上一版公开预览为 v0.11.0。v0.11.0 及更早目录、标签、历史 Release 资产与公开源码未修改。
>
> 所有者于 2027-01-02 在确认 FR-29 已实现并要求打包发布时表示：

> 如果功能都实现了，就打包发布吧。

该授权是发布层面的确认，未附逐项 AC 人工验收清单；自动化结果与未关闭项见下文。

## 本版范围

### FR-29 源文件保存后的按页增量渲染与复用（P1）

- 外部保存后，只重新准备可见源、页面设置或实际文档依赖变化的页面；未变页复用已准备的 Markdown HTML、MathJax 输出、页脚与自动缩放/分栏测量结果。
- 覆盖网格、单张、放映、相邻预取、演讲者当前/下一页与缩略图、主题预览与导出舞台。
- 插入、删除、重排与交换幻灯片不因索引变化使内容未变页重渲染；页面身份、脚注 DOM 前缀与 React key 稳定；页码、总页数、删除页和顺序按当前文档更新。
- 仅影响外层页码/总页数/文档标题的分页设置、或仅改变分页边界空行/源行号时，不重新准备正文；页面标签与警告行号同步更新。
- 锚点链接的目标解析改用当前文档；只移动目标页时链接页不重渲染。脚注/页脚内容内的内部链接也纳入页面级锚点依赖。
- 使用脚注（包括内联脚注）的页面依赖当前脚注定义、编号与顺序；不使用脚注的页面不因脚注变化重准备。
- 文档级解析、脚注提取/编号与锚点扫描仍可整篇执行；不要求增量解析器。后台兼容性提示分析仍可能整篇重新分析全部页面的 Markdown，以收集报告；它不属于可见场景准备，不进行 MathJax/分栏测量，也不会让旧内容显示在可见层。
- 缓存仍限定在当前窗口内存中有界（LRU 160）；不写源文件，不持久化，不跨窗口共享。不承诺保留视频进度、表单状态或全部 DOM。
- 实现记录：[FR-29](./docs/FR-29.md)。

### 继承范围

- **FR-27（v0.19.0，P1）：** 可见层不显示未渲染 Markdown/TeX；准备完成前隐藏；网格/单张/放映/预取复用；v0.12.0 仅在源文件重新解析后把“全部失效”改为按页依赖失效，其他首帧与可见层约束保持。
- **FR-28（v0.19.0，P1）：** 文件/工作区权限状态与显式重新授权、保留最后有效画面；**Vivaldi** 正式支持目标与 Chrome → Edge → Chromium → Vivaldi 选择顺序保持。
- **FR-26、FR-25/FR-02、FR-24、FR-23、FR-22 及更早 P0/P1：** 画幅、放映布局/Esc/X、演讲者缩略图导航、演示可靠性、本地 PDF 第一页等继续有效。
- 本版不增加 Markdown 编辑、原生文件访问桥、单文件最近列表、逐页画幅或新的主题/演示功能；不改变严格只读边界。

## 实现入口

| 文件 | 作用 |
| --- | --- |
| `src/deck/slideIdentity.ts` | 规范化页体、稳定页面 id、脚注 DOM 前缀 |
| `src/deck/types.ts`、`src/deck/parser.ts` | `sceneBody`/`warningBaseLine`、`usesFootnotes`、`anchorLinkTargets`；脚注/页脚/脚注链接依赖 |
| `src/markdown/anchorDocument.ts` | 注入每页链接目标；页脚与脚注（含内联脚注）链接扫描 |
| `src/markdown/render.ts` | 可用锚点链接不再写目标幻灯片索引，仅保留锚点 id |
| `src/scene/slideSceneKey.ts` | 版本 2 场景键与警告行号平移；排除页序、行基准和仅外层标签设置 |
| `src/scene/slideSceneCache.ts` | 有界 LRU；快照增加警告行基准 |
| `src/scene/sceneDiagnostics.ts` | 仅在测试显式启用时计数场景准备/适配/缓存查询 |
| `src/components/SlideCanvas.tsx` | 挂载缓存命中与组件内已准备场景复用；当前文档解析锚点跳转 |
| `src/components/PresenterApp.tsx` | 按值稳定演讲者快照的主题/资源引用；避免无关保存导致当前/下一页重装 |
| `src/export/htmlExport.ts` | 捕获导出时按当前文档写入锚点目标索引 |
| `src/components/SlideGridView.tsx`、`SlidePrefetch.tsx`、`PresenterSlideNavigator.tsx`、`ExportStage.tsx` | 使用稳定页面 id 作为父级 key |
| `tests/e2e/incremental-refresh.spec.ts` | 7 项增量刷新 E2E；FIX-24 式合成文稿与可控外部保存 |
| `src/deck/incrementalRefresh.test.ts`、`src/scene/slideSceneKey.test.ts` | 身份/依赖/场景键/行号平移单测 |

## 发布结果

- GitHub Release：[Decklide v0.12.0 公开预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview)（未签名 Pre-release，不是稳定版）。
- 15 个资产：Windows x64 NSIS setup，macOS arm64 DMG 与 PKG，Linux x64 DEB 与 RPM，macOS arm64 便携 ZIP，源码归档，以及 7 个 `.sha256` 与一个汇总 `Decklide-v0.12.0-preview-SHA256SUMS.txt`。
- 五个安装器和便携 ZIP 均从冻结的最终 `dist` 构建；`.sha256` 边文件与汇总校验通过。
- 六个 Web 容器（便携包、macOS app、展开的 PKG app、Windows 安装器、DEB、RPM）各自包含 708 个 Web 文件，与 `dist` 逐文件一致；22 个示例文件与源示例一致。
- macOS DMG 通过 `hdiutil verify`、只读挂载和包内应用健康检查；PKG 展开、应用 ad-hoc 签名检查与包内应用健康检查通过。PKG 本身未签名，app 未做 Developer ID 签名/公证。
- Windows NSIS 与 Linux DEB/RPM 仅完成构建、解压结构/内容、版本与校验检查；未在对应实机安装或运行。详情见 [安装器验证](./docs/evidence/v0.12.0/installer-validation.txt)。

## 验证摘要（2027-01-02，本机 macOS 26.6.2 arm64）

- `npm test`：**238/238**（25 个测试文件；新增 19 个身份/依赖/场景键/行号测试）。
- `npx tsc --noEmit`：通过。
- `npm run build`：通过；PWA 预缓存 **706** 项（30289.87 KiB）。
- 标准 Web E2E：**77/77**（新增 `incremental-refresh.spec.ts` 7 项；Chrome for Testing 158.0.8127.107；`serviceWorkers: block` 用于 MathJax 与加载控制）。
  - 局部保存、行号偏移、脚注/锚点、页码/标题设置、单张、放映覆盖层、演讲者窗口与 100 页文稿的未变页复用；有未变页时 `MathJax.typesetPromise` 计数为 0。
  - 既有 FR-27 的延迟/失败 MathJax、首帧稳定、缓存复用与预取测试全部通过。
- 构建后的便携包 E2E：**77/77** 通过；因本机 v0.11.0 便携实例占用默认端口 47831，本轮使用隔离端口 47832。
- Go：`go test ./...`（14 个测试）、`go vet ./...`、`gofmt -l .` 通过。
- 测试证据见 [v0.12.0 证据](./docs/evidence/v0.12.0/README.md)；完整记录见 [验证记录](./docs/TESTING.md)，需求覆盖见 [需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)。

## 未执行/未关闭

- 未由所有者逐项验收 AC-53–AC-54；自动化测试通过不等同于所有者验收或所有平台的人工验证。
- 未执行真实外部编辑器/原生文件选择器与权限交互、Windows/Linux 实机安装/运行、Vivaldi 三平台、真实双屏/原生全屏、Developer ID 签名/公证，以及 v0.11.0 及更早继承的 AC-40–AC-52 中未关闭项。
- 本机 v0.11.0 实例占用 47831，最终便携包默认端口 47831 冒烟未重跑；macOS 完整可见应用窗口与原生文件选择器走查未在本轮重跑。
- 解析器仍整篇扫描；后台兼容性提示分析仍整篇重新分析。完全相同的多页仅用出现序号区分；在两份完全相同页之间插入第三份时，相关页可能重新准备（可见内容等价）。未实现 DOM/视频状态保留。

## 相关记录

- [需求 v0.20.0](../../deckset-web-requirements-prompt-v0.20.0.md)、[需求 v0.19.0](../../deckset-web-requirements-prompt-v0.19.0.md)
- [GitHub Pre-release v0.12.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.12.0-preview)
- [v0.12.0 验证记录](./docs/TESTING.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)、[FR-29 实现记录](./docs/FR-29.md)
- [v0.12.0 证据](./docs/evidence/v0.12.0/README.md)
- [上一版 v0.11.0 说明](../v0.11.0/README.md)、[v0.11.0 发布记录](../../release/v0.11.0-preview/README.md)
