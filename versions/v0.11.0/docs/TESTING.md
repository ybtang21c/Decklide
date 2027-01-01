# 验证记录 — Decklide v0.11.0（公开预览，已发布）

**范围：** 需求 v0.19.0 的 FR-27 渲染场景复用与首帧稳定、FR-28 文件访问权限状态与显式重新授权、FR-09/NFR-01 Vivaldi 正式支持；继承 v0.18.0 的 FR-26 与更早功能。  
**结论：** v0.11.0 已作为未签名 GitHub Pre-release 发布；单元测试、生产构建、标准 Web E2E、Go 测试/vet、五个安装器与便携包构建、包级校验与便携包 E2E 通过。真实文件选择器/权限提示、快速重开与长时间闲置、Vivaldi 三平台、五个安装器在目标平台的实机安装与完整可见桌面窗口走查未运行。

**环境：** macOS 26.6.2 (25G83) arm64；Node.js v24.13.0；Go 1.27.4；Chrome for Testing 159.0.8154.113；Playwright 1.66.0。本机默认浏览器为 Vivaldi 8.3.4191.64；自动化没有使用系统 Chrome/Edge。

| 项目 | 结果 | 日志/说明 |
| --- | --- | --- |
| Vitest | **219/219** 通过（23 文件） | [unit-tests.log](./evidence/v0.11.0/unit-tests.log) |
| TypeScript (`tsc --noEmit`) | 通过 | [typecheck.log](./evidence/v0.11.0/typecheck.log) |
| 生产构建 | 通过；PWA 预缓存 **706** 条目（30285.70 KiB） | [build.log](./evidence/v0.11.0/build.log) |
| 标准 Web E2E | **70/70** 通过（原 62 + 新 8）；Chrome for Testing 159 | [e2e-standard.log](./evidence/v0.11.0/e2e-standard.log) |
| Go 测试 | 通过（14 个顶层测试，含 Chrome→Edge→Chromium→Vivaldi 顺序） | [go-test.log](./evidence/v0.11.0/go-test.log) |
| Go vet | 通过 | [go-vet.log](./evidence/v0.11.0/go-vet.log) |
| gofmt (`gofmt -l`) | 无未格式化文件 | [gofmt-check.log](./evidence/v0.11.0/gofmt-check.log) |
| 便携包 E2E（构建后包，隔离端口 47832） | **70/70** 通过；默认 47831 当时被运行中的实例占用 | [portable-e2e.log](./evidence/v0.11.0/portable-e2e.log) |
| 五个安装器/便携 ZIP 构建 | 通过；发布资产与 `.sha256` 均已校验 | [checksums.txt](./evidence/v0.11.0/checksums.txt)、[installer-validation.txt](./evidence/v0.11.0/installer-validation.txt) |
| macOS DMG/PKG | DMG verify/只读挂载/健康检查通过；PKG 展开检查通过；未签名/未公证 | [macos-dmg-validation.txt](./evidence/v0.11.0/macos-dmg-validation.txt)、[macos-pkg-validation.txt](./evidence/v0.11.0/macos-pkg-validation.txt) |
| Windows/Linux 包 | 仅结构/内容检查通过；未实机安装/运行 | [installer-validation.txt](./evidence/v0.11.0/installer-validation.txt) |
| 真实文件选择器/权限提示 | **未完成** | 需 macOS/Windows/Linux 的真实 Chrome/Edge/Vivaldi 手工走查 |
| Vivaldi 三平台 | **未完成** | Go 候选顺序测试通过，真实平台行为待走查 |

## 本版新增验证

### FIX-23 / AC-49–AC-50 渲染场景复用与首帧

`tests/fixtures/render-stability/`（3 页：行内/块级 TeX、密集正文触发自动缩放、最终页密集内容）与 `tests/fixtures/render-stability-single/`（单页复用），由 `tests/e2e/render-stability.spec.ts` 使用：

- 阻断真实 MathJax 请求，确认未处理 TeX 在轮询的可见层状态中从未可见，之后继续加载并正常排版。
- 中止 MathJax 请求，确认失败后仍有未处理源码且不向用户显示。
- 网格→单张→网格：单张与返回网格都命中场景缓存，`MathJax.typesetPromise` 计数保持 0；两视图 `--ds-fit` 一致。
- 从隐藏起始页映射到首个可见页后，下一可见页由隐藏预取层在切页前完成；切页后目标页命中缓存。
- 100 页文稿从第 1 页直接跳到第 100 页：目标页在准备完成前 `data-slide-ready=false`，首次 ready 帧的 `--ds-fit` 与稳定值一致（实测 0.55），之后不再变化。
- 既有构建、主题、媒体、PDF、导出、离线与工作区测试全部回归通过。

