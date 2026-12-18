# 需求基线记录 — v0.12.2 / v0.5.2 预览

**应用版本：** v0.5.2（公开预览）  
**日期：** 2026-12-18  
**需求基线：** [deckset-web-requirements-prompt.md](../../../deckset-web-requirements-prompt.md) v0.12.2（2026-12-18）

本版从 v0.5.1 复制到独立版本目录，执行产品名称由 DeckUp 改为 **Decklide** 的发布准备。它不增加或删减 P0/P1 功能范围，也不改变 v0.12.1 的 7.7 预览通道、最终 P0-B 或 Gate 0 要求。需求 v0.12.2 只记录产品名称与 OD-02 状态更新；Apache-2.0 许可自 v0.5.1 起继续有效。

## 1. 所有者确认（2026-12-18）

1. **产品名称：** 由旧工作名 DeckUp 改为 **Decklide**。
2. **版本路线：** 新建需求 v0.12.2 与应用版本 v0.5.2；保留 v0.1.0–v0.5.1。
3. **改名范围：** 对外 UI、PWA、页面标题、包名/可执行文件、README/文档、发布物与 LICENSE/NOTICE 改为 Decklide；本地存储前缀、主题 schema 标识、旧版映射名称等内部技术标识保留 deckup/DeckUp。
4. **许可/版权：** Apache-2.0（范围自 v0.5.1 起）；NOTICE 版权署名 `Blueband21c`。
5. **发布渠道：** [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview) + 公开源码仓库 [ybtang21c/Decklide](https://github.com/ybtang21c/Decklide)；所有者批准发布。
6. **公开仓库范围：** 仅发布 v0.5.2 源码、文档、许可证与项目自制测试夹具；排除 `example/` 用户参考素材、`.tooling` 与构建/测试产物。
7. **法务复核：** 所有者确认 `.dstheme` 法务复核与正式商标/域名/包名检索已完成（2026-12-18）；工程侧 [非法律风险摘要](../../../release/v0.5.2-preview/DSTHEME-LEGAL-RISK-BRIEF.md) 保留作背景记录。
8. **最终范围不变：** Gate 0 仍未通过；最终 P0-B/公开首版仍需完成延期门禁，预览不构成验收通过。

相关记录：[需求变更 v0.12.2](../../../CHANGELOG.md)、[v0.5.2 发布准备](../../../release/v0.5.2-preview/README.md)、[v0.5.1 所有者决策](../../../release/v0.5.1-preview/DECISIONS.md) 与 [Gate 0 条件化进入决定](../../../gate0/GATE0-CONDITIONAL-P0B-DECISION.md)。

## 2. v0.5.2 变更范围

- **对外名称：** 应用 UI、PWA、页面标题、包名/可执行文件、发布物与许可文件显示 Decklide；旧工作名 DeckUp 在历史版本与技术映射中保留。
- **版本与数据：** 版本 0.5.2、启动器 0.5.2-preview；浏览器 localStorage/IndexedDB 使用 `deckup.v0.5.2.*`；不迁移 v0.5.1 或更早版本的本地数据。
- **许可/版权：** LICENSE/NOTICE 随 Web、HTML 导出与便携包分发；版权署名 `Copyright 2026 Blueband21c`；Apache-2.0 范围保持 v0.5.1 及之后。
- **继承：** Chrome 核心、FR-15 便携离线包、FR-16 远程图片离线预检/缓存、CSP 方案 A、`fflate` 0.8.4 与便携冒烟等待加固均继承自 v0.5.1。
- **需求基线：** v0.12.2；P0/P1 功能范围、预览例外与门禁不变。

## 3. 预览范围（需求 7.7，沿用 v0.12.1 例外）

- 目标平台：macOS arm64 + 最新稳定版 Google Chrome。
- 最低能力：Chrome 核心查看/主题/放映/导出 + FR-15 + FR-16。
- 明确延期：Windows/Edge/Linux、Firefox/Safari、签名/公证、浏览器层 FSA 权限撤销、系统 PDF、R2 首写/低端性能、完整 P0-B AC/质量门、最终 Gate 0。
- 未签名预览的 Gatekeeper 放行方法与风险提示见 [便携包说明](../portable/README.md) 与包内 README。
- 所有者已确认正式商标/域名/包名检索与 `.dstheme` 法务复核完成并批准按预览范围发布；公开版本见 [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)。

## 4. 版本隔离与本地数据

- 本版独立目录、独立 `package.json`/锁文件、独立 `dist`、测试、便携包与文档。
- localStorage / IndexedDB 均切换为 `deckup.v0.5.2.*`；不读取/覆盖 v0.5.1 或更早版本的本地数据，也不迁移到旧版本。
- v0.1.0–v0.5.1 目录不被修改；v0.5.2 的 Apache-2.0 声明适用于本版及其发布物，许可范围口径为自 v0.5.1 起。
- 内部技术标识（存储前缀 `deckup`、主题 schema `deckup-theme`、字体家族 `DeckUpLibrary_`、测试字体 `DeckUpTestMono`、旧版映射标签等）保留，不因外品牌更名而破坏格式兼容。

## 5. 仍未关闭

- **Gate 0 / 完整 P0-B：** 未通过；未关闭项见 [v0.5.2 需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md) 和 [Gate 0 状态](../../../gate0/GATE0-DECISIONS.md)。
- **签名/公证：** 本次明确接受未签名分发；正式稳定版前应完成签名/公证。
- **范围限制：** Firefox/Safari、Windows/Edge/Linux、FSA 权限撤销/真实目录句柄、系统 PDF、R2 首写/低端性能、完整 AC/无障碍/77 页专项等未验收。

## 6. 证据位置

- [v0.5.2 验证记录](./TESTING.md)
- [v0.5.2 证据目录](./evidence/v0.5.2/)
- [v0.5.2 需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- [v0.5.2 便携包说明](../portable/README.md)
- [v0.5.2 发布准备](../../../release/v0.5.2-preview/README.md)
- [公开预览 GitHub Release](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)
- [名称初步筛查](../../../release/v0.5.2-preview/NAME-SCREENING.md)
