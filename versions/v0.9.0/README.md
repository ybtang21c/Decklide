# Decklide v0.9.0 — 演示显示布局与键盘控制（本地实现候选）

**应用版本：** 0.9.0（本地候选，未发布）  
**启动器源码版本：** `0.9.0-preview`  
**完整需求基线：** **v0.17.0**（新增 P1 FR-25 演示显示器布局、Esc 退出与 X 交换；增补 FR-02 的单张视图 Esc 返回；继承 v0.16.0 的 FR-24 与 v0.15.0 的 FR-22/FR-23）  
**日期：** 2026-12-22  
**本地数据：** 新命名空间 `deckup.v0.9.0.*`；不迁移 v0.8.0 及更早版本的数据  
**许可/版权：** Apache-2.0（范围自 v0.5.1 起）；`Copyright 2026 Blueband21c`

> **状态：** v0.9.0 是独立目录 `versions/v0.9.0` 中的本地实现候选，**尚未公开上传或发布**。v0.8.0 本地候选保留在自己的目录中；当前公开预览仍是 v0.7.0。v0.9.0 尚未生成便携包、安装器、源码归档或 GitHub Release。

## 本版范围

### FR-25 演示显示器布局、Esc 退出与 X 交换（P1）

- 开始放映时，若开启“多屏时自动打开演讲者视图”且桌面 Chrome/Edge 有 Window Management 授权：演讲者窗口放在**操作系统主显示器**，投影片窗口在扩展显示器进入**原生全屏**。三屏以上时，投影片使用当前窗口所在的非主屏；若当前在主屏，则使用第一块非主屏；其他屏幕不变。
- 放映期间，观众/投影片窗口和演讲者窗口都按 `Esc` 结束放映；原生全屏时一次 `Esc` 直接结束，不只是退出全屏。`F` 仍只切换全屏；“全部幻灯片”浮层中的 `Esc` 先关闭浮层。由单张视图开始时，结束放映后返回单张视图。
- 放映期间按无修饰键 `X`，在观众/投影片窗口或演讲者窗口都能执行本次放映内的屏幕交换：演讲者窗口保持窗口化、投影片保持全屏，当前页、构建步骤、备注、计时与两窗口同步连续；再按 `X` 换回；下次开始放映恢复默认布局。浮层打开时不交换；不可用或失败时保留原布局或安全回退并提示。
- 保留现有“多屏时自动打开演讲者视图”开关：开启时按上述规则自动布置并启用 X；关闭时不自动布置、X 停用，仍可按 `P` 手动打开演讲者窗口。自动摆屏/X 仍只适用于桌面 Chrome/Edge 多屏授权；单屏、权限拒绝或 API 不可用时回退手动路径。
- 只修改应用内演示与演讲者窗口/键盘控制；不修改离线 HTML 播放器、HTML/PDF 导出或主查看界面的布局。

### FR-02 单张视图 Esc 返回网格（P1 增补）

- 未播放、处于单张查看时：若有主题托盘、设置抽屉或导出面板等辅助界面，第一次 `Esc` 只关闭辅助界面；全部关闭后再按 `Esc` 返回全片网格，并保留当前页选中、滚到可见。
- 网格状态下 `Esc` 不切换视图；双击在网格/单张之间切换、顶栏图标与 Space 切换保持原行为。该行为不依赖 Window Management API，所有支持的桌面浏览器适用。

### 继承的 v0.8.0 / v0.7.0 基线

- **FR-24（v0.16.0，P1）：** 演讲者窗口底部缩略图导航条（默认展开、可折叠、真实缩略图延迟加载、隐藏页排除、构建不拆分、当前页自动滚动）与“全部幻灯片”浮层。实现记录见 [FR-24](./docs/FR-24.md)；v0.8.0 目录保持不变。
- **FR-23（v0.15.0，P1）、FR-22（v0.14.0，P0）及更早范围：** 演示可靠性（屏幕唤醒、多屏自动演讲者、结束自动关闭）、本地 PDF 第一页、图片兼容、主题/字体、构建、PWA、便携与只读工作区实现继续有效。
- 内置示例、截图、19 个本地资源和 22 个示例源文件沿用 v0.7.0；本版未重新生成。

