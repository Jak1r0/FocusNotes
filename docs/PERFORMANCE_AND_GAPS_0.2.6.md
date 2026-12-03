# 0.2.6 性能与功能缺口分析

本文是 0.2.6「持续优化性能，告诉我哪里还能优化、哪些功能不足」的交付物。按既定边界：**低风险项直接落地，需要数据迁移或跨版本兼容的重构只写进本报告、不动手**。

## 一、本版已落地的性能改动

| 改动 | 位置 | 收益 | 风险 |
| --- | --- | --- | --- |
| 日出日落 IPC 去重 | `apps/desktop/electron/main.cjs` `evaluateSun()` | 60s 定时器只在 `theme.resolved` 真正变化时推 IPC；切换太阳模式时把 `theme.resolved` 置空保证首次必推。之前无论结果是否变化都每 60s 广播一次 IPC。 | 极低：纯比较，不改变主题计算逻辑 |
| AI 助手上下文记忆化 + 定时器清理 | `apps/desktop/src/components/AssistantView.tsx` | `tasks.filter` 与整段 system prompt（含 `assistantWorkspaceContext`）改为 `useMemo`；延迟回复 `setTimeout` 存入 ref，卸载时清理。避免每次 render 重建上下文与卸载后回调更新已销毁组件。 | 极低：等价缓存与生命周期清理 |
| Gitee 同步内容指纹跳过无变化提交 | `packages/core/src/sync-payload.ts` `syncContentHash()`、`packages/core/src/gitee.ts` `push()` | 用「排除 syncedAt、键序无关、数组序保留」的稳定指纹比对远端与本地；内容一致时跳过 base64 编码与 PUT/POST，返回 `skipped:true`。消除 3s 防抖窗口内重复编辑、以及背景图 data URL 每次同步被反复编码上传的主要成本。7 项契约测试覆盖。 | 低：纯函数 + 网络层短路；远端格式损坏时回退正常合并路径 |
| extras 写盘防抖 | `apps/desktop/src/useWorkspace.ts` `persistExtras()` / `flushExtras()` | 高频 extras 更新（打卡 / 勾选 / 拖动小部件）先合并内存状态，120ms trailing 防抖后一次 IPC 写；`beforeunload` / 组件卸载 / `replaceAll` / 重试保存时强制冲刷，避免最后窗口内更新丢失。`normalizeExtras` 与 `settingsUpdatedAt` 语义完全不变。 | 低：只推迟落盘，不推迟内存状态；冲刷点覆盖完整 |
| 小部件写事件携带变更 doc，渲染端增量 hydrate | `apps/desktop/electron/main.cjs` `notifyWorkspaceChanged()`、`preload.cjs`、`useWorkspace.ts` `hydrateFromPayload()`、`App.tsx` | `workspace:changed` 直接带 `{profileId, profile, todos, extras, updatedAt}`，主窗口不再走「读盘 → 全量 normalize → 全量 setState」整轮；`widget:order` / `widget:pin` 的重复 `pushWidgetData` 已去掉。老版本主进程不带 payload 时渲染端回退读盘，保持兼容。 | 低：挂起本地写优先于事件快照，语义与 `refreshProfile` 一致；跨版本回退路径保留 |

验证：typecheck 全绿，113 项测试通过（新增 7 项 Gitee 指纹契约测试），Vite build 成功。

## 二、只写入报告的高风险项（本版未改）

以下项需要数据格式迁移或跨版本兼容，在 0.2.6 patch 上改动有跨设备回归风险，按约定不动手，留待后续版本专门处理并补充回归测试。

### P0 — 背景图 data URL 膨胀同步与持久化载荷（部分缓解）

- 现状：`BACKGROUND_IMAGE_LIMIT = 4_500_000`（`packages/core/src/workspace.ts`），背景图以 base64 data URL 存进 `preferences.ui`。`packages/core/src/gitee.ts` 每次 push 都 `readFile()` 并对整个 payload 做 base64；`main.cjs` 每次 `workspace:write` 都 `JSON.stringify(extras).length` 做体积检查；`background.cjs` 再把 data URL 转 Buffer 写盘（32MB cap）。
- 本版缓解：上面的「Gitee 内容指纹跳过」已让**内容未变时完全不编码、不上传**，消除了重复同步的绝大部分成本。
- 仍需重构（高风险，留待 0.2.7）：把背景图抽成独立文件，偏好里只存 `bg:<sha256>` 引用，图片字节走独立同步通道而不是塞进 `SyncPayload`。**不能在 0.2.6 直接做**：`backgroundImageValue()`（`packages/core/src/workspace.ts`）目前只接受 data URL，旧设备看到 ref 会当作无效值清空背景；要安全落地必须 bump 同步格式版本 + 双写过渡 + 一次性迁移脚本，属于跨版本迁移工程。

### P1 — extras 热路径每次局部更新都全量 normalizeExtras

- 现状：`useWorkspace.ts` 的 `updateExtras` 每收到一个 patch 就对整份 extras 跑 `normalizeExtras`（遍历 80 列表 / 200 习惯 / 2000 天日志 / 3000 番茄 / 8 预设 / 500 备忘，其中 `habitStreak` 每习惯最多回溯 730 天），随后写盘。`main.cjs` 没有 import `normalizeExtras`，不变量全靠渲染端保证，且 `normalizeExtras` 会原地 mutate habit 对象、`settingsUpdatedAt` 依赖 `preferences` / `widgets` 的引用相等。
- 本版缓解：写盘已防抖，连续 patch 收敛为一次 IPC 写。
- 仍需重构（高风险）：把 normalize 拆成「读入边界 + 写出边界」，热路径只做局部更新；需要消除原地 mutate、重新设计 `settingsUpdatedAt` 打点，并保证不变量（去重、上限、streak）在所有入口仍成立，测试面大。留待后续版本。

### P2 — 助手无持久化会话历史

- 现状：`AssistantView.tsx` 用 `useState` 保存消息，刷新即丢；侧栏「会话列表」是硬编码占位，「新会话」只清 messages。
- 建议：把会话持久化到档案，支持多会话重命名 / 删除 / 切换。属于功能补全，牵涉数据结构与同步，留待后续版本。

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

本版在不动数据格式、不做跨版本迁移的前提下，累计落地 5 项性能优化（IPC 去重、助手记忆化与定时器清理、Gitee 内容指纹跳过、extras 写盘防抖、小部件增量 hydrate），typecheck、113 项测试与 build 全绿。剩余 P0 背景图文件化与 P1 normalize 热路径拆分涉及格式迁移与更广的回归测试，已完整记录在此，建议在 0.2.7 单独立项处理。
