# 架构说明 — Decklide v0.12.0（公开预览，已发布）

本说明描述 v0.12.0 的数据流与边界。v0.12.0 在 v0.11.0 的基础上实现需求 v0.20.0 的 FR-29 保存后的按页增量渲染与复用；继承 FR-27 渲染场景复用与首帧稳定、FR-28 文件访问权限恢复与显式重新授权及 Vivaldi 支持目标；完整需求基线为 v0.20.0。当前公开预览为 v0.12.0（GitHub Pre-release `v0.12.0-preview`）。v0.9.0 的 FR-25/FR-02、v0.8.0 的 FR-24、v0.7.0 的本地 PDF 第一页（FR-22）、演示可靠性（FR-23）以及更早的图片兼容、导出、主题/字体、工作区与便携包实现继续有效，历史说明见 [v0.9.0 架构](../../v0.9.0/docs/ARCHITECTURE.md)。Decklide 是 v0.5.2 起的对外产品名称（旧工作名 DeckUp）；存储前缀 `deckup`、主题 schema `deckup-theme` 等内部技术标识保持不变。它解释实现，不替代 [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)。

## 1. 只读边界

Decklide 把 Markdown（以及随附本地媒体）视为外部真源。应用源码中没有 `createWritable`、`showSaveFilePicker` 或源文件写回入口；文件读取只申请 `mode: 'read'`。字体导入写入的是**应用本地字体库**，工作区只保存目录句柄/上次文档标识，FR-16 远程缓存只写**应用本地资源库**；这些都不复制、改写或移动用户源文件与目录。

`src/files/fsAccess.ts` 仍是文件访问唯一入口：

- `showOpenFilePicker` / `showDirectoryPicker({ mode: 'read' })`；
- `scanDirectoryWorkspace`：只把所选目录**顶层** Markdown 作为文档，递归扫描授权根内图片/视频/PDF；子目录 Markdown 只计数用于错误说明，不进入文档列表；
- `scanFileListWorkspace`：`webkitdirectory`/拖放的降级路径，提供同样的顶层文档模型与子目录资源索引；
- `loadBundledExampleWorkspace` (`src/data/bundledExample.ts` / `bundledExampleFiles.ts`)：从应用包内的 `/examples/decklide-tour/slides/` 取得示例文件，构造带 `webkitRelativePath` 的内存 `File`，交给 `scanFileListWorkspace`；结果标记为只读 `sample` 工作区，不创建目录句柄、不写入源文件，也不进入最近工作区。v0.7.0 示例为 01（23 页）+ 02（37 页）、19 个本地资源（含项目自制 2 页 PDF）与 22 个示例源文件；
- 跳过隐藏目录与常见生成目录，限制扫描条目/深度/单个资源大小；
- 替换资源时撤销旧 object URL。

工作区最近记录另在 `src/files/workspaceStore.ts`：IndexedDB 数据库 `deckup.v0.12.0.workspaces` 保存可持久目录句柄、工作区名、上次顶层文档路径/名称、文档数与时间。没有目录句柄的输入回退只存在于当前会话。

## 2. 文档模型与工作区切换

`LoadedDocument`（`App.tsx`）在单文件字段之外可选保存 `workspace`：

- 工作区根名称与顶层 `WorkspaceDocumentEntry[]`（路径、显示名、文件句柄或内存 File）；
- 当前活动路径；
- 目录句柄与最近工作区 ID。

打开文件夹时：

1. 支持 FSA 的 Chromium 浏览器（Chrome/Edge/Chromium/Vivaldi）先扫描目录；顶层无 Markdown 时给出错误，只有子目录有 Markdown 时提示改选子目录；
2. 一份顶层文档直接读取；多份时打开 `WorkspaceChooserModal`；用户取消/关闭会释放已生成的资源 URL；
3. 顶层文档列表按名称排序，切换文档复用工作区资源索引，不重新选择文件夹。

单文件打开时仍只有文件句柄。存在缺失本地资源时，顶栏和文档菜单显示“选择所在文件夹”。只有用户点击、文件名柄与所选目录顶层文件通过 `isSameEntry` 一致，才建立工作区；否则保持原状。没有文件句柄的降级浏览器只提示改走“打开文件夹”，不静默关联。

内置示例也复用同一工作区模型，但不弹出多文档选择：它直接打开 `01-快速开始.md`，在文档菜单中提供 `02-命令与版式地图.md`。`WorkspaceScan.sourceKind` 与 `LoadedWorkspace.sourceKind` 增加 `sample`，用于只读内置工作区；该工作区没有目录句柄，因此不进入最近工作区，重新载入时会重新读取应用包内的示例文件。

文档切换不通过 `commitDocument` 重置主题覆盖：会话主题预览保留，当前页与视图回到该文档起点；旧资源 URL 仍跟随工作区。文件监听器以当前文件句柄为依赖重新启动。

## 3. 构建序列与稳定布局

### 3.1 规划

`src/markdown/buildPlugin.ts` 的 `buildPlanPlugin` 在 markdown-it core 阶段运行：

- 有效 `builds` 优先于 `build-lists`；
- 读取全局/页内设置（`src/deck/parser.ts` 已支持 `builds`）；
- 主标题不标记；普通块、额外标题、表格（整表）、代码块、独立媒体节点、任意层级列表项分别形成单元；
- 列表项内部的直接非列表内容不额外标记，随父项可见；嵌套列表项按源顺序继续；
- 独立媒体按节点计步，段落内联媒体随段落；
- 表格整表一步；代码高亮后续状态在所属块之后追加步骤；
- 为单元设置 `data-ds-build-step`，为代码块设置 `data-ds-code-specs` 与额外步骤；
- 计算 `buildStepCount`；`notFirst` 只把首个构建单元标为步骤 0。

匹配 `[.code-highlight]` 命令与下一个同层围栏；命令失效、范围越界和层级不符写入渲染警告，不终止页面。

### 3.2 渲染与步骤

`SlideCanvas` 总是用**最终内容**渲染一次 HTML。自动缩放、MathJax、媒体元数据测量与布局锁定都针对这份最终 DOM。

整页适配同时检查高度与宽度。MathJax display 容器使用自己的 `overflow-x: auto` 滚动区域，宽公式不会增加外层 `inner.scrollWidth`；因此适配函数除检查内容外框外，还检查每个 `mjx-container` 的 `scrollWidth`/`clientWidth`。MathJax/表格内部横向溢出与高度溢出同等视为未适配。循环使用当前有效可读性下限：默认 55%，设置中显式开启“允许内容缩小到 55% 以下”后为 30%；达到有效下限仍超出时保留 `data-overflow` 警告。该选择通过 `RenderEnv.allowDeepAutoscale` 传入所有 `SlideCanvas`，并由演讲者快照和导出环境带出同一有效下限；偏好仅写入当前浏览器设置。

