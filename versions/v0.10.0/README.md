# Decklide v0.10.0 — 源文件画幅与自定义比例（公开预览）

**应用版本：** 0.10.0（公开预览，已发布）  
**启动器源码版本：** `0.10.0-preview`  
**完整需求基线：** **v0.18.0**（新增 P1 FR-26 源文件画幅预设与自定义比例；继承 v0.17.0 的 FR-25 多屏布局/Esc/X、v0.16.0 的 FR-24 演讲者导航、v0.15.0 的 FR-22/FR-23）  
**日期：** 2026-12-22（实现与需求基线）；2026-12-23 发布（Asia/Shanghai）  
**本地数据：** 新命名空间 `deckup.v0.10.0.*`；不迁移 v0.9.0 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`

> **状态：** v0.10.0 已作为未签名 GitHub **Pre-release** [`v0.10.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview) 公开预览发布，发布包含便携包、五个安装器、源码归档与校验文件。v0.8.0、v0.9.0、v0.10.0 源码同次提交到公开仓库；v0.8.0/v0.9.0 未单独发布，v0.9.0 的旧候选目录未被覆盖。当前公开预览为 v0.10.0；v0.7.0 为上一版公开预览。所有者尚未对 v0.9.0 或 v0.10.0 做逐项人工验证；其“相信问题不大”的反馈不等同于验收。

## 本版范围

### FR-26 源文件画幅预设与自定义比例（P1）

- 只扩展 Markdown 源文件的整篇 `aspect-ratio` 设置；**不增加**应用内比例选择器、输入框、会话预览或 Presentation 页签，应用继续严格只读、不写 `.md`。
- 保留既有五种画幅 **16:10、16:9、4:3、1:1、4:5**，新增 **3:4**；接受任意十进制正整数 `宽:高`，比例限制为 **1:4–4:1（含边界）**，例如 `9:16`、`21:9`、`5:4`。宽高必须是正整数，**不接受小数、0、负数、像素尺寸、单位或其他分隔符**；非最简比按等价比例使用。
- 支持 YAML frontmatter 和旧式全局命令 `aspect-ratio:`；旧式命令仍覆盖 YAML；整篇统一，不做逐页覆盖。非法值报告并忽略，没有任何合法来源时使用默认 `16:9`；不修改源文件。
- 有效画幅统一作用于全片网格、单张查看、放映、演讲者窗口/缩略图、HTML 导出、PDF/打印；自定义比例仍受 FR-14 的自动缩放、可读性阈值与溢出告警约束，不新增任意 CSS 或像素尺寸语义。
- 验收按新增 AC-48、FIX-22；不改变已有 P0 五种画幅的 P0 最低验收。实现记录见 [FR-26](./docs/FR-26.md)。

### 继承范围

- **FR-25（v0.17.0，P1）：** 多屏默认主显示器演讲者/扩展显示器原生全屏投影片、双窗口 Esc 结束、X 本次放映内交换与单张视图 Esc 返回。实现记录见 [FR-25](./docs/FR-25.md)；v0.9.0 目录保持不变。真实双屏/原生全屏人工验收仍待补。
- **FR-24（v0.16.0，P1）、FR-23/FR-22（v0.15.0/v0.14.0）：** 演讲者底部缩略图导航与全部幻灯片浮层、屏幕唤醒与自动演讲者/结束关闭、本地 PDF 第一页继续有效；AC-44–AC-45 等人工验收保持未关闭。
- 公共 Web 功能、内置示例、主题/导出/离线/工作区实现沿用 v0.9.0；本版只扩展画幅源语法并同步文档。

## 实现入口

