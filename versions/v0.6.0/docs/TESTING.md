# 验证记录 — Decklide v0.6.0（公开预览）

**运行环境：** macOS 26.6.2 / 25G83（arm64）；Node.js 24.13.0；Go 1.27.4；Playwright 1.66.0；Google Chrome 稳定版 **159.0.8154.108**；安装器打包使用 NSIS 3.13 与 nfpm（Dev build）。  
**结论：** v0.6.0 的图片兼容功能、v0.13.0 第五次修订的宽度感知自动缩放、第六次修订的 55% 以下可选自动缩放下限、Web/便携构建、现有回归与跨系统轻量安装器构建通过；macOS 安装版已做真实 Chrome 应用窗口与 SSE 生命周期验证；Windows x64 安装器已由所有者手工测试并反馈基本达到要求（2026-12-18，未附逐项清单），Linux x64 仍待实机验证。本版已于 2026-12-18 作为公开预览（[GitHub Pre-release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.0-preview)）发布。**不代表完整 P0-B/P0/Gate 0 通过，也不代表需求 3.6.5.6 的全部 Deckset 参考验证完成**。需求 v0.14.0 的 PDF 图片不在本版实现范围，所有者已确认 PDF 只需本地第一页。

## 1. 最终结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Vitest 单元测试 | **177 / 177 通过** | [unit-tests.log](./evidence/v0.6.0/unit-tests.log) |
| `npm run build`（TypeScript + Vite + PWA；491 个预缓存条目） | 通过 | [production-build.log](./evidence/v0.6.0/production-build.log) |
| 标准 Web E2E，真实 Chrome stable 159 | **38 / 38 通过** | [r1-e2e-real-chrome-stable-159.log](./evidence/v0.6.0/r1-e2e-real-chrome-stable-159.log) |
| 便携包 E2E，真实 Chrome stable 159 | **38 / 38 通过** | [portable-e2e-real-chrome-stable-159.log](./evidence/v0.6.0/portable-e2e-real-chrome-stable-159.log) |
| Go 单元测试 | 通过 | [portable-go-test.log](./evidence/v0.6.0/portable-go-test.log) |
| `go vet` | 通过（exit 0，无输出） | [portable-go-vet.log](./evidence/v0.6.0/portable-go-vet.log) |
| 跨系统安装器（macOS arm64） | 构建、DMG/PKG 结构、app ad-hoc 签名、真实 Chrome 应用窗口与 SSE 生命周期通过 | [installer-validation.txt](./evidence/v0.6.0/installers/installer-validation.txt)、[installer-macos-lifecycle.log](./evidence/v0.6.0/installers/installer-macos-lifecycle.log) |
| 跨系统安装器（Windows x64/Linux x64） | 构建、安装包内容/元数据检查通过；Windows x64 已由所有者手工测试并反馈基本达到要求（未附逐项清单）；**Linux x64 未实机安装或运行** | [installer-validation.txt](./evidence/v0.6.0/installers/installer-validation.txt)、[安装器说明](../installers/README.md) |
| 便携包产物 | 启动器 `0.6.0-preview` / app `0.6.0` / 需求基线 `0.13.0` | [package manifest](./evidence/v0.6.0/portable-package-manifest.txt)、[归档校验](./evidence/v0.6.0/portable-archive-sha256.txt)、[二进制校验](./evidence/v0.6.0/portable-binaries-sha256.txt) |
| 便携包全新配置/外网阻断冒烟 | 通过 | [portable-smoke-real-chrome-stable-159.json](./evidence/v0.6.0/portable-smoke-real-chrome-stable-159.json) |
| `npm audit --omit=dev` | 0 漏洞 | [npm-audit-production.json](./evidence/v0.6.0/npm-audit-production.json) |
| 全量 `npm audit` | 本次 registry 超时，**未记为通过** | [npm-audit-full-limitation.txt](./evidence/v0.6.0/npm-audit-full-limitation.txt) |
| Deckset 2.1.1 参考导出 | **未完成**：AppleScript `-10004` | [deckset-reference-limitation.txt](./evidence/v0.6.0/deckset-reference-limitation.txt) |

> v0.6.0 使用独立目录、独立本地数据键 `deckup.v0.6.0.*` 与独立便携包。v0.5.2 目录与已发布 Release 未修改。

## 2. 复现命令

```bash
cd versions/v0.6.0
npm test
npm run build

export DECKUP_CHROMIUM_PATH="/path/to/Google Chrome stable"
npx playwright test
npx playwright test --config portable/playwright.portable.config.cjs

cd portable
GO_BIN="/path/to/go" ./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
DECKUP_CHROMIUM_PATH="$DECKUP_CHROMIUM_PATH" node tests/portable-smoke.mjs
```

