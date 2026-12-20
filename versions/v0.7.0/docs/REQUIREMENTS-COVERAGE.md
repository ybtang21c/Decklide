# 需求覆盖矩阵 — Decklide v0.7.0 / 需求 v0.15.0

**需求基线：** [v0.15.0](../../../deckset-web-requirements-prompt-v0.15.0.md)（2026-12-20 确认）  
**应用版本：** 0.7.0  
**结论：** v0.7.0 在继承 v0.6.x 功能的基础上实现 FR-22 本地 PDF 第一页（P0）和 FR-23 演示可靠性（P1），因此本版完整需求基线为 v0.15.0。自动化覆盖见下表；**尚未完成 AC-40–AC-43 的全部人工验收、安装版/跨平台验收和 Deckset PDF 参考输出比对**，不宣称完整 AC/DoD 或 Gate 0/P0-B 通过。

状态图例：**自动通过** = 实现存在且有自动化断言并在 v0.7.0 最终验证通过；**部分/待人工** = 自动化有覆盖但正式人工/平台验收未完成；**待参考** = 存在参考输出缺口；**范围外** = 按所有者决定不纳入当前 P0。

## 1. FR-22 本地 PDF 第一页（P0；AC-40、FIX-18）

| 需求条目 | 状态 | 实现与证据 |
| --- | --- | --- |
| 3.6.5.7 / 4.22 本地 `.pdf` 作为图片源，沿用图片语法、布局、尺寸、百分比、媒体组、分栏、滤镜与可访问性意图 | 自动通过 | `src/pdf/source.ts`、`src/pdf/renderPdf.ts`、`src/markdown/mediaPlugin.ts`、`src/files/fsAccess.ts`；`src/markdown/mediaPdf.test.ts`、`src/pdf/source.test.ts`；E2E `pdf.spec.ts`、`pdf-options.spec.ts`；内置示例 02 第 33 页 |
| 仅支持本地 PDF；远程 PDF 始终拒绝、不请求、不进入远程缓存（即使允许远程图片） | 自动通过 | `pdf-errors.spec.ts` 断言 `example.invalid` 无请求；`src/remote/references.test.ts`/`preflight.test.ts`；设置中本地 PDF 计数；远程分支显示“PDF 仅支持本地文件” |
| 只渲染第 1 页；多页不是错误，页数可作信息记录；不提供页码选择/后续页 | 自动通过 | `multipage.pdf`（3 页，仅浅蓝首页显色）；`pdf.spec.ts` 验证仅第一页；设置/导出/预检显示“2 页”“仅显示第 1 页”；`pdf-refresh.spec.ts` 观察多页 PDF 刷新后仍只显示首页 |
| 可见页面使用 CropBox（无则 MediaBox）、页面旋转与透明背景；72 dpi 逻辑尺寸 | 自动通过 | `crop-rotate.pdf` 320×240 CropBox + `/Rotate 90` 验证 240×320 pt；`transparent.pdf` alpha 0 验证；PDF.js 内嵌字体与透明背景渲染实现（`src/pdf/renderPdf.ts`） |
| 字体：嵌入字体、标准 14 字体与本地字体数据；不依赖设备字体/网络 | 自动通过 | `embedded-font.pdf` 与 `standard-fonts.pdf`；Arimo OFL 静态字体替代 Liberation；`pdf.spec.ts` 可见像素断言；`public/pdfjs/` 打包 CMap/标准字体/ICC |
| 限制：文件 ≤50 MiB、页数 ≤2000、页面任一边 ≤14400 pt、嵌入图像 ≤40 MP、并发 2、超时 20 s | 自动通过（分项） | `tests/fixtures/pdf/errors/` 的加密、损坏、0 页、超限页尺寸/页数；`src/pdf/renderPdf.test.ts` 文件大小拒绝；`src/pdf/renderPdf.ts` 常量；超时/并发按实现和运行行为覆盖，所有者可继续补充真实大文件样本 |
| 失败路径可见且不破坏网格/单页/演讲者/导出；加密、损坏、无页、超限、缺失等分类 | 自动通过 | `pdf-errors.spec.ts`（错误占位、预检、演讲者与导出警告）；`MEDIA_PDF_*` 代码；`src/remote/preflight.test.ts`；缺失本地 PDF 与失败 PDF 分开统计 |
| 外部刷新、选择和滚动保持；PDF 文件修改后重渲染；读取失败恢复 | 自动通过 | `pdf-refresh.spec.ts` 使用 OPFS/FSA 目录句柄、外部修改 PDF、单文件/多文件关联；无句柄路径保留手动重新载入 |
| 网格、单页、放映、演讲者、构建步骤使用同一首页静态图 | 自动通过 | `pdf.spec.ts` 第二用例；`SlideCanvas`/`PresenterApp`/`PresentationSnapshot` 共用解析；`pdf-export.spec.ts` 离线播放器与打印/PDF 导出 |
| PDF 脚本、自动动作、链接、表单、附件、嵌入对象不执行/不成为交互 DOM；不引入外部资源 | 自动通过 | `active-content.pdf` 夹具 + `pdf-security.spec.ts`；`AnnotationMode.ENABLE` 仅静态渲染，不建立 annotation layer；`useWasm: false`、`useSystemFonts: false`；导出不带事件；仅可作为静态外观显示 |
| 导出：HTML ZIP 携带渲染 PNG 而非源 PDF；失败 PDF 保留占位；许可证齐全 | 自动通过 | `pdf-export.spec.ts`、`tests/e2e/export.spec.ts`；导出 ZIP 中不含源 PDF；`PDFJS-*`/Arimo 许可证在 `licenses/` |
| PWA 离线可用，PDF worker/资产与新示例 PDF 进入预缓存 | 自动通过 | `pwa.spec.ts` 断网刷新后 PDF 首页；`vite.config.ts` 的 glob 含 `pdf`；706 个预缓存条目 |
| AC-40 / FIX-18 的正式人工验收与 Deckset 2.1.1 PDF 参考质量 | 部分/待人工、待参考 | 所有者尚未对 PDF Web 候选逐项验收；本机 Deckset 自动参考导出仍受权限限制；[FR-22](./FR-22.md) 与 [图片兼容报告](./IMAGE-COMPATIBILITY.md) 保留缺口 |
| 远程 PDF、后续页/页码选择、矢量保真、PDF 文本搜索/选择/复制、内部链接/表单交互、PDF/UA-2 | 范围外 | 当前 P0 范围之外；PDF 只作为静态第一页图片 |