步骤变化由 `useLayoutEffect` 执行：

- 读取 `data-ds-build-step`，对隐藏单元添加 `.ds-build-hidden` 与 `inert`，暂停其子媒体；
- `.ds-build-hidden` 只使用 `visibility: hidden` 与 `pointer-events: none`，保留最终空间；不修改 `display`、不替换文档流；
- 代码块按 `data-ds-code-extra-steps` 和当前步骤切换 `.ds-code-line--active`，只改透明度；
- 不因步骤变化触发 autoscale 或重新排版。

`src/deck/buildRuntime.ts` 提供“是否隐藏”和“代码状态索引”的纯函数，供组件与单元测试共用。`notFirst` 在现有步骤中只保留首个单元初始可见；页首静态标题、页脚、页码和备注不参与构建。

### 3.3 表格列宽

`src/markdown/tableWidths.ts` 在 GFM 表头分隔行读取每列的 ASCII `-` 数量：

- 全部相等：不添加宽度信息，保留当前自动布局；
- 至少一列不同：设置相对权重，渲染 `<colgroup><col style="width: …%">`，表格类 `.ds-table--weighted` 启用固定列宽布局；
- 对齐冒号、空白和管道不计数；非法/非 GFM 表格不参与；
- 只输出受控布局属性，不拼接任意 CSS/HTML。

该行为是 Decklide 扩展，帮助/兼容性报告需说明其与 GFM/Deckset 的差异。

### 3.4 解析与渲染管线

1. `src/deck/parser.ts` 读取旧式头部命令、YAML frontmatter、页分隔、隐藏页、备注、标题和页内命令；`builds` 已有全局与页级配置。
2. `Slide.renderBody` 保留私有布局标记；`Slide.body` 保持干净。
3. `src/markdown/render.ts` 组合 markdown-it：安全原始 HTML、文档级脚注、锚点链接、表格、任务列表、数学、媒体、表格列宽、构建规划、源列表编号、分栏。
4. 安全链接/协议清洗、MathJax safe 配置、CSP 与 P0 限制沿用 v0.2.0；原始 HTML 与文档锚点分别经白名单管线清洗/索引。

### 3.5 安全原始 HTML、文档脚注与锚点

**原始 HTML。** `src/markdown/rawHtml.ts` 在 `html: true` 下通过 `rawHtmlPlugin` 接管 `html_block`/`html_inline`：

- 允许标签仅 `<br>`、`<sup>`、`<sub>`、`<a name="...">`（含自闭合写法）和 `<span style="...">`；
- `span` 必须带安全 style，仅保留 `color`、`line-height`、`letter-spacing`、`kern`、`text-transform` 的校验值；
- 事件属性、危险协议、`iframe`/`object`/`embed` 等禁止标签、`url()`/`position` 等 CSS 会被移除或按文本转义，写入 `HTML_*` 渲染警告；
- 开闭标签使用每个 render env 的 `htmlTagStack` 检查平衡；无匹配结束标签/未闭合标签会报告；不支持标签的正文转义为文本；
- 输出只包含重新构造的安全属性和锚点 `data-*` 标记，不把输入 HTML 原样拼接回 DOM。

**文档级脚注。** `src/markdown/footnoteDocument.ts` 在分页后、渲染前运行一次：

1. 用独立 MarkdownIt（footnote + math 插件，关闭 footnote_tail）解析各页 `renderBody`；
2. 用 token 行映射和源扫描确定脚注定义行范围，按行数置空定义，重写 `body`/`renderBody` 而不破坏源行号；
3. 对定义去重，计算文档首次引用顺序编号；重复标签、未解析引用的引用和定义内重复/非法声明进入警告；
4. 返回清理后的页源、定义集合、编号映射；`renderMarkdown` 只在 `footnoteDefinitions` 存在时向每页追加定义。

脚注渲染环境带 `footnoteDefinitions`、`footnoteNumbers`、`footnoteSlideId`。renderer 用文档编号/唯一 ID 生成引用与回链，脚注区按全文档编号排序；未被本页引用的定义不渲染。构建规划识别并跳过定义与生成脚注区，脚注引用不产生额外步骤。脚注只在正文中解析；定义不进入 `body`/标题，备注/注释中的脚注不参与。

**文档锚点与内部链接。** `src/markdown/anchorDocument.ts` 用 `anchorMd` 解析清理后的每页 `renderBody`（跳过隐藏页），遍历 token 及 inline 子 token，收集：

- 原始 HTML 中的合法 `<a name>`；
- Markdown 内部链接 `[...](#id)`。

它建立文档级目标表并产生 `ANCHOR_DUPLICATE_NAME`、`ANCHOR_LINK_UNRESOLVED`、`ANCHOR_LINK_AMBIGUOUS` 警告；重复目标不进入目标表。代码、数学、备注、原始 HTML 注释与隐藏内容不参与（由 token/分页/清理阶段保证）。`render.ts` 的链接规则在存在 `anchorTargets` 时校验目标，给可用锚点链接添加 `data-ds-anchor-id`，不可用目标移除 `href`；v0.12.0 起不再把目标索引固化进场景 HTML。`SlideCanvas` 在根节点拦截锚点点击，按当前 `deck.anchorTargets` 解析目标索引，网格/单页/放映调用 `App.handleNavigateAnchor`，演讲者窗口写入可见索引命令；HTML 导出捕获时再按当前文档写入 `data-ds-anchor-target`，客户端按导出的 `data-slide-index` 定位。锚点定义本身（`rawHtmlIsAnchorOnly`）不产生构建步骤。网格卡片表面通常禁用幻灯片内指针事件，只对锚点链接显式恢复 `pointer-events`，因此不改变卡片选中/双击主流程。

### 3.6 媒体与图片兼容

`src/markdown/mediaPlugin.ts` 的 `ds_media_groups` core 规则识别“一个段落中只有媒体节点和空白”的段落：