跨系统安装器测试包：

```bash
cd versions/v0.6.0
installers/scripts/build-all.sh
# 产物在 installers/packages/；Windows/Linux 需按 installers/README.md
# 的测试清单在对应实机执行安装/启动/卸载。
```

Go 验证：

```bash
cd versions/v0.6.0/portable
ROOT_REPO="$(cd ../../.. && pwd)"
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" test -count=1 ./...
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" vet ./...
```

## 3. v0.6.0 图片兼容验证

- **P0 布局/分组/可访问性：** 新增 `src/markdown/mediaV013.test.ts`；覆盖 2.1.1 旧组合、inline 行网格、背景数量分栏、`left`+`right`、混合布局报告、可访问性默认/last-wins/冲突，以及全局命令解析、YAML、全局背景注入与警告。
- **真实浏览器：** 新增 `tests/e2e/media-compat.spec.ts`，验证全局背景在全部页面注入、主题滤镜、inline 网格行数/列数、alpha/corner 生效、左右分栏、无溢出；E2E 夹具在 `tests/fixtures/media-compat/`。
- **百分比语义修正（2026-12-18）：** `src/media/intrinsic.ts` 与 `intrinsic.test.ts` 覆盖 PNG/JPEG/WebP 元数据读取、SVG 尺寸与 72 DPI 回退；`mediaV013.test.ts` 覆盖原始逻辑尺寸、固定布局槽、inline/背景和 fallback；`tests/e2e/media-percent.spec.ts` 的真实浏览器回归覆盖 150 DPI 图片 `right,160%`、inline 50%、背景 50%、`right,300%` 裁切，并在打印/导出阶段与放映者窗口验证同一尺寸和正文 padding。
- **栏内媒体容器（2026-12-18 第二次修正）：** `features.test.ts` 覆盖只有尾部未结束分栏组带 open 标记；新增 `tests/fixtures/columns-media/`（项目自制 3:2 测试图和两页 Markdown）与 `tests/e2e/columns.spec.ts`，验证 3:2 分栏、未修饰图片等于右栏、组高等于内容区高度、整页左右 padding 仍为 84px、栏内 `right` 图片只占所在栏右半幅，并在打印/导出阶段与放映者窗口验证同一几何。
- **栏内自动主题滤镜条件（2026-12-18 第三次修正）：** `columnPlugin` 为列内图片 token 写入 `dsColumnHasText`；`mediaV013.test.ts` 同时验证“只有另一栏有文字 → 图片不加自动主题滤镜”和“图片所在栏有文字 → 自动主题滤镜生效”；`columns.spec.ts` 在真实浏览器中断言回归夹具的栏内背景图片没有 `ds-media--theme-filter` 类。`filtered`、`original` 和显式滤镜的既有测试继续通过。
- **P1 效果：** 单元测试覆盖主题滤镜变量、`filtered`/`original`、预设/函数组合、饱和度覆盖、范围钳制、vignette、全局圆角覆盖；主题变量另由 `themes.test.ts` 验证。
- **本地视觉核对：** 使用项目自制测试图案在本地 Chrome 中检查全局背景、inline 默认/fill/百分比/网格、背景百分比、左右分栏与裁切；百分比修正后的画面存于 [evidence](./evidence/v0.6.0/)；详细近似/限制见 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。
- **真实样张核对（不修改用户文件）：** 在最终构建中复现所有者 `6.2-参数估计-SL.md` 的 `![right,160%]` 页面（`deTank.png` 508×845 @150 DPI）。实测 `data-overflow=false`、正文右 padding 668px、右媒体槽宽 50%、图片 390.109×648.891 CSS px、居中于右半幅；结果记录在 [user-percent-check.txt](./evidence/v0.6.0/user-percent-check.txt)，截图因含用户素材未纳入版本。
- **栏内图片真实样张核对（不修改用户文件）：** 同一课件的 `[.column: width(3)]` 左栏正文 + `[.column: width(2)]` 未写布局图片页面；实测 `data-overflow=false`、分栏组/内容区高度均为 562 CSS px、右栏背景媒体等于右栏（425.594×562 CSS px）、两栏宽 638.4/425.6 CSS px、整页 padding 84px，且右栏图片没有 `ds-media--theme-filter` 类、保持原图（左栏文字不触发右栏自动滤镜）；结果见 [user-column-check.txt](./evidence/v0.6.0/user-column-check.txt)，截图因含用户素材未纳入版本。
- **全局背景调用链：** `parseDeck` → `DeckSettings` → `SlideCanvas`/`analyzeSlide`/`collectRemoteMediaReferences`；远程引用测试验证全局背景会覆盖全部页面。
- **横向自动缩放（2026-12-18 第五次修正）：** `SlideCanvas` 的适配判断现在同时检查内容宽度与每个 `mjx-container` 的内部横向溢出：MathJax display 容器的 `overflow-x: auto` 不会增加外层 `scrollWidth`，因此必须单独检查；MathJax/表格内部溢出时继续缩小，达到 55% 下限仍溢出才保留 `data-overflow` 警告。新增 `tests/fixtures/autoscale-overflow/` 与 `tests/e2e/autoscale-overflow.spec.ts`：实测宽度受限的宽公式收敛到 `--ds-fit=0.7`（无内部溢出、无警告），故意超出下限的公式停在 0.55 且纵向仍可容纳、`data-overflow=true`。可读性下限未改变；详见 [横向适配检查证据](./evidence/v0.6.0/horizontal-fit-check.txt)。
- **可选 55% 以下自动缩放下限（2026-12-18 第六次修正）：** 设置抽屉新增全局开关“允许内容缩小到 55% 以下（最低 30%）”，默认关闭、仅保存在当前浏览器、不写源；开启后整页与分栏适配允许继续缩小到 30%，关闭后恢复 55%。新增 `tests/fixtures/deep-autoscale/` 与 `tests/e2e/deep-autoscale.spec.ts`：默认 55% 时两页均 `data-overflow=true`；开启后第一页收敛至 `--ds-fit=0.45` 且无内部溢出，超限页停在 30% 仍保留警告；设置重载后保持，HTML 导出捕获 0.45/0.3 两档，演讲者窗口通过快照获得同一有效下限。证据见 [深度缩放检查](./evidence/v0.6.0/deep-autoscale-check.txt)。
- **E2E 稳定性加固（2026-12-18）：** 既有的拖放测试在前端挂载前派发事件可能产生竞态，现等待 `.dp-app` 可见；`builds` 布局稳定测试在字体 `document.fonts.ready` 后等待两帧再取初始几何，避免把首次字体加载重排误判为构建步骤重排。产品行为未改变；Web/便携 E2E 均为 38/38。

