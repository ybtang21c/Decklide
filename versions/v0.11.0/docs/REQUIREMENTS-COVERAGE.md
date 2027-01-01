# 需求覆盖矩阵 — Decklide v0.11.0 / 需求 v0.19.0

**需求基线：** [v0.19.0](../../../deckset-web-requirements-prompt-v0.19.0.md)（2027-01-01 确认）  
**结论：** 本版 P1 的自动化核心实现与测试通过；五个安装器/便携包已作为 v0.11.0 发布资产构建并通过包级验证。v0.11.0 已作为未签名 GitHub Pre-release [`v0.11.0-preview`](https://github.com/ybtang21c/Decklide/releases/tag/v0.11.0-preview) 发布；真实文件权限交互、Vivaldi 三平台、Windows/Linux 实机与人工验收仍未完成。不宣称完整 AC/DoD、Gate 0 或 P0-B 通过。

## 1. FR-27 渲染场景复用与首帧稳定（AC-49–AC-50、FIX-23）

| 核查项 | 状态 | 证据/说明 |
| --- | --- | --- |
| 页面任何可见阶段不显示原始 Markdown/TeX；MathJax 延迟/失败后也不得源码回退 | 自动通过 | `render-stability.spec.ts` 延迟/中止 MathJax + DOM 可见性；CSS 隐藏未替换的 `[data-ds-math]` |
| 准备完成前正文/页脚/页码不可见；首个可见帧使用最终自动缩放/分栏 | 自动通过 | `data-slide-ready` 门控；100 页直接跳页的首帧 fit 帧采样（稳定 0.55） |
| 网格↔单张/放映切换复用已准备 Markdown/MathJax/测量结果 | 自动通过 | 单页夹具：`data-scene-cache="hit"`；MathJax 计数为 0；fit 一致性 |
| 相邻页预取；预取不改变当前页/焦点/滚动/构建状态 | 自动通过（核心） | `render-stability.spec.ts` 预取用例；隐藏层；构建/选择回归 |
| 构建步骤只改可见性；缓存不固化旧构建状态 | 自动通过 | 清理缓存中 build/inert/highlight 状态；既有 builds E2E 回归 |
| 主题/字体/源/画幅/自动缩放下限/媒体策略变化后不复用 | 已设计并覆盖关键切换 | 以解析后对象身份为键；主题/字体/源变更与既有回归；真实媒体组合未全量人工验证 |
| 不要求保留 DOM/视频状态；缓存有界 | 已实现 | LRU 160；文档边界 |
| 真实系统字体、图片/视频/PDF、多窗口首帧与投影人工记录 | **未完成** | 需 AC-49/AC-50 真实设备/录屏 |

## 2. FR-28 文件权限状态与显式重新授权（AC-51、FIX-16）

| 核查项 | 状态 | 证据/说明 |
| --- | --- | --- |
| 当前文件/目录权限只读查询；加载/聚焦/可见性查询不弹窗 | 自动/实现 | App 查询 effect、fsAccess helper；E2E handler 监控 |
| 当前权限缺失时顶栏/设置显示原因与按钮；点击内直接请求、成功刷新、恢复监听 | 自动（stub） | `permission-recovery.spec.ts` 当前文件用例；取消/成功计数 |
| 当前工作区文件与目录权限同时缺失时，重新授权请求两类句柄并刷新 | 自动（stub，macOS 目录模式） | `permission-recovery.spec.ts` 工作区用例；文件/目录请求计数均≥1 |
| 用户取消/拒绝/失败可见，不丢失最后有效画面 | 自动（stub） | 当前文件取消 toast；当前内容保持 |
| 未授权时停止后台轮询，不自动请求 | 自动（stub） | 读取计数停止、请求数为 0 |
| 最近文件夹工作区跨重载显示需授权、入口、取消不静默、成功打开 | 自动（OPFS/IndexedDB） | 最近工作区用例；真实浏览器未验证 |
| 最近列表仅保存文件夹；不保存单文件最近句柄 | 实现/现有 | `RecentWorkspace` 仅目录句柄；无“最近文件”实现 |
| 只读、无原生桥、无后台提权 | 实现/回归 | 只请求 read；既有只读 E2E |
| 真实 Chrome/Edge/Vivaldi 文件选择器/权限提示、退出后立即重开、长时间闲置 | **未完成** | 需 AC-51 平台走查；stub 不能替代 |

## 3. FR-09/NFR-01 Vivaldi 正式支持（AC-52）

| 核查项 | 状态 | 证据/说明 |
| --- | --- | --- |
| macOS/Windows/Linux 候选包含 Vivaldi，顺序 Chrome→Edge→Chromium→Vivaldi | 自动通过 | Go 顺序测试与候选路径；Go test/vet |
| 安装版/备用逻辑、帮助文本与能力文案 | 已实现 | `desktop.go`、`main.go`、安装说明、应用文案 |
| 四者均无时回退默认浏览器 | 实现 | `openApplication` fallback；单元测试覆盖覆盖路径/参数，真实平台待验 |
| Vivaldi 三平台真实应用窗口、FSA/权限/刷新、主题/数学/媒体/PDF、导出、窗口生命周期 | **未完成** | AC-52 实机走查；本机系统安装 Vivaldi，临时 Go 探针确认候选路径可被发现，但未据此关闭平台验收 |
| Windows/Linux 实机与自动更新/签名 | **未完成（继承）** | 既有未关闭项 |

## 4. 版本与发布边界

| 检查 | 状态 | 证据 |
| --- | --- | --- |
| 应用 0.11.0、启动器 0.11.0-preview、基线 v0.19.0 | 自动通过 | `package.json`、`src/appInfo.ts`、`portable/VERSION`、`public/version.json` |
| 新手需求 v0.19.0，新应用目录 v0.11.0，旧版本保留 | 完成 | 独立目录/新需求文件；v0.10.0 等未修改 |
| 本地数据 `deckup.v0.11.0.*` | 自动/回归 | 源码与 E2E 存储键 |
| 已发布为 GitHub Pre-release，未改 v0.10.0 及更早 Release | 完成 | `v0.11.0-preview`；当前公开预览 v0.11.0，上一版 v0.10.0 |
| 便携包/安装器构建与便携 E2E | 完成（发布资产） | 五个安装器 + 便携 ZIP；便携 E2E 70/70（隔离端口 47832）；Windows/Linux 仅结构检查；见 [验证记录](./TESTING.md) |
| 目标平台实机安装/卸载与完整可见窗口走查 | **未完成** | 公开发布不等于平台验收关闭 |
