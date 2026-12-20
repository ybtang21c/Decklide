# 验证记录 — Decklide v0.7.0（公开预览）

**运行环境：** macOS 26.6.2 / 25G83（Apple Silicon）；Node.js 24.13.0；npm 11.21.3；Go 1.27.4；Playwright 1.66.0；Vitest 5.1.2；Google Chrome 稳定版 **159.0.8154.108**；安装器打包使用 NSIS 3.13、nfpm、7-Zip 25.01。  
**结论：** v0.7.0 在 v0.6.1 的基础上实现 FR-22 本地 PDF 第一页（P0）和 FR-23 演示可靠性（P1），完整需求基线为 **v0.15.0**。标准 Web/PWA、便携包、便携包 E2E、Go 测试/vet、便携冒烟、macOS 安装版以及依赖审计通过；Windows/Linux 安装器和便携启动器只完成构建/内容/结构检查，**尚未在对应实机安装/运行**。所有者此前在 Chrome 手工试用的是 FR-23 阶段（PDF 补齐前）的 Web 候选，未附逐项清单；PDF/FR-23 的最终候选逐项人工验收、AC-40–AC-43、Gate 0 与完整 P0-B/P0 仍未关闭。v0.7.0 已作为 GitHub Pre-release `v0.7.0-preview` 发布（2026-12-20）。

## 1. 最终结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Vitest 单元测试 | **202 / 202 通过**（20 个测试文件；相对 v0.6.1 新增 FR-23 11 项 + PDF 12 项） | [unit-tests.log](./evidence/v0.7.0/unit-tests.log) |
| `npm run build`（TypeScript + Vite + PWA） | 通过；**706** 个 PWA 预缓存条目 | [build.log](./evidence/v0.7.0/build.log) |
| 标准 Web E2E（真实 Chrome 159） | **53 / 53 通过** | [e2e-standard.txt](./evidence/v0.7.0/e2e-standard.txt) |
| 便携包 E2E（同一套 53 项，针对便携包服务） | **53 / 53 通过** | [portable-e2e-real-chrome-stable-159.log](./evidence/v0.7.0/portable-e2e-real-chrome-stable-159.log) |
| Go 单元测试 / `go vet` | 通过；`go vet` 无输出 | [portable-go-test.log](./evidence/v0.7.0/portable-go-test.log)、[portable-go-vet.log](./evidence/v0.7.0/portable-go-vet.log) |
| 便携包构建与 ZIP | 六个平台的启动器构建通过；macOS arm64 包构建、ZIP 校验、774 个 ZIP 条目、22 个示例文件（两层副本）、中文名 UTF-8 标志正确 | [portable-launchers-build.log](./evidence/v0.7.0/portable-launchers-build.log)、[portable-package.log](./evidence/v0.7.0/portable-package.log)、[manifest](./evidence/v0.7.0/portable-package-manifest.txt) |
| 便携包全新配置/外网阻断冒烟 | 通过；含内置示例 23/37、PDF 首页 4096×2304、MathJax、视频、主题持久化、自动打开探针；无外部网络请求 | [portable-smoke JSON](./evidence/v0.7.0/portable-smoke-real-chrome-stable-159.json) |
| 内置示例全页扫描 | 01 23 页、02 37 页；0 溢出、0 占位、0 页面错误；02 PDF 1 张；预检 19 个本地资源、1 个本地 PDF、0 条兼容性提示；文件夹句柄与目录输入回退路径均通过 | [built-in-example-validation.txt](./evidence/v0.7.0/built-in-example-validation.txt) |
| 示例/源文件副本 | 22 个文件；源码、dist、便携包、ZIP、macOS、Windows、DEB、RPM 中全部一致 | [example-copy-validation.txt](./evidence/v0.7.0/example-copy-validation.txt) |
| macOS arm64 安装器 | DMG 校验/挂载，app ad-hoc 签名，PKG 展开；版本/示例/载荷检查通过；README 与第三方声明为 v0.7.0 | [installer-validation.txt](./evidence/v0.7.0/installers/installer-validation.txt) |
| 安装版 DMG 运行 | 从只读 DMG 启动；health = 0.7.0 / 0.7.0-preview / 0.15.0；内置示例 23/37 页；PDF 首页渲染；关闭唯一桌面页后约 3.6 秒退出 | [installer-macos-example-lifecycle.log](./evidence/v0.7.0/installers/installer-macos-example-lifecycle.log) |
| 跨系统安装器（Windows/Linux） | 五个安装器全部构建；NSIS 7-Zip 743 条目、DEB/RPM 载荷、版本/示例/许可检查通过；Windows/Linux **未实机** | [installer-validation.txt](./evidence/v0.7.0/installers/installer-validation.txt)、[artifacts SHA-256](./evidence/v0.7.0/installers/installer-artifacts-sha256.txt) |
| `npm audit --omit=dev` | 0 漏洞（46 个生产依赖，含 `pdfjs-dist`） | [npm-audit-production.json](./evidence/v0.7.0/npm-audit-production.json) |
| 全量 `npm audit` | 4 moderate / 0 high / 0 critical，全部在构建期 PWA 插件链（glob/minimatch/workbox-build/vite-plugin-pwa） | [npm-audit-full.json](./evidence/v0.7.0/npm-audit-full.json) |
| 依赖与许可 | PDF.js 6.5.438 Apache-2.0、CMap/Foxit/ICC/Arimo 文本及本地数据随包；无 GPL Liberation 字体 | [第三方声明](./THIRD_PARTY_NOTICES.md) |

