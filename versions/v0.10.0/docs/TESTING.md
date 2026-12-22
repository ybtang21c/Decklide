# 验证记录 — Decklide v0.10.0（公开预览）

**范围：** 需求 v0.18.0 的 FR-26 源文件画幅预设与自定义比例；继承 v0.17.0 的 FR-25/FR-02 增补、v0.16.0 的 FR-24 与 v0.15.0 的 FR-22/FR-23。  
**结论：** 单元测试、生产构建、标准 Web E2E、便携包 E2E、Go 启动器测试、安装器/便携包构建与结构检查均通过；v0.10.0 已作为未签名 GitHub Pre-release `v0.10.0-preview` 发布。v0.9.0 与 v0.10.0 均未经所有者逐项人工验收，真实双屏/原生全屏、AC-48/FIX-22 人工签收、Windows/Linux 实机、便携包默认端口冒烟与跨平台验收仍待补。

## 环境

- macOS arm64；Node.js v24.13.0、npm 11.21.3；Vitest 5.1.2；Playwright 1.66.0。
- 真实 Google Chrome 159.0.8154.108；Go 1.27.4。
- E2E 前以本版本 `dist` 启动 4192 预览；测试数据通过本地文件输入打开，无远程请求。

## 结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `npm test` | **219/219** 通过（23 个测试文件） | [unit-tests.log](./evidence/v0.10.0/unit-tests.log) |
| `npm run build` | 通过；PWA 预缓存 **706** 条目 | [build.log](./evidence/v0.10.0/build.log) |
| 标准 Web E2E（Chrome 159） | **62/62** 通过；新增 3 项 | [e2e-standard.txt](./evidence/v0.10.0/e2e-standard.txt) |
| Go 测试 / `go vet` | 通过 | [go-test.log](./evidence/v0.10.0/go-test.log)、[go-vet.log](./evidence/v0.10.0/go-vet.log) |
| 便携包 E2E（Chrome 159） | **62/62** 通过；隔离端口 47832（默认 47831 由旧 v0.7.0 实例占用） | [portable-e2e.log](./evidence/v0.10.0/portable-e2e.log) |
| 安装器/便携包构建与校验 | 五个安装器与 macOS portable ZIP 构建通过；payload 与 `dist`/示例一致；安装器结构检查与 macOS DMG/PKG 健康验证通过 | [installer-validation.txt](./evidence/v0.10.0/installer-validation.txt)、[installer-build.log](./evidence/v0.10.0/installer-build.log)、[portable-package.log](./evidence/v0.10.0/portable-package.log) |

相对 v0.9.0：Vitest 208 → 219（22 → 23 文件；新增 8 个画幅单测、3 个解析入口/回退用例）；标准 Web E2E 59 → 62（新增 `aspect-ratio.spec.ts` 3 项）；便携包 E2E 59 → 62 并在隔离端口通过；PWA 预缓存仍为 706。

## FR-26 新增覆盖

- **解析：** YAML frontmatter 与旧式全局命令均可设置；旧式命令覆盖 YAML；非法旧式值不覆盖合法 YAML。
- **取值：** 既有 16:10、16:9、4:3、1:1、4:5；新增 3:4；9:16、21:9 及任意正整数比；1:4/4:1 含边界；非最简比/前导零按等价/干净术语处理。
- **拒绝：** 小数、0、负数、单位、空格内分隔、错误分隔符与超界（如 1:5、5:1、9:1）报告并忽略；没有合法来源时回退 16:9；非法值不改写源、不进入正文。
- **整篇与尺寸：** 统一作用于网格/单张/放映/演讲者/缩略图、HTML 导出、PDF/打印；既有五种尺寸（1280×720/800/960/1280/1600）保持不变；3:4、21:9、1:4/4:1 尺寸与边界按预期；超大整数比例不溢出。
- **源只读与无 UI：** 源 `.md` 哈希在查看/放映/导出前后不变；设置抽屉仍只有“主题/设置”，没有页面比例/幻灯片尺寸/Presentation 页签或新增画幅控件。
- **FIX-22：** `tests/fixtures/aspect-ratio/` 的 3:4、21:9、1:4、4:1 四个合成文档；E2E 检查 3:4 网格/单张/放映/演讲者当前页/缩略图，21:9 HTML 的 `data-base-width/height` 与打印 `@page`，以及 1:4/4:1 边界在网格/单张不报错并保持比例。

## 未验证/待人工

- AC-48/FIX-22 的所有者逐项验收；此前 v0.9.0 的 AC-42/AC-43 修订项、AC-46/AC-47 与真实双屏/原生全屏验收仍未完成。
- 极端比例 1:4、4:1 的真实内容可读性、自动缩放下限/告警与实际打印分页；本版仅验证比例、简单内容渲染与无崩溃。
- Windows/Linux 安装器未在对应实机安装/运行；Firefox/Safari、macOS Developer ID 签名/公证、自动更新器未执行；便携包默认端口冒烟未重跑（47831 被旧 v0.7.0 实例占用）。
- 所有者尚未逐项验证 v0.9.0 与 v0.10.0；发布只表示所有者要求生成安装包并提交 GitHub，不等同于验收。
- v0.8.0 的 AC-44–AC-45 与 v0.7.0 继承的 AC-40–AC-43 等既有未关闭项保持。

## 证据目录

- [v0.10.0 证据说明](./evidence/v0.10.0/README.md)
- [FR-26 实现记录](./FR-26.md)、[FR-25](./FR-25.md)、[FR-24](./FR-24.md)
- [需求基线记录](./REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- 上一版 [v0.9.0 验证记录](../../v0.9.0/docs/TESTING.md)；上一版公开预览 [v0.7.0 验证记录](../../v0.7.0/docs/TESTING.md)。
- 公开发布与资产：[GitHub Pre-release](https://github.com/ybtang21c/Decklide/releases/tag/v0.10.0-preview)。
