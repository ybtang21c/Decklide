# Deckset 图片兼容报告 — Decklide v0.7.0（继承 v0.6.0/v0.6.1 实现）

> v0.7.0 继承 v0.6.0/v0.6.1 的图片解析、布局与滤镜实现；本报告内容继承 v0.6.0。v0.7.0 新增的本地 PDF 第一页（FR-22）作为图片源接入，另行记录在 [FR-22 实现记录](./FR-22.md)；本报告仍只评估 Deckset 图片命令的参考兼容性。

**参考版本：** 本机安装的 Deckset 2.1.1（build 2836）  
**需求基线：** v0.13.0，特别是 3.6.5.1–3.6.5.6  
**结论：** 需求列出的 P0/P1 图片命令与语法已实现功能性支持，且未新增 Decklide 专属图片语法；2026-12-18 依据所有者提供的真实样张与本机 Deckset 2.1.1 截图，修正了图片百分比基准，确认未写布局的图片在 `[.column]` 内是所在栏背景而不是整页背景，并确认栏内背景图片的自动主题滤镜只按所在栏文字触发，补上 DPI-aware、布局槽、栏内媒体和自动滤镜回归测试。**尚未完成需求 3.6.5.6 要求的全部本机参考输出比对**。不使用“完整参考验证通过”作为结论。

**收尾决定（2026-12-18）：** 所有者先前选择按当前证据收尾；随后提供了真实样张，百分比语义据此直接修正到需求 v0.13.0 与应用 v0.6.0（未另建版本）；之后又提供栏内图片页面的真实 Deckset 截图，确认 `[.column]` 是媒体容器，栏内默认图片以所在栏为槽并延伸至内容区底部；所有者随后指出右栏图片带有额外滤镜，核对确认其他栏文字不应触发自动主题滤镜，已改为按所在栏前景文字判断。其余待验证清单与近似说明继续保留，不宣称全部 Deckset 参考验证通过。

## 1. 参考验证条件

本机安装有 Deckset 2.1.1。尝试的系统自动化：

- `osascript` 版本查询可返回 `2.1.1`；
- 读取文档列表、打开测试文件、导出 PDF/PNG 均返回 AppleScript 权限违例 **`-10004`**；
- 所有者允许自动化后结果不变；本会话的进程运行在受限环境中，无法通过 TCC 界面重新授权；
- `DecksetRenderWorker` 直接调用返回 `signatureInvalid`，不能作为独立导出器使用。

因此本轮实际依据为安装包内的 **2.1.1 官方文档**、官方示例 `Contents/Resources/example/20 Working with images/Working with images.md`，以及官方文档截图 `Contents/Resources/img/slide-20.md.png`–`slide-32.md.png`；另使用所有者提供的真实样张（`6.2-参数估计-SL.md`、`media/deTank.png` 508×845 @150 DPI）及栏内图片页（`media/engin-akyurt-KtYvqysesC4-unsplash.jpg` 6720×4480 @72 DPI）的 Deckset 截图作对照。未把第三方截图或 Deckset 示例图片复制进应用或测试夹具；测试夹具是项目自制的 150/72 DPI 合成图及项目自制的分栏测试图。

已确认的事实包括：

- 背景图默认 decorative；无 alt 的背景/全幅/半幅图默认 decorative；
- inline 默认居中并适配可用空间；`inline fill` 填充分配区域；
- 多张背景图按图片数量分栏；同页支持 `left`+`right`；
- `filtered`/`original`、`bn`/`bw`、`vivid`、`noir`/`chrome`/`fade`、`saturation`、`blur`、`contrast`、`brightness`、`exposure`、`vignette`、`sepia` 是官方 2.1.1 选项；
- `background-image`、`image-corner-radius` 为顶层全局命令；
- `x%` 是媒体自身原始逻辑尺寸的百分比：位图的逻辑尺寸由像素尺寸与 DPI 决定（无 DPI 数据时按 72 DPI）；`left`/`right` 固定预留半幅，缩放不改变布局槽或正文栏，超出槽的部分在槽内裁切。
- `[.column]` 是独立的媒体容器：栏内未写布局的图片是所在栏的背景，按栏宽铺满并在栏内裁切，不会覆盖其他栏；未用 `[.end-columns]` 结束的尾部分栏延伸到内容区底部，栏背景媒体随之填满该高度。

## 2. P0 实现与验证