> v0.7.0 使用 `deckup.v0.7.0.*` 浏览器本地数据命名空间；不迁移 v0.6.1 及更早版本的主题、设置、字体或工作区记录。以上是 v0.7.0 公开发布前的完整重跑结果；v0.7.0 已发布为 GitHub Pre-release `v0.7.0-preview`，v0.6.1 为上一版公开预览；发布后核对记录保存在项目发布记录中。

## 2. 复现命令

```bash
cd versions/v0.7.0
npm ci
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

Go 与安装器：

```bash
cd versions/v0.7.0/portable
ROOT_REPO="$(cd ../../.. && pwd)"
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" test -count=1 ./...
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" vet ./...

cd ..
installers/scripts/build-all.sh
# macOS DMG/PKG 需要 hdiutil 的磁盘设备权限（DSH 工作区沙箱中需更宽文件权限）
```

安装器包与校验和：

```bash
cd versions/v0.7.0/installers/packages
shasum -a 256 -c SHA256SUMS.txt
```

## 3. v0.7.0 新增验证

### 3.1 FR-22 本地 PDF 第一页

- **新增代码：** `src/pdf/`（来源分类、类型、渲染器）、`src/files/fsAccess.ts` 的 PDF 资产分支、`mediaPlugin` 的 PDF/远程拒绝/失败占位、`remote/references.ts` 与 `preflight.ts` 的 PDF 引用和检查、设置/导出的 PDF 状态、演讲者快照与失败传播。
- **单元：** 新增 12 项，覆盖文件大小上限（读取前拒绝）、来源分类、媒体成功/失败/远程拒绝/缺失分支、PDF 引用收集、预检、示例文件清单。
- **E2E 新增 8 项：**
  - `tests/e2e/pdf.spec.ts`：首屏尺寸/CropBox+旋转/透明/嵌入与标准字体、多页信息、与同尺寸 PNG 对照、错误/预检；以及网格/单页/放映/演讲者/构建步骤一致性。
  - `tests/e2e/pdf-options.spec.ts`：`left`/`right`/`fit`/`fill`、媒体组、显式可访问性意图。
  - `tests/e2e/pdf-errors.spec.ts`：加密、损坏、无页、超限页尺寸/页数、缺失、远程 PDF；预检、远程无请求、演讲者/导出一致性。
  - `tests/e2e/pdf-security.spec.ts`：PDF 中的 JS/自动动作/链接/表单/附件静态化，不产生交互控件，不进入导出事件。
  - `tests/e2e/pdf-refresh.spec.ts`：外部修改 PDF 后的自动刷新、读取失败、选择/滚动保持、源 Markdown 字节不变。
  - `tests/e2e/pdf-export.spec.ts`：HTML ZIP 嵌入 PDF 首页 PNG（不嵌入源 PDF）、离线播放器、打印/PDF 使用同一首帧。
  - `tests/e2e/pwa.spec.ts`：断网刷新后的 PDF 首页离线渲染。
  - `tests/e2e/bundled-example.spec.ts` 追加内置示例 PDF 页检查（含首帧不被裁剪的几何检查）。
- **夹具：** `tests/fixtures/pdf/{layout,options,errors,security}/` 全部为项目自制；未使用用户提供的参考 PDF 或课程素材。详细性质见 `tests/fixtures/pdf/README.md`。
- **证据：** [PDF 内置示例截图](./evidence/v0.7.0/pdf-built-in-example.png)、[PDF 夹具网格](./evidence/v0.7.0/pdf-layout-fixtures.png)、[FR-22 实现记录](./FR-22.md) 与上表测试日志。

### 3.2 FR-23 演示可靠性

- **新增 6 项 E2E：** 多屏自动演讲者/屏幕唤醒/最后一页不结束/结束关闭；权限拒绝回退手动；Wake Lock 不可用提示；设置默认开启、关闭后持久化并抑制自动打开；关闭主窗口时关闭演讲者窗口；`real-window-management.spec.ts` 用真实 Chromium Window Management API 和两块虚拟屏幕验证。
- **既有真实环境证据：** [real-window-management.txt](./evidence/v0.7.0/real-window-management.txt)（观众在 Left、演讲者在 Right）；[wake-lock-pmset.txt](./evidence/v0.7.0/wake-lock-pmset.txt)（Chrome 持有 `NoDisplaySleepAssertion "Blink Wake Lock"`）；[设置截图](./evidence/v0.7.0/settings-auto-presenter.png)。
- **所有者手工反馈：** 2026-12-20 在 Chrome 试用过 FR-23 阶段的 v0.7.0 Web 候选并反馈“测试结果没问题”，未附逐项清单；该次试用发生在 PDF 补齐之前。安装版/跨平台/长期屏保与最终候选逐项验收仍待完成。详见 [FR-23](./FR-23.md)。

### 3.3 内置示例与交付包

- 内置示例 01 = 23 页、02 = 37 页（第 33 页为项目自制的 2 页 PDF 首页），共 19 个本地资源；02 的无句柄/句柄路径均显示 1 个本地 PDF，页数 2、仅显示第 1 页；0 条兼容性提示、0 页错误。
- 使用 OPFS-backed File System Access 目录句柄打开源码 `slides/`：两层文档选择、无“自动刷新不可用”提示、全部页面无溢出、PDF 渲染；源文件哈希不变。使用 `webkitdirectory` 回退时出现预期的“自动刷新不可用”同步提示，不视为文档告警。
- 10 张示例截图按 v0.7.0 重新生成（1440×900）；示例目录 22 个文件，含 PDF、原创 SVG/MP4/GIF/截图。`example-copy-validation.txt` 核对 dist、便携、ZIP、macOS、Windows、DEB、RPM 共 15 处副本均一致。
- PWA 预缓存加入 `pdf` glob 后，示例 PDF 与 PDF.js worker/标准字体/ICC 可离线读取；当前构建 706 项。

### 3.4 安装器

- 五个安装器最终重建；macOS app 内/安装目录和 `web/` 内各有 22 个示例文件；DMG、PKG、NSIS、DEB、RPM 均完成结构/内容检查；五个 `.sha256` 与 `installers/packages/SHA256SUMS.txt` 全部通过 `shasum -a 256 -c`。
- macOS：DMG `hdiutil verify` 有效；app ad-hoc 签名通过；PKG 展开包含 app；`Info.plist` 版本 0.7.0；`web/index.html` 与 `dist/index.html` SHA-256 一致；从只读 DMG 启动安装版 app 后 health 返回 0.7.0 / 0.7.0-preview / 0.15.0，内置示例 23/37、PDF 首页，关闭唯一桌面页后约 3.6 秒退出。独立的真实 Chrome 应用窗口/LaunchServices 回退矩阵未在本版重跑，保留 v0.6.0 的验证记录。
- Windows/Linux：只完成构建、结构和内容检查；**v0.7.0 未在对应系统安装/运行**。上一版 v0.6.0 的 Windows 手工反馈不自动等于 v0.7.0 验收。

### 3.5 依赖与审计

- v0.7.0 新增 `pdfjs-dist` 6.5.438（Apache-2.0）；npm 审计统计口径下为 46 个生产依赖（含可选依赖），生产审计 0 漏洞；全量审计 4 个 moderate 仍在构建期 PWA 插件链，不进入浏览器运行时。审计结果日期 2026-12-20，JSON 见上表。

## 4. 继承验证

v0.7.0 不改变 v0.6.1 的图片兼容、主题 schema、构建、导出与工作区读取核心；在 v0.7.0 于 2026-12-20 重新执行了全部 Vitest、标准 E2E、便携 E2E、Go 测试/vet、便携冒烟与安装器验证，观察到 202/202、53/53、53/53 全部通过。v0.6.1/v0.6.0 的详细功能验证与 Deckset 参考缺口见 [v0.6.1 验证记录](../../v0.6.1/docs/TESTING.md) 和 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。

## 5. 未覆盖与限制

- **PDF：** 仅本地第一页；不包含远程 PDF、页码选择/后续页、PDF 文本搜索/选择/矢量语义、内部链接/表单交互、PDF/UA-2；`useWasm: false` 禁用可选 WebAssembly/QuickJS 路径，依赖这些解码器的内容可能显示失败占位；尚未完成 Deckset PDF 参考输出与所有真实 PDF 样本。
- **人工与平台：** 所有者未对 PDF Web 候选逐项验收；安装版/packaged copy 仅在 macOS arm64 上实跑；Windows x64/Linux x64 未实机；Edge/Firefox/Safari 未做全量验证；签名/公证、自动更新器、Gate 0、完整 P0-B/P0 与 AC-40–AC-43 未关闭。
- **审计：** 全量 4 个构建期 moderate 尚未升级；本轮未新增对 PWA 构建链的修复。
- **视觉参考：** 示例 10 张截图是当前示例的截图，不代替完整视觉回归；Deckset 2.1.1 的图片参考缺口继承 v0.6.0。
- **文档/发布：** v0.7.0 已发布为 GitHub Pre-release `v0.7.0-preview`；公开仓库与源码归档随该 Release 提供，发布后一致性核对见项目发布记录。

## 6. 证据位置

- [v0.7.0 证据目录](./evidence/v0.7.0/README.md)
- [内置示例全页验证](./evidence/v0.7.0/built-in-example-validation.txt)
- [示例副本验证](./evidence/v0.7.0/example-copy-validation.txt)
- [安装器验证汇总](./evidence/v0.7.0/installers/installer-validation.txt)
- [安装版 DMG 运行记录](./evidence/v0.7.0/installers/installer-macos-example-lifecycle.log)
- [PDF.js 与许可声明](./THIRD_PARTY_NOTICES.md)
- [FR-22 实现记录](./FR-22.md)、[FR-23 实现记录](./FR-23.md)
- [需求基线记录](./REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- [v0.6.1 验证记录](../../v0.6.1/docs/TESTING.md)
- [Gate 0 状态](../../../gate0/GATE0-DECISIONS.md)
