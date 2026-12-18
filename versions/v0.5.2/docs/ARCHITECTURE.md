# 架构说明 — Decklide v0.5.2

本说明描述 v0.5.2 的数据流与边界。Decklide 是 v0.5.2 起的对外产品名称（旧工作名 DeckUp）；存储前缀 `deckup`、主题 schema `deckup-theme` 等内部技术标识保持不变。它解释实现，不替代 [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)。

## 1. 只读边界

Decklide 把 Markdown（以及随附本地媒体）视为外部真源。应用源码中没有 `createWritable`、`showSaveFilePicker` 或源文件写回入口；文件读取只申请 `mode: 'read'`。字体导入写入的是**应用本地字体库**，工作区只保存目录句柄/上次文档标识，FR-16 远程缓存只写**应用本地资源库**；这些都不复制、改写或移动用户源文件与目录。

`src/files/fsAccess.ts` 仍是文件访问唯一入口：

- `showOpenFilePicker` / `showDirectoryPicker({ mode: 'read' })`；
- `scanDirectoryWorkspace`：只把所选目录**顶层** Markdown 作为文档，递归扫描授权根内图片/视频；子目录 Markdown 只计数用于错误说明，不进入文档列表；
- `scanFileListWorkspace`：`webkitdirectory`/拖放的降级路径，提供同样的顶层文档模型与子目录资源索引；
- 跳过隐藏目录与常见生成目录，限制扫描条目/深度/单个资源大小；
- 替换资源时撤销旧 object URL。

工作区最近记录另在 `src/files/workspaceStore.ts`：IndexedDB 数据库 `deckup.v0.5.2.workspaces` 保存可持久目录句柄、工作区名、上次顶层文档路径/名称、文档数与时间。没有目录句柄的输入回退只存在于当前会话。

## 2. 文档模型与工作区切换

`LoadedDocument`（`App.tsx`）在单文件字段之外可选保存 `workspace`：

- 工作区根名称与顶层 `WorkspaceDocumentEntry[]`（路径、显示名、文件句柄或内存 File）；
- 当前活动路径；
- 目录句柄与最近工作区 ID。

打开文件夹时：

1. Chrome/Edge 先扫描目录；顶层无 Markdown 时给出错误，只有子目录有 Markdown 时提示改选子目录；
2. 一份顶层文档直接读取；多份时打开 `WorkspaceChooserModal`；用户取消/关闭会释放已生成的资源 URL；
3. 顶层文档列表按名称排序，切换文档复用工作区资源索引，不重新选择文件夹。

单文件打开时仍只有文件句柄。存在缺失本地资源时，顶栏和文档菜单显示“选择所在文件夹”。只有用户点击、文件名柄与所选目录顶层文件通过 `isSameEntry` 一致，才建立工作区；否则保持原状。没有文件句柄的降级浏览器只提示改走“打开文件夹”，不静默关联。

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

它建立文档级目标表并产生 `ANCHOR_DUPLICATE_NAME`、`ANCHOR_LINK_UNRESOLVED`、`ANCHOR_LINK_AMBIGUOUS` 警告；重复目标不进入目标表。代码、数学、备注、原始 HTML 注释与隐藏内容不参与（由 token/分页/清理阶段保证）。`render.ts` 的链接规则在存在 `anchorTargets` 时校验目标，给可用锚点链接添加 `data-ds-anchor-target`/`data-ds-anchor-id`，不可用目标移除 `href`；`SlideCanvas` 在根节点拦截锚点点击，网格/单页/放映调用 `App.handleNavigateAnchor`，演讲者窗口写入可见索引命令，HTML 客户端按导出的 `data-slide-index` 定位。锚点定义本身（`rawHtmlIsAnchorOnly`）不产生构建步骤。网格卡片表面通常禁用幻灯片内指针事件，只对锚点链接显式恢复 `pointer-events`，因此不改变卡片选中/双击主流程。

### 3.6 媒体组

`src/markdown/mediaPlugin.ts` 的 `ds_media_groups` core 规则识别“一个段落中只有媒体节点和空白”的段落：