- **inline 组：** 源码行作为行边界，每一行形成 `.ds-media-row`；同一行图片共享该行网格，不同行可分别设置列数；顶部 inline 组在 `SlideCanvas` 中占满标题/正文后的剩余高度；行内嵌入正文的 inline 图片通过 `dsInlineFlow` 标记按文字行高适配。
- **背景组：** 多张背景/全幅图片按图片数量设置 `--ds-media-group-cols`，绝对定位覆盖当前媒体容器（普通页面为内容区，`[.column]` 内为所在栏）；超过示例数量的精确布局仍属参考验证事项。
- **split（left/right）组：** 同一页的 `left`+`right` 两图保留为独立半幅定位，不再转为背景网格；其他混合布局不强制网格回退，保留顺序并报告 `MEDIA_GROUP_UNVERIFIED`。
- **单节点：** 单个 inline 图片也作为独立行组；单张背景/半幅图保持普通段落布局。
- **可访问性：** 归属默认、`informative`/`decorative`/`alt(...)` last-wins、decorative 不公开 alt、缺少前景 alt 的警告由媒体选项解析统一处理。
- **P1 效果：** 图片 span 获得 `ds-media--image` 与尺寸/布局类；显式滤镜生成于 img 的 CSS filter 链，`alpha` 与 `corner-radius` 使用局部 CSS 变量，`vignette` 使用叠层；主题图片滤镜由 `buildThemeVars` 从有效主题样式推导；自动应用按媒体所在容器内是否有可见前景文字判断（整页媒体看整页；`[.column]` 内背景媒体只看本栏，其他栏文字不触发），`filtered`/`original` 可强制或关闭。
- **百分比与固有尺寸：** `src/media/intrinsic.ts` 读取图片头部的像素尺寸与 DPI（PNG pHYs、JPEG JFIF/EXIF、WebP VP8X/EXIF、GIF 尺寸；SVG 读固有尺寸；无分辨率按 72 DPI）。本地扫描结果挂在 `AssetEntry.mediaInfo`，远程库挂在 `CachedRemoteResource.mediaInfo`，放映者窗口经 `PresentationSnapshot.assetMedia` 传递，统一由 `RenderEnv.resolveMediaInfo` 提供。百分比媒体在固定布局槽内以最终逻辑尺寸居中，外层 `overflow:hidden` 裁切；`left`/`right` 槽宽与正文 padding 固定为半幅，不再读取 `--ds-media-width`。缺失元数据在渲染器中保留基于浏览器自然像素的 fallback。
- **栏内媒体容器：** `.ds-column` 成为媒体绝对定位的包含块；`.ds-columns` 使用 `align-items: stretch`，让背景/半幅/百分比媒体以栏框为槽并裁切。栏内 `left`/`right` 的半幅槽和正文避让都只在所属栏内生效，页级 `sidePads` 通过 DOM 检查忽略栏内媒体。`columnPlugin` 给未以 `[.end-columns]` 结束的尾部分栏组输出 `data-ds-columns-open="true"`，`SlideCanvas` 把它延伸到剩余内容高度；同一规则还在列内图片 token 上写入 `dsColumnHasText`，供自动主题滤镜按本栏是否有前景文字判断。
- **本地 PDF：** `.pdf` 被当作图片源解析（`src/pdf/source.ts`）；`src/pdf/renderPdf.ts` 通过动态加载的 PDF.js 6.5.438 在浏览器本地只渲染第 1 页，按 CropBox/MediaBox、页面旋转、透明背景和 72 dpi 逻辑尺寸生成 PNG 对象 URL，复用本节的图片布局/滤镜/可访问性管线。嵌入字体、本地标准字体/CMap/ICC 与失败分类由 PDF 模块处理；远程 PDF 在媒体分支直接拒绝。详见 [FR-22](./FR-22.md)。
- **全局图片命令：** `background-image` 与 `image-corner-radius` 在 `src/deck/parser.ts` 中作为顶层设置解析（命令与 YAML 均可）。`renderMarkdown` 在构建规划之后、最终渲染之前，为 slide body 注入一个带 `dsGlobalBackground` 标记的图片 token；因此全局背景不进入构建步骤，但仍走同一资源解析、远程引用、离线预检与导出 DOM。`image-corner-radius` 通过 `SlideCanvas` 的 `--ds-image-corner-radius` 传给所有图片。
- **参考验证边界：** 当前实现依据 Deckset 2.1.1 官方文档、示例与截图，以及所有者真实样张；百分比基准、栏内默认背景媒体容器以及“栏内背景媒体只按本栏文字触发自动主题滤镜”在 2026-12-18 已根据真实样例修正，栏内 `left`/`right`、百分比、`fit`/`fill` 及显式 `[.end-columns]` 组的精确几何仍待参考输出。主题滤镜的逐主题视觉与任意重叠条件、滤镜顺序、无 DPI 回退、文字行内 inline 百分比、全局背景追加选项等仍有显式待验证项，见 [图片兼容报告](./IMAGE-COMPATIBILITY.md) 与需求覆盖矩阵。

组内每个媒体节点保留独立构建步骤，组本身不额外计步；`background-image` 注入的全局图片不产生构建步骤。CSS 在 `src/styles/slides.css`，对 inline 组使用 flex 填充剩余高度、对行使用 grid，对背景组使用固定列数 grid。

### 3.7 逐栏独立适配

`src/markdown/columnPlugin.ts` 为每栏输出 `.ds-column > .ds-column-inner`。`.ds-column-inner` 使用 `font-size: calc(1em * var(--ds-column-fit, 1))` 继承主题/整页缩放，并通过独立因子缩放。

`SlideCanvas` 的自动缩放在每次适配尝试中运行 `fitColumns`：

1. 把所有 `--ds-column-fit` 重置为 1，并清除 `data-ds-columns-open="true"` 栏组先前的内联高度；测量各 `.ds-columns` 的自然高度与 `.ds-markdown` 的自然内容高度；
2. 用 `inner.clientHeight - (markdownHeight - groupsHeight)` 估算可分配给分栏区的非空高度；多个分组按自然高度比例分配。这里使用 `.ds-markdown` 的 `offsetHeight` 而不是被容器撑到 `clientHeight` 的 `inner.scrollHeight`，避免把短内容的剩余空白误算成栏外内容；
3. 对组内每一栏独立下调 `--ds-column-fit`，直到该栏内容高度不超过目标或达到 0.55 的可读性下限；
4. 文本结束后的最后未结束栏组把该组高度设为剩余内容高度，使栏框和栏背景媒体延伸至内容区底部；其余分组只拟合内容；
5. 整页 `autoscale` 随后照常处理非分栏内容的溢出；`autoscale: false` 时仍执行分栏适配。

分栏适配在最终内容渲染后测量；构建步骤仅改变可见性，不触发重排。达到下限仍溢出时保留 `data-overflow` 标记；多组/极端布局的逐栏具体告警仍属后续增强。

## 4. 主题与本机/导入字体

### 4.1 主题 schemaVersion 2

`src/themes/schema.ts` 允许 schemaVersion 1/2。版本 2 可带可选顶层 `localFonts`：

