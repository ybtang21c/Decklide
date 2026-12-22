# 验证记录 — Decklide v0.8.0（本地实现候选）

**范围：** v0.8.0 新增 FR-24 演讲者幻灯片导航（需求 v0.16.0，P1）；继承 v0.7.0 的 FR-22 本地 PDF 第一页与 FR-23 演示可靠性。  
**结论：** 源码、单元测试、生产构建、标准 Web E2E 与 Go 启动器测试通过；FR-24 的自动化覆盖如下。**本版尚未打包、安装器/便携包未重建、未公开发布**；AC-44–AC-45 的最终人工验收、跨平台验证与 v0.7.0 继承的未关闭项仍待补。

## 环境

- macOS arm64（本机）。
- Node.js v24.13.0、npm 11.21.3；Vitest 5.1.2；Playwright 1.66.0。
- 真实 Google Chrome 稳定版 159.0.8154.108（本机 headless 测试使用该安装）。
- Go 1.27.4（便携启动器测试/`go vet`）。

## 结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `npm test` | **204/204** 通过（21 个测试文件） | [unit-tests.log](./evidence/v0.8.0/unit-tests.log) |
| `npm run build` | 通过；PWA 预缓存 **706** 条目 | [build.log](./evidence/v0.8.0/build.log) |
| 标准 Web E2E（Chrome 159） | **55/55** 通过；新增 FR-24 2 项 | [e2e-standard.txt](./evidence/v0.8.0/e2e-standard.txt) |
| Go 测试 / `go vet` | 通过 | [go-test.log](./evidence/v0.8.0/go-test.log)、[go-vet.log](./evidence/v0.8.0/go-vet.log) |
| FR-24 夹具解析测试 | 61 可见页 + 1 隐藏页、105 页长演示；标题/媒体/数学/构建内容符合预期 | [unit-tests.log](./evidence/v0.8.0/unit-tests.log)、[FR-24](./FR-24.md) |

计数变化相对 v0.7.0：Vitest 202 → 204（新增 2 个 FIX-20 夹具测试）；标准 Web E2E 53 → 55（新增 `presenter-navigation.spec.ts` 2 项）。生产构建的 PWA 预缓存仍为 706 项。

## FR-24 自动化覆盖

- 缩略图条默认展开、可折叠；61 张可见页缩略图；隐藏页不出现在 rail/全部幻灯片中。
- 当前页高亮/`aria-current`；缩略图延迟渲染，61 页 rail 与全部幻灯片浮层初始只渲染部分页面；105 页长演示可进入演讲者视图、打开全部幻灯片并跳到末页。
- 点击当前页缩略图不重置构建步骤；点击其他页后返回目标页从第 0 个构建步骤开始；全部幻灯片浮层点击当前页只关闭、不重置。
- 全部幻灯片：当前页焦点、点击目标页同步并关闭、Escape/背景点击/关闭后焦点恢复、浮层期间背景快捷键不翻页。
- 缩略图内部链接/媒体不成为交互入口；缩略图使用真实主题、数学、图片与本地 PDF 渲染。
- 标准观众视图无该导航；现有 presenter 同步、黑屏/暂停/Home/End/构建等标准 E2E 行为未改变（标准 E2E 全部通过）；便携播放路径未在本版重跑。

## 未在本版重跑的验证

- 便携包 E2E、Go 便携启动器打包/烟测与安装器构建：本版未按 v0.8.0 重建包。便携 E2E 与安装器验证的上一记录属于 v0.7.0，不能当作 v0.8.0 结果。
- Windows x64/Linux x64 实机、Firefox/Safari、签名/公证、自动更新器。
- v0.7.0 的完整人工验收、Deckset PDF 参考、真实多屏/长期屏保等既有项。

## 证据目录

- [v0.8.0 证据说明](./evidence/v0.8.0/README.md)
- [FR-24 实现记录](./FR-24.md)
- [需求基线记录](./REQUIREMENTS-BASELINE.md)
- [需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- v0.7.0 的详细基线验证见 [v0.7.0 验证记录](../../v0.7.0/docs/TESTING.md) 与 [v0.7.0 证据](../../v0.7.0/docs/evidence/v0.7.0/README.md)。
