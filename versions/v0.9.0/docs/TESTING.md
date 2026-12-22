# 验证记录 — Decklide v0.9.0（本地实现候选）

**范围：** 需求 v0.17.0 的 FR-25（多屏默认布局、双窗口 Esc 结束、X 此放映内交换）与 FR-02 单张视图 Esc 返回；继承 v0.16.0 FR-24 与 v0.15.0 FR-22/FR-23。  
**结论：** 源码、单元测试、生产构建、标准 Web E2E 与 Go 启动器测试通过。**本版尚未打包、安装器/便携包未重建、未公开发布**；真实物理双屏/原生全屏下的窗口位置与手势验收、AC-42/AC-43 修订项、AC-46、AC-47 的所有者人工签收仍待补。

## 环境

- macOS arm64（本机；含多块在线显示器，但本版自动化采用虚拟屏/stub 降低干扰）。
- Node.js v24.13.0、npm 11.21.3；Vitest 5.1.2；Playwright 1.66.0。
- 真实 Google Chrome 159.0.8154.108（本机安装的 stable）。
- Go 1.27.4。

## 结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| `npm test` | **208/208** 通过（22 个测试文件） | [unit-tests.log](./evidence/v0.9.0/unit-tests.log) |
| `npm run build` | 通过；PWA 预缓存 **706** 条目 | [build.log](./evidence/v0.9.0/build.log) |
| 标准 Web E2E（Chrome 159） | **59/59** 通过；新增 4 项 | [e2e-standard.txt](./evidence/v0.9.0/e2e-standard.txt) |
| Go 测试 / `go vet` | 通过 | [go-test.log](./evidence/v0.9.0/go-test.log)、[go-vet.log](./evidence/v0.9.0/go-vet.log) |

相对 v0.8.0：Vitest 204 → 208（+3 个屏幕规划单测、+1 个 FIX-21 夹具测试；21 → 22 文件）；标准 Web E2E 55 → 59（新增 `presentation-display-controls.spec.ts` 4 项）；PWA 预缓存仍为 706。

## FR-25 / FR-02 新增覆盖

- **默认角色（规划/真实 API 目标）：** `planPresentationScreens` 单测覆盖 OS 主屏优先、当前非主屏、主屏上多出屏时的第一块非主屏、三屏不干扰第三屏、无 `isPrimary` 回退；`real-window-management.spec.ts` 在 Chromium 虚拟双屏和真实 Window Management API 下验证演讲者位于 OS 主屏，并向另一屏请求全屏。
- **请求全屏：** 自动布置始终请求投影片目标屏原生全屏；用 stub 校验窗口移动/尺寸与全屏目标屏序列。
- **X：** 观众窗口与演讲者窗口的焦点都能发出交换；再次 X 换回；只交换两个角色；定时器/页面/构建步骤保持（页面窗口属性与页面计数、构建计数断言）；结束再开始时恢复默认角色。
- **Esc：** 演讲者窗口 Esc 结束；观众窗口 Esc 结束（模拟全屏退出）；F 退出/重新进入全屏不结束；模拟浏览器消费全屏退出时由 `fullscreenchange` 结束；浮层 Esc 既有优先级保持；浮层打开时 X 不换屏。
- **单张视图 Esc：** 先关闭主题托盘；再次 Esc 返回网格，保留选中页；网格 Esc 不切换。
- **自动演讲者关闭：** X 不触发全屏/换屏。
- **FIX-21：** 7 个可见页 + 1 个隐藏页；含构建页与备注。

## 未验证/待人工

- 真实物理双屏上“投影片窗口已在扩展屏原生全屏，再按 X 交换到另一屏”的浏览器/系统行为；虚拟屏和 stub 不能代替 AC-42/AC-43/AC-46 的真实验收。
- 原生全屏下由浏览器捕获 Esc、跨屏全屏切换动画/失败路径、真实用户手势与焦点切换、X 失败提示在演讲者屏上的可见性。
- Windows/Linux 实机、Firefox/Safari、签名/公证、自动更新器。
- 便携包/安装器/源码归档未按 v0.9.0 重建；v0.7.0 的便携 E2E/安装器验证仍只属于上一版。
- v0.8.0 的 AC-44–AC-45 人工验收与 v0.7.0 的 AC-40–AC-43 等既有项保持未关闭。

## 证据目录

- [v0.9.0 证据说明](./evidence/v0.9.0/README.md)
- [FR-25 实现记录](./FR-25.md)、[FR-24](./FR-24.md)、[FR-23](./FR-23.md)、[FR-22](./FR-22.md)
- [需求基线记录](./REQUIREMENTS-BASELINE.md)、[需求覆盖矩阵](./REQUIREMENTS-COVERAGE.md)
- 上一版 [v0.8.0 验证记录](../../v0.8.0/docs/TESTING.md)；当前公开版 [v0.7.0 验证记录](../../v0.7.0/docs/TESTING.md)。