- 角色键必须存在于 `fonts`；
- `source: "system"` 至少带 `family`，可带 `postscriptName`/`style`；
- `source: "library"` 必须带应用字体库 `fontId`，可带显示用 `family`/`style`；
- 不保存字体字节、绝对/相对路径、远程 URL 或浏览器句柄。

`fonts` 仍是每个角色的内置回退字体。主题代码编辑器与可视化编辑共用同一 schema；视觉编辑器首次保存本机/导入覆盖时升级到 v2，删除覆盖后仍保留 v2。

### 4.2 字体运行时

`src/fonts/runtime.ts` 维护唯一字体注册表：

- 导入字体：读文件、扩展名/大小/合法性检查、`FontFace` 加载、存入 IndexedDB `deckup.v0.12.0.fonts`，下次启动在应用渲染前重新注册；
- 本机字体：仅在设置/字体面板显式点击“读取本机字体”后调用 `queryLocalFonts`，结果（家族/样式/PostScript 名）缓存于 localStorage，供本机和 `.dstheme` 匹配使用；不在打开文件、载入主题、放映或启动时自动请求；
- 字体解析结果和可用性以快照订阅给 App、ThemeStudio、SlideCanvas 和 Settings；
- `src/themes/css.ts` 将可用的本机/导入字体放在字体栈首位，后接主题内置角色字体、同角色 CJK 回退和通用字体；
- 块级 `::: ... font="..."` 与行内 `[文字]{font="..."}` 通过 `RenderEnv.resolveFontStack` 共享同一注册表：内置字体保持原映射；已授权系统字体和已加载导入字体可进入局部 CSS 栈，并把主题文字字体与内置回退作为后续字体；不可用时忽略 token 并产生渲染警告；
- 缺失时运行时回退，不修改主题；App 将回退警告加入兼容性报告。导入库/系统授权缺失也在这里判定。

导入字体库管理、本机字体授权和搜索在 `FontLibraryPanel` 中；主题字体角色本地覆盖在 ThemeStudio 的字体页签，`.dstheme` 导入可选择记录已授权的系统字体引用。导出 HTML 不打包这些字体；PDF 由浏览器打印，可能嵌入实际使用的字形。

## 5. 文件打开与刷新

### 5.1 打开流程

1. 内置示例：读取应用包内 `examples/decklide-tour/slides`，默认打开 `01-快速开始.md`；不请求文件权限；
2. 支持 FSA 的 Chromium 浏览器单文件：`showOpenFilePicker`；文件夹：工作区扫描或最近工作区恢复；
3. 其他环境：文件/文件夹输入或拖放得到 `File` 列表；
4. 打开后立即解析并设置主题，不等待远程查询；
5. 工作区顶层多文档时先选择；文档菜单列出全部顶层文档并标记当前项；
6. 最近工作区从 IndexedDB 读取；打开时在用户点击后按需要重新请求权限，上次文档不在顶层时显示选择/回退。

### 5.2 实时监听

`src/files/sourceWatch.ts` 对当前文档的 FileSystemFileHandle 做轮询约 300ms。读取前检查稳定版本（修改时间/大小）。`App.tsx` 区分：

- 文件读取失败 → 保留上一版有效文档并报告；
- 源已更新但解析失败 → 保留上一版，并保留解析错误提示；
- 恢复成功后清除读取错误；
- 没有文件句柄的输入/拖放路径明确显示“自动刷新不可用”，并提供重新载入。

导入字体/工作区句柄的 IndexedDB 访问不参与文档源轮询。

## 6. 界面与辅助面板

- `App.tsx`：文档/工作区协调器、主题解析、抽屉/托盘/模态、放映、导出与文件访问。
- `TopBar.tsx`：文件菜单、当前工作区文档、最近工作区、单文件目录关联入口、源/预览主题、问题计数、放映/主题/设置/视图/导出。
- `EmptyState.tsx`：打开入口、最近工作区与移除操作。
- `SettingsPanel.tsx`：本机/导入字体、最近工作区、远程图片与离线准备、状态、能力、报告，以及本机应用数据清单/清除入口。
- `RemoteResourcesPanel.tsx`（v0.5.1）：全局/按文档的在线加载与自动离线准备设置、手动缓存/刷新/移除、按 URL 的状态、按幻灯片离线检查和缓存体积。
- `WorkspaceChooserModal.tsx`：顶层工作区文档选择。
- 其余 `SlideGridView`、`SingleSlideView`、`ThemeTray`、`ThemeStudio`、`ThemeCodeModal`、`DsthemeImportModal`、`ExportPopover`、`PresentOverlay`、`PresenterApp` 沿用 v0.2.0 焦点与面板策略。

焦点管理继续使用共享 `Modal` 的焦点陷阱、Esc 关闭并归还焦点；辅助面板打开时聚焦首要控件，关闭时由 App 归还触发控件。基础截图与 E2E 验证 Chromium；Firefox/Safari 未完成全量验证。

## 7. 导出与离线

- HTML 导出仍为独立 ZIP：本地资源、主题、MathJax 字体、许可证与 CSP；不自动请求远程媒体。FR-16 中已写入应用本地资源库的远程图片会作为 `assets/media/remote/` 随包携带；未缓存图片仍是占位。
- 导出播放器从 SlideCanvas 捕获最终 HTML，并写入 `data-build-total`；播放器脚本按当前步骤切换可见性/inert 与代码行高亮，支持 builds、build-lists 与代码高亮的前进/后退；不重新排版。导出的每页 section 带 `data-slide-index`；锚点链接在捕获时按当前文档写入 `data-ds-anchor-target`，客户端用该值跨页跳转；脚注定义/编号随每页最终 HTML 导出。
- HTML 导出 ZIP 同时包含应用 `LICENSE`/`NOTICE`、`THIRD_PARTY_NOTICES.md` 以及 `licenses/` 字体/数学字体许可；PWA 预缓存也包含这些根许可文件，保证离线导出可用。
- print/PDF 使用导出舞台的最终状态，远程缓存图片与本地资源同样通过缓存解析显示；其限制与 v0.2.0 相同（浏览器打印、非 PDF/UA-2）。
- PWA 预缓存应用壳、内置字体、MathJax、完整内置示例（Markdown、SVG、PNG、MP4、GIF、PDF）及 PDF.js worker/CMap/标准字体/ICC 数据与导出产物；导入字体和不包含在本机存储的目录句柄不属于预缓存内容。当前为 706 个预缓存条目。

## 8. 版本与本地存储