| 文件 | 作用 |
| --- | --- |
| `src/deck/types.ts` | `normalizeAspectRatio` 校验正整数 `宽:高`、1:4–4:1 范围；`getAspectRatioDimensions` 统一逻辑画布尺寸（保持既有五种不变） |
| `src/deck/parser.ts` | YAML 与旧式 `aspect-ratio` 全局命令使用新校验；非法值报告、忽略与默认回退 |
| `src/App.tsx` / `src/components/PresenterApp.tsx` | 网格、单张、放映与演讲者窗口统一调用画幅尺寸函数 |
| `src/components/SettingsPanel.tsx`、`public/examples/decklide-tour/` | 源语法帮助与内置示例文档更新；没有新增画幅控件 |
| `src/deck/aspectRatio.test.ts` | 8 个画幅解析/尺寸/边界/超大整数单测 |
| `src/deck/parser.test.ts` | 自定义/YAML/旧式命令/非法值与回退用例 |
| `tests/fixtures/aspect-ratio/` | FIX-22：3:4、21:9、1:4、4:1 合成文档 |
| `tests/e2e/aspect-ratio.spec.ts` | 3 个 E2E：3:4 网格/单张/放映/演讲者/缩略图与无应用内选择器；21:9 HTML/打印；1:4/4:1 边界 |

## 验证摘要

- `npm test`：**219/219**（23 个测试文件；新增 8 个画幅单测与 3 个解析入口/回退用例）。
- `npm run build`：通过；PWA 预缓存 **706** 条目。
- 真实 Chrome stable 159 标准 Web E2E：**62/62**（新增 3 项；`aspect-ratio.spec.ts`）。
- Go 测试与 `go vet`：通过（启动器版本/需求基线更新为 0.10.0 / 0.18.0）。
- 边界 1:4/4:1 的 E2E 使用简单内容，验证不崩溃、比例正确；极端比例下真实内容可读性并不保证，仍由 FR-14 的自动缩放/告警约束并在验收中记录限制。
- 便携包 E2E：**62/62**。因本机已有 v0.7.0 实例占用默认端口 47831，本轮在隔离端口 47832 上运行完整便携包 E2E；默认端口冒烟未重跑。
- 产物：macOS arm64 DMG/PKG、Windows x64 NSIS、Linux x64 DEB/RPM、macOS arm64 便携 ZIP 与源码归档已构建；五个安装器和便携 ZIP 的校验值通过，安装器 payload 与 `dist`/示例源码一致。macOS DMG/PKG 展开与健康检查、DMG 桌面 SSE 生命周期（关闭最后页面后服务退出）通过；Windows/Linux 只做结构/内容检查，尚未在对应实机安装或运行。
- 真实双屏/原生全屏、v0.9.0 的待补人工验收及本版人工验收仍未完成。详见 [验证记录](./docs/TESTING.md) 与 [v0.10.0 证据](./docs/evidence/v0.10.0/README.md)。

## 发布结果与未关闭验收

- 所有者在本轮明确要求生成安装包并提交 GitHub；v0.10.0 已按此发布为未签名 GitHub Pre-release `v0.10.0-preview`。v0.8.0/v0.9.0 仅作为源码历史提交，没有单独 Release 或安装包。
- AC-48/FIX-22 的所有者逐项验收；v0.10.0 与继承的 v0.9.0 的 AC-42/AC-43 修订项、AC-46/AC-47、真实双屏与原生全屏验证；v0.8.0 的 AC-44–AC-45 与更早未关闭项。
- Windows/Linux 实机、Firefox/Safari、macOS Developer ID 签名/公证、自动更新器；便携包默认端口冒烟与 v0.9.0/v0.10.0 的最终人工验收仍未完成。

## 相关记录

- [需求 v0.18.0](../../deckset-web-requirements-prompt-v0.18.0.md)
- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [FR-26 实现记录](./docs/FR-26.md)、[FR-25](./docs/FR-25.md)、[FR-24](./docs/FR-24.md)
- [验证记录](./docs/TESTING.md)、[v0.10.0 证据](./docs/evidence/v0.10.0/README.md)
- [架构说明](./docs/ARCHITECTURE.md)、[主题与导入](./docs/THEMES.md)、[第三方声明](./docs/THIRD_PARTY_NOTICES.md)
- [GitHub Pre-release v0.10.0-preview](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)
- [发布资产与校验（GitHub Release）](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)
- [v0.9.0（未单独发布）](../v0.9.0/README.md)、[v0.8.0（未单独发布）](../v0.8.0/README.md)、[上一版公开预览 v0.7.0](../v0.7.0/README.md)

## 本地运行

```bash
cd versions/v0.10.0
npm ci
npm test
npm run build
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" npx playwright test
```