- 单节点保持原有布局；
- 多节点组的布局必须全为 `inline` 或全为背景布局；混合布局与 `left`/`right` 多节点组报告 `MEDIA_GROUP_FALLBACK`，按背景网格回退；
- 段落渲染为 `.ds-media-group--inline` 或 `.ds-media-group--background`，设置 `data-ds-media-group` 与列数变量；inline 组用 flex 网格，背景组绝对定位在内容区后方；
- 组内每个媒体节点保留独立构建步骤，组本身不额外计步。

`.ds-media-group` 样式见 `src/styles/slides.css`：inline 组按显式媒体宽度/百分比换行，背景组按列数形成 `grid`，图像/视频保持 cover/fit 语义。

### 3.7 逐栏独立适配

`src/markdown/columnPlugin.ts` 为每栏输出 `.ds-column > .ds-column-inner`。`.ds-column-inner` 使用 `font-size: calc(1em * var(--ds-column-fit, 1))` 继承主题/整页缩放，并通过独立因子缩放。

`SlideCanvas` 的自动缩放在每次适配尝试中运行 `fitColumns`：

1. 把所有 `--ds-column-fit` 重置为 1，测量各 `.ds-columns` 的自然高度与内容容器 `scrollHeight`；
2. 用 `inner.clientHeight - (scrollHeight - groupsHeight)` 估算可分配给分栏区的高度；多个分组按自然高度比例分配；
3. 对组内每一栏独立下调 `--ds-column-fit`，直到该栏内容高度不超过目标或达到 0.55 的可读性下限；
4. 整页 `autoscale` 随后照常处理非分栏内容的溢出；`autoscale: false` 时仍执行分栏适配。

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

- 导入字体：读文件、扩展名/大小/合法性检查、`FontFace` 加载、存入 IndexedDB `deckup.v0.5.2.fonts`，下次启动在应用渲染前重新注册；
- 本机字体：仅在设置/字体面板显式点击“读取本机字体”后调用 `queryLocalFonts`，结果（家族/样式/PostScript 名）缓存于 localStorage，供本机和 `.dstheme` 匹配使用；不在打开文件、载入主题、放映或启动时自动请求；
- 字体解析结果和可用性以快照订阅给 App、ThemeStudio、SlideCanvas 和 Settings；
- `src/themes/css.ts` 将可用的本机/导入字体放在字体栈首位，后接主题内置角色字体、同角色 CJK 回退和通用字体；
- 块级 `::: ... font="..."` 与行内 `[文字]{font="..."}` 通过 `RenderEnv.resolveFontStack` 共享同一注册表：内置字体保持原映射；已授权系统字体和已加载导入字体可进入局部 CSS 栈，并把主题文字字体与内置回退作为后续字体；不可用时忽略 token 并产生渲染警告；
- 缺失时运行时回退，不修改主题；App 将回退警告加入兼容性报告。导入库/系统授权缺失也在这里判定。

导入字体库管理、本机字体授权和搜索在 `FontLibraryPanel` 中；主题字体角色本地覆盖在 ThemeStudio 的字体页签，`.dstheme` 导入可选择记录已授权的系统字体引用。导出 HTML 不打包这些字体；PDF 由浏览器打印，可能嵌入实际使用的字形。

## 5. 文件打开与刷新

### 5.1 打开流程

1. Chrome/Edge 单文件：`showOpenFilePicker`；文件夹：工作区扫描或最近工作区恢复；
2. 其他环境：文件/文件夹输入或拖放得到 `File` 列表；
3. 打开后立即解析并设置主题，不等待远程查询；
4. 工作区顶层多文档时先选择；文档菜单列出全部顶层文档并标记当前项；
5. 最近工作区从 IndexedDB 读取；打开时在用户点击后按需要重新请求权限，上次文档不在顶层时显示选择/回退。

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
- 导出播放器从 SlideCanvas 捕获最终 HTML，并写入 `data-build-total`；播放器脚本按当前步骤切换可见性/inert 与代码行高亮，支持 builds、build-lists 与代码高亮的前进/后退；不重新排版。导出的每页 section 带 `data-slide-index`，锚点链接用该值跨页跳转；脚注定义/编号随每页最终 HTML 导出。
- HTML 导出 ZIP 同时包含应用 `LICENSE`/`NOTICE`、`THIRD_PARTY_NOTICES.md` 以及 `licenses/` 字体/数学字体许可；PWA 预缓存也包含这些根许可文件，保证离线导出可用。
- print/PDF 使用导出舞台的最终状态，远程缓存图片与本地资源同样通过缓存解析显示；其限制与 v0.2.0 相同（浏览器打印、非 PDF/UA-2）。
- PWA 预缓存应用壳、内置字体、MathJax 与导出产物；导入字体和不包含在本机存储的目录句柄不属于预缓存内容。