- localStorage 键均带 `deckup.v0.12.0.*`：设置、主题库、放映快照、`.dstheme` 溯源、本机字体家族缓存；
- IndexedDB：字体库 `deckup.v0.12.0.fonts`，最近工作区 `deckup.v0.12.0.workspaces`，FR-16 远程资源库 `deckup.v0.12.0.remote-resources`；
- 这些数据是可重建/辅助状态；清除后源 Markdown 仍可由外部编辑器打开；
- 设置抽屉的“清除本地应用数据”调用 `clearLocalFontData`（清空导入字体 + 系统字体缓存并注销 FontFace）、`clearRecentWorkspaces`（清空最近工作区 store）与 `clearRemoteResourceLibrary`（清空远程图片资源库），再删除所有 `deckup.v0.12.0.*` localStorage 键，重置主题预览/草稿、当前工作区 ID、远程图片开关、自动离线准备、按文档覆盖与相关 React 状态；
- 清除不会写入或删除磁盘上的 Markdown/媒体/目录，当前标签页内已打开的文档与句柄保留到刷新；不注销浏览器/操作系统级权限，也不删除 Service Worker 的 PWA 外壳缓存或其他版本键；
- v0.12.0 使用新的 `deckup.v0.12.0.*` 浏览器本地数据命名空间；不迁移 v0.11.0 及更早版本的主题、字体、设置、最近工作区与远程缓存。v0.11.0、v0.10.0、v0.9.0、v0.8.0 与 v0.7.0 的目录、Release 与数据不修改。

## 9. FR-16 远程资源运行时（v0.5.1）

- `src/remote/url.ts`：远程媒体识别与规范化绝对 URL（去 fragment，保留 query/path 语义，拒绝非 HTTP(S)）；主机提取与缓存文件名。
- `src/remote/imageValidation.ts`：Content-Type 白名单与图片魔数检测（PNG/JPEG/GIF/WebP/AVIF/BMP/ICO/SVG）；SVG 仅接受无脚本、无外部引用/嵌入元素的受限文档。
- `src/remote/download.ts`：`fetch` 字节管线（CORS、credentials omit、no-store、no-referrer），并发 4、20 秒超时、50 MB 上限、可取消、逐项结果；写入前校验 MIME/魔数，并计算 SHA-256；失败保留原因。
- `src/remote/store.ts`：IndexedDB `deckup.v0.12.0.remote-resources`；记录以 URL 为 key，保存 Blob、Content-Type、大小、SHA-256、抓取时间。写入/配额错误向上报告，不降级写用户目录。
- `src/remote/library.ts`：模块级订阅库（`useSyncExternalStore`），为缓存条目创建/回收 Blob URL；供 App、PresenterApp 与导出使用。缓存加载不联网。
- `src/remote/references.ts`：遍历幻灯片正文、页脚与演讲者备注，收集远程图片/视频引用及幻灯片索引。
- `src/remote/preflight.ts`：结合幻灯片警告、远程引用、缓存记录与失败集合，生成可离线使用/需要网络/有错误的派生结果，以及按幻灯片的依赖清单；不发起网络请求。
- 渲染解析：`mediaPlugin` 对远程图片先尝试 `RenderEnv.resolveAsset`（缓存命中），未命中时才按 `remoteImagesAllowed` 允许在线加载或显示占位；已缓存图片不会产生 `MEDIA_REMOTE_BLOCKED`。SVG/本地资源安全规则保持原状。
- 播放器/演讲者/导出共用同一 `SlideCanvas` 与解析规则；HTML 导出通过 `assets/media/remote/` 打包实际使用的缓存条目并继续使用 `connect-src 'none'`。
- 应用 CSP 采用 Gate 0 已确认的方案 A：`connect-src 'self' http: https:`；默认渲染仍拦截远程资源，只有显式允许或在离线准备后缓存命中才加载。便携服务器的 CSP 头保持一致。

## 10. FR-15 便携包（v0.5.1）

- [portable/](../portable/README.md) 是应用版本内的交付包装：Go 启动器、只读静态服务器与 `web/` 构建资源。
- 启动器默认在 `http://127.0.0.1:47831/` 服务；固定来源使浏览器本地数据（主题、工作区、远程缓存）在重启后保持一致。
- 服务实现继续使用候选 C 的安全限制：回环绑定、只接受 GET/HEAD、无目录列表、路径/符号链接越界拒绝、Host 校验、nosniff、X-Frame-Options、Referrer-Policy 与 CSP。
- 与 v0.4.0 Gate 0 原型相比，当前版本使用 v0.7.0 的 `dist`、产品化启动器标识/健康端点/版本信息，并纳入 FR-16 CSP。
- 未完成的发布门禁：Windows/Edge/Linux 实机验收、Firefox/Safari、签名/公证、自动更新策略、完整 P0-B/P0 验收与 Gate 0 最终签收。v0.7.0 的跨系统轻量安装器见 10.1；Windows x64 仍待本版实机验证，Linux x64 仍待实机，安装器不等于正式平台验收通过。

### 10.1 桌面模式与轻量安装器（v0.6.0 起，v0.7.0 继承；需求 v0.13.0 7.7.1、v0.15.0）

- **构建入口：** [installers/scripts](../installers/scripts/) 负责三个目标的安装器构建；安装器启动器以 `-X main.desktopDefaultMode=true` 交叉编译，便携启动器保持默认浏览器行为。构建依赖 workspace 的 Go、NSIS/nfpm（或 PATH），macOS 包还需要 `codesign`、`hdiutil`、`pkgbuild`。产物写到 `installers/packages/`（v0.8.0 尚未生成）。
- **启动器桌面模式：** `--desktop`（安装器默认 true）、`--browser`、`--profile-dir`、`--no-open`。安装器启动时固定打开 `http://127.0.0.1:47831/?desktop=1`。浏览器查找继续使用系统 Chrome/Edge/Chromium 的标准路径和命令行查找；macOS 在标准路径未命中时额外尝试 LaunchServices 应用名解析；全部失败才回退系统默认浏览器。浏览器以 `--app=URL` 应用窗口启动，默认使用用户正常 profile，不另建专用 profile；测试可用 `--profile-dir` 隔离。
- **生命周期：** 前端 `src/desktopLifecycle.ts` 仅在 `?desktop=1` 时建立同源 `EventSource`；`src/presentation/presenterUrl.ts` 在演讲者窗口 URL 中保留桌面标记，因此主窗口与演讲者窗口都计入。服务端只在桌面模式挂载 `/_deckup/desktop/events`；SSE 断开会触发约 4 秒的 `desktopIdleGrace` 后关闭本地服务器，刷新重连会取消待退出计时。普通浏览器访问、便携包默认模式和普通演讲者 URL 不建立 SSE。
- **app bundle 资源：** macOS `.app` 的 Web 载荷位于 `Contents/Resources/web`；`resolveWebRoot` 在可执行文件同级 `web/` 未命中时读取该目录。DMG/PKG 提供 `/Applications` 安装，app 以 `LSUIElement` 方式作为后台辅助进程。Windows 为 per-user NSIS 安装器并提供 GUI/console 两个启动器；Linux 包安装 `/opt/decklide`、`/usr/bin/decklide`、`.desktop` 和图标。v0.7.0 继续在 app 的 `Contents/Resources/examples/decklide-tour`、`$INSTDIR\examples\decklide-tour`、`/opt/decklide/examples/decklide-tour` 与便携包 `examples/decklide-tour` 附带完整可读示例源文件；应用内默认示例同时位于 `web/examples/decklide-tour`。
- **测试边界：** v0.7.0 已在 macOS arm64 上用真实 Chrome 159 验证 DMG 内安装版 app 的启动、内置示例/PDF、SSE 连接和关闭退出；Windows/Linux 安装器只完成构建与内容/元数据检查。所有测试安装器未签名（macOS app 仅 ad-hoc 签名），AppImage 本轮未生成。[安装器说明](../installers/README.md) 与 [验证记录](./TESTING.md) 记录测试清单和平台限制。