## 实现入口

| 文件 | 作用 |
| --- | --- |
| `src/presentation/display.ts` | OS 主屏/扩展屏角色选择、三屏规则、窗口几何与角色交换辅助函数 |
| `src/App.tsx` | 开始放映时按新规则请求目标屏全屏与打开演讲者窗口；X 换屏；原生全屏退出作为 Esc 结束的兜底；单张视图 Esc 返回网格 |
| `src/components/PresentOverlay.tsx` | 观众窗口的 Esc/X 快捷键、F 全屏意图标记与全屏状态处理 |
| `src/components/PresenterApp.tsx` | 演讲者窗口的 Esc 结束与 X 换屏命令 |
| `src/presentation/session.ts` | 新增 `swap-screens` 跨窗口命令类型 |
| `tests/e2e/presentation-display-controls.spec.ts` | FR-25/FR-02 的 4 个新 E2E：屏幕角色、X 换屏、状态连续、Esc、F 全屏语义与单张返回 |
| `tests/e2e/real-window-management.spec.ts` | 更新为验证真实 Window Management API 下演讲者在主屏、投影片目标为另一屏 |
| `tests/e2e/presentation-reliability.spec.ts` | 增补自动演讲者关闭时 X 停用的检查 |
| `tests/fixtures/screen-controls/` | FIX-21：7 个可见页 + 1 个隐藏页的合成文档（含构建与备注） |
| `src/deck/screenControlsFixture.test.ts` | FIX-21 夹具页数、隐藏页、构建与备注断言 |

## 验证摘要

- `npm test`：**208/208**（22 个测试文件；新增 3 个屏幕规划测试与 1 个 FIX-21 夹具测试）。
- `npm run build`：通过；PWA 预缓存 **706** 条目。
- 真实 Chrome stable 159 标准 Web E2E：**59/59**（新增 4 个测试；`presentation-display-controls.spec.ts`）。
- Go 测试与 `go vet`：通过（便携启动器版本/读取测试更新为 0.9.0 / 0.17.0）。
- 本版仍以自动化、虚拟屏与 API stub 为主；真实物理双屏上的窗口位置、真实原生全屏与用户手势仍应由所有者在目标 Chrome/Edge 上手工确认。
- 便携包、安装器与源码归档尚未按 v0.9.0 重建；详细记录见 [验证记录](./docs/TESTING.md) 与 [v0.9.0 证据](./docs/evidence/v0.9.0/README.md)。

## 尚未执行的发布与验收

- AC-42/AC-43 修订项、AC-46、AC-47 及 FIX-21 的所有者逐项人工验收；真实多显示器下 X 换屏、原生全屏和 Esc 的正式记录。
- 便携包、安装器、源码归档的 v0.9.0 重建与跨平台验证；Windows/Linux 实机、Firefox/Safari、签名/公证、自动更新器。
- v0.8.0 的 AC-44–AC-45 与 v0.7.0 继承的 AC-40–AC-43、Deckset PDF 参考、真实双屏/长期屏保、Gate 0/P0-B 等既有未关闭项继续保留。
- 未获得公开发布授权；v0.9.0 不能标记为 GitHub Release 或“当前公开预览”。

## 相关记录

- [需求 v0.17.0](../../deckset-web-requirements-prompt-v0.17.0.md)
- [需求基线记录](./docs/REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./docs/REQUIREMENTS-COVERAGE.md)
- [FR-25 实现记录](./docs/FR-25.md)、[FR-24](./docs/FR-24.md)、[FR-23](./docs/FR-23.md)、[FR-22](./docs/FR-22.md)
- [验证记录](./docs/TESTING.md)、[v0.9.0 证据](./docs/evidence/v0.9.0/README.md)
- [架构说明](./docs/ARCHITECTURE.md)、[第三方声明](./docs/THIRD_PARTY_NOTICES.md)
- [上一版本地候选 v0.8.0](../v0.8.0/README.md)、[当前公开预览 v0.7.0](../v0.7.0/README.md)

## 本地运行

```bash
cd versions/v0.9.0
npm ci
npm test
npm run build
DECKUP_CHROMIUM_PATH="/path/to/Google Chrome" npx playwright test
```
