# 主题与导入 — Decklide v0.11.0（继承 v0.10.0/v0.9.0 实现）

> 本版对外产品名为 **Decklide**（v0.5.1 及更早使用旧工作名 DeckUp）。内部主题格式标识 `deckup-theme`、存储前缀 `deckup` 与历史映射标签保留，不因对外更名而迁移。
>
> **v0.11.0 范围：** 主题模型、可视化编辑器、`.dstheme` 导入和字体库实现沿用 v0.10.0/v0.9.0，本版没有新增主题字段或 schema 变更。浏览器存储键使用新的 `deckup.v0.11.0.*`，不迁移 v0.10.0 及更早版本的主题、字体或设置。

## 1. 主题模型

主题格式是 `deckup-theme` JSON；当前支持 schemaVersion 1 与 2。v1 主题字段固定；v2 可增加可选 `localFonts` 角色覆盖：

```json
{
  "format": "deckup-theme",
  "schemaVersion": 2,
  "id": "UUID",
  "name": "主题名称",
  "fonts": { "body": "Inter Variable" },
  "localFonts": {
    "body": { "source": "system", "family": "Avenir Next", "style": "Regular" },
    "header": { "source": "library", "fontId": "font-uuid", "family": "Brand Sans" }
  },
  "styles": {
    "background": { "color": "#f7f2e8" },
    "text": { "...": "..." }
  }
}
```

样式角色：`background`、`text`、`textStrong`、`textEmphasis`、`header`、`quote`、`quoteAuthor`、`link`、`list`、`math`、`footer`、`slideNumber`。文本样式可包含字体、字重、字体样式、颜色、对齐、行高、文字缩放、字母大小写；链接额外有下划线；列表有项目符号与缩进；背景只有安全颜色。

- 颜色必须是安全颜色值；不允许 CSS 注入。
- `fonts` 中每个角色仍必须来自版本化的内置字体清单（`FONT_MANIFEST_VERSION = '1'`），作为内置回退，不含任意远程字体。
- `localFonts` 只存角色到本机/导入字体引用的映射：`source: "system"` 保存家族名与可选 PostScript/样式；`source: "library"` 保存应用字体库 ID 与可选显示信息。不得保存字体字节、绝对/相对路径、远程 URL 或浏览器句柄。
- 只含本机/导入覆盖的主题必须升级到 schemaVersion 2；v1 出现 `localFonts` 是校验错误。删除全部覆盖后编辑器仍保留 v2，降回 v1 只能由用户显式修改版本并确认。
- 文本缩放、行高、字重等有固定值域；校验错误以 JSON 路径返回。
- 应用内字体由 `@fontsource*` 提供，离线预缓存；没有远程字体请求。
- schema 详情与校验入口：`src/themes/schema.ts`。

### 1.1 主题图片滤镜

需求 v0.13.0 的主题图片滤镜不新增主题 JSON 字段，也不改变 `schemaVersion`。`src/themes/css.ts` 在 `buildThemeVars` 中由有效主题的背景色、文字色推导：

- `--ds-theme-image-overlay-color`：主题背景色；
- `--ds-theme-image-overlay-opacity`：按前景/背景对比度在 0.30–0.50 间推导；
- `--ds-theme-image-filter`：按前景/背景相对亮度方向给出饱和度与亮度近似。

背景/全幅图片按所在媒体容器是否有可见前景文字自动应用主题滤镜（整页媒体看整页；栏内背景媒体只看所在栏，其他栏文字不触发）；`filtered` 强制、`original` 关闭；显式图片预设/函数替换主题滤镜。该行为是浏览器近似，不声称与 Deckset 各主题的 Core Image 滤镜像素一致；逐主题比对属于待参考验证项，见 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。

## 2. 内置主题与名称

六个**原创**家族，每个三个配色变体：

| 家族 | 变体 |
| --- | --- |
| Quarto | Ivory / Dusk / Press |
| Monolith | Obsidian / Midnight / Terminal |
| Quiet | Paper / Fog / Sand |
| Kestrel | Cobalt / Ember / Citrus |
| Studio | Linen / Clay / Moss |
| Academy | Oxford / Slate / Parchment |