## 11. FR-22 本地 PDF 第一页（v0.7.0）

- `src/pdf/source.ts` 识别本地/远程 `.pdf`；`src/files/fsAccess.ts` 将 PDF 作为 `pdf` 资产扫描，生成 PNG 对象 URL，并保留 2 页/多页信息、失败原因和导出文件；文件刷新时仅重读/重渲染变化的 PDF。
- `src/pdf/renderPdf.ts` 动态加载 PDF.js 6.5.438，固定 worker URL，按可见页面（CropBox 或无则 MediaBox）、旋转、透明背景与当前屏幕/DPR 的自适应 4096–6144 px 目标（24 MP 上限）渲染，并受 50 MiB、2000 页、14400 pt、40 MP 嵌入图、并发 2 与 20 秒超时约束。只渲染第 1 页；页数作为信息。安全上禁用系统字体与 wasm/QuickJS，且不建立 PDF.js viewer/annotation/interaction DOM。
- 本地 PDF 在 `mediaPlugin` 中复用图片管线与失败占位；远程 PDF 始终拒绝且不进入远程缓存；成功图进入网格/单页/放映/演讲者快照/导出/PWA；错误进入兼容性报告、离线和导出警告。详见 [FR-22](./FR-22.md) 和 [v0.7.0 验证记录](./TESTING.md)。
- 后续能力仍未纳入：远程 PDF、后续页/页码选择、矢量保真、文本搜索/选择、内部链接/表单交互、PDF/UA-2；依赖 PDF.js 可选 wasm/QuickJS 解码器的内容缺口按失败占位处理。

## 12. FR-23 演示可靠性（v0.7.0）

- `src/presentation/display.ts` 封装 Window Management API 和 `getScreenDetails`，检测多显示器、请求窗口管理权限、选择观众/演讲者屏幕并给出回退边界；支持 Window Management API 的 Chromium 浏览器（现有正式范围以 Chrome/Edge 为主）多屏且获授权时，开始放映会自动打开演讲者窗口，必要时全屏到观众屏幕。单屏、权限拒绝、弹窗拦截或 API 不可用不阻塞，回退手动 `P`。
- `src/presentation/wakeLock.ts` 在放映期间请求 Screen Wake Lock；页面隐藏/重新可见、放映结束/卸载时维护生命周期。失败只提示，不阻塞放映。`PresenterApp` 也维护自己的唤醒锁。
- 结束路径覆盖 Esc、结束按钮、演讲者结束命令、主窗口关闭；通过引用关闭已跟踪的演讲者窗口，并用 `window.close()` 回退提示页。到达最后一页/最后构建步骤不自动结束。
- 相关设置保存在当前浏览器并默认开启“多屏时自动打开演讲者视图”；离线 HTML 播放器不包含唤醒锁/自动多屏。详见 [FR-23](./FR-23.md)。

## 13. FR-24 演讲者幻灯片导航（v0.8.0）

- `src/components/PresenterSlideNavigator.tsx` 在演讲者窗口中加入底部缩略图条与“全部幻灯片”网格浮层；`PresenterApp.tsx` 传入可见页列表、当前索引、主题、尺寸与既有渲染环境，并继续通过 `writePresentationCommand('goto', visibleIndex)` 驱动观众窗口。观众窗口的 `goto` 处理沿用既有语义：切换页面并把目标页构建步骤重置为 0。
- 缩略图条默认展开、可折叠；一项对应一个当前可见页，隐藏页不在列表中，构建步骤不拆分。`IntersectionObserver` 延迟挂载 `SlideCanvas`，未进入视口的项只显示主题底色占位。当前项用 `aria-current="page"` 标记，页面变化时通过 `scrollIntoView` 滚入可视区。
- 缩略图主体是 `role="button"` 的可聚焦节点，视觉内容 `inert`/`aria-hidden`，避免幻灯片内链接、媒体或表单成为第二交互层；Enter/Space 激活，Space 不额外触发全局翻页。点击当前页在 `PresenterApp` 中为 no-op；全部幻灯片点击当前页只关闭浮层。
- 全部幻灯片使用原生 `<dialog>`（`showModal`）：打开时聚焦当前页，点击目标页后先发跳页命令再关闭，关闭按钮/Escape/背景关闭均支持，关闭后焦点回到触发按钮。浮层打开时，演讲者窗口的背景键盘翻页被暂停。
- 该组件只在 `PresenterApp` 使用，不进入观众视图、离线 HTML 播放器、HTML/PDF 导出或主查看器；主查看界面“无左侧缩略图栏”的既有约束不变。
- 验证：FIX-20 的 61 可见页 + 1 隐藏页夹具与 105 页纯文本夹具；`presenter-navigation.spec.ts` 的 2 个 E2E 与夹具单元测试。实现细节见 [FR-24](./FR-24.md)，视觉证据见 [v0.8.0 证据](./evidence/v0.8.0/README.md)。未完成项为人工逐项验收、低端硬件/屏幕阅读器矩阵、Firefox/Safari 与打包后验证。

## 14. FR-25 演示屏幕布局、Esc 与 X 交换（v0.9.0）

