# 验证记录 — Decklide v0.5.2（公开预览）

**运行环境：** macOS arm64（macOS 26.6.2 / 25G83）；Node.js 24.13.0；Go 1.27.4；Playwright 1.66.0；Google Chrome 稳定版 **159.0.8154.108**（官方签名/公证版本）。  
**结论：** v0.5.2 的对外更名、版本/存储更新与继承预览范围在本机验收通过；**不代表完整 P0-B/P0/Gate 0 通过**。Gate 0 仍未通过；Windows/Edge/Linux、Firefox/Safari、签名/公证等延期项仍未关闭。

## 1. 最终结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Vitest 单元测试 | **139 / 139 通过** | [unit-tests.log](./evidence/v0.5.2/unit-tests.log) |
| `npm run build`（TypeScript + Vite + PWA；491 个预缓存条目） | 通过 | [production-build.log](./evidence/v0.5.2/production-build.log) |
| R1 E2E，真实 Chrome stable 159 | **29 / 29 通过** | [r1-e2e-real-chrome-stable-159.log](./evidence/v0.5.2/r1-e2e-real-chrome-stable-159.log) |
| 便携包 E2E，真实 Chrome stable 159 | **29 / 29 通过** | [portable-e2e-real-chrome-stable-159.log](./evidence/v0.5.2/portable-e2e-real-chrome-stable-159.log) |
| 便携包干净配置/无外部网络冒烟 | 通过 | [portable-smoke-real-chrome-stable-159.json](./evidence/v0.5.2/portable-smoke-real-chrome-stable-159.json) |
| Go 单元测试 | 8 个测试通过 | [portable-go-test.log](./evidence/v0.5.2/portable-go-test.log) |
| `go vet` | 通过（exit 0） | [portable-go-vet.log](./evidence/v0.5.2/portable-go-vet.log) |
| 便携包产物 | 启动器 0.5.2-preview / app 0.5.2 / 需求基线 0.12.2 | [package manifest](./evidence/v0.5.2/portable-package.json)、[二进制校验](./evidence/v0.5.2/portable-binaries-sha256.txt)、[归档校验](./evidence/v0.5.2/portable-archive-sha256.txt) |
| `npm audit` | 全量 4 moderate、0 high/0 critical；生产依赖 0 | [npm-audit-all.json](./evidence/v0.5.2/npm-audit-all.json)、[npm-audit-production.json](./evidence/v0.5.2/npm-audit-production.json) |
| 真实公网 CORS 图片、404、重启后外部网络阻止、HTML 导出 | 通过 | [real-cors-acceptance.json](../../../release/v0.5.2-preview/evidence/real-cors-acceptance.json) |
| 交付 ZIP 解压到仓库外 + 新浏览器配置 | 通过 | [archive-clean-smoke.json](../../../release/v0.5.2-preview/evidence/archive-clean-smoke.json) |
| 源码归档解压后构建 | 通过；`dist/index.html` 哈希与发布构建一致 | [source-archive-build.log](../../../release/v0.5.2-preview/evidence/source-archive-build.log) |
| 真实 Chrome 环境证明 | Chrome stable 159.0.8154.108 | [real-chrome-stable.json](./evidence/v0.5.2/real-chrome-stable.json) |

> v0.5.2 在独立目录用 `npm ci` 安装依赖并完成构建/测试；v0.5.0/v0.5.1 的历史浏览器证据保留在各自目录，不作为 v0.5.2 的重新验收。v0.5.2 的最终预览目标以真实 Chrome stable 159 为准。

## 2. 自动化命令

```bash
cd versions/v0.5.2
npm ci
npm test
npm run build

# 真实 Chrome stable 运行裸包与便携包 E2E
export DECKUP_CHROMIUM_PATH="/path/to/Google Chrome stable"
npx playwright test
npx playwright test --config portable/playwright.portable.config.cjs

# 便携包冒烟（先用 package.sh 构建包）
cd portable
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome stable" node tests/portable-smoke.mjs
```

Go：

```bash
cd versions/v0.5.2/portable
GOCACHE="../../../.tooling/go-cache" GOPATH="../../../.tooling/go-work" \
  ../../../.tooling/go/bin/go test -count=1 ./...
GOCACHE="../../../.tooling/go-cache" GOPATH="../../../.tooling/go-work" \
  ../../../.tooling/go/bin/go vet ./...
```

## 3. v0.5.2 变更的验证

- **对外更名**：UI、页面标题、PWA、导出 HTML、便携包目录/可执行文件、README/文档与 `NOTICE` 改为 Decklide；R1/便携 E2E、HTML 导出断言、PWA 离线导出与便携冒烟均通过。历史示例文件 `example/syntax-showcase` 仍使用旧品牌标题，冒烟只验证 `DeckUp 语法示例 — Decklide` 的应用标题组合；该示例不随公开发布。
- **版本与存储隔离**：单元/E2E 通过 `deckup.v0.5.2.*` 键与数据库名称；local-data 用例验证清除后这些数据库/键归零。未迁移 v0.5.1 或更早数据。
- **内部标识**：主题 schema `deckup-theme`、存储前缀 `deckup`、字体家族 `DeckUpLibrary_`、测试夹具 `DeckUpTestMono`、旧版映射标签等保持不变；本版未改变主题格式。
- **许可与版权**：`LICENSE`/`NOTICE` 随 Web、HTML 导出和便携包分发；`NOTICE` 为 `Copyright 2026 Blueband21c`；HTML 导出断言包含 LICENSE、NOTICE、并更新 THIRD_PARTY_NOTICES 版本。
- **版本元数据**：`public/version.json`、`src/appInfo.ts`、`package.json`、锁文件、启动器 `VERSION`、Go health/tests、包内 `VERSION.txt` 均为 0.5.2 / 0.12.2 / 0.5.2-preview。
- **名称初筛**：公开网络检索未发现独立同名第三方产品；DeckSlide、Decklight 等近似名称已记录，仍需法务进行官方商标检索（[NAME-SCREENING.md](../../../release/v0.5.2-preview/NAME-SCREENING.md)）。
- **源码归档**：解压到独立临时目录后执行 `npm ci --ignore-scripts` + `npm run build`，`dist/index.html` 哈希与发布构建一致（检查日志见 release 证据）。

## 4. 没有覆盖的项目

- Firefox/Safari；Windows、Edge、Linux 实机；移动端/触控。
- 浏览器层 FSA 权限撤销/重新授权、真实目录选择器/目录句柄、多标签/后台标签页监听。
- 真实系统打印/PDF 字体嵌入、实际物理打印、PDF/UA。
- R2 首次外部写入性能、77 页/低端设备性能、完整人工视觉/无障碍走查。
- 真实签名/公证与 Gatekeeper 实际受隔离文件下载流程；本次仅提供未签名放行说明（签名主体/证书不在本机）。
- 工程自动化不替代商标/法务审查；所有者已确认正式商标/域名/包名检索与 `.dstheme` 法务复核完成（2026-12-18）。
- GitHub 仓库/Release 的实际上传与所有者最终发布批准；当前只生成候选项。
- 名称“Decklide”的域名注册状态并非权利结论；只做公开信号检查。

v0.5.2 的详细发布验收（真实 Chrome stable、公网 CORS、仓库外 ZIP 解压）见 [release/v0.5.2-preview](../../../release/v0.5.2-preview/README.md)；证据在 [release/v0.5.2-preview/evidence](../../../release/v0.5.2-preview/evidence/) 与 [docs/evidence/v0.5.2](./evidence/v0.5.2/)。