它们不是 Deckset 主题的复制品；本版新增或重命名了家族，避免与 Deckset 名称混淆。

### 名称解析优先级

1. 内置家族名（如 `Quarto` + swatch）或完整标签（如 `Quarto — Ivory`）；
2. 有限、版本化的 Deckset/旧版 DeckUp 别名映射（`DECKSET_THEME_MAPPING_VERSION = '1'`）；
3. 已安装的自定义主题；
4. 默认内置主题回退，并在兼容性报告/顶栏提示中说明。

映射表是有限表，不复制 Deckset 资源；未知名称不会被猜测。用户源文件的主题名与 swatch 会出现在报告里。

## 3. 源主题、预览主题与未保存草稿

- 文档的 `theme:` / `theme` 命令提供**源主题**。
- 主题托盘的预览选择是**会话内覆盖**，不写入 Markdown。
- 顶栏/托盘同时显示源主题与预览主题；源文件更新导致源主题变化时，会生成报告并在保持预览的同时更新标签。
- 打开抽屉编辑时会为当前有效主题创建草稿；草稿可来自内置、映射或自定义主题。
  - 从内置/映射主题复制时可另存为自定义主题。
  - 未保存草稿与主题库是两套状态；关闭抽屉前会询问。
  - 源文件实时刷新不会被草稿覆盖，也不会自动保存草稿。

## 4. 自定义主题库

- 库保存在当前浏览器 LocalStorage：`deckup.v0.11.0.custom-themes.v1`。
- 自定义主题只有**单一外观**，没有 swatch 索引；对自定义主题使用 swatch 会报告并忽略。
- 名称在全部内置、映射别名和自定义主题之间去重（忽略大小写与首尾空白）。
- 支持：复制、保存、另存为、重命名、删除、导出 `.theme.json`、导入 `.theme.json`。
- 删除或重命名正在被文档引用的主题前会警告；如果源主题消失，应用回退并报告。
- 主题库摘要显示导入标记；版本页签显示 schema、字体清单、映射表版本。
- 自定义主题仅存于浏览器；清空站点数据或使用另一浏览器会丢失，除非先导出 JSON。

### 自有主题 JSON 导入校验

`parseThemeJson` 在 schema 校验前拒绝：

- 超过 **256 KiB**；
- 顶层 key 或嵌套对象中出现重复键；
- 嵌套深度超过 32；
- 注释、尾逗号等非严格 JSON（由 `JSON.parse` 拒绝）。

结构与值域错误会返回 JSON 路径与可读消息；可视化编辑器在具体字段旁显示，保存按钮会被禁用。高级 JSON 编辑器中的语法错误包含位置；**语义错误的行/列定位仍不完整**（见覆盖矩阵）。

## 5. `.dstheme` 单向导入

`.dstheme` 是外部参考主题文件；Decklide 只做“Deckset → Decklide”的单向转换，不生成 `.dstheme`。

### 输入与拒绝

- 最大 **1 MiB**。
- 只接受 JSON 对象，并且至少有 `baseTheme`、`baseCustomizations` 或 `customizations` 之一。
- 不是 `.theme.json` 的另一种写法；纯自有主题 JSON 不能从 `.dstheme` 入口导入。
- JSON 语法错误、非对象、不满足结构的文件以报告中的错误显示，不能保存。

### 映射与报告

转换前的报告包含：

- 基础主题映射：`.dstheme` 的 base identifier + variant → Decklide 家族 + swatch；
- 已映射字段、忽略字段、使用基础主题默认值的字段、字体替换；若用户已显式授权读取本机字体，报告单独列出“本机字体匹配”（来源、目标家族、内置回退）；
- 不支持/未知字段、未知枚举、对基础主题或方案的回退；
- 错误（阻塞保存）与警告。

常见字段涵盖颜色、对齐、字母大小写、下划线、字体、列表项目符号/缩进、引用与引用作者、数学颜色/对齐/行高/缩放、页脚/日期、页码颜色/对齐/缩放/行高。映射不支持任意 CSS、任意字体下载或主题资源。

