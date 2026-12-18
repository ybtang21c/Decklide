# Decklide v0.5.2（公开预览）

**需求基线：v0.12.2** · **应用版本：v0.5.2** · **启动器版本：0.5.2-preview** · **日期：2026-12-18**

Decklide 是一个严格只读、本地优先、可离线的浏览器幻灯片查看器。**Decklide** 是产品的新对外名称（旧工作名为 DeckUp，已在 v0.12.2/v0.5.2 停用）。本版基于 v0.5.1，不新增功能范围，完成对外与包装品牌更名、版本/需求基线更新和重新验收；Chrome 核心、FR-15 便携离线包与 FR-16 远程图片离线预检/缓存继续继承。

> **状态：** 本版是 **公开预览**（2026-12-18，[GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)）。Gate 0 仍未通过，完整 P0-B 未关闭，不是 P0-B 稳定发行物。需求 v0.12.2 只记录产品名称由 DeckUp 改为 Decklide，不改变 v0.12.1 的 7.7 预览通道例外、P0/P1 功能范围或最终门禁。所有者已确认正式商标/域名/包名检索与 `.dstheme` 法务复核完成，并批准按此预览范围发布；本版未签名/未公证，沿用未签名预览与 Gatekeeper 放行说明。

## v0.5.2 变更

- **产品名称：** 对外 UI、PWA、页面标题、包名/可执行文件、README/文档、发布物与 LICENSE/NOTICE 改为 **Decklide**。
- **许可与版权：** 应用代码按 **Apache License 2.0** 提供（自 v0.5.1 起）；`NOTICE` 版权署名为 **Copyright 2026 Blueband21c**。`LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md` 随 Web、HTML 导出与便携包分发。
- **需求基线：** v0.12.2 将产品名称记录为 Decklide，并更新 OD-02 状态；不改变功能范围、预览例外或 Gate 0 / P0-B 要求。
- **版本与数据命名空间：** 版本 0.5.2、启动器 0.5.2-preview；全部本地存储/IndexedDB 键切换为 `deckup.v0.5.2.*`。**内部技术标识（存储前缀 `deckup`、主题 schema `deckup-theme`、旧版主题映射名等）保留**；不迁移 v0.5.1 或更早版本的本地数据。
- **继承 v0.5.1：** `fflate` 0.8.4、便携冒烟等待加固、真实 Chrome stable 验收流程和 v0.5.1 的许可/离线修复继续生效。
- **发布渠道：** [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview) + 公开源码仓库 [ybtang21c/Decklide](https://github.com/ybtang21c/Decklide)。

## 继承的预览能力

- **Chrome 核心**：只读打开/网格/单页/放映、主题与字体、工作区、数学、本地媒体、演讲者视图、HTML/PDF 导出。
- **FR-15 便携离线包**：Go 启动器 + 只读本地静态服务器，固定来源 `http://127.0.0.1:47831/`。
- **FR-16 远程图片离线预检/本地缓存**：默认拦截；全局/按文档允许在线加载与自动离线准备；IndexedDB 资源库；MIME/魔数/SVG 校验；并发 4、单图 50 MB、20 秒超时；缓存优先渲染、演讲者/HTML/PDF 导出联动；CSP 方案 A。
- 浏览器本地存储命名示例：`deckup.v0.5.2.fonts`、`deckup.v0.5.2.workspaces`、`deckup.v0.5.2.remote-resources`。

## 运行

### R1：浏览器/静态站

```bash
cd versions/v0.5.2
npm ci
npm run dev          # http://127.0.0.1:5173
npm run build
npm run preview -- --port 4192
```

### R2：便携包

```bash
cd versions/v0.5.2
npm run build
cd portable
./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
# 生成 packages/decklide-portable_darwin_arm64/ 与
# packages/decklide-portable_0.5.2-preview_darwin_arm64.zip(.sha256)
cd packages/decklide-portable_darwin_arm64
./decklide-portable_darwin_arm64
# http://127.0.0.1:47831/
```

本版 macOS 包**未签名**。下载后若被 Gatekeeper 阻止，请先核对发布页的 SHA-256，再按 [便携包 README 的 Gatekeeper 放行说明](./portable/README.md) 或包内 `README.txt` 操作。正式稳定版前应补做 Developer ID 签名/公证。

## 验证

本版验收记录见 [验证记录](./docs/TESTING.md) 与 [release/v0.5.2-preview](../../release/v0.5.2-preview/README.md)；所有者已确认法务/商标完成并批准发布，公开版本见 [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview)。

- Vitest：**139 / 139**，生产构建通过；Go 启动器 8 个测试与 `go vet` 通过。
- 真实 Google Chrome 稳定版 **159.0.8154.108**：R1 E2E **29 / 29**、便携包 E2E **29 / 29**。
- 全新配置/阻止外部 DNS 冒烟通过；公网 CORS 离线准备与仓库外 ZIP 解压验收通过；源码归档解压后 `npm ci` + `npm run build` 通过。
- 名称公开信息初筛见 [NAME-SCREENING.md](../../release/v0.5.2-preview/NAME-SCREENING.md)。

## 许可证

v0.5.2 应用代码按 **Apache License 2.0** 提供，见本目录 [LICENSE](./LICENSE) 与 [NOTICE](./NOTICE)；第三方依赖/字体/数学字体见 [THIRD_PARTY_NOTICES.md](./docs/THIRD_PARTY_NOTICES.md)。所有者已确认 Apache-2.0 范围自 v0.5.1 起；历史版本 v0.1.0–v0.5.0 目录未修改、不重新声明。对应源码随公开渠道提供（包含本目录源码，不含 node_modules/构建产物）：[GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview) 与 [ybtang21c/Decklide](https://github.com/ybtang21c/Decklide)。

## 已知限制（未关闭）

- Gate 0 仍未通过；完整 P0-B 未关闭。需求 7.7 的预览通道不改变最终要求。
- Windows/Edge/Linux、Firefox/Safari、浏览器层 FSA 权限撤销/重新授权、真实目录句柄、系统 PDF 字体嵌入/实际打印、R2 首写/低端性能、完整 AC/无障碍/77 页专项未验收。
- 本版未签名/未公证；未签名分发有 Gatekeeper 摩擦，需按发布说明操作。
- 所有者于 2026-12-18 确认正式商标/域名/包名检索与 `.dstheme` 法务复核完成并批准发布；工程名称初筛/风险摘要保留作记录，不替代法务报告。发布渠道为 [GitHub Releases](https://github.com/ybtang21c/Decklide/releases/tag/v0.5.2-preview) + 公开源码仓库。
- 便携包无自动更新器；预览采用手动下载/手动替换。
- v0.5.2 使用独立浏览器本地数据键（`deckup.v0.5.2.*`），**不迁移** v0.5.1 或更早版本的本地设置/主题/字体/远程缓存。
- `example/`、`AEM3.1.dstheme` 等用户参考素材不随公开发布仓库或本版本源码归档分发；便携冒烟若需该示例，需在本地完整仓库中提供。