## 2. FR-23 演示可靠性（P1；AC-41–AC-43、FIX-19）

| 需求条目 | 状态 | 实现与证据 |
| --- | --- | --- |
| 放映期间保持屏幕唤醒，失败不阻塞并提示；隐藏/恢复/结束生命周期 | 自动通过 | `src/presentation/wakeLock.ts`、`presentation-reliability.spec.ts`；真实 macOS `NoDisplaySleepAssertion "Blink Wake Lock"` 记录见 [wake-lock-pmset.txt](./evidence/v0.7.0/wake-lock-pmset.txt) |
| Chrome/Edge 多显示器授权时默认自动打开演讲者窗口，单屏/权限拒绝/API 不可用回退手动 | 自动通过与真实 API 验证 | `presentation-reliability.spec.ts`、`real-window-management.spec.ts`、[real-window-management.txt](./evidence/v0.7.0/real-window-management.txt) |
| 设置“多屏时自动打开演讲者视图”默认开启、可关闭并持久化；说明/辅助名称 | 自动通过 | `src/components/SettingsPanel.tsx`、`src/App.tsx`；`presentation-reliability.spec.ts` |
| 正常结束时自动关闭演讲者窗口；主窗口关闭也会处理 | 自动通过 | 展示结束/演讲者关闭路径；`presentation-reliability.spec.ts`；由 `src/App.tsx`/`PresenterApp.tsx` 实现 |
| 最后页/最后构建步骤不自动结束；不计入离线 HTML 播放器 | 自动通过 | 现有 builds/presenter 用例与实现；范围说明见 [FR-23](./FR-23.md) |
| AC-41–AC-43 / FIX-19 的正式安装版与真实跨平台验收 | 部分/待人工 | 所有者此前只在 Chrome 中试用过 FR-23 Web 候选并反馈正常（未附逐项清单）；安装版与 Windows/Linux/长期屏保/首次双屏授权待补 |

## 3. 版本、示例与交付

| 项目 | 状态 | 证据 |
| --- | --- | --- |
| v0.7.0 独立版本目录、应用 0.7.0 / 启动器 0.7.0-preview / 基线 0.15.0 | 自动通过 | `package.json`、`public/version.json`、`src/appInfo.ts`、`portable/VERSION`；不修改 v0.6.1 目录/Release |
| 本地数据命名空间 `deckup.v0.7.0.*`，不迁移 v0.6.1 数据 | 自动通过 | 源码存储键、E2E `local-data.spec.ts`、包内 VERSION；[需求基线记录](./REQUIREMENTS-BASELINE.md) |
| 内置示例：23+37 页、19 个本地资源、2 页 PDF、10 张重新生成的截图、22 个示例源文件 | 自动通过 | [built-in-example-validation.txt](./evidence/v0.7.0/built-in-example-validation.txt)、[example-copy-validation.txt](./evidence/v0.7.0/example-copy-validation.txt)、`bundled-example.spec.ts` |
| PWA 预缓存、便携包/安装器内置示例、示例源副本 | 自动通过 | 706 预缓存条目；便携 E2E 与烟测；安装器结构检查；示例副本 22 文件 SHA-256 一致 |
| 安装器/便携包：macOS 真实运行验证；Windows/Linux 仅结构/内容检查 | 部分/待平台 | [installer-validation.txt](./evidence/v0.7.0/installers/installer-validation.txt)；Windows/Linux 实机尚未验收 |
| 发布资产与源码归档 | 已发布 | GitHub Pre-release `v0.7.0-preview`（2026-12-20）提供五个安装器、便携 ZIP、源码归档与校验；发布后核对见项目发布记录 |

## 4. 继承的 v0.6.1/v0.6.0 范围

v0.7.0 继承的 P0/P1 行为（图片兼容、自动缩放、主题/字体、FR-15 便携包、FR-16 远程资源、工作区/刷新、构建/导出等）详见 [v0.6.1 需求覆盖矩阵](../../v0.6.1/docs/REQUIREMENTS-COVERAGE.md) 与其验证记录。v0.7.0 的代码回归范围为 Vitest 202 项 + 标准/便携 E2E 各 53 项 + Go 测试/vet；继承的实现细节见 [v0.6.1 验证记录](../../v0.6.1/docs/TESTING.md)。

## 5. 未关闭项

- Gate 0、完整 P0-B/P0、AC-40–AC-43 逐项人工签收；安装版/Windows/Linux/Edge/Firefox/Safari 与真实双屏/长期屏保验收。
- Deckset 2.1.1 对 PDF asset 与图片其余组合的参考输出；`useWasm: false` 下依赖可选解码器的 PDF 内容缺口。
- 签名/公证、自动更新器、可选的 PDF 原生呈现/文本/矢量/远程与后续页能力（当前范围外）。
- 全量审计的 4 个构建期 moderate（构建期 PWA 链，不进入浏览器运行时）。
- v0.7.0 公开仓库/Release 已完成；后续平台与人工验收仍开放。