## 3.5 跨系统轻量安装器与桌面生命周期（2026-12-18 追加）

- 需求 v0.13.0 同日第四次修订的 7.7.1 记录跨系统轻量安装器通道：在 v0.6.0 内追加 Windows x64（NSIS EXE）、macOS Apple Silicon（DMG/PKG）与 Linux x64（DEB/RPM）。不内置浏览器；安装版启动器以 `-X main.desktopDefaultMode=true` 构建，优先用系统 Chrome/Edge/Chromium 的应用窗口打开 `http://127.0.0.1:47831/?desktop=1`；找不到时回退默认浏览器；固定来源和只读服务限制不变。
- 启动器新增 `--desktop`、`--browser`、`--profile-dir`；`--no-open` 继续用于自动化。macOS 标准路径没有 Chrome/Edge 时通过 LaunchServices 的应用名解析尝试 Chrome/Edge/Chromium，再回退默认浏览器。安装版默认使用浏览器正常 profile；验证时使用临时 profile，不触碰用户正常配置。
- 前端 `src/desktopLifecycle.ts` 仅在 `?desktop=1` 时连接 SSE；`src/presentation/presenterUrl.ts` 在演讲者窗口 URL 中保留桌面标记，使主窗口和演讲者窗口都计入生命周期。普通浏览器访问与本版默认便携模式不连接 SSE。
- 服务端仅桌面模式挂载 SSE 端点；最后一个连接断开后约 4 秒（`desktopIdleGrace`）触发本地服务退出；刷新重连会取消待退出计时。Go 测试覆盖仅桌面模式挂载、最后一个连接断开触发、重连取消、app bundle 资源路径和浏览器参数；服务启动/停止与 `--browser` 参数另有 [installers/README.md](../installers/README.md) 中的实机清单。
- 本地验证：Vitest 新增 `desktopLifecycle.test.ts` 与 `session.test.ts` 两项，合计 **177**；Go 测试与 `go vet` 通过。安装版 app 从 `Contents/Resources/web` 提供页面；真实 Chrome 159.0.8154.108 通过 LaunchServices 回退启动应用窗口并建立 SSE，结束 Chrome app 主进程后实测约 5 秒启动器退出；DMG 挂载校验、app 签名、PKG 载荷展开、web/version/许可和 README 检查通过；DMG/PKG 本身未签名，app 仅 ad-hoc 签名。
- 结构/内容检查：Windows 安装器为 NSIS 3.13 Unicode EXE；7-Zip 25.01 列出的内容包含两个启动器 EXE、web 全量、许可/用户说明和 `NSIS-COPYING.txt`，不包含测试夹具/用户样例/node_modules/TypeScript 文件；解包 web 与 `dist/` 对比一致。DEB 版本为 `0.6.0-preview1`，架构 amd64；DEB/RPM 均含 `/opt/decklide`、`/usr/bin/decklide`、`.desktop`、图标与文档，DEB 的 web 与 `dist/` 对比一致。
- **平台结果：** Windows x64 由所有者手工测试并反馈基本达到要求（2026-12-18，未附逐项清单/具体浏览器版本）；Linux x64 的安装、启动、FSA、放映/导出、窗口关闭生命周期与卸载尚未在对应系统实机执行。AppImage 本轮未生成；签名/公证仍未完成，因此不构成 Windows/Linux 正式平台验收通过。
- **第五、六次修订后的产物重建：** v0.13.0 第五次修订（宽度感知适配）与第六次修订（55% 以下可选自动缩放下限）后，重新运行了 `npm run build`、Web/便携 E2E、便携打包与全部跨系统安装器构建；安装器 web 载荷逐字节对比 `dist/`，macOS 安装包再次验证 DMG 挂载/app 签名与 Chrome 应用窗口/SSE 生命周期。Windows/Linux 仍只有构建、结构/内容检查，没有对应系统实机运行。
- **公开预览前最终打包（2026-12-18）：** 为随公开预览发布，将安装器与便携包内嵌说明从“本地测试”改为“公开预览”后再次重建；应用 Web 代码未变，安装器 Web 载荷与 `dist/` 逐字节一致，DMG/PKG 与便携 ZIP 校验值更新；macOS 安装版在最终 DMG 上重新验证 Chrome 应用窗口/SSE 与关闭退出，Windows x64 记录所有者手工反馈，Linux x64 仍待实机验证。