## 8. 版本与本地存储

- localStorage 键均带 `deckup.v0.5.2.*`：设置、主题库、放映快照、`.dstheme` 溯源、本机字体家族缓存；
- IndexedDB：字体库 `deckup.v0.5.2.fonts`，最近工作区 `deckup.v0.5.2.workspaces`，FR-16 远程资源库 `deckup.v0.5.2.remote-resources`；
- 这些数据是可重建/辅助状态；清除后源 Markdown 仍可由外部编辑器打开；
- 设置抽屉的“清除本地应用数据”调用 `clearLocalFontData`（清空导入字体 + 系统字体缓存并注销 FontFace）、`clearRecentWorkspaces`（清空最近工作区 store）与 `clearRemoteResourceLibrary`（清空远程图片资源库），再删除所有 `deckup.v0.5.2.*` localStorage 键，重置主题预览/草稿、当前工作区 ID、远程图片开关、自动离线准备、按文档覆盖与相关 React 状态；
- 清除不会写入或删除磁盘上的 Markdown/媒体/目录，当前标签页内已打开的文档与句柄保留到刷新；不注销浏览器/操作系统级权限，也不删除 Service Worker 的 PWA 外壳缓存或其他版本键；
- 本版不修改 `versions/v0.1.0/`、`versions/v0.2.0/`、`versions/v0.3.0/` 与 `versions/v0.4.0/`。v0.4.0 的浏览器键不迁移；v0.5.2 以独立键重新开始应用本地数据。

## 9. FR-16 远程资源运行时（v0.5.1）

- `src/remote/url.ts`：远程媒体识别与规范化绝对 URL（去 fragment，保留 query/path 语义，拒绝非 HTTP(S)）；主机提取与缓存文件名。
- `src/remote/imageValidation.ts`：Content-Type 白名单与图片魔数检测（PNG/JPEG/GIF/WebP/AVIF/BMP/ICO/SVG）；SVG 仅接受无脚本、无外部引用/嵌入元素的受限文档。
- `src/remote/download.ts`：`fetch` 字节管线（CORS、credentials omit、no-store、no-referrer），并发 4、20 秒超时、50 MB 上限、可取消、逐项结果；写入前校验 MIME/魔数，并计算 SHA-256；失败保留原因。
- `src/remote/store.ts`：IndexedDB `deckup.v0.5.2.remote-resources`；记录以 URL 为 key，保存 Blob、Content-Type、大小、SHA-256、抓取时间。写入/配额错误向上报告，不降级写用户目录。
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
- 与 v0.4.0 Gate 0 原型相比，v0.5.2 使用 0.5.2 的 `dist`、产品化启动器标识/健康端点/版本信息，并纳入 FR-16 CSP。
- 未完成的发布门禁：Windows/Edge/Linux 实机、Firefox/Safari、签名/公证、安装/更新策略、完整 P0-B/P0 验收与 Gate 0 最终签收。

## 11. 当前未覆盖/仍待验收的高优先级项

完整 P0-A/P0-B 与 Gate 0 仍未关闭：Firefox/Safari 全量验证、浏览器层 FSA 权限撤销/重授与真实目录句柄、R2 首次写入性能达标、系统 PDF 字体嵌入/实际打印、正式 R1/R2 能力矩阵的 Edge/Windows/Linux 部分、PWA 外壳缓存清理与持久存储/配额的系统级矩阵、其他 P1 图表/导出/主题字段等仍未完成或未验收；[Gate 0 条件化进入决定](../../../gate0/GATE0-CONDITIONAL-P0B-DECISION.md) 已授权先行实现 v0.5.x 预览的最低范围；需求 v0.12.1 的 7.7 节正式化了预览通道（v0.12.2 基线未改变该例外）。v0.5.2 按 Apache-2.0 许可作为公开预览发布，但 Gate 0 与完整 P0-B 仍未通过。详见 [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)。