| 项目 | 实现 | 自动化/观察 |
| --- | --- | --- |
| 布局 token | 默认背景、`background`、`inline`、`left`/`right`、`inline,left/right` | `mediaV013.test.ts`；`media-compat.spec.ts` |
| 默认尺寸 | 背景/半幅默认 fill；inline 默认 fit 可用空间；行内图片按文字行高适配 | 单元测试断言 DOM/CSS 类；本地 Chrome 视觉检查确认 inline 适配剩余高度 |
| `fit`/`fill`/百分比/`inline fill` | 背景、半幅、inline 与 inline 组均解析；`fit`/`fill` 使用各自的槽内几何，百分比按媒体原始逻辑尺寸在固定槽内居中并裁切 | 单元测试；E2E 检查 inline 网格、全局背景图片实际加载；`media-percent.spec.ts` |
| 百分比基准、DPI 与布局槽 | 新增 `src/media/intrinsic.ts`，读取 PNG pHYs、JPEG JFIF/EXIF、WebP VP8X/EXIF、GIF 尺寸（无 DPI 按 72）；元数据经历本地扫描、远程缓存、放映者快照和渲染环境；百分比媒体用最终尺寸居中放在固定半幅/整页/inline 行槽，正文 padding 只看 `left`/`right` 的固定 50% | `intrinsic.test.ts`、`mediaV013.test.ts`；`media-percent.spec.ts` 验证 150 DPI 右 160%、inline 50%、背景 50%、右 300% 裁切与正文栏 |
| 分栏内媒体容器 | `.ds-column` 成为媒体包含块；未结束栏组由尾部分组延伸到内容区底部；栏内 `left`/`right` 只缩窄所在栏的正文避让 | `features.test.ts`（仅尾部未结束组带 open 标记）；`columns.spec.ts` 验证 3:2 分栏、背景图等于右栏、组高等于内容区高度、整页 padding 84px，以及打印/放映者窗口 |
| inline 按源码行分组 | 每个 media-only 段的源码行成为独立网格行；行保留独立列数 | `mediaV013.test.ts`；`media-compat.spec.ts`（2 行，列数 2/1） |
| 多背景图分栏 | 按图片数量设置网格列数，不再使用 2/3/4 列分桶 | `mediaV013.test.ts`（4 张图 = 4 列） |
| `left`+`right` | 同页两图作为 split 组放置，不转为背景网格 | 单元测试；E2E 检查左右类 |
| 混合布局 | 保留源码顺序与节点选项，报告 `MEDIA_GROUP_UNVERIFIED`，不强制网格回退 | 单元测试报告未验证；源码内容未重写 |
| `alt`/`informative`/`decorative` | last-wins；默认背景/半幅无 alt 为 decorative，前景无 alt 为 informative；decorative 时不公开 alt | `render.test.ts`、`mediaV013.test.ts` |
| 多个布局/尺寸/alt/意图 | 最后一个生效并报告；`inline`+`left/right` 不再视为布局冲突 | 单元测试 |
| 构建步骤 | 全局背景注入发生在构建规划之后，不增加媒体构建步骤；组内构建仍按媒体单元 | `mediaV013.test.ts`；旧构建 E2E 回归通过 |
| 远程资源/离线预检/HTML 导出 | 全局背景和局部媒体都经过现有资源解析、远程引用收集和导出 DOM 捕获 | `collectRemoteMediaReferences`、`analyzeSlide`、`SlideCanvas` 调用链；HTML 导出 E2E 回归通过 |

### 2.1 百分比语义修订（2026-12-18）

- 用户样张为 `![right,160%](media/deTank.png)`；源图 508×845 像素、150 DPI。按 Deckset/NSImage 的原始逻辑尺寸，100% 约为 243.84×405.6 逻辑点，160% 约为 390×649 逻辑点。Deckset 截图中整张图片位于右半幅内并与正文分离，支持“图片自身等比缩放、半幅槽固定”的模型；旧需求的“布局容器宽度百分比”不符合该结果。
- 官方文档的 `inline 50%` 同样不能按内容栏宽度解释：内置官方截图 `slide-30` 的 inline fill 内容宽约 700px，而 `slide-31` 的 50% 图片宽约 280px；若按内容栏宽度的一半应为约 350px。该数值符合图片自身原始尺寸的 50%。
- 实现已更新：百分比媒体按原始逻辑尺寸计算最终宽高，在固定槽内由 flex 居中，外层槽 `overflow:hidden` 裁切；`left`/`right` 的槽宽固定为 50%，SlideCanvas 的正文 padding 只由左右布局存在性决定（50% + 间距），不再读取媒体百分比或不存在的 `--ds-media-width`。
- 元数据链：`AssetEntry.mediaInfo`（本地扫描/刷新）、`CachedRemoteResource.mediaInfo`（远程缓存）、`PresentationSnapshot.assetMedia`（放映者窗口）和 `RenderEnv.resolveMediaInfo`（预览/分析/HTML/PDF 导出）。本地 150 DPI PNG 的 E2E 已验证目录扫描→元数据→网格渲染、打印/导出渲染阶段与放映者窗口；远程缓存的元数据传递与 HTML 导出一致性沿用同一字段与渲染入口。
- 与文字同行的 `inline` 图片仍按文本行高度适配，暂不应用原始尺寸的百分比几何；`inline,left/right` 的对齐仍用 `object-position` 近似，等待参考输出。
- 旧需求 v0.12.2 与 v0.13.0 中“相对布局容器宽度”的表述已直接修正为 v0.13.0 同日修订，详见根 [CHANGELOG.md](../../../CHANGELOG.md)。

