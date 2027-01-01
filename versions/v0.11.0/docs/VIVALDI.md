# Vivaldi 正式支持记录（v0.11.0）

**需求：** [需求 v0.19.0](../../../deckset-web-requirements-prompt-v0.19.0.md) 0.15、4.9 增补、7.7.1、AC-52 与 OD-19  
**应用版本：** v0.11.0（公开预览，已发布）；完整需求基线 v0.19.0  
**状态：** 启动器候选顺序与 Vivaldi 路径已实现，Go 测试通过；真实 Vivaldi 三平台验收未完成。

## 实现

- 安装版启动器按 **Chrome → Edge → Chromium → Vivaldi** 选择可执行文件；候选按浏览器家族成组，避免后序浏览器因包名/路径顺序超过前序浏览器。
- 平台候选：
  - macOS：`/Applications/Vivaldi.app/Contents/MacOS/Vivaldi` 与用户 Applications 路径；`open -na` 的最后兜底也加入 Vivaldi。
  - Windows：`%LOCALAPPDATA%`、`%ProgramFiles%`、`%ProgramFiles(x86)%` 下的 `Vivaldi/Application/vivaldi.exe`；同时补充 Chromium 候选。
  - Linux：`PATH` 中的 Vivaldi 命令（包含 `vivaldi`/`vivaldi-stable`）以及 `/opt/vivaldi/vivaldi`。
- 四个家族均找不到时回退系统默认浏览器；`main.go` 帮助、安装器说明与应用内能力文案均更新为 Chrome/Edge/Chromium/Vivaldi。
- Vivaldi 沿用应用的 Chromium API 能力检测与回退路径：FSA 只读句柄/目录工作区、自动监听、本机字体、PWA/离线等以 Vivaldi 实际暴露的 API 与用户授权为准；不新增 Vivaldi 专有界面或扩展。依赖 Window Management API 的自动多屏布局仍是 Chrome/Edge 限定的既有 P1 能力，Vivaldi 是否支持以实测为准，不支持时沿用现有手动路径。
- 应用侧无 Vivaldi-specific UA 分支；文件权限状态的显式重新授权由 FR-28 覆盖。

## 验证

- `portable/desktop_test.go` 新增候选顺序测试，在 macOS/Windows/Linux 三个 OS 分支分别断言 Chrome→Edge→Chromium→Vivaldi，并确认 Vivaldi 路径存在。
- 现有候选覆盖/默认参数测试、Go `test`/`vet` 通过。
- 本机（macOS，无系统 Chrome/Edge）用临时 Go 探针调用 `findChromiumBrowser("")`，返回 `/Applications/Vivaldi.app/Contents/MacOS/Vivaldi`；这只证明候选路径检测，不等同于 Vivaldi 真实应用窗口或浏览器内能力验收。日志见 [vivaldi-host-detection.log](./evidence/v0.11.0/vivaldi-host-detection.log)。
- 本阶段未在 Vivaldi 中完成真实文件选择器/权限收回/自动刷新/媒体/PDF/导出/窗口生命周期走查；未在 Windows/Linux 实机或虚拟机验证。当前机器安装有 Vivaldi，不等同于平台验收。

## 待补

- macOS、Windows、Linux 最新两个稳定版本 Vivaldi 的真实应用窗口启动与浏览器权限流程；尤其是退出后立即重开、长时间闲置后的重新授权。
- 安装版 `Chrome → Edge → Chromium → Vivaldi` 在真实系统上的优先级（含 Chrome/Edge 存在/缺失组合）。
- Vivaldi 与 Chrome/Edge 在文件权限、Local Font Access、PWA/离线安装与打印行为差异的记录；未验证前不将 AC-52 标记为通过。
