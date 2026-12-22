# PDF 测试夹具（FIX-18）

这些 PDF 是 Decklide v0.7.0 为 FR-22/AC-40/FIX-18 在项目内合成的测试文件，
不来自 Deckset、用户课程资料或用户提供的 `example/1.3-内积空间-SL.pdf`。
它们只用于自动化与人工验收，不是产品运行资源。

## layout/

| 文件 | 性质 |
| --- | --- |
| `single-page.pdf` | 1 页 640×360 pt，嵌入项目内的 Arimo 字体，含色块与几何图形 |
| `single-page.png` | 同尺寸 640×360 px PNG 对照（无 DPI 元数据，按 72 dpi 即 640×360 逻辑点） |
| `multipage.pdf` | 3 页，第 1 页浅蓝、第 2 页浅绿、第 3 页浅黄；用于验证只渲染第一页 |
| `crop-rotate.pdf` | MediaBox 640×400 pt，CropBox 320×240 pt，`/Rotate 90`；可见页面为 240×320 pt |
| `transparent.pdf` | 页面背景未绘制；用于验证透明区域和落在幻灯片主题背景上的效果 |
| `embedded-font.pdf` | 使用嵌入 Arimo 的文本；验证嵌入字体不依赖设备字体 |
| `standard-fonts.pdf` | 使用 Helvetica / Times Roman / Courier 基线 14 字体且不嵌入；验证 PDF.js 本地标准字体数据 |
| `demo.md` | 覆盖 inline 百分比、背景、媒体组、分栏、构建步骤、嵌入/标准字体与可访问性意图的测试 deck |

## options/

| 文件 | 性质 |
| --- | --- |
| `single-page.pdf`、`transparent.pdf` | 从 layout 复制的项目自制 PDF |
| `demo.md` | 覆盖 `left`/`right`、`fit`/`fill`、inline 媒体组、显式 `background`/`informative` 与 `alt(...)` |

## errors/

| 文件 | 性质 |
| --- | --- |
| `encrypted.pdf` | AES-256 加密，用户口令为 `decklide-password`；用于验证无密码输入 UI 时的可见错误占位 |
| `corrupt.pdf` | 截断的 PDF 数据；用于验证损坏文件不会静默消失或使页面崩溃 |
| `no-pages.pdf` | 有效但页面树为 0 页的最小 PDF |
| `oversized-page.pdf` | 可见页面 20000×1000 pt，超过产品页面尺寸上限 |
| `too-many-pages.pdf` | 2001 页，用于验证页数读取上限 |
| `demo.md` | 同时包含本地失败、缺失路径与远程 PDF 引用；用于失败聚合与导出风险检查 |

## security/

| 文件 | 性质 |
| --- | --- |
| `active-content.pdf` | 含 `/OpenAction` JavaScript 动作、外部 link annotation、带 JS 动作的文本表单、嵌入附件和 FileAttachment annotation |
| `demo.md` | 验证静态图片展示，不执行脚本/动作、不生成可聚焦的链接或表单、不把动作带入导出 |

`active-content.pdf` 的动作 URL 使用 `http://127.0.0.1:4192/pdfjs/...`（动作应永不执行）；
远端 PDF 测试引用使用 `https://example.invalid/remote.pdf`，仅用于断言没有网络请求。

所有 PDF 均在项目内通过本地脚本合成；Arimo 为 SIL OFL 1.1 字体。夹具的属性与渲染
期望见 `docs/FR-22.md` 与 `docs/TESTING.md`。