### 2.2 栏内媒体容器（2026-12-18）

- 真实样张代码为 `[.column: width(3)]` 的左栏正文和 `[.column: width(2)]` 的 `![](media/engin-akyurt-KtYvqysesC4-unsplash.jpg)`；图片未写布局 token。Deckset 2.1.1 截图中，图片是右栏背景，铺满该栏并按栏区域裁切，未覆盖左栏；图片下缘延伸到未结束分栏组的内容区底部。
- 旧实现仅给整页内容区建立媒体定位上下文，未结束的栏组高度也按内容收缩，因此该图片错误地铺满整页并显示在正文下方。这与“所有未写布局的图片都是整页背景”的旧实现假设相同，但与 Deckset 不符。
- 修正：每个 `.ds-column` 都是绝对定位媒体（背景、半幅、百分比）的包含块；尾部分栏组用 `data-ds-columns-open="true"` 标记，`SlideCanvas` 将其高度设为剩余内容高度（测量自然内容时使用 `.ds-markdown` 的高度，避免短内容把弹性容器的空余高度误算成栏外内容）；栏内 `left`/`right` 的半幅槽和正文避让以该栏为基准，页级正文 padding 的检测忽略栏内媒体。
- 回归夹具：`tests/fixtures/columns-media/`（项目自制 3:2 测试图和两页 Markdown），新增 `tests/e2e/columns.spec.ts` 覆盖单页、打印阶段和放映者窗口；`features.test.ts` 覆盖 open 标记只落在尾部未结束组。
- 自动主题滤镜修正：`columnPlugin` 为列内图片 token 记录 `dsColumnHasText`，`mediaPlugin` 对栏内背景媒体用它代替整页 `hasForegroundContent`。`mediaV013.test.ts` 覆盖“仅另一栏有文字 → 不自动加滤镜”和“同栏有文字 → 自动加滤镜”；`columns.spec.ts` 在浏览器中确认回归夹具的右栏图片不携带 `ds-media--theme-filter`。`filtered`/`original`/显式预设与函数滤镜的控制逻辑不变。
- **未直接参考验证：** 栏内 `left`/`right`、百分比、`fit`/`fill` 的精确栏内几何与显式 `[.end-columns]` 组的栏高；本轮截图只确认“未修饰图片在未结束栏组中铺满所在栏”。这些组合在实现中按同一容器原则处理，精确结果仍列入第 5 节。

## 3. P1 实现与近似

### 3.1 主题图片滤镜

- 实现方式：`buildThemeVars` 由有效主题的 background 与 text 颜色推导 `--ds-theme-image-filter`、`--ds-theme-image-overlay-color`、`--ds-theme-image-overlay-opacity`。
- 视觉策略：在图片上叠加由主题背景色决定的半透明色调，并对图片施加确定性的饱和度/亮度 CSS 滤镜；自动应用条件为“背景图片 + 其所在媒体容器存在可见前景文字”：整页媒体看整页内容，`[.column]` 内媒体只看所在栏，其他栏文字不触发；栏内仅含媒体时保持原图。
- 自动规则的依据：Deckset 2.1.1 文档示例“Setting text on images applies a filter”；所有者真实栏内图片页面中，左栏文字不触发右栏图片滤镜，确认按“图片所在媒体容器”判断；`filtered` 强制、`original` 关闭；显式图片预设/函数替换主题滤镜。
- 无新增主题 JSON 字段、无 schema 版本变化；导入/映射主题同样按有效样式推导。
- **未完成：** 与 Deckset 各主题 Core Image 滤镜的逐主题参考输出比对；任意形状/绝对定位重叠下的精确触发条件仍待参考；当前滤镜本身是浏览器近似，不宣称像素一致。

### 3.2 滤镜预设与函数

实现链（固定顺序，不随源码书写顺序变化）：

1. 预设：`bn`/`bw` → `grayscale(1)`；`vivid` → `saturate(1.3) contrast(1.1)`；`noir` → `grayscale(1) contrast(1.35) brightness(0.85)`；`chrome` → `saturate(1.25) contrast(1.15) brightness(1.06)`；`fade` → `saturate(0.75) contrast(0.85) brightness(1.08)`。
2. 显式函数：`exposure` → `brightness(2^v)`；`brightness` → `brightness(1+v)`；`contrast` → `contrast(v)`；`saturation` → `saturate(v)`；`sepia` → `sepia(v)`；`blur` → `blur(v × 12px)`；`sharpen` → 近似 `contrast(1 + v × 0.25)`。
3. `vignette` 使用单独的径向渐变叠层；正值压暗、负值提亮。

