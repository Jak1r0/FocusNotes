# 0.2.6 性能与功能缺口分析

本文是 0.2.6「持续优化性能，告诉我哪里还能优化、哪些功能不足」的交付物。按既定边界：**低风险项直接落地，高风险重构只写进本报告、不动手**。

## 一、本版已落地的性能改动（低风险）

| 改动 | 位置 | 收益 | 风险 |
| --- | --- | --- | --- |
| 日出日落 IPC 去重 | `apps/desktop/electron/main.cjs` `evaluateSun()` | 60s 定时器只在 `theme.resolved` 真正变化时推 IPC；切换太阳模式时把 `theme.resolved` 置空保证首次必推。之前无论结果是否变化都每 60s 广播一次 IPC。 | 极低：纯比较，不改变主题计算逻辑 |
| AI 助手上下文记忆化 + 定时器清理 | `apps/desktop/src/components/AssistantView.tsx` | 把 `tasks.filter` 改为 `useMemo(() => ..., [tasks])`；把整段 system prompt（含 `assistantWorkspaceContext`）改为 `useMemo`，依赖六个数据源；把延迟回复的 `setTimeout` 存进 ref，卸载时 `clearTimeout`，避免卸载后回调更新已销毁组件。之前每次 render 都重建整段上下文、每次发消息都新建定时器。 | 极低：只做等价缓存与生命周期清理 |

## 二、只写入报告的高风险项（本版未改）

以下项触及持久化 / 水合耦合或数据格式迁移，在 push 前改动有数据丢失与陈旧状态回归风险，按约定不动手，留待后续版本专门处理并补充回归测试。

### P0 — 背景图 data URL 膨胀同步与持久化载荷

- 现状：`BACKGROUND_IMAGE_LIMIT = 4_500_000`（`packages/core/src/workspace.ts`），背景图以 base64 data URL 存进 `preferences.ui`。`App.tsx` 的 Gitee push 3s debounce 每次都序列化整个 payload；`packages/core/src/gitee.ts` 每次 push 都 `readFile()` 并对整个 payload 做 base64；`main.cjs` 每次 `workspace:write` 都 `JSON.stringify(extras).length` 做体积检查；`background.cjs` 再把 data URL 转 Buffer 写盘（32MB cap）。
- 后果：一张背景图让每次同步、每次落盘都携带数 MB 字符串，网络与磁盘放大明显，多设备同步变慢。
- 建议重构（高风险）：把背景图抽成独立文件，偏好里只存文件hash/相对路径；同步改为「引用 + 按需拉取文件」；需要一次性数据迁移，老档案里已有的 data URL 要平滑转存。必须配迁移脚本与回归测试（升级前后背景图一致、多设备拉取正确）。

### P1 — extras 每次局部更新都全量 normalize + 全量 IPC 写

- 现状：`useWorkspace.ts` 的 `updateExtras` 每收到一个 patch 就对整份 extras 跑 `normalizeExtras`（遍历 80 列表 / 200 习惯 / 2000 天日志 / 3000 番茄 / 8 预设 / 500 备忘，并重算 streak）；随后把整份 extras 通过 IPC 写盘。`main.cjs` 的 `workspace:write` 也是整文件覆盖写。
- 后果：高频操作（勾选待办、打卡、拖动小部件）都会触发全量校验 + 全量序列化写盘。
- 建议（高风险）：把 normalize 移到「读入边界 + 写出边界」，热路径只做局部更新；IPC 改为细粒度 patch 写。需要保证不变量（去重、上限、streak）在所有入口仍然成立，测试面大。

### P1 — 小部件写操作触发渲染端全量刷新回路

- 现状：`main.cjs` 的 `notifyWorkspaceChanged` 同时发 `workspace:changed` 和 `widget:data`；`App.tsx` 每次 IPC 都 `ws.refreshProfile()`；`useWorkspace.ts` 再读整份文档 + hydrate + 再 normalize + 额外 IPC。`widget:order` / `widget:pin` 还会重复 `pushWidgetData`。
- 后果：小部件侧一次勾选/排序，主窗口走一整轮「读盘→规范化→全量 setState」。
- 建议（高风险）：让 widget 事件携带变更后的新 doc，渲染端做增量 hydrate，避免重复读盘与重复 normalize。

### P1 — Gitee 整文件同步无条件推送

- 现状：3s debounce 内只要文档对象引用变化就 `push`，没有内容级 diff，也没有周期自动拉取。
- 建议：内容 hash 未变化跳过 push；多设备改为条件请求 / 差分同步，降低冲突面。需要设计冲突解决策略与版本号语义。

### P2 — 助手无持久化会话历史

- 现状：`AssistantView.tsx` 用 `useState` 保存消息，刷新即丢；侧栏「会话列表」是硬编码占位，「新会话」只清 messages。
- 建议：把会话持久化到档案，支持多会话重命名 / 删除 / 切换。属于功能补全，牵涉数据结构与同步。

## 三、功能缺口清单

按用户可见影响排序（详细背景见上文对应条目）：

1. **AI 助手会话不持久**：刷新页面即丢历史，侧栏会话列表是硬编码，无法真正多会话。
2. **Gitee 无周期自动拉取**：只有本地推送，缺少定时/手动强制拉取与冲突可视化。
3. **Android 习惯提醒时间只保存不通知**：`习惯提醒时间`字段落盘但系统未发通知。
4. **Windows 安装包未代码签名**：SmartScreen 提示「未知发布者」，需要代码签名证书才能真正消除。
5. **Android 密度偏好升级不迁移**：旧版「紧凑/标准/宽松」不会换算为新版百分比。
6. **Gitee 整文件冲突**：多设备并发修改同一档案需要手动重新拉取。
7. **系统 acrylic 玻璃依赖硬件**：Windows 11 / 支持的显卡驱动才生效，否则回退半透明底色（属预期降级，非 bug）。

## 四、结论

本版在不动架构、不动数据格式的前提下，落地了 2 项低风险性能优化（IPC 去重、助手记忆化与定时器清理），typecheck 与 106 项测试全绿。其余 P0/P1 项收益更大但需要数据迁移与更广的回归测试，已完整记录在此，建议在 0.2.7 单独立项处理。