### FIX-16 / AC-51 权限状态与重新授权

`tests/e2e/permission-recovery.spec.ts` 使用监听事件的 FSA 测试句柄与真实 OPFS/IndexedDB 持久目录：

- 当前文件权限被切为 `prompt`：最后有效内容保持；顶栏显示“读取权限已丢失”与“重新授权”；后台读取计数停止增长且自动请求数为 0。取消授权显示可见失败提示；重新授权后读取新内容并恢复。
- 当前工作区文件与目录权限同时被切为 `prompt`：最后有效内容保持；点击重新授权后文件与目录的权限请求各至少一次，刷新成功并恢复。
- 跨页面重载的最近工作区：目录查询返回 `prompt` 时空状态显示需授权标记和入口；第一次取消出现“[未完成重新授权或已取消]”提示；第二次授权后打开工作区。
- 其他 FSA/工作区/文件选择/拖放/只读测试回归通过。

## 本版发布包构建与验证

- 2027-01-01 在本机 macOS arm64 从冻结的最终 `dist` 构建五个安装器（macOS DMG/PKG、Windows NSIS、Linux DEB/RPM）和 macOS arm64 便携 ZIP；每个产物有 `.sha256` 边文件，全部校验通过。详见 [checksums.txt](./evidence/v0.11.0/checksums.txt)。
- `dist` 的 708 个 web 文件与五类安装器/便携包内的 web 逐文件 SHA-256 一致；22 个示例源文件在各包的顶层与 `web/examples` 副本中一致（0 缺失/多余/不同）。见 [payload-consistency.txt](./evidence/v0.11.0/payload-consistency.txt)。
- macOS DMG `hdiutil verify` 校验通过；只读挂载后从卷内启动 app 做 `/_deckup/health` 与 `/version.json` 检查（app 0.11.0/需求 0.19.0）；PKG 展开后的 app 版本、ad-hoc 签名与 README 一致。Windows/Linux 仅做压缩包结构、版本与 web/示例检查，Windows/Linux 实机安装/运行未执行。见 [installer-validation.txt](./evidence/v0.11.0/installer-validation.txt)、[macos-dmg-validation.txt](./evidence/v0.11.0/macos-dmg-validation.txt) 与 [macos-pkg-validation.txt](./evidence/v0.11.0/macos-pkg-validation.txt)。
- 构建后的便携 ZIP 解压目录上运行完整标准 Web E2E，隔离端口 47832，**70/70** 通过（默认端口 47831 当时被运行中的实例占用，默认端口最终包冒烟未重跑）。标准 E2E 也已在 Vite 构建产物上 **70/70** 通过。包内 `VERSION.txt` 为 `public preview`，五个安装器与便携包随 GitHub Pre-release v0.11.0-preview 发布。
- 构建日志：[installer-build.log](./evidence/v0.11.0/installer-build.log)、[portable-build.log](./evidence/v0.11.0/portable-build.log)、[portable-package.log](./evidence/v0.11.0/portable-package.log)。
- 所有者在 2027-01-01 安装 v0.11.0 候选后反馈实际效果符合要求并授权发布；未附逐项 AC 验收清单。

## 未验证/未关闭

- 真实 Chrome/Edge/Vivaldi 文件选择器、权限提示、退出后立即重开、长时间闲置、跨重启，以及真实权限撤销后的读取停止；自动化 stub 不能替代。
- Vivaldi 在 macOS/Windows/Linux 的真实窗口生命周期、文件/目录权限、自动刷新、主题/数学/媒体/PDF、导出、PWA/离线；Windows/Linux 实机。
- 真实系统字体/图片/视频/PDF 首帧人工录屏、多窗口共享场景（不要求）与投影/多屏。
- 五个安装器在目标平台的实机安装/卸载、完整可见桌面应用窗口走查（macOS 安装版/Windows/Linux 安装后）；默认端口 47831 最终包冒烟。
- v0.10.0 继承的 AC-40–AC-48、真实双屏/原生全屏、既有 P0 平台/Gate 0/P0-B 未关闭项。
- 本版没有调用 `navigator.storage.persist()`；这是既有持久存储要求中的遗留项，未通过本轮刷新。

## 证据与测试资产

- [v0.11.0 证据说明](./evidence/v0.11.0/README.md) 与其中的构建/单测/E2E/Go 日志。
- FIX-23 新增夹具和 E2E；FIX-16 在 v0.11.0 中扩展（实现记录与测试文件）。
- 既有夹具/日志见 `docs/evidence/v0.10.0/` 及更早版本目录；本版未修改既有已发布日志。