## 4. 未覆盖与限制

- **Deckset 参考自动化：** 本机 Deckset 2.1.1 的 AppleScript 文档操作/导出返回 `-10004`；`DecksetRenderWorker` 直接调用返回 `signatureInvalid`。整体参考验证台账见 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。
- **P1/P0 注释与回退语义：** 主题滤镜视觉效果、滤镜固定顺序和多预设组合、全局背景 alt/附加选项/覆盖顺序、GIF/SVG/视频圆角例外，以及无 DPI 数据和文字行内 inline 百分比的回退行为等仍待参考输出确认。百分比基准本身已由所有者真实样张与官方 2.1.1 截图确认并修正。分栏内 `left`/`right`/百分比/`fit`/`fill`、显式 `[.end-columns]` 组与栏内脚注的精确参考布局也仍待确认；本轮只直接确认了未修饰图片在未结束栏组中铺满所在栏。
- **安装器平台验收仍开放：** Windows x64 已获所有者手工测试反馈基本达到要求，但未附逐项清单/具体浏览器版本，正式平台验收尚未完成；Linux x64 安装器尚未实机运行、安装或卸载；AppImage 本轮未生成；签名/公证仍未完成。已实测的主机范围是 macOS arm64 上安装版 app 的 Chrome 应用窗口与 SSE 生命周期。
- **PDF 图片与需求 v0.14.0：** 需求 v0.14.0 已将本地 PDF 第一页作为图片源列为 P0（FR-22），但 v0.6.0 不实现 PDF；所有者已确认只显示第一页，后续页和页码选择不属于需求。本机 Deckset 2.1.1 自动检查能把 `.pdf` 识别为 `image` 元素，却无法完成 PDF asset 准备（同目录 PNG 正常）；渲染质量及与图片选项的组合仍需有效样例复核，详见 [需求 v0.14.0](../../../deckset-web-requirements-prompt-v0.14.0.md)。
- **其他延期：** Firefox/Safari、签名/公证、真实 FSA 权限撤销/重授、目录选择器、系统 PDF 字体嵌入、R2 首次写入/低端性能等继续延期；便携包其他平台二进制可交叉编译但没有实机验证。
- **审计：** 全量 npm audit 本次因 registry 超时未返回，发布前需重跑。
- **发布：** 本版已作为 v0.6.0 公开预览（GitHub Pre-release）发布；Windows/Linux 的正式平台验收与本版发布状态分开记录。
- **范围：** `logo`、暂停页/富页脚图片、图片文件类型矩阵不在本轮范围。

## 5. 证据位置

- [v0.6.0 证据目录](./evidence/v0.6.0/README.md)
- [v0.6.0 图片兼容报告](./IMAGE-COMPATIBILITY.md)
- [可选深度缩放检查](./evidence/v0.6.0/deep-autoscale-check.txt)
- [v0.6.0 需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- [v0.6.0 需求基线记录](./REQUIREMENTS-BASELINE.md)
- [Gate 0 状态](../../../gate0/GATE0-DECISIONS.md)
- [跨系统安装器测试说明](../installers/README.md)
- [安装器测试证据](./evidence/v0.6.0/installers/)
