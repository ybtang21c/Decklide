# 需求基线记录 — v0.15.0 / v0.7.0 基线

**应用版本：** 0.7.0  
**启动器版本：** 0.7.0-preview  
**日期：** 2026-12-20  
**完整需求基线：** [deckset-web-requirements-prompt-v0.15.0.md](../../../deckset-web-requirements-prompt-v0.15.0.md)（v0.15.0，2026-12-20 确认）  
**上一版应用基线：** v0.6.1 仍以 v0.13.0 为基线；其记录见 [v0.6.1 需求基线记录](../../v0.6.1/docs/REQUIREMENTS-BASELINE.md)。  
**公开状态：** v0.7.0 已作为 GitHub Pre-release `v0.7.0-preview` 发布（2026-12-20）；上一版公开发布是 v0.6.1（需求基线 v0.13.0）。

本版在独立目录 `versions/v0.7.0` 中完成 v0.15.0 的完整基线：

- **FR-22（P0，来自 v0.14.0，本版补齐）：** 本地 `.pdf` 第 1 页作为图片源。仅支持本地文件；远程 PDF 始终拒绝且不进入远程缓存；不显示后续页，不提供页码选择；多页只需记录页数信息，不视为错误；CropBox（无则 MediaBox）、页面旋转与透明背景按可见页面处理；只支持静态图像外观，不执行 PDF JavaScript、自动动作、表单或附件，也不加载外部资源；沿用图片语法、布局、尺寸、百分比、媒体组、分栏、主题滤镜与 `alt(...)`/可访问性意图；参与网格、单页、放映、演讲者、HTML/PDF 导出、离线检查与刷新可见性。
- **FR-23（P1，v0.15.0）：** 应用放映期间通过 Screen Wake Lock 保持屏幕唤醒；Chrome/Edge 在 Window Management API 可用并授权时，多显示器默认自动打开演讲者视图；正常结束时自动关闭演讲者窗口；设置“多屏时自动打开演讲者视图”默认开启；不合规权限、不可用 API 或单屏均回退到手动 `P`/按钮路径；离线 HTML 播放器不在该 P1 范围。
- **继承范围：** v0.13.0 的 Deckset 2.1.1 图片命令兼容（含百分比基准、栏内媒体容器、自动主题滤镜修正）、55% 以下可选缩放下限、自动缩放宽度检查、FR-15 便携包、FR-16 远程图片离线准备、主题/字体、构建步骤、导出、PWA 与只读工作区等继续有效。

## 1. 所有者确认与约束

1. **版本与隔离：** 应用 v0.7.0、启动器源码 v0.7.0-preview；从 v0.6.1 复制到独立目录；不修改 v0.6.1 及更早版本的目录、发布物或 Release。
2. **本地数据：** 使用 `deckup.v0.7.0.*` 浏览器本地数据命名空间；不迁移 v0.6.1 及更早版本的主题、设置、导入字体、最近工作区或远程缓存。内部技术前缀仍保留 `deckup`。
3. **PDF 范围（v0.14.0 确认）：** 只显示第一页；不需要后续页/页码选择；远程 PDF 不在范围；后续页不显示，但可在设置/兼容性报告按信息记录页数；PDF 的矢量保真、内部文本搜索/选择/复制、内部链接/表单交互不在当前 P0。PDF 的链接/表单/注释只作为静态页面外观；不执行 PDF 脚本或自动动作。PDF 脚本/自动动作/表单/附件必须在静态图片中不可交互。
4. **PDF 素材与渲染：** 测试夹具和示例 PDF 均为项目自制，不使用用户提供的 `example/1.3-内积空间-SL.pdf` 或课程素材；PDF.js 6.5.438 本地运行。当前以 `useWasm: false` 禁用 PDF.js 可选 WebAssembly/QuickJS 路径；依赖该路径的 PDF 内容可能无法渲染并显示失败占位。未获得可正常使用的 Deckset 2.1.1 PDF asset 参考输出，因此不宣称 PDF 渲染与 Deckset 逐像素对等或完成 AC-40 的人工验收。
5. **FR-23 验收边界：** 所有者于 2026-12-20 在 Chrome 中手工试用 v0.7.0（FR-23 阶段，PDF 补齐之前）Web 候选并反馈正常，未附逐项清单；PDF 和 FR-23 的最终候选、安装版、跨平台/多显示器/≥10 分钟真实屏保验收仍未逐项完成，不宣称 AC-40–AC-43 全部通过。
6. **发布：** v0.7.0 已于 2026-12-20 作为未签名 GitHub Pre-release `v0.7.0-preview` 发布；安装器仍为未签名预览（macOS app 仅 ad-hoc 签名）；Gate 0、完整 P0-B/P0、正式平台验收与签名/公证仍未关闭。
7. **依赖与许可：** PDF.js 6.5.438 为 Apache-2.0；CMap、Foxit 标准字体、ICC 和 Arimo OFL 的许可证文本随包提供；不打包 GPL Liberation 字体；包内文本见 [第三方声明](./THIRD_PARTY_NOTICES.md)。

