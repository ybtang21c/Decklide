# 验证记录 — Decklide v0.12.0（公开预览，已发布）

**范围：** 需求 v0.20.0 的 FR-29 保存后的按页增量渲染与复用；继承 v0.19.0 的 FR-27/FR-28/Vivaldi 与更早功能。  
**结论：** v0.12.0 已作为未签名 GitHub Pre-release `v0.12.0-preview` 发布。单元测试、TypeScript、生产构建、标准 Web E2E、构建后的便携包 E2E、Go 测试/vet/gofmt、五个安装器与便携包构建及包级检查通过；Windows/Linux 实机安装与真实文件选择器/权限提示/Vivaldi 三平台等人工/平台验收仍未执行。

**环境：** macOS 26.6.2 (25G83) arm64；Node.js v24.13.0；Go 1.27.4 darwin/arm64；Chrome for Testing 158.0.8127.107；Playwright 1.66.0。自动化使用受控文件句柄与 `window.__decklideSceneDiagnostics` 计数，没有执行真实外部编辑器进程或原生权限提示。

| 项目 | 结果 | 日志/说明 |
| --- | --- | --- |
| Vitest | **238/238** 通过（25 文件） | [unit-tests.log](./evidence/v0.12.0/unit-tests.log) |
| TypeScript (`tsc --noEmit`) | 通过 | [typecheck.log](./evidence/v0.12.0/typecheck.log) |
| 生产构建 | 通过；PWA 预缓存 **706** 条目（30289.87 KiB） | [build.log](./evidence/v0.12.0/build.log) |
| 标准 Web E2E | **77/77** 通过（原 70 + 新 7）；Chrome for Testing 158 | [e2e-standard.log](./evidence/v0.12.0/e2e-standard.log) |
| Go 测试 | 14 个测试通过 | [go-test.log](./evidence/v0.12.0/go-test.log) |
| Go vet | 通过 | [go-vet.log](./evidence/v0.12.0/go-vet.log) |
| gofmt | 无未格式化文件 | [gofmt-check.log](./evidence/v0.12.0/gofmt-check.log) |
| 便携包 E2E（构建后包，隔离端口 47832） | **77/77** 通过；默认 47831 被运行中的 v0.11.0 实例占用 | [portable-e2e.log](./evidence/v0.12.0/portable-e2e.log) |
| 五个安装器/便携 ZIP 构建 | 通过；`.sha256` 边文件校验通过；版本/包说明/数据命名空间核对通过 | [installer-build.log](./evidence/v0.12.0/installer-build.log)、[checksums.txt](./evidence/v0.12.0/checksums.txt) |
| 包内容一致性 | 六个 Web 容器各 708 文件、示例 22 文件，与 `dist`/源示例逐文件一致 | [payload-consistency.txt](./evidence/v0.12.0/payload-consistency.txt)、[installer-validation.txt](./evidence/v0.12.0/installer-validation.txt) |
| macOS DMG/PKG | DMG 校验/只读挂载/健康检查通过；PKG 展开/应用签名/健康检查通过；应用 ad-hoc，PKG 未签名 | [macos-dmg-validation.txt](./evidence/v0.12.0/macos-dmg-validation.txt)、[macos-pkg-validation.txt](./evidence/v0.12.0/macos-pkg-validation.txt) |
| Windows/Linux 安装器 | 仅构建、解压结构/内容、版本与校验检查通过；未在对应实机安装或运行 | [installer-validation.txt](./evidence/v0.12.0/installer-validation.txt) |
| 真实文件选择器/权限提示/平台走查 | **未执行** | 当前只运行自动化与受控句柄 |

## 本版新增验证

### 单元/契约测试（新增 19 项）

- `src/deck/incrementalRefresh.test.ts`（10 项）
  - 页体相同页在插入/重排后 id 稳定；脚注 DOM 前缀稳定；完全重复页体得到不同 id。
  - 常规脚注、内联脚注与仅定义页的 `usesFootnotes`；引用脚注定义链接、未引用定义隔离、页脚/正文/脚注链接目标、无关锚点不进入依赖。
  - 分页边界空行只剥离首尾；带首尾空行与不带时 Markdown 输出相同；警告内容行基准。