- `src/presentation/display.ts` 以操作系统主屏作为演讲者屏幕；投影片屏幕为当前窗口所在非主屏（若当前在主屏则为第一块非主屏），提供窗口边界与角色互换辅助；`App.tsx` 在开始放映时请求投影片目标屏原生全屏并保存 `{presenter, audience}` 角色，不再以内部/外接屏优先。
- 观众窗口的 `PresentOverlay` 与演讲者窗口的 `PresenterApp` 都处理 Esc/X。X 通过现有 localStorage 命令通道发送 `swap-screens`；主窗口先把现有演讲者窗口移动到交换后的演讲者屏，再请求投影片窗口在新目标屏原生全屏，成功才更新角色，失败尝试回滚并提示。移动现有窗口保留当前页、构建、备注与计时。
- 原生全屏下浏览器可能先消费 Esc。`App.tsx` 监听 `fullscreenchange`，将未经程序化意图标记的全屏退出视为结束放映；`PresentOverlay` 的 F/按钮退出和 App 自身清理先设置意图标记，因此 F 仍只切换全屏。
- 未播放的单张查看由 App 的查看器键盘处理：Esc 先关闭辅助面板，无面板时设置回网格；网格 Esc 不处理。双击/Space/顶栏切换与 P0 边框不变。
- 自动摆屏/X 沿用 FR-23 的桌面 Chrome/Edge Window Management 授权边界（其他 Chromium 浏览器以实际 API/授权为准）；自动演讲者设置关闭时不自动布置且不建立屏幕计划。真实双屏/原生全屏与窗口移动仍需人工验证；实现与证据见 [FR-25](./FR-25.md) 与 [v0.9.0 验证记录](./TESTING.md)。

## 15. FR-26 源文件画幅预设与自定义比例（v0.10.0）

- `src/deck/types.ts` 的 `normalizeAspectRatio` 以十进制正整数 `宽:高` 为语法，拒绝小数、0、负数、单位与错误分隔符，并用 BigInt 校验 1:4–4:1（含边界）。比例项保留用户写法（例如 21:9），有效画幅按等价比值使用。
- `getAspectRatioDimensions` 以统一逻辑宽度 1280 推导高度；既有五种尺寸（720/800/960/1280/1600）保持不变，3:4、21:9、1:4/4:1 等按原比例渲染。`App.tsx` 与 `PresenterApp.tsx` 统一使用该函数，因此网格、单张、放映、演讲者/缩略图、HTML 导出与打印/PDF 共享同一有效画幅。
- `src/deck/parser.ts` 的 YAML 与旧式全局命令路径共享校验；旧式命令仍覆盖 YAML。非法值报告并忽略，非法旧式值不覆盖已有合法 YAML，默认仍是 16:9。整篇统一，无逐页设置。
- 没有新增画幅选择器、数字输入、会话覆盖或 Presentation 页签；`SettingsPanel` 只补充源语法帮助，内置示例/README 同步示例值。该扩展不增加任意 CSS、像素尺寸或新渲染语义。
- 验证：`src/deck/aspectRatio.test.ts`（8 项，含边界、等价与超大整数）、`src/deck/parser.test.ts` 的 YAML/旧式命令与回退用例、FIX-22 四个夹具与 `aspect-ratio.spec.ts` 的 3 个 E2E。详见 [FR-26](./FR-26.md) 与 [v0.10.0 验证记录](./TESTING.md)。未完成所有者逐项验收与极端比例真实内容可读性记录。

## 16. FR-27 渲染场景复用与首帧稳定（v0.11.0）

- **场景键（v0.12.0 更新）。** v0.11.0 初版把 deck/slide、主题、`renderEnv`、字体快照、baseWidth/baseHeight、自动缩放开关/下限和页脚文本组成键；解析产生新 deck/slide 对象会使全部键失效。v0.20.0/FR-29 起改为按 `Slide.id`、规范化可见源、页面设置、主题/字体/渲染环境、脚注环境、锚点可用性、有效画幅/自动缩放/全局背景/页脚等语义输入组成键（见 16.1 与 [FR-29](./FR-29.md)）。解析产生新对象本身不再使全部页面失效。
- **场景内容。** `src/scene/slideSceneCache.ts` 保存最终 `.ds-markdown` innerHTML、页脚 innerHTML、`--ds-fit`、overflow、警告、构建步骤数与侧边媒体边距。缓存为有界 LRU（160 条），仅内存、不写源文件、不持久化、跨窗口不共享。
- **复用与隐藏准备。** 命中缓存时直接挂载最终 HTML、应用缓存 fit，不执行 `renderMarkdown`、MathJax 或适配测量（`data-scene-cache="hit"`）。未命中时先渲染原始 HTML 但隐藏 `.ds-content`/页脚/页码，等待 MathJax、图片/视频元数据与 `document.fonts.ready` 后适配一次，确认无未处理公式才写缓存，然后置 `data-slide-ready="true"`。未处理或失败的 MathJax 源码由 CSS 与准备门控保持不可见；失败/未完成不缓存。
- **构建状态。** 写缓存前从克隆 DOM 去除 `ds-build-hidden`、`inert` 与代码高亮活动类；挂载后既有 build layout effect 按当前构建步骤重新应用，保证缓存不固化旧步骤。
- **预取。** `App` 在单张/放映模式通过 `SlidePrefetch` 在 1280×720 逻辑尺寸的 offscreen（`visibility:hidden`）层挂载相邻可见页；预取使用同一场景缓存，不改变当前页/选中/焦点/滚动。演讲者窗口 `PresenterApp` 的 `renderEnv` 已 memo 化，避免每秒计时重绘导致场景频繁重挂载。
- **验证：** FIX-23/`render-stability.spec.ts` 覆盖延迟/失败 MathJax 不可见源码、网格↔单张缓存命中与 MathJax 零调用、100 页直接跳页最终 fit、相邻预取与构建/主题回归。真实字体/媒体首帧和多窗口人工记录未完成；不承诺保留 DOM 或视频播放状态。

## 16.1 FR-29 保存后的按页增量渲染与复用（v0.12.0）