### 保存语义

- 所有 `.dstheme` 导入在保存前都必须经过报告模态确认。
- 生成独立的所有者 ID；同名主题必须改名，除非正好是同一来源 ID 的替换。
- 再次导入同一 `identifier` 时，提供“替换已有导入主题”或“另存为新主题”。
  - 替换保留原主题 ID，并更新字段/报告；
  - 另存为新主题会新建 ID，但保留来源标识；名称必须唯一。
- 导入来源记录在 `deckup.v0.11.0.dstheme-provenance.v1`（源文件名/标识、基础主题、映射摘要、时间等），用于后续同源替换判断。
- 删除自定义主题会移除对应来源记录。
- `.dstheme` 不随 HTML 导出分发，也不被“导出主题”生成。

### 字体

`.dstheme` 中的字体族优先匹配用户已显式授权、可枚举的本机字体（精确或去掉常见 style 后缀的家族匹配）；匹配成功时写入 v2 的 `localFonts` 角色覆盖，同时保留 `fonts` 的版本化内置映射作为回退。未授权、不可枚举、不匹配或浏览器不支持时使用内置回退。报告分别显示本机匹配与内置替换；本机字体不会被复制、打包或上传。字体替换只为可读性和可离线性，不声称完整复刻原字体。

## 6. 本机/导入字体库

- 设置抽屉和主题编辑器“字体”页签都可打开字体面板；本机字体读取只在用户点击后调用 `queryLocalFonts`。
- 支持 Local Font Access 的 Chromium 浏览器（现有正式范围以 Chrome/Edge 为主；Vivaldi/Chromium 以实际 API 与平台验收为准）可读取本机字体家族；Firefox/Safari 使用导入字体文件路径。
- 导入字体支持 `.ttf`、`.otf`、`.woff`、`.woff2`（当前实现上限 25 MiB/文件），经 `FontFace` 验证后存入 IndexedDB `deckup.v0.11.0.fonts`；删除导入字体会移除字体库条目和已注册字体。
- 主题编辑器可为本机/导入字体选择角色覆盖，并显示不可用回退状态；缺失字体会在兼容性报告中给出非阻塞警告。
- 块级容器 `font="..."` 与行内 `[文字]{font="..."}` 使用同一注册表：自定义字体可用时进入局部字体栈并把主题文字字体作为回退；不可用时忽略该 token 并给出渲染警告，源文件和主题不改写。
- 主题和 HTML 导出只包含字体引用/回退链，不包含本机或导入字体文件；PDF 由浏览器打印，可能嵌入实际使用的字形，导出/许可提示需保留。
- `.theme.json` 导出包含 `localFonts` 引用；在缺少相应字体的设备上仍按 `fonts` 回退，不视为主题语法损坏。

## 6.1 已知限制


- `.dstheme` 映射是有边界的兼容层，不是 Deckset 主题的完整实现；未知版本结构、字段或字体可能报告后忽略或回退。
- 未在 `.dstheme` 中提供的角色会使用映射基础主题的默认值；报告会列明。
- 导入主题不携带背景图、代码高亮配色或任意作品资源。
- 自有主题 JSON 的高级编辑器只支持 schema 允许的字段；不支持写任意 CSS。
- 语义校验错误的行列号、完整 i18n 文案、主题库的导出包含未保存草稿等仍属后续改进项。
- 字体库文件内部家族名未从二进制中解析，当前以文件名作为显示家族名；同名显示可能需要用户自行管理。
- 本机字体的 PostScript/样式匹配尽力而为；跨设备缺字体时回退到内置字体。
- PDF 对字体的嵌入由浏览器/打印引擎决定，本版未逐一验证每个字体许可与嵌入行为。

引用 AEM3.1 等用户参考文件只用于手动兼容性检查；它们不随本应用分发，也不包含在自动夹具中。自动 `.dstheme` 测试使用 `tests/fixtures/themes/synthetic-studio.dstheme` 这一项目自制的等价夹具。