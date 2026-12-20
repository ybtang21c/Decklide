# Decklide v0.7.0 — 本地 PDF 与演示可靠性（公开预览）

**应用版本：** v0.7.0（公开预览）  
**启动器源码版本：** `0.7.0-preview`  
**完整需求基线：** **v0.15.0**（v0.14.0 的 FR-22 本地 PDF 第一页 P0 与 v0.15.0 的 FR-23 演示可靠性 P1）  
**日期：** 2026-12-20  
**本地数据：** 新命名空间 `deckup.v0.7.0.*`；不迁移 v0.6.1 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`  
**发布：** GitHub Pre-release [Decklide v0.7.0 预览](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview)

> **状态：** 本版已作为 **未签名预览/Pre-release**（`v0.7.0-preview`）发布。应用源码、测试、Web 构建、便携包、五个安装器与源码归档随发布提供；自动化（Vitest 202/202、标准/便携 E2E 各 53/53、Go 测试/vet、便携冒烟）与 macOS arm64 安装版运行验证通过。Windows x64 / Linux x64 安装包和便携启动器只完成构建/结构/内容检查，未在对应实机运行。所有者于 2026-12-20 在 Chrome 中手工试用过 **FR-23 阶段（PDF 补齐前）** 的 Web 候选并反馈“测试结果没问题”（未附逐项清单）；最终候选/PDF 逐项人工验收、安装版跨平台、真实双屏/≥10 分钟系统屏保与 Deckset PDF 参考仍待补。上一版公开预览是 [v0.6.1](../v0.6.1/README.md)。

## 本版范围

### FR-22 本地 PDF 第一页（P0）

- 本地 `.pdf` 可通过现有图片语法被当作图片源；沿用布局、尺寸、百分比、`left`/`right`、背景、`fit`/`fill`、媒体组、分栏、滤镜与 `alt(...)`/可访问性意图。不新增 PDF 命令或页码语法。
- 只显示第 1 页；使用 CropBox（无则 MediaBox）、页面旋转、透明背景和 72 dpi 逻辑尺寸；多页不视为错误，页数只在设置/兼容性报告中作为信息显示。不提供页码选择/后续页。
- 仅支持本地文件；远程 PDF 始终拒绝且不进入远程缓存，即使开启远程图片。
- 嵌入字体、标准 14 字体、CMap/Foxit/ICC/Arimo 等数据随应用离线提供；本机字体禁用。
- 静态图片语义：不执行 PDF JavaScript、自动动作、表单、附件、外部资源或自动播放；PDF 内部链接/表单/注释不会成为交互 DOM。
- 网格、单页、放映、演讲者、构建步骤、HTML/PDF 导出、离线预检和 PWA 离线均使用同一首页栅格图；刷新时只重读/重渲染变化的 PDF，失败/缺失有可见占位。
- 限制：文件 ≤50 MiB、页数 ≤2000、页面任一边 ≤14400 pt、嵌入图像 ≤40 MP、并发 2、单页超时 20 秒；以 4096 px 长边为 4K/打印基线，按当前屏幕/DPR 自适应到最多 6144 px 长边、24 MP 总像素。
- 实现、安全边界与测试详见 [FR-22 实现记录](./docs/FR-22.md)。

### FR-23 演示可靠性（P1）

- 放映期间保持屏幕唤醒；隐藏后重新可见仍放映时重新获取；结束/卸载时释放；API 不可用或被拒不阻塞放映。
- Chrome/Edge 在支持 Window Management API 且获授权时，多显示器默认自动打开演讲者视图；默认观众在内部屏时移到外接屏，演讲者在内部屏；不满足条件时回退手动 `P`/按钮。
- `Esc`、结束按钮、演讲者结束命令或主窗口关闭时关闭演讲者窗口；浏览器拒绝 `window.close()` 时保留结束页回退；最后一页/最后构建步骤不自动结束。
- 设置“多屏时自动打开演讲者视图”默认开启，保存在当前浏览器；不写 Markdown，不修改系统屏保/电源设置。

详见 [FR-23 实现记录](./docs/FR-23.md)。

### 继承与配套

- 继承 v0.6.x 的 Deckset 2.1.1 图片兼容、DPI 百分比、栏内媒体、自动主题滤镜、宽度感知自动缩放、55% 以下可选下限、FR-15 便携包、FR-16 远程图片离线准备、主题/字体、构建、导出与 PWA。
- 内置示例：01 `01-快速开始.md` 23 页、02 `02-命令与版式地图.md` 37 页（新增第 33 页项目自制 2 页 PDF 首页），共 19 个本地资源、22 个示例源文件；10 张 1440×900 截图按 v0.7.0 重新生成。PDF 资源进入 PWA 预缓存，最终生产构建 706 个预缓存条目。
- 本地数据切换到 `deckup.v0.7.0.*`，不迁移 v0.6.1 及更早数据。
- 第三方声明新增 PDF.js 6.5.438（Apache-2.0）、PDF.js 离线数据与 Arimo 替代字体说明；当前生产依赖审计 0 漏洞，全量审计 4 个构建期 moderate。

## 验证摘要

- Vitest **202/202**（20 个测试文件；相对 v0.6.1 新增 PDF 12 项与 FR-23 11 项）。
- 真实 Chrome stable 159 标准 Web E2E **53/53**；同一套 53 项便携包 E2E **53/53**。
- Go 测试与 `go vet` 通过；便携全新配置/外网阻断冒烟通过（含内置示例 23/37、PDF 首页、媒体、MathJax、主题持久化）；生产构建 706 项。
- 内置示例 60 页全页检查：0 溢出、0 占位、0 页面错误；文件夹句柄与目录输入回退均通过；02 显示 19 个本地资源/1 个 2 页本地 PDF，0 条兼容性提示。
- 便携包（22 个示例文件，774 个 ZIP 条目，UTF-8 中文路径验证）与五个安装器（DMG/PKG/NSIS/DEB/RPM）构建；shell 校验与 `SHA256SUMS.txt` 通过；示例副本 15 处 SHA-256 一致。
- macOS arm64 安装版从只读 DMG 启动：`/_deckup/health` = 0.7.0 / 0.7.0-preview / 0.15.0；内置示例 23/37、PDF 首页；关闭唯一桌面页后约 3.6 秒退出。
- 源码归档解压后 `npm ci`、`npm test`(202) 与 `npm run build`(706) 通过。
- 所有者 FR-23 阶段手工反馈见上；该反馈不覆盖 PDF，也不等同于 AC-40–AC-43 逐项验收。
- 完整记录、限制与证据：[验证记录](./docs/TESTING.md)、[证据目录](./docs/evidence/v0.7.0/README.md)。

## Release 资产

随 GitHub Pre-release `v0.7.0-preview` 提供：

- Windows x64：`Decklide-0.7.0-preview-windows-x64-setup.exe`
- macOS arm64：`Decklide-0.7.0-preview-macos-arm64.dmg`、`Decklide-0.7.0-preview-macos-arm64.pkg`
- Linux x64：`Decklide-0.7.0-preview-linux-x64.deb`、`Decklide-0.7.0-preview-linux-x64.rpm`
- macOS arm64 便携包：`decklide-portable_0.7.0-preview_darwin_arm64.zip`
- 源码归档：`decklide-v0.7.0-preview-source.tar.gz`
- 各资产的 `.sha256` 与 `Decklide-v0.7.0-preview-SHA256SUMS.txt`

下载请使用 [GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview)。安装器/便携包为未签名预览；Windows x64/Linux x64 未在实机运行。许可证与第三方声明见根目录 `LICENSE`/`NOTICE`、[第三方声明](./docs/THIRD_PARTY_NOTICES.md) 与 `public/licenses/`。

## 尚未关闭的验收项

1. **FR-22/AC-40/FIX-18：** 所有者逐项人工验收；Deckset 2.1.1 PDF asset 参考；更多真实 PDF/字体/扫描/加密样本；远程 PDF、后续页/页码、文本搜索/选择、矢量保真、内部链接/表单交互等后续范围。`useWasm: false` 下依赖 PDF.js 可选 WebAssembly/QuickJS 的内容缺口按失败占位处理。
2. **FR-23/AC-41–AC-43/FIX-19：** 安装版与跨平台真实运行；Windows/Linux 与首选浏览器实机；真实双显示器首次权限提示/分配；≥10 分钟无操作系统屏保/显示休眠；Firefox/Safari 手动回退；拒绝 `window.close()` 的真实场景。
3. **平台：** 安装版与便携包在 Windows x64/Linux x64 的实机安装、启动、卸载；签名/公证；自动更新器；Gate 0、完整 P0-B/P0 与正式平台验收。
4. **格式/参考：** 3.6.5.6 的其余 Deckset 参考输出、PDF 与图片选项组合的参考质量；示例截图不代替完整视觉回归。

## 复现

```bash
cd versions/v0.7.0
npm ci
npm test
npm run build
export DECKUP_CHROMIUM_PATH="/path/to/Google Chrome stable"
npx playwright test
npx playwright test --config portable/playwright.portable.config.cjs
```

便携包/安装器的构建与检查命令见 [portable/README.md](./portable/README.md) 与 [installers/README.md](./installers/README.md)。

## 相关记录

- [需求 v0.15.0](../../deckset-web-requirements-prompt-v0.15.0.md)、[需求 v0.14.0](../../deckset-web-requirements-prompt-v0.14.0.md)
- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [FR-22 实现记录](./docs/FR-22.md)、[FR-23 实现记录](./docs/FR-23.md)
- [验证记录](./docs/TESTING.md)、[v0.7.0 证据](./docs/evidence/v0.7.0/README.md)
- [内置示例源码与说明](./public/examples/decklide-tour/README.md)
- [跨系统轻量安装器](./installers/README.md)、[便携包](./portable/README.md)
- [第三方声明](./docs/THIRD_PARTY_NOTICES.md)、[图片兼容报告](./docs/IMAGE-COMPATIBILITY.md)
- 上一版公开预览：[v0.6.1](../v0.6.1/README.md)
- [v0.7.0-preview GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.7.0-preview)
