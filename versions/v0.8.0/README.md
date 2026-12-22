# Decklide v0.8.0 — 演讲者幻灯片导航（本地实现候选）

**应用版本：** 0.8.0（本地候选，未发布）  
**启动器源码版本：** `0.8.0-preview`  
**完整需求基线：** **v0.16.0**（新增 P1 FR-24 演讲者幻灯片导航；继承 v0.15.0 的 FR-22 本地 PDF 第一页与 FR-23 演示可靠性）  
**日期：** 2026-12-22  
**本地数据：** 新命名空间 `deckup.v0.8.0.*`；不迁移 v0.7.0 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`

> **状态：** 本版是独立目录 `versions/v0.8.0` 中的本地实现候选，**尚未公开上传或发布**；当前公开预览仍为 v0.7.0。可在本目录应用、验证和继续开发，但本版尚未生成便携包、安装器、源码归档或 GitHub Release。v0.7.0 及更早目录、公开仓库和 Release 未修改。

## 本版范围

### FR-24 演讲者幻灯片导航（P1）

- 应用内演讲者窗口底部新增缩略图导航条，默认展开，可收起/展开；提供“全部幻灯片”网格浮层。
- 每个当前可见幻灯片一张真实缩略图；隐藏页不显示；构建步骤（builds）不拆成多张缩略图。缩略图沿用全片网格/单页/演讲者的解析、主题、数学、媒体和本地 PDF 首页渲染，采用延迟加载。
- 当前页高亮；翻页、Home/End、内部锚点、缩略图或全部幻灯片跳转后，当前缩略图自动滚入视野。
- 点击/键盘激活非当前页缩略图后，演讲者与观众窗口同步跳到目标页，并从该页第 0 个构建步骤开始；点击当前页缩略图不发送跳页、不重置构建。在“全部幻灯片”浮层中点击当前页只关闭浮层、不重置。
- “全部幻灯片”浮层只属于演讲者窗口：当前页高亮，点击页面后同步跳转并关闭；支持关闭按钮、Escape 与点击背景，打开时焦点进入当前页，关闭后回到“全部幻灯片”触发按钮。
- 隐藏页不出现在导航条或浮层；观众视图、离线 HTML 播放器和导出不新增导航。主查看界面继续遵守“不设置 PowerPoint 式固定左侧缩略图栏”的既有边界。
- 本需求是 **Decklide 自身扩展**，PowerPoint 仅作交互参照，不属于 Deckset 兼容义务；它批准在 P0-B 关闭前作为 P1 先行实现（见需求 7.7），不改变 P0-A/P0-B 范围。

### 继承的 v0.7.0 基线

- **FR-22（P0）：** 本地 `.pdf` 第一页作为图片源；远程 PDF 始终拒绝；不显示后续页、不提供页码选择或 PDF 内部交互。
- **FR-23（P1）：** Screen Wake Lock、Chrome/Edge 多屏自动演讲者窗口、结束自动关闭、默认开启的多屏自动演讲者设置。
- v0.7.0 的图片兼容、主题/字体、构建步骤、MathJax、PWA 离线、FR-15 便携包、FR-16 远程图片离线准备、导出与只读工作区实现继续有效。内置示例、19 个本地资源、10 张 v0.7.0 截图和 22 个示例源文件沿用 v0.7.0，不在本版重新生成。
- 本地数据切换到 `deckup.v0.8.0.*`，不迁移 v0.7.0 及更早数据。

## 实现入口

| 文件 | 作用 |
| --- | --- |
| `src/components/PresenterSlideNavigator.tsx` | 演讲者底部缩略图导航条、延迟渲染缩略图、全部幻灯片模态浮层、当前页焦点与滚动 |
| `src/components/PresenterApp.tsx` | 接入导航条；处理与观众窗口的 goto 同步、当前页 no-op 和模态期间键盘隔离 |
| `src/styles/app.css` | 演讲者底部导航、缩略图、全部幻灯片浮层的视觉与响应式规则 |
| `tests/e2e/presenter-navigation.spec.ts` | FR-24 的缩略图条、构建/隐藏页、全部幻灯片、键盘、焦点与 105 页长演示 E2E |
| `tests/fixtures/presenter-navigation/` | FIX-20 的 61 个可见页 + 1 个隐藏页、构建页、数学/图片/本地 PDF、备注 |
| `tests/fixtures/presenter-navigation-large/` | FIX-20 的 105 页纯文本长演示 |
| `src/deck/presenterNavigationFixture.test.ts` | 两个 FIX-20 夹具的页数、隐藏页、标题与媒体/数学/构建内容校验 |

## 验证摘要

- `npm test`：**204/204**（21 个测试文件；新增 2 个 FIX-20 夹具测试）。
- `npm run build`：通过；PWA 预缓存 **706** 条目。
- 真实 Chrome stable 159.0.8154.108 标准 Web E2E：**55/55**（新增 2 个 FR-24 测试）。
- Go 测试与 `go vet`：通过（启动器版本与 `version.json` 读取测试已更新为 v0.8.0 / 0.16.0）。
- 当前验证范围是源码、单元测试、构建和标准 Web E2E；便携包、安装器与源码归档未按 v0.8.0 重建。
- 详细的验证、证据、已知限制见 [验证记录](./docs/TESTING.md) 与 [v0.8.0 证据](./docs/evidence/v0.8.0/README.md)。

## 尚未执行的发布与验收

- 所有者对本版演讲者导航的手工逐项验收；AC-44–AC-45 / FIX-20 的最终手工签收。
- 便携包、安装器和源码归档尚未按 v0.8.0 重建；Windows x64/Linux x64 实机、Firefox/Safari、签名/公证与自动更新器未完成。
- v0.7.0 已记录的未关闭项仍保留：FR-22/AC-40 与 Deckset PDF 参考、FR-23/AC-41–AC-43 的真实安装版/跨平台/双屏/长期屏保、Gate 0 与完整 P0-B/P0 等。
- 未获得公开发布授权；本版不能写成 GitHub Release 或“当前公开预览”。

## 相关记录

- [需求 v0.16.0](../../deckset-web-requirements-prompt-v0.16.0.md)
- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [FR-24 实现记录](./docs/FR-24.md)、[FR-22](./docs/FR-22.md)、[FR-23](./docs/FR-23.md)
- [验证记录](./docs/TESTING.md)、[v0.8.0 证据](./docs/evidence/v0.8.0/README.md)
- [架构说明](./docs/ARCHITECTURE.md)、[第三方声明](./docs/THIRD_PARTY_NOTICES.md)
- [上一版公开预览 v0.7.0](../v0.7.0/README.md)

## 本地运行

```bash
cd versions/v0.8.0
npm ci
npm test
npm run build
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" npx playwright test
```
