# 第三方声明（v0.6.1）

本文件列出 v0.6.1 直接使用的第三方组件，以及随应用分发的字体/数学字体许可信息。锁定版本见 `package-lock.json`；更底层依赖的许可证随其 npm 包提供。

> 应用代码自 v0.5.1 起按 **Apache License 2.0** 提供，见版本根目录的 `LICENSE` 与 `NOTICE`；v0.6.1 的版权署名为 `Copyright 2026 Blueband21c`。历史版本 v0.1.0–v0.5.0 的目录未改动，也不在本版许可声明的重新声明范围内；本文件不改变其既有文件状态。

## 运行期直接依赖

| 组件 | 版本 | 许可证 |
| --- | --- | --- |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| markdown-it | 15.1.0 | MIT |
| markdown-it-footnote | 4.0.0 | MIT |
| markdown-it-task-lists | 2.1.1 | ISC |
| mathjax | 4.1.3 | Apache-2.0 |
| @mathjax/mathjax-newcm-font | 4.1.3 | Apache-2.0 |
| js-yaml | 5.6.0 | MIT |
| color-name | 2.1.1 | MIT |
| highlight.js | 11.13.0 | BSD-3-Clause |
| lucide-react | 1.92.0 | ISC |
| codemirror | 6.0.2 | MIT |
| @codemirror/lang-json | 6.0.2 | MIT |
| fflate | 0.8.4 | MIT |
| @fontsource-variable/inter | 5.3.2 | OFL-1.1 |
| @fontsource-variable/source-serif-4 | 5.3.2 | OFL-1.1 |
| @fontsource-variable/noto-sans-sc | 5.3.2 | OFL-1.1 |
| @fontsource-variable/noto-serif-sc | 5.3.2 | OFL-1.1 |
| @fontsource/jetbrains-mono | 5.3.1 | OFL-1.1 |

v0.6.1 未新增或移除运行期/构建期依赖；相较 v0.6.0 依赖无变化。v0.5.1 相较 v0.5.0 将 `fflate` 从 0.8.2 升级到 0.8.4。FR-15 便携启动器仅使用 Go 标准库，FR-16 的远程图片下载/校验/缓存使用浏览器原生 `fetch`、Web Crypto SHA-256、IndexedDB 与 Blob/Object URL。`@codemirror/lang-markdown` 与 Markdown 编辑器自 v0.2.0 起因只读定位移除；导入字体使用浏览器原生 `FontFace`，本机字体枚举使用浏览器 Local Font Access API。追加的轻量安装器测试通道另使用 NSIS/nfpm 作为打包工具，见下。

## 开发期直接依赖

| 组件 | 版本 | 许可证 |
| --- | --- | --- |
| vite | 8.4.4 | MIT |
| @vitejs/plugin-react | 6.3.1 | MIT |
| vite-plugin-pwa | 2.0.0 | MIT |
| typescript | 7.0.2 | Apache-2.0 |
| vitest | 5.1.2 | MIT |
| playwright | 1.66.0 | Apache-2.0 |
| @types/color-name | 2.0.0 | MIT |
| @types/js-yaml | 4.0.9 | MIT |
| @types/markdown-it-footnote | 3.0.4 | MIT |
| @types/node | 26.6.12 | MIT |
| @types/react | 19.3.4 | MIT |
| @types/react-dom | 19.3.0 | MIT |

**安装器打包工具（不进入应用运行时）：** Windows 安装器使用 NSIS 3.13 构建，NSIS 运行时嵌入安装器；其许可文本随 Windows 安装包以 `NSIS-COPYING.txt` 提供。Linux DEB/RPM 使用 nfpm 生成，nfpm 本身不进入安装包。macOS 安装器使用系统自带的 `codesign`、`hdiutil` 与 `pkgbuild`。以上工具只用于测试安装器的构建/验证，不新增应用运行期依赖。

## 随应用分发的字体与数学字体

- **Inter Variable、Source Serif 4 Variable、JetBrains Mono、Noto Sans SC Variable、Noto Serif SC Variable**：SIL Open Font License 1.1。许可证文本随应用提供在 `public/licenses/*-OFL-1.1.txt`，并会被包含进 HTML ZIP 的 `licenses/`。
- **MathJax 4 / MathJax New Computer Modern 字体数据**：Apache License 2.0。许可证文本在 `public/licenses/mathjax-Apache-2.0.txt` 与 `public/mathjax/LICENSE`，并会被包含进 HTML ZIP。
- 应用不打包或再分发 Deckset 的主题、字体、图标或图片；根目录的 `AEM3.1.dstheme` 是用户提供的参考样本，不在应用构建或导出中分发。

## 测试素材

`tests/fixtures/images/` 中的图片与 WebM 视频、`tests/fixtures/media-compat/` 中由同一项目测试资源复制的图片、`tests/fixtures/media-percent/` 中为 DPI/百分比回归合成的图片、`tests/fixtures/columns-media/` 中为栏内媒体容器回归合成的图片、`tests/fixtures/themes/` 中的项目自制 `.dstheme` / `.theme.json` 夹具、`tests/fixtures/fonts/DeckUpTestMono.woff2`（内部测试夹具名保留旧品牌；从项目已依赖的 JetBrains Mono OFL 字体复制并重命名，仅作导入字体测试夹具）、测试生成的导出与 `docs/evidence/` 中的验证截图由本项目为验证目的制作，不来自 Deckset 或第三方受保护素材。用户的 77 页参考演示只用于本地人工验证，不作为产品资源或测试夹具分发。

## 随应用分发的入门示例

`public/examples/decklide-tour/` 中的文字、SVG、MP4、GIF 与 10 张应用截图由本项目为 v0.6.1 入门示例原创或在本示例的当前应用状态中生成；它们不来自 Deckset、用户参考资料或第三方受保护素材。示例源码同时随公开仓库、源码归档、安装器和便携包分发，供用户阅读、复制与外部编辑。

## 已知依赖安全公告

v0.6.1 未改变依赖。2026-12-19 的审计结果：

- 生产依赖审计（`npm audit --omit=dev`）：**0 个漏洞**（45 个生产依赖）。
- 全量审计（`npm audit`）：4 个 moderate、0 high、0 critical，全部位于构建期 PWA 插件依赖链 `glob` / `minimatch` / `workbox-build` / `vite-plugin-pwa`，不进入浏览器运行时。依赖与 v0.6.0 相同；生产依赖仍为 0。
- `fflate` 0.8.2 的 `unzipSync` 公告（畸形 ZIP64 无限循环）已在 v0.5.1 通过升级到 0.8.4 修复；应用运行时仍只使用 `fflate` 的 ZIP **写入**能力。
- 后续版本应继续重新评估构建期依赖、升级可修复项并重跑审计。

## 许可文本获取

完整许可证文本可从各 npm 包的 `LICENSE`/`LICENSE.md` 文件或上游仓库获取；随应用分发的字体 / MathJax 文本已复制到 `public/licenses/`。运行 `npm run build` 后也可在 `dist/licenses/` 与 `dist/mathjax/LICENSE` 查看。