- `src/scene/slideSceneKey.test.ts`（9 项）
  - 同一源重解析场景键稳定；行号/页码设置/标题/页序不影响；锚点目标移动不失效、失效会失效。
  - 脚注环境变化影响脚注页但不影响普通页；脚注页忽略无关锚点；主题、解析环境、字体、页脚、自动缩放、尺寸变化使键失效；警告行平移。
- `src/deck/semantics.test.ts`：更新可用锚点链接契约，不再断言 `data-ds-anchor-target`。

### 标准 Web E2E（新增 7 项）

`tests/e2e/incremental-refresh.spec.ts` 使用 `installFileDriver`/`updateLiveFile` 模拟外部保存，`window.__decklideSceneDiagnostics` 计数，MathJax 计数沿用已有 `typesetPromise` 包装：

1. 局部正文修改 + 增加行：只有新页准备（`prepared=1`、`fitRuns=1`），未变页 DOM 引用保持，MathJax 计数 0。
2. 插入/删除/重排：只准备插入页；链接页因目标移动仍可跳转；脚注 id 集合保持且唯一；页码/页数更新。
3. 仅页码/总页数/标题设置：`prepared=0`，页码出现并更新，DOM 引用保持。
4. 单张视图：末尾插入页后当前页/邻页场景不重新准备。
5. 放映覆盖层：同样插入页后当前页/邻页场景不重新准备。
6. 演讲者窗口：页码显示设置变化后当前/下一页场景不重新准备。
7. 100 页文稿：滚动挂载并准备 100 个场景后只修改第 53 页；`prepared=1`，99 个未变页 DOM 引用保持。

### 继承回归

- 原有 FR-27 测试：延迟/失败 MathJax 不可见、网格↔单张缓存复用与 MathJax 零调用、下一页预取、100 页直接跳页首帧 fit。
- 原有主题、字体、图片/PDF、演讲者、导出、离线、PWA、权限恢复、Vivaldi 启动器顺序等工作区测试全部回归通过。自动化未替代真实平台/人工验收。

### 测试设计说明

- 可计数钩子默认关闭；只有测试显式设置 `window.__decklideSceneDiagnostics` 后才累计，不创建新的持久状态。
- `FIX-24` 的合成文稿、受控保存和断言在测试内部构造（含 100 页文稿与脚注/锚点/页脚组合），不使用用户课程素材。
- 既有 `serviceWorkers: block` 用于 MathJax/缓存相关测试；本版增量测试也使用该设置。

## 未验证/未关闭

- 所有者 AC-53–AC-54 逐项验收；真实外部编辑器与原生文件选择器、Windows/Linux 实机安装/运行、Vivaldi 三平台、真实双屏/原生全屏。
- Windows/Linux 安装器实机安装/卸载与完整可见窗口走查；本机 47831 被 v0.11.0 占用，最终便携包默认端口冒烟与 macOS 完整可见应用窗口未在本轮重跑。
- 主题/字体/媒体/远程策略变化下每一组合的“保存后”浏览器矩阵；本次以场景键单测、既有回归和关键视图 E2E 覆盖核心。
- 连续快速保存后插入→删除→恢复原顺序的专门浏览器序列；当前由场景键/身份单测与可控保存测试覆盖核心机制。
- 后台兼容性提示分析仍整篇重新分析全部页面的 Markdown；它不属于可见场景准备。
- v0.11.0 及更早继承的 AC-40–AC-52 未关闭项、Gate 0/P0-B 与签名/公证。

## 证据与测试资产

- [v0.12.0 证据说明](./evidence/v0.12.0/README.md) 与环境/原始日志。
- [FR-29 实现记录](./FR-29.md)、[需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)。
- 新增/扩展测试：
  - `tests/e2e/incremental-refresh.spec.ts`
  - `src/deck/incrementalRefresh.test.ts`
  - `src/scene/slideSceneKey.test.ts`
  - `src/deck/semantics.test.ts`（链接标记契约更新）
- 既有测试/夹具见各版本目录；本版未修改已发布版本的证据。