## 2. v0.7.0 交付与验证摘要

- **功能代码：** `src/pdf/`、`src/files/fsAccess.ts`、`src/markdown/mediaPlugin.ts`、`src/App.tsx`、演讲者快照/导出/预检/设置；详细实现见 [FR-22](./FR-22.md) 与 [FR-23](./FR-23.md)。
- **版本元数据：** 应用 0.7.0、基线 0.15.0、`public/version.json`、`src/appInfo.ts`、`package.json`、锁文件、示例与第三方声明。
- **入门示例：** 01 = 23 页、02 = 37 页（新增第 33 页 PDF 示例），共 19 个本地资源，其中 PDF 为项目自制 2 页；10 张 1440×900 截图按当前应用重新生成；示例源文件 22 个。
- **自动化结果：** Vitest **202/202**；标准 Web/PWA E2E **53/53**；便携包 E2E **53/53**；Go 测试与 `go vet` 通过；便携全新配置/外网阻断冒烟通过（含 PDF 首页）；生产构建 706 个 PWA 预缓存条目；生产依赖审计 0 漏洞，全量审计 4 个构建期 moderate。
- **候选交付物：** macOS arm64 便携 ZIP、Windows x64 / macOS arm64 / Linux x64 的五个安装器以及源码归档；macOS 安装版从只读 DMG 启动后验证健康信息、内置示例 23/37 页、PDF 首页、SSE 关闭；Windows/Linux 只完成构建和结构/内容检查，未在对应实机运行。
- **证据：** [v0.7.0 验证记录](./TESTING.md)、[v0.7.0 证据](./evidence/v0.7.0/README.md)、[示例验证](./evidence/v0.7.0/built-in-example-validation.txt)、[安装器验证](./evidence/v0.7.0/installers/installer-validation.txt)。

## 3. 未关闭项

- FR-22/AC-40/FIX-18 的所有者逐项人工验收；PDF 的 Deckset 参考对照、更多真实 PDF/字体/加密/扫描样张、后续页/页码/文本搜索/矢量/远程 PDF 等后续范围。
- FR-23/AC-41–AC-43 的安装版与跨平台实机、真实双显示器首次权限提示、≥10 分钟系统屏保/显示休眠、Firefox/Safari 手工回退等。
- Gate 0、完整 P0-B/P0；Firefox/Safari 全量；Windows/Edge/Linux 平台验收；签名/公证；浏览器层 FSA 权限矩阵、系统 PDF/打印字体、R2 性能等延续项。
- 构建期审计的 4 个 moderate 位于 PWA 构建依赖链，不进入浏览器运行时；后续应继续评估升级。
- 发布后一致性核对、公开仓库提交/标签与 Release 的最终记录见项目发布记录；Gate 0、完整 P0-B/P0 与平台验收仍未关闭。

## 4. 相关记录

- [需求 v0.15.0](../../../deckset-web-requirements-prompt-v0.15.0.md)、[需求 v0.14.0](../../../deckset-web-requirements-prompt-v0.14.0.md)、[需求 v0.13.0](../../../deckset-web-requirements-prompt-v0.13.0.md)
- [需求变更日志](../../../CHANGELOG.md)
- [FR-22 实现记录](./FR-22.md)、[FR-23 实现记录](./FR-23.md)
- [v0.7.0 验证记录](./TESTING.md)、[v0.7.0 证据](./evidence/v0.7.0/README.md)
- [v0.7.0 需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- [v0.6.1 需求基线记录](../../v0.6.1/docs/REQUIREMENTS-BASELINE.md)、[v0.6.1 需求覆盖矩阵](../../v0.6.1/docs/REQUIREMENTS-COVERAGE.md)
- [v0.7.0 版本说明](../README.md)