已验证：

- 范围钳制、重复选项最后生效并报告；
- `saturation(...)` 覆盖 `bn`/`vivid` 的饱和度；
- 显式预设/函数替换主题滤镜；
- 滤镜组件顺序与 `vignette` 叠加不影响文本/无障碍语义。

**未完成/近似：**

- 多个预设同时出现时的 Deckset 精确组合顺序；当前按固定顺序应用；
- 预设的 Deckset/Core Image 视觉映射（使用 CSS 近似）；
- `blur` 的像素换算、`brightness`/`exposure` 的非线性模型、`sharpen` 的真实锐化实现（当前用对比度近似）；
- 滤镜组合顺序未取得 Deckset 参考输出确认。

### 3.3 `filtered` / `original`

- `filtered` 强制主题滤镜；`original` 关闭主题滤镜；两者重复时最后生效并报告。
- 显式预设/函数存在时替换主题滤镜；`filtered`/`original` 对 inline 图片的适用性未验证。
- 自动主题滤镜仅用于背景布局（非半幅、非 inline）；且只在图片所在媒体容器有可见前景文字时触发（整页背景看整页；`[.column]` 内背景只看所在栏，其他栏文字不触发）；`left`/`right` 通过 `filtered` 强制应用，符合 2.1.1 示例。

### 3.4 `alpha`、`corner-radius`、`image-corner-radius`

- `alpha`：0–1，越界钳制，作为图片容器 opacity 应用（不含视频）。
- `corner-radius`：非负数；以 span 的圆角变量应用，显式 `0` 覆盖全局默认。
- `image-corner-radius`：全部图片的默认圆角，顶层全局命令；显式 `corner-radius` 优先。
- **未验证：** 圆角对 GIF、SVG、视频的精确例外范围；2.1.1 文档写明“目前只适用于普通静态图片”，当前视频不应用，但 GIF/SVG 仍按普通 `<img>` 处理。

### 3.5 全局图片命令

- `background-image`：顶层命令与 YAML 均可解析；以全篇底层背景方式注入每个 slide；默认 decorative；不参与构建步骤；支持本地/远程解析与离线预检/导出。
- `image-corner-radius`：顶层命令与 YAML 均可解析；通过幻灯片 CSS 变量应用于全部图片。
- **未验证：** 全局背景 `alt(...)`/`informative` 语法（2.1.1 文档只展示纯路径）、与单页背景/半幅图的覆盖顺序、是否接受 `fit`/百分比等附加选项。当前只支持纯路径、后出现的单页图像在上层、底层全局图不做局部几何替换。
- 本地缺失/远程拦截沿用现有占位与警告，`analyzeSlide` 与远程引用收集包含全局背景。

## 4. 与需求的边界

本版没有新增 Decklide 专属图片语法。`builds`、表格列宽等既有 Decklide 扩展未作为 Deckset 图片原生命令宣传。

按所有者确认，以下继续排除：

- `logo`
- 暂停页图片 / 富页脚图片
- 图片文件类型兼容矩阵

## 5. 待参考验证清单（Deckset 2.1.1）

1. 图片原始逻辑尺寸在无 DPI/无法读取元数据的格式（AVIF、视频、远程未缓存）以及文字行内 inline 图片上的精确行为；SVG 物理单位与 `1–1000%` 的 Deckset 实际接受范围。
2. 多个预设同时出现的顺序与替换规则；组合滤镜的精确顺序。
3. `blur`、`brightness`、`exposure`、`sharpen`、`vignette` 的真实数值映射与视觉结果。
4. `filtered`/`original` 对 inline、半幅、全幅的完整优先级矩阵。
5. `background-image` 的可访问性语法、附加选项、与单页背景/半幅图的覆盖顺序。
6. `alpha`/`corner-radius` 对 GIF/SVG/视频的例外。
7. 混合布局的允许组合与精确几何；超过示例数量的背景分栏。
8. 分栏内 `left`/`right`/百分比/`fit`/`fill` 的精确槽与栏内留白、显式 `[.end-columns]` 组与栏内脚注/页脚的分栏高度；本轮只确认未修饰图片在未结束栏组中铺满所在栏。
9. 各内置主题/自定义 `.dstheme` 的主题图片滤镜视觉对照，以及任意形状/绝对定位重叠下自动滤镜的精确触发范围；本轮已确认栏内背景媒体只按所在栏文字触发，其他栏文字不触发、栏内无文字保持原图。

在获得参考输出前，应保留本报告与 `REQUIREMENTS-COVERAGE.md` 中的“待验证/近似”标记，不应宣称 3.6.5.6 的参考验证已完成。
