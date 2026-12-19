# 验证记录 — Decklide v0.6.1（公开预览）

**运行环境：** macOS 26.6.2 / 25G83（arm64）；Node.js 24.13.0；npm 11.21.3；Go 1.27.4；Playwright 1.66.0；Vitest 5.1.2；Google Chrome 稳定版 **159.0.8154.108**；安装器打包使用 NSIS 3.13、nfpm 与 7-Zip 25.01。  
**结论：** v0.6.1 作为 v0.6.0 的兼容性补丁，内置完整入门示例并移除旧 8 页快速示例；Web/PWA、便携包和跨系统安装器的构建与回归通过。macOS arm64 安装包从只读 DMG 启动验证了内置示例、01/02 文档切换与 `?desktop=1` 的 SSE 生命周期；Windows x64 与 Linux x64 的 v0.6.1 安装包只完成构建/结构/内容检查，尚未在对应实机运行。上一版 v0.6.0 的 Windows x64 安装器曾由所有者手工测试并反馈基本达到要求（未附逐项清单/浏览器版本）。本版已于 2026-12-19 作为公开预览（[GitHub Pre-release](https://github.com/ybtang21c/Decklide/releases/tag/v0.6.1-preview)）发布。**不代表完整 P0-B/P0/Gate 0 通过，也不代表需求 3.6.5.6 的全部 Deckset 参考验证完成**。需求 v0.14.0 的 PDF 图片不在本版实现范围。

## 1. 最终结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Vitest 单元测试 | **179 / 179 通过**（含示例文件清单与 README 完整性） | [unit-tests.log](./evidence/v0.6.1/unit-tests.log) |
| `npm run build`（TypeScript + Vite + PWA；512 个预缓存条目） | 通过 | [production-build.log](./evidence/v0.6.1/production-build.log) |
| 标准 Web E2E，真实 Chrome stable 159 | **39 / 39 通过**（含内置示例工作区、01/02 切换、PWA 离线） | [r1-e2e-real-chrome-stable-159.log](./evidence/v0.6.1/r1-e2e-real-chrome-stable-159.log) |
| 便携包 E2E，真实 Chrome stable 159 | **39 / 39 通过** | [portable-e2e-real-chrome-stable-159.log](./evidence/v0.6.1/portable-e2e-real-chrome-stable-159.log) |
| Go 单元测试 | 通过 | [portable-go-test.log](./evidence/v0.6.1/portable-go-test.log) |
| `go vet` | 通过（exit 0，无输出） | [portable-go-vet.log](./evidence/v0.6.1/portable-go-vet.log) |
| 便携包产物 | 启动器 `0.6.1-preview` / app `0.6.1` / 需求基线 `0.13.0`；含两个 examples 副本；ZIP 中文文件名 UTF-8 标志正确 | [package manifest](./evidence/v0.6.1/portable-package-manifest.txt)、[归档校验](./evidence/v0.6.1/portable-archive-sha256.txt) |
| 便携包全新配置/外网阻断冒烟 | 通过；含内置示例、媒体组、视频、MathJax、主题持久化、自动打开探针 | [portable-smoke-real-chrome-stable-159.json](./evidence/v0.6.1/portable-smoke-real-chrome-stable-159.json) |
| macOS arm64 安装器 | 构建、DMG 校验与挂载、app ad-hoc 签名、PKG 载荷、内置示例 | [installer-validation.txt](./evidence/v0.6.1/installers/installer-validation.txt)、[安装版示例/SSE 日志](./evidence/v0.6.1/installers/installer-macos-example-lifecycle.log) |
| 安装版 DMG 示例/SSE | 从只读 DMG 启动安装版，内置示例 23 页、文档菜单切换到 36 页；`?desktop=1` 页面关闭后约 5 秒退出 | [installer-macos-example-lifecycle.log](./evidence/v0.6.1/installers/installer-macos-example-lifecycle.log) |
| 跨系统安装器（Windows x64/Linux x64） | 构建、NSIS/DEB/RPM 载荷结构与 examples 副本检查通过；**v0.6.1 未在对应实机安装/运行** | [installer-validation.txt](./evidence/v0.6.1/installers/installer-validation.txt)、[安装器说明](../installers/README.md) |
| `npm audit --omit=dev` | 0 漏洞 | [npm-audit-production.json](./evidence/v0.6.1/npm-audit-production.json) |
| 全量 `npm audit` | 4 moderate / 0 high / 0 critical，全部为构建期 PWA 插件链 | [npm-audit-full.json](./evidence/v0.6.1/npm-audit-full.json) |
| Deckset 2.1.1 参考导出 | 继承 v0.6.0 的未完成状态：AppleScript `-10004` | [v0.6.0 验证记录](../v0.6.0/docs/TESTING.md) |

> v0.6.1 继续使用 `deckup.v0.6.0.*` 浏览器本地数据命名空间；v0.6.0 源码、Release、安装包与便携包未修改。v0.5.2 及更早数据不迁移。

## 2. 复现命令

```bash
cd versions/v0.6.1
npm ci
npm test
npm run build

export DECKUP_CHROMIUM_PATH="/path/to/Google Chrome stable"
npx playwright test
npx playwright test --config portable/playwright.portable.config.cjs

cd portable
GO_BIN="/path/to/go" ./scripts/build-launchers.sh
./scripts/package.sh darwin arm64
DECKUP_CHROMIUM_PATH="$DECKUP_CHROMIUM_PATH" node tests/portable-smoke.mjs
```

跨系统安装器：

```bash
cd versions/v0.6.1
installers/scripts/build-all.sh
# 产物在 installers/packages/；Windows/Linux 需按 installers/README.md
# 的测试清单在对应实机执行安装/启动/卸载。
```

Go 验证：

```bash
cd versions/v0.6.1/portable
ROOT_REPO="$(cd ../../.. && pwd)"
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" test -count=1 ./...
GOCACHE="$ROOT_REPO/.tooling/go-cache" GOPATH="$ROOT_REPO/.tooling/go-work" \
  "$ROOT_REPO/.tooling/go/bin/go" vet ./...
```

## 3. v0.6.1 新增验证

### 3.1 内置示例工作区

- 新增 `tests/e2e/bundled-example.spec.ts`：开始页“内置示例”点击后直接打开 `01-快速开始.md`，网格 23 张；`文档菜单` 切换到 `02-命令与版式地图.md` 后 36 张；再切回 01；网格图片加载；设置抽屉标注“内置示例（不写入，也不随磁盘更新）”；无页面错误。
- 新增 `src/data/bundledExampleFiles.test.ts`：列表与 `public/examples/decklide-tour/slides` 文件集合完全一致；README 覆盖全部 10 张截图。
- `tests/e2e/presenter.spec.ts` 改为新示例第 14 页（代码高亮）与第 15 页预览，验证构建步骤前后退、Home/End 和 23 页边界；第 1 页的演讲者备注只在演讲者窗口显示。
- `tests/e2e/pwa.spec.ts` 在断网重载后打开内置示例并验证 MathJax 与导出；`initialize` 前已完成新示例媒体预缓存。
- 手工/脚本检查：01 为 23 页、02 为 36 页；从内置示例与文件系统文件夹句柄打开时，全部资源加载、0 个缺失资源、0 条兼容性/渲染提示、全部页面无溢出、0 个页面错误。`webkitdirectory` 无句柄回退路径同样无缺失资源和溢出，但会显示预期的“自动刷新不可用”同步提示；见 [内置示例验证证据](./evidence/v0.6.1/built-in-example-validation.txt)。

### 3.2 便携包

- 便携包启动器版本、健康检查、CSP、Service Worker、BroadcastChannel、外部网络阻断、离线导入、内置示例、媒体组、视频、MathJax、主题持久化与自动打开探针均通过（见 `portable-smoke-real-chrome-stable-159.json`）。
- ZIP 改用 `bsdtar` 生成；校验 ZIP 中的中文路径带 UTF-8 标志，实际 `unzip` 后文件名正确，启动器 `--version` 为 `0.6.1-preview`。
- 便携 E2E 39/39 通过。`portable/README.md` 所述的两个示例副本（`web/examples/decklide-tour` 与顶层 `examples/decklide-tour`）均含 21 个文件。

### 3.3 安装器

- 五个安装器最终重建；每个包内 `web/examples/decklide-tour` 与顶层 `examples/decklide-tour` 均存在且 21 个文件与公众示例、`dist` 中的 SHA-256 一致；DMG/PKG/NSIS/DEB/RPM 的结构检查通过。五个安装器的 `.sha256` 与 `SHA256SUMS.txt` 均通过 `shasum -a 256 -c`。
- macOS：DMG `hdiutil verify` 通过；app ad-hoc 签名通过；PKG 展开包含 app 与示例目录；从只读 DMG 启动安装版 app，`/_deckup/health` 返回 0.6.1/0.6.1-preview；用无头 Chrome 以 `?desktop=1` 连接后，内置示例（23/36 页）检查通过；关闭唯一桌面页面后约 5 秒服务退出。
- 本版没有重复 v0.6.0 的真实 Chrome app 窗口和 LaunchServices 回退生命周期矩阵；启动器与浏览器查找逻辑未改。
- v0.6.1 Windows x64 与 Linux x64 尚未在对应系统实机安装/运行；v0.6.0 的 Windows 所有者手工测试反馈不自动等同于 v0.6.1 验收。

### 3.4 依赖与完整性

- 生产依赖审计 0 漏洞；全量审计 4 个 moderate，全部位于构建期 `glob` / `minimatch` / `workbox-build` / `vite-plugin-pwa` 链；运行期依赖与 v0.6.0 相同。
- 示例中无 Deckset 或用户参考素材；10 张截图均由当前 v0.6.1 示例生成。示例文件与安装包中的副本 SHA-256 一致。

## 4. 继承自 v0.6.0 的验证

v0.6.1 不改变文件解析、图片布局/滤镜、主题、导出、自动缩放和文件访问逻辑，因此 v0.6.0 的功能验证仍适用；完整记录和证据见 [v0.6.0 验证记录](../v0.6.0/docs/TESTING.md) 与 [v0.6.0 证据](../v0.6.0/docs/evidence/v0.6.0/README.md)。本版重跑了全部 Vitest、完整标准 E2E、便携包 E2E、Go 测试/vet 与浏览器冒烟，未观察到这些路径的回归。

Deckset 2.1.1 参考自动化仍受 `-10004` 限制；图片兼容的未验证组合、要求 3.6.5.6 参考输出、`logo`/暂停页/富页脚图片等边界与 v0.6.0 相同，见 [图片兼容报告](./IMAGE-COMPATIBILITY.md)。

## 5. 未覆盖与限制

- **平台与签名：** Gate 0、完整 P0-B/P0、正式 Windows/Edge 平台验收、Linux x64 实机、Firefox/Safari、签名/公证与自动更新器仍未关闭。v0.6.1 的 Windows/Linux 安装包尚无对应实机运行结果。
- **PDF：** 需求 v0.14.0 的本地 PDF 第一页不在本版实现范围。
- **图片参考：** 继承 v0.6.0 的未验证项（复杂滤镜顺序、`filtered`/`original` 优先级矩阵、GIF/SVG/视频圆角例外、无 DPI 与行内 inline 百分比回退等）；不代表完成 3.6.5.6 的完整参考校准。
- **审计：** 全量审计有 4 个构建期 moderate，本轮未升级 vite-plugin-pwa/workbox 链；生产依赖无漏洞。
- **示例范围：** 示例中的 10 张截图为当前版本状态，不代替完整应用视觉回归；历史参考样例仍不随产品分发。

## 6. 证据位置

- [v0.6.1 证据目录](./evidence/v0.6.1/README.md)
- [v0.6.1 安装器验证汇总](./evidence/v0.6.1/installers/installer-validation.txt)
- [v0.6.1 安装版示例/SSE 记录](./evidence/v0.6.1/installers/installer-macos-example-lifecycle.log)
- [v0.6.0 验证记录](../v0.6.0/docs/TESTING.md)
- [v0.6.0 图片兼容报告](./IMAGE-COMPATIBILITY.md)
- [v0.6.1 需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- [v0.6.1 需求基线记录](./REQUIREMENTS-BASELINE.md)
- [Gate 0 状态](../../../gate0/GATE0-DECISIONS.md)
- [跨系统安装器测试说明](../installers/README.md)
- [v0.6.1 证据目录](./evidence/v0.6.1/)