- **页面身份。** `src/deck/slideIdentity.ts` 的 `normalizeSlideSceneBody` 去除分页器产生的页首/页尾空行，得到 `Slide.sceneBody` 与 `Slide.warningBaseLine`；`assignSlideIds` 用稳定哈希与同哈希出现序号生成唯一 id。脚注 DOM 前缀与父级 React key 使用该 id，页面移动/索引变化不再改变身份。
- **场景键。** `src/scene/slideSceneKey.ts`（缓存版本 2）把页面源、页面设置（显式排除仅外层页码/总页数字段）、builds/buildLists、自动缩放与下限、主题/渲染环境/字体快照、基础尺寸、页脚、全局背景、脚注环境、实际锚点可用性（布尔值，不含目标索引）组成键；不包含幻灯片索引、源行号、页序或总页数。缓存挂载与首次组件内准备都能在未变键下跳过 Markdown/MathJax/适配。
- **组件内准备。** `SlideCanvas` 除全局 LRU 外，首次自准备的组件保留只读的原始 HTML/页脚/警告/构建步数/overflow 与行基准，后续非场景输入变化不重新执行渲染管线；缓存挂载直接提交序列化后的已排版快照。全局 LRU 仍为 160 条，仅内存。
- **锚点。** 场景 HTML 仅保留 `data-ds-anchor-id`；点击按当前文档解析目标；普通正文、页脚与本页可渲染的脚注定义/内联脚注中的内部链接目标进入页面依赖。导出捕获时写回当前 `data-ds-anchor-target`。
- **脚注。** `prepareFootnotes` 的 `usedBySlide` 包含内联脚注；使用脚注的页面依赖文档级定义/编号，未使用页不受影响。整篇脚注提取/编号与锚点扫描仍保留，未实现增量解析器。
- **行号。** 缓存警告以 `warningBaseLine` 平移；页面标签在缓存外即时更新。后台兼容性提示分析仍可整篇扫描全部页面的 Markdown，但不属于可见场景准备，不触发 MathJax/fit。
- **演讲者。** `PresenterApp` 通过按值稳定快照中的主题/资源引用，避免无关保存时当前/下一页场景重挂载；跨窗口不共享场景缓存。
- **验证。** `tests/e2e/incremental-refresh.spec.ts` 7 项与两组新增单测；100 页文稿中修改 1 页只准备 1 个场景。完整说明、测试与限制见 [FR-29](./FR-29.md)、[验证记录](./TESTING.md) 与 [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)。

## 17. FR-28 文件访问权限状态与显式重新授权（v0.11.0）

- **权限状态。** `fsAccess.ts` 新增只读 `queryReadPermission`/`requestReadPermission`，返回 `granted/prompt/denied/unsupported`。`App` 为当前文件与工作区目录保存带句柄身份的快照；加载、句柄变化、窗口 focus 与 visibility 返回时查询（静默）。该状态驱动保存/轮询门控、UI 入口与通知文案。
- **监听/轮询门控。** Markdown watcher 只在文件权限为 `granted/unsupported` 时建立；watcher 读到权限错误后重新查询，状态变为 `prompt/denied` 时停止轮询。目录权限丢失时 PDF 资源轮询同样停止；后台不调用 `requestPermission`。
- **显式入口。** 当前文档需要权限时，`TopBar` 标题附近及 `SettingsPanel` 显示“重新授权”；`EmptyState` 与 Settings 的最近工作区条目根据目录权限显示状态/入口；TopBar 最近菜单标注“需重新授权”。点击触发 `handleReload` 或 `handleOpenRecentWorkspace`，首先直接调用 `requestPermission`（文件和目录并行），不再先 await 查询；成功刷新并恢复 watcher，取消/拒绝/失败显示可见结果且保留最后有效内容。
- **最近工作区。** `RecentWorkspace` 仍只存目录句柄/上次文档；最近权限查询、`AbortError` 可见化、失败后重查、当前工作区目录权限同步到最近条目均在 `App`。没有单文件最近列表；不新增原生文件访问桥。
- **验证与限制。** FIX-16 与 `tests/e2e/permission-recovery.spec.ts` 使用受控 FSA 句柄和 OPFS/IndexedDB 持久目录验证状态/请求/取消/后台读取停止。真实 Chrome/Edge/Vivaldi 权限提示、`requestPermission` 瞬时激活、快速重开与长时间闲置、目录/子句柄权限继承仍需 AC-51 实机记录；`navigator.storage.persist()` 未在本版新增。

## 18. Vivaldi 与安装版浏览器选择（v0.11.0）

- `portable/desktop.go` 的 `chromiumCandidatesFor` 以可测试的 OS 分支返回候选，并保持 Chrome → Edge → Chromium → Vivaldi 的浏览器家族顺序；Windows 追加 Chromium/Vivaldi 路径，Linux 加入 Vivaldi 命令与 `/opt/vivaldi/vivaldi`，macOS 加入 Vivaldi.app 路径与 `open -na Vivaldi` 兜底。
- 四者均不可用时回退系统默认浏览器；安装版继续不内嵌 Chromium/Electron、不携带原生文件访问桥。应用为 Vivaldi 提供与 Chromium 相同的查看/工作区/权限/离线/导出语义，不增加 Vivaldi 专有界面。
- 帮助、安装说明与用户可见能力文案已加入 Vivaldi/Chromium；Go 测试验证三平台顺序，真实 Vivaldi 三平台和应用窗口生命周期属于 AC-52 未完成验收。

## 19. 当前未覆盖/仍待验收的高优先级项

完整 P0-A/P0-B 与 Gate 0 仍未关闭：Firefox/Safari 全量验证、浏览器层 FSA 权限撤销/重授与真实目录句柄、R2 首次写入性能达标、系统 PDF 字体嵌入/实际打印、正式 R1/R2 能力矩阵的 Edge/Windows/Linux 部分、PWA 外壳缓存清理与持久存储/配额的系统级矩阵、其他 P1 图表/导出/主题字段等仍未完成或未验收；[Gate 0 条件化进入决定](../../../gate0/GATE0-CONDITIONAL-P0B-DECISION.md) 已授权先行实现 v0.5.x 预览的最低范围；需求 v0.12.1 的 7.7 节正式化了预览通道（v0.12.2 基线未改变该例外）。v0.6.0、v0.6.1 与 v0.7.0 已作为公开预览发布；v0.8.0 在独立目录实现 v0.16.0 的 FR-24，v0.9.0 在独立目录实现 v0.17.0 的 FR-25/FR-02 增补，两者未单独发布；v0.10.0 在独立目录实现 v0.18.0 的 FR-26，并已作为公开预览 v0.10.0-preview 发布；v0.11.0 在独立目录实现 v0.19.0 的 FR-27/FR-28 与 Vivaldi 支持，并已作为公开预览 v0.11.0-preview 发布。v0.8.0/v0.9.0/v0.10.0 源码同次提交公开仓库。AC-40–AC-43、AC-44–AC-45、AC-48 与新增 AC-49–AC-54 的未完成人工/平台验收、PDF 的 Deckset 参考输出、Windows/Linux 实机与签名/公证均仍未关闭；v0.12.0 已作为未签名 GitHub Pre-release `v0.12.0-preview` 发布。详见 [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md) 与 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。
