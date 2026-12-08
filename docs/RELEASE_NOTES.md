# FocusNotes 发布说明

## 0.3.0（Windows / Android）

版本号：0.3.0（Android versionCode 15）

### 变更

- 液态玻璃材质重构：桌面主窗口、小部件、设置窗统一升级。小部件窗口补真 `backdrop-filter` 模糊（之前是零模糊的伪玻璃）；高透交互态——控件 hover/focus 时降低模糊度，「磨砂面板 + 高透控件」层次出现；SVG `feDisplacementMap` 折射透镜扩展到大面板（卡片/对话框/侧栏），边缘折射不再只覆盖工具栏。
- 修复手机端「已过纪念日占用小组件待办、无法关闭」BUG：小组件待办 payload 过滤加 `isTaskTodo` 排除纪念日（`App.tsx:239`）；Kotlin 后台镜像 `WidgetMirrorWorker.kt` 同补；倒数页 `CountdownView` 新增「已过」区，带来完成/删除按钮，用户终于能关掉它。
- 修复桌面端同源问题：`TaskListView.tsx` 倒数卡加 `days>=0` 过滤，`WidgetView.tsx` countdown 切片过滤已过纪念日。
- `prefers-reduced-transparency` 降级全覆盖。

### 兼容性

- 桌面端可从 0.2.6 覆盖安装，数据目录与档案格式不变。
- Android versionCode 15，可从 0.2.6 覆盖安装（签名证书与旧版一致）。

### 发布产物与校验

- Windows：`FocusNotes-0.3.0-win-x64.zip`（免安装目录，112 MB）。NSIS 安装包因编译器环境问题暂缺，后续在 CI 环境重试。
- Android：`FocusNotes-0.3.0.apk`（versionCode 15，v1/v2/v3 签名，证书 SHA-256 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与旧版一致），SHA-256 `8575224498b9fc0b1d0930fa5a59b5b2845a49be96636b266dcd6fd4e994dc8c`。

## 0.2.6（Windows）

版本号：0.2.6

### 变更

- 修复同步设置时小部件栏位不同步的问题：拉取云端数据后整体落盘合并结果，任务栏之外的日历、四象限、习惯、倒数、AI 助手栏位都会正常出现。
- 小部件预设同步改为「删除墓碑 + 同名去重」：删除预设会真正传播到云端，不再出现同名预设越积越多；可用预设仍为 8 个上限，墓碑单独保留最多 16 条用于继续传播删除。
- 新增 `settingsUpdatedAt` 设置时间戳：偏好与小部件栏位按时间戳整体取较新的一端，既不会并集复活已删除栏位，本地改动也能正常上传。
- 修复小部件设置窗口四角黑边：改用无原生材质 + 窗口形状裁剪，圆角半径与 CSS 的 14px 对齐，并用 `padding-box` 压住边框内侧。
- 修复外观预设「应用 / 删除」按钮显示异常：改用独立文字按钮，字号、内边距与圆角不再被方形图标按钮裁切。
- 修复主窗口自定义背景无法同步：背景图写入偏好并随同步载荷一起上传，另一台设备拉取后由主进程落盘生效；旧版本升级时会把本地已有背景图补写进偏好。
- AI 助手获得完整工作区上下文：未完成与已完成待办（含完成时间、备注、所属清单）、习惯与打卡记录（今日进度、连续天数、历史最长）、备忘录、清单和专注记录全部进入系统提示，模型接口只保留一条 system 消息、只截断对话历史。
- 桌面端新增 19 款可切换主题：保留原有 7 款配色，新增 Apple、Linear、Raycast、Vercel、Stripe、Notion、Claude 暖纸、像素风、Nord、Solarized、终端绿、Gruvbox 共 12 款，统一切换配色、字体、圆角与阴影；写回 `preferences.ui` 随档案同步。设置页与小部件「··· → 主题」菜单均可切换；默认保持原有观感，老用户升级界面不变。
- 修复桌面小部件开机自启无法正确加载：以 `widget-state.json` 的 `widgetEnabled` 为主进程权威，启动完成且桌面重挂载后再显示小部件；桌面模式登录瞬间不再因 Explorer 未就绪而永久放弃自愈；第二实例唤醒时同步恢复小部件。
- 性能：日出日落 IPC 仅在结果变化时推送；AI 助手上下文与待办筛选改为记忆化，延迟回复定时器在卸载时清理；Gitee 同步加入内容指纹，内容未变时跳过提交；extras 写盘改为 120ms 防抖并在卸载前冲刷；小部件写操作改为随事件携带变更数据、主窗口增量刷新。完整分析与其余高风险项见 `docs/PERFORMANCE_AND_GAPS_0.2.6.md`。

### 兼容性

- 桌面端可从 0.2.5 覆盖安装，数据目录与档案格式不变；Android 侧版本号为 versionCode 14 / versionName 0.2.6，可从 0.2.5 覆盖安装（签名证书与旧版一致）。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.6.exe`（NSIS 安装包，80 MB，SHA-256 `917cd1bbf0a4455cbea3c2067fb163b09f81ef3d505155b3dbe88a3a869c633f`）。**已用 FocusNotes 自签名代码签名证书签名（RSA-3072 / SHA-256，证书 SHA-1 `40e9985d08366fe42370d679efea12b2c13c7a3f`，有效期至 2036-11-30），并用 DigiCert 时间戳服务签名。**
- Android：`FocusNotes-0.2.6.apk`（versionCode 14 / versionName 0.2.6，v1 / v2 / v3 签名，证书 SHA-256 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与旧版一致），SHA-256 `3ea4f6514fcb05f1b890b9d59bda3fd9376cc27d6295610fd31768c4b12b7655`；验签附件 `FocusNotes-0.2.6-cert.pem` 为公钥证书，私钥 keystore 不公开。
- 两个平台的 SHA-256 校验文件分别为 `FocusNotes-Setup-0.2.6.exe.sha256` 与 `FocusNotes-0.2.6.apk.sha256`；`npm run verify:release` 全部通过。
- **关于 Windows 代码签名证书**：本机生成了自签名证书并已签名安装包。自签名证书可以保证安装包未被篡改、在本机（已将证书导入「受信任的根证书颁发机构」与「受信任的发布者」）验证通过；但在**其他未导入该证书的电脑上**，SmartScreen 仍可能显示「未知发布者」——要消除该提示需要向 CA 购买 OV/EV 代码签名证书。仓库 `certs/FocusNotes-CodeSign.cer` 为公钥证书，需要时可手动导入信任。
- 本轮代码已提交并推送至仓库，正在发布 Release。

## 0.2.5（Windows / Android）

版本号：0.2.5（Android versionCode 13）

### 变更

- 合并 PR #4：桌面端统一 Liquid Glass 材质，工具栏与小部件玻璃效果一致，并补充原生圆角窗口轮廓。
- 小部件菜单支持键盘导航、点击外部关闭与同步状态反馈；任务区新增「全部 / 今天」切换，按今天筛选添加任务。
- 修复小部件磁吸跟随应用时的边界抖动与重复定位；跨天时自动刷新小部件数据。
- 移除硬编码的 OpenWeatherMap 密钥，改为读取环境变量 `FOCUSNOTES_OPENWEATHER_API_KEY`；未配置时使用当天缓存的日出日落数据，过期后回退主题模式。
- 保留 0.2.4 的全部功能：独立小部件设置窗口、开机自启、覆盖安装数据保留、手机端倒数页/已完成分组/下拉刷新。

### 兼容性

- Android versionCode 13，可从 0.2.4 覆盖安装。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.5.exe`，SHA-256 `2a2884c5551bf63d549af237bb888811630b9bae4c3806e0257538d9498694a9`。
- Android：`FocusNotes-0.2.5.apk`（versionCode 13，v1/v2/v3 签名），SHA-256 `3836020c31907589d01cec66a36748288c7b74b14ff929495f80a68589b463ef`。

## 0.2.4（Windows / Android）

版本号：0.2.4（Android versionCode 12）

### 变更

- 桌面小部件「··· → 选项」改为独立轻量设置窗口；主窗口设置页仍保留独立的「桌面小部件」分区，两处共用同一套设置项。
- 桌面设置页重组为「通用 / 专注 / 桌面小部件 / 数据 / AI」，新增开机自启开关，默认关闭，自启后只在托盘运行；修复读写登录项参数不一致导致开关一直是关的问题。
- 桌面数据目录改为 `%APPDATA%\FocusNotes\FocusNotesData`，覆盖安装不再删除档案、AI/Gitee 配置；启动时从旧安装目录逐文件搬移并保留冲突备份。
- 修复桌面运行时图标仍为 Electron 默认图标的问题：exe 资源图标现在随构建替换，窗口也显式使用品牌图标。
- 四象限网格改为左→右重要到不重要、上→下紧急到不紧急；列表排序语义不变。
- 手机端已完成任务按今天 / 近 7 天 / 更早分组，默认收起且状态本地保存；待办页头部可进入独立倒数页，仅显示未来纪念日；编辑弹窗支持一键标记纪念日。
- 手机端全端触控区提升到 44px，说明文字对比度与暗色主题强调色优化。
- 手机端待办页支持下拉刷新：配置了 Gitee 时拉取并合并远端数据，未配置时重新读取本机数据并给出提示。
- 修复桌面端安装后无法打开：启动迁移误用了 Electron 不支持的 `localAppData` 路径名导致主进程抛错；改为从 `LOCALAPPDATA` 推导，并让迁移失败不再阻断启动。

### 兼容性

- Android versionCode 12，可从 0.2.3 覆盖安装。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.4.exe`，SHA-256 `7d15bc5b8a5e1ec2565d4f6cb906153306d20623f0f8b12d75159819a32ec7ba`。
- Android：`FocusNotes-0.2.4.apk`（versionCode 12，v1/v2/v3 签名），SHA-256 `93c16d6e04bc046727141df4371a3ff333d261911a95051914a8a8e94045cba2`。
- 桌面运行时 exe 的 RT_ICON 已从 Electron 默认图标替换为品牌图标（7 帧，与 icon.ico 一致）。
- 开机自启状态以 Windows 系统设置为准，不写入个人档案 JSON。

## 0.2.3（Windows / Android）

版本号：0.2.3（Android versionCode 11）

### 变更

- 修复桌面小部件右上角「···」菜单无法点按：drag 区内所有按钮补齐 no-drag；clickThrough 悬停可交互元素时不再穿透；弹出菜单增加高度上限与内部滚动。
- 图钉点击后立即推送数据重排，图标高亮并显示短提示；上移/下移同样即时生效。
- 安卓小部件新增倒数纪念日（按日期升序），数据由 WorkManager 每 15 分钟从 AsyncStorage 镜像刷新，应用前台仍实时推送；设置页新增「桌面小部件」添加引导。
- 小部件展示文本抽成无 Android 依赖的纯函数，配本地 JVM 单测。

### 兼容性

- 桌面交互契约新增 3 条测试，锁定 drag 区、鼠标穿透与菜单裁剪。
- Android versionCode 11，可从 0.2.2 覆盖安装。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.3.exe`，SHA-256 `d6847e1b88274b6144d1d17667da58305b741f4449e296cd9bffa5a01cb379c7`。
- Android：`FocusNotes-0.2.3.apk`（versionCode 11，v1/v2/v3 签名），SHA-256 `5d7cdc49abb47faa4c4ebf2f95cf61558595d03cee3196f7b47370e8898879de`。
- 签名证书 SHA-256：`7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与 0.2.2 相同。

## 0.2.2（Windows / Android）

版本号：0.2.2（Android versionCode 10）

### 变更

- 桌面与移动端添加任务时都可切换「本地识别 / 大模型识别」，选择随个人档案同步；大模型不可用时自动回退本地解析。
- 智能识别逻辑抽到 core 共享实现，两端行为一致。
- 修复桌面小部件每日多次习惯只能打第一次卡的问题：小部件打卡改为按目标次数累计。
- 修复桌面小部件倒数纪念日顺序：按日期升序排列，最近的日子优先显示。

### 兼容性

- `WorkspacePreferences.ui.taskRecognition` 新增，默认 `local`；旧档案自动补默认值。
- Android versionCode 10，可从 0.2.1 覆盖安装。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.2.exe`，SHA-256 `38f307cf20184a7411274011e6227dd8b0c2aad64ee56649ddd5a3754b3f1bb1`。
- Android：`FocusNotes-0.2.2.apk`（versionCode 10，v1/v2/v3 签名），SHA-256 `d56d500ceb726b6c88d8fd09b4042e29e2cce4c1cbdffc2fcfdf3f9bdd9159d9`。
- 签名证书 SHA-256：`7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与 0.2.1 相同。

## 0.2.1（Windows / Android）

版本号：0.2.1（Android versionCode 9）

### 变更

- 倒数纪念日从所有待办视图、计数、日历、四象限和侧栏中移除，只在倒数卡片与概览栏展示。
- 个人 JSON 完整备份现在包含全部界面偏好、小部件位置与预设、备忘录、习惯打卡和同步配置非凭据项；API 密钥、Gitee 令牌永不写入。
- 概览栏与独立小部件的倒数卡片统一为「数字 / 单位 / 标题」三列对齐，长标题截断。
- 智能识别支持「明年十月一」「今年五月二十号」「生日 / 结婚纪念日」等中文日期与纪念日语义。
- 每日多次习惯支持按目标次数打卡，旧版日期数组日志自动迁移；同步时按每天较大次数合并。
- AI 助手支持 OpenAI 兼容大模型 API：设置页填写接口、模型与密钥（桌面端系统加密存储），输入框修复中文输入法回车误发送。
- 移动端同步以上逻辑；智能创建在配置模型后使用大模型解析，未配置时回退本地解析。

### 兼容性

- `WorkspacePreferences.ui` 新增字段：liquidStrength、windowBackgroundId、artworkBlur、widgetDisplayMode、提醒开关/分钟数、AI 非凭据配置；旧数据自动补默认值。
- `WorkspaceExtras.habitLogs` 升级为 `habitId -> 日期 -> 次数`；旧数组日志自动迁移。
- 个人 JSON 备份版本升级为 2；v1 文件仍可导入。
- 移动端 API 密钥保存在应用本机存储（Android Keystore 未接入，请勿在共享设备上保存敏感密钥）。

### 发布产物与校验

- Windows：`FocusNotes-Setup-0.2.1.exe`，SHA-256 `2e409c37590ef7201abf5524376963b399b41333bed524aa30d5cda3a767c184`。
- Android：`FocusNotes-0.2.1.apk`（versionCode 9，v1/v2/v3 签名），SHA-256 `b7baeced9c61418093ba71606a6ab9e4a04e227a3ea211e877c693f360984c2d`。
- 签名证书 SHA-256：`7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与 0.2.0 相同，可直接覆盖安装。
- 附件：`FocusNotes-0.2.1-cert.pem`、`FocusNotes-0.2.1.apk.sha256`、`FocusNotes-Setup-0.2.1.exe.sha256`；私钥 keystore 不公开。

## 0.2.0（Windows / Android）

发布日期：2026-11-24

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.2.0 | 安装包目录 `apps/desktop/release-020` |
| Android | 0.2.0（versionCode 8） | 可从 0.1.4 覆盖安装 |
| 核心包 `@focusnotes/core` | 0.2.0 | 版本与 UI 偏好同步 |

### 主要变更

- Windows Liquid Glass 与桌面小组件视觉重构，任务添加栏在玻璃模式下改为透明模糊背景。
- 桌面任务栏/快捷方式图标与移动端统一为蓝色圆角方块 + 白色对勾。
- 左侧导航悬停不再位移；备忘录编辑区加大。
- 主题、窗口质感、模糊、透明度、置顶、侧栏、玻璃背景、小组件开关与动效等 UI 设置写入个人档案 JSON，同步后自动恢复。
- Android 支持本地创建写入系统日历、同步新待办提示加入日历、读取系统日历转为待办，以及「立即导入日历」按钮与数量提示。

### 修复内容

- 修复任务添加栏在玻璃背景下呈现黑色不透明的问题。
- 修复桌面图标仍为旧原子图标的问题。
- 修复导航悬停时图标移动与备忘录输入区过小的问题。
- 修复 UI 设置仅保存在本机、不随个人档案同步的问题。

### 兼容性

- **数据格式**：`WorkspacePreferences.ui` 新增；旧数据自动补默认值。
- **Android**：`versionCode` 8，可从 0.1.4 覆盖；2.x 需卸载。
- **签名**：APK 内嵌 v1 / v2 / v3，证书 SHA-256 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`。
- **APK SHA-256**：`a90a08960b13937f4a4a7bea3fd35971d93400d7edf17a38b81b7c41e3af32e9`。
- **Windows SHA-256**：`38115e14964d6fc37dcb86eeaefe87384e4266af1ea56d917c1bc931890f4475`。
- **附件**：`FocusNotes-0.2.0-cert.pem`、`FocusNotes-0.2.0.apk.sha256`。

### 升级注意事项

1. 升级前导出 JSON 备份。
2. Android 0.1.4 → 0.2.0 可直接覆盖；2.x 需先卸载。
3. 系统日历功能需要 Android 日历读写权限。
4. Windows 安装包未做代码签名。

### 验证记录

```powershell
npm run typecheck   # core / desktop / mobile 通过
npm test            # 3 个测试文件，60 项通过
npm run dist -w @focusnotes/desktop  # Setup 0.2.0
gradlew assembleRelease  # APK 0.2.0，versionCode 8
npm run sign:apk / verify:release  # 通过
```

## 0.1.4（Windows / Android）

发布日期：2026-11-23

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.1.4 | 安装包目录 `apps/desktop/release-011e` |
| Android | 0.1.4（versionCode 7） | 可从 0.1.3 覆盖安装 |
| 核心包 `@focusnotes/core` | 0.1.4 | 小组件预设与格言、偏好 |

### 主要变更

#### 桌面界面与图标

- 桌面端导航图标与移动端统一：任务入口使用 `ListTodo`，日历、习惯、专注、备忘录图标保持一致。
- 左侧导航支持「仅图标 / 常展开」两种模式；仅图标时悬停显示名称动效，二级清单栏只在待办类视图显示。
- 四象限仅显示彩色图标，提供经典、克莱因蓝、莫兰迪、暮色四套配色，重要不紧急与不重要不紧急图标更新为日历时钟与咖啡杯。
- 深浅主题下毛玻璃背景降低透明度，提高正文与小部件文字对比度。
- 快速添加输入框加强边框与背景区分；空状态标题与说明文字提高可读性。
- 今日空状态移除重复的「添加任务」按钮，仅保留顶部快速添加入口。
- 设置页长文本、格言输入、预设名称增加换行/截断保护，修复字体溢出。

#### 桌面小组件

- 四象限仅显示彩色图标，不显示文字标签。
- 移除普通窗口模式，仅保留浮动与固定到桌面；窗口持续隐藏于任务栏。
- 点击穿透改为命中测试：背景穿透，按钮/输入框/习惯打卡自动恢复鼠标事件。
- 新增可自定义格言，默认 **Every Second Counts**，显示在小组件顶部并写入个人档案 JSON。
- 取消迷你窗口；删除侧栏档案切换入口，档案切换仅保留左上角。
- 布局预设移入个人档案 JSON，随备份与 Gitee 同步，最多 8 个。

#### 移动端

- 习惯支持补卡：选择过去计划日登记，自动重算当前与历史最佳连续天数。
- 日历新增「月 / 周 / 日」视图：周视图 7 天卡片，日视图聚焦当天安排。
- 新增系统日历联动：同步发现新未完成待办时可询问写入系统日历；可选择读取未来 30 天日程并转为待办。
- 习惯连续天数与历史最佳同步写入 JSON。

#### 数据与核心

- `WidgetPreferences` 新增 `motto`；`WidgetPreset` 与 `WorkspaceExtras.widgetPresets` 纳入 JSON、备份与同步。
- `Habit` 新增 `streak` / `bestStreak`；加载时按 `habitLogs` 重算。
- 核心测试新增预设、连续天数、配色与导航持久化用例，总计 57 项。

### 修复内容

- 修复点击穿透后无法点击添加任务、习惯打卡与输入框聚焦的问题。
- 修复小组件以普通窗口出现在任务栏的问题。
- 修复四象限只显示图标、无法辨别紧急/重要含义的问题。
- 修复深色玻璃背景对比度不足、浅色输入框边界不清的问题。
- 修复今日空状态与顶部快速添加重复入口。
- 修复设置页与小组件长文本溢出。
- 修复迷你窗口与侧栏档案重复入口。
- 修复预设保存在 localStorage、不随个人档案同步的问题。

### 兼容性

- **数据格式**：`Habit` 新增 `streak` / `bestStreak`；`WidgetPreferences` 新增 `motto`；新增 `WorkspaceExtras.widgetPresets`。旧数据自动补默认值。
- **Windows**：Windows 10/11 x64；固定模式与 acrylic 玻璃依赖系统能力。
- **Android**：Android 7.0（API 24）及以上，`versionCode` 7，可从 0.1.3 覆盖；2.x 需卸载重装。
- **Android 签名**：APK 内嵌 v1 / v2 / v3 签名，证书 SHA-256 为 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`；APK SHA-256 为 `365ec9e725a7bef816790b12355c4d970d20bcf8ad83559be9dbd2c443be7e25`。
- **验签附件**：`FocusNotes-0.1.4-cert.pem` 为公钥证书，`FocusNotes-0.1.4.apk.sha256` 为 APK 校验文件；私钥 keystore 不公开。

### 升级注意事项

1. 升级前导出 JSON 备份。
2. Android 0.1.3 → 0.1.4 可直接覆盖；2.x 需先卸载。
3. 旧的 localStorage 小组件预设不会自动迁移，需要在设置中重新保存一次。
4. 点击穿透开启后，交互元素会自动恢复鼠标事件；若行为异常，可从主窗口设置关闭。
5. Windows 安装包未做代码签名。

### 已知限制

- 桌面固定模式依赖 Windows Explorer；Explorer 重启后最多 15 秒恢复。
- 系统 acrylic 玻璃背景依赖 Windows 11 与显卡驱动，不支持时回退半透明底色。
- Android 习惯提醒时间当前仅保存，不发送本地通知。
- Gitee 同步为整文件提交，冲突时需要重新拉取后再提交。

### 验证记录

本次发布前已执行：

```powershell
npm run typecheck   # core / desktop / mobile 均通过
npm test            # 3 个测试文件，57 项用例通过
npm run dist -w @focusnotes/desktop  # 生成 Setup 0.1.4
gradlew assembleRelease  # APK 0.1.4，versionCode 7
npm run sign:apk     # 严格 zipalign + apksigner，v1/v2/v3 通过
npm run verify:release  # APK/EXE 校验通过
```

## 0.1.3（Windows / Android）

发布日期：2026-11-23

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.1.3 | 安装包目录 `apps/desktop/release-011e` |
| Android | 0.1.3（versionCode 6） | 可从 0.1.2 覆盖安装 |
| 核心包 `@focusnotes/core` | 0.1.3 | 小组件输入偏好与位置状态 |

### 主要变更

#### 桌面小组件

- 显示模式切换改为原子操作：失败时回滚父级与置顶状态，并向主窗口回传具体错误。
- 固定到桌面后每 15 秒校验父级窗口，Explorer 重启后自动重新挂载；隐藏或关闭时停止检测。
- 显示模式与每显示器位置持久化到 `userData/widget-state.json`，启动时恢复。
- 多显示器位置记忆：按显示器保存位置，切换或重启后恢复，并自动夹紧到工作区。
- 新增「锁定位置」与「点击穿透」开关；点击穿透时窗口不抢焦点。
- 新增布局预设：保存、应用、删除“显示方式 + 材质 + 玻璃参数 + 字号 + 磁吸 + 动效”，最多 8 个。
- 固定到桌面时忽略磁吸位置，使用记住的自定义位置；窗口尺寸变化不再被磁吸覆盖。

#### 习惯与玻璃背景

- 习惯 JSON 新增 `streak`（当前连续天数）与 `bestStreak`（历史最佳），打卡、补卡后立即重算并随备份/同步保存。
- 桌面习惯卡片新增「补卡」入口，可为过去的计划日补登记；已打卡日期会阻止重复登记。
- 客户端与小组件玻璃背景不再读取桌面壁纸：默认使用系统 acrylic 让窗口下方应用/桌面透出，也支持选择本地图片作为自定义背景。
- 自定义背景会复制到应用数据目录并限制 32MB，最长边缩放到 1920px；支持 PNG/JPG/BMP。

#### 发布工具

- 新增 `npm run sign:apk`：严格 `zipalign`（16K 页对齐）→ `apksigner`（v1/v2/v3，v4 关闭），密码从环境变量、密码文件或 `local.properties` 读取，不打印密码。
- 新增 `npm run verify:release`：校验 APK `versionCode` / `versionName`、v1/v2/v3、证书 SHA-256、zipalign、APK/EXE SHA-256 与 EXE ProductVersion。

#### 其他

- 核心测试新增小组件锁定/穿透与习惯连续天数用例，总计 53 项。
- 版本号统一为 0.1.3，Android `versionCode` 6。

### 修复内容

- 修复从桌面模式切回浮动/普通模式失败时，窗口停在非置顶状态的问题。
- 修复 Explorer 重启后固定到桌面的组件不可见、需要手动切换模式的问题。
- 修复切换显示模式时窗口位置被磁吸覆盖的问题。
- 修复关闭或隐藏小部件后桌面监控定时器仍在运行的问题。
- 修复桌面状态未持久化、重启后显示模式丢失的问题。
- 修复壁纸读取失败时缺少回退提示的问题。

### 兼容性

- 数据格式：`WidgetPreferences` 新增 `locked` / `clickThrough`；`Habit` 新增 `streak` / `bestStreak`，旧数据默认 0 并按 `habitLogs` 重算。
- **Windows**：Windows 10/11 x64；桌面模式依赖系统 PowerShell。
- **Android**：Android 7.0（API 24）及以上，`versionCode` 6，可从 0.1.2 覆盖；2.x 需卸载重装。
- **Android 签名**：APK 内嵌 v1 / v2 / v3 签名，证书 SHA-256 为 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`；APK SHA-256 为 `b3e322630ee49fede771160233ca1c5c9f126e024e805562911557f665d77cb5`。
- **验签附件**：`FocusNotes-0.1.3-cert.pem` 为公钥证书，`FocusNotes-0.1.3.apk.sha256` 为 APK 校验文件；私钥 keystore 不公开。

### 升级注意事项

1. 升级前导出 JSON 备份。
2. Android 0.1.2 → 0.1.3 使用相同证书且 `versionCode` 更高，可直接覆盖；2.x 需先卸载。
3. 桌面固定模式需要允许 PowerShell 运行；首次切换可能有短暂延迟。
4. 点击穿透开启后，小部件不再接收鼠标事件，需要从主窗口设置关闭。
5. 布局预保存在本机 `localStorage`，不随 Gitee 同步。
6. Windows 安装包未做代码签名。

### 已知限制

- Android 习惯提醒时间当前仅保存，不发送本地通知。
- 桌面固定模式依赖 Windows Explorer；Explorer 重启后最多 15 秒恢复。
- 系统 acrylic 玻璃背景依赖 Windows 11 与显卡驱动；不支持时回退为半透明底色。
- Gitee 同步为整文件提交，冲突时需要重新拉取后再提交。
- R8 代码混淆与资源压缩尚未启用。

### 验证记录

本次发布前已执行：

```powershell
npm run typecheck   # core / desktop / mobile 均通过
npm test            # 3 个测试文件，53 项用例通过
npm run dist -w @focusnotes/desktop  # 生成 Setup 0.1.3
gradlew assembleRelease  # APK 0.1.3，versionCode 6
npm run sign:apk     # 严格 zipalign + apksigner，v1/v2/v3 通过
npm run verify:release  # APK/EXE 校验通过
```

## 0.1.2（Windows / Android）

发布日期：2026-11-23

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.1.2 | 安装包目录 `apps/desktop/release-011e` |
| Android | 0.1.2（versionCode 5） | 可从 0.1.1 覆盖安装 |
| 核心包 `@focusnotes/core` | 0.1.2 | 小组件偏好、保存队列、Gitee 合并 |

### 主要变更

#### Windows 桌面

- 小组件新增毛玻璃、液态玻璃与经典材质，支持读取当前 Windows 壁纸作为背景，并提供雾面透明度、模糊强度、字号与动效强度设置。
- 壁纸读取限制为 Windows、最大 32MB、最长边缩放至 1600px、30 秒缓存；读取失败时回退纯色。
- 任务列表新增逾期分组与任务图标，任务行与列表视觉更新。
- 设置面板改版：深浅模式、动效强度、小组件材质与玻璃参数、界面缩放等。
- 小组件窗口尺寸持久化，吸附与跟随前台应用窗口行为保留。
- 工作区保存失败时在顶部提示具体错误并支持「重试」；切换档案时阻止把待办写入错误档案。
- 开发模式使用独立 userData 与 AppID，避免与正式版数据冲突。

#### 同步与核心

- Gitee `push` 支持 `mergeRemote`：提交前合并远端数据，降低多设备覆盖冲突。
- 新增远端文件与本地档案的绑定校验，避免同一 Gitee 文件被多个档案覆盖。
- `TodoStore` 支持 `prepareWrite` 预捕获写入档案，异步写入队列不会因档案切换写错位置。
- `WidgetPreferences` 新增 `material`、`glassTransparency`、`glassBlur`；旧 `opacity` 自动映射为雾面透明度。
- 核心测试新增 2 项，总计 49 项。

#### Android

- 版本号更新为 0.1.2（`versionCode` 5）。
- 功能与 0.1.1 一致，重新构建并启用 v1 / v2 / v3 单文件签名。

### 修复内容

- 修复桌面保存失败被静默吞掉、用户无法感知的问题。
- 修复切换档案时异步写入可能落到新档案的问题。
- 修复 Gitee 提交直接覆盖远端、可能丢失其他设备修改的问题。
- 修复小组件数据重复计算与壁纸读取缺少大小、尺寸限制的问题。
- 修复旧版小组件透明度设置无法映射到新玻璃材质的问题。

### 兼容性

- **数据格式**：`WidgetPreferences` 新增字段，旧数据自动迁移；0.1.2 可读取 0.1.1 备份。
- **Windows**：Windows 10/11 x64；覆盖安装保留本地数据。
- **Android**：Android 7.0（API 24）及以上，`versionCode` 5，可从 0.1.1 / 0.1.0 覆盖；2.x 版本仍需卸载重装。
- **Android 签名**：APK 内嵌 v1 / v2 / v3 签名，证书 SHA-256 为 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`；APK SHA-256 为 `355da3c0c5a870dea582aa730f9e4a074f130b2311260c2cddf1689173f36af8`。
- **验签附件**：`FocusNotes-0.1.2-cert.pem` 为公钥证书，`FocusNotes-0.1.2.apk.sha256` 为 APK 校验文件；私钥 keystore 不公开。

### 升级注意事项

1. 升级前导出 JSON 备份。
2. Android 0.1.1 / 0.1.0 → 0.1.2 使用相同证书且 `versionCode` 更高，可直接覆盖；2.x 需先卸载。
3. Windows 覆盖安装保留数据；壁纸背景首次加载可能有短暂延迟。
4. Gitee 同步建议先拉取再修改；自动提交会合并远端，但并发编辑仍可能冲突。
5. Windows 与 Android 均需授予通知权限；Windows 安装包未做代码签名。

### 已知限制

- Android 习惯提醒时间当前仅保存，不发送本地通知。
- 桌面壁纸背景仅在 Windows 下可用，其他平台回退纯色。
- Gitee 同步为整文件提交，冲突时需要重新拉取后再提交。
- R8 代码混淆与资源压缩尚未启用。

### 验证记录

本次发布前已执行：

```powershell
npm run typecheck   # core / desktop / mobile 均通过
npm test            # 3 个测试文件，49 项用例通过
npm run build       # core 与 desktop 构建通过
npm run dist -w @focusnotes/desktop  # 生成 Setup 0.1.2
gradlew assembleRelease  # APK 0.1.2，v1/v2/v3 签名
```

## 0.1.1（Windows / Android）

发布日期：2026-11-19

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.1.1 | 安装包目录 `apps/desktop/release-011c` |
| Android | 0.1.1（versionCode 4） | 可从 0.1.0 覆盖安装 |
| 核心包 `@focusnotes/core` | 0.1.1 | 新增备忘录、同步载荷、Gitee 与小组件布局模块 |

### 主要变更

#### 备忘录

- 桌面与 Android 新增备忘录视图，支持置顶、搜索、长文本（单条 5 万字符，最多 500 条）。
- 备忘录写入 `WorkspaceExtras.memos`，旧数据自动兼容。
- 桌面导航与 Android 分页新增「备忘录」入口。

#### Gitee 云同步

- 新增 `createGiteeSync()`：基于 Gitee OpenAPI 的 pull / push / test，读写仓库中的 JSON 文件。
- 新增 `SyncPayload` 与 `mergeSyncPayload()`：同步待办与附属数据（清单、习惯打卡、专注记录、备忘录），偏好以远端为准。
- 桌面令牌通过 Electron `safeStorage` 加密后落盘，设置页新增 Gitee 配置面板。
- 启动时拉取并合并远端数据，本地修改后约 3 秒防抖提交。
- 移动端令牌保存在 AsyncStorage 应用私有存储中。

#### Android 小组件

- 新增 1x1、1x2、2x2、2x4 四种尺寸 Provider 与布局。
- 新增 `pickWidgetLayout()` 与 `widget_info_*` 配置，按占位格数选择布局。
- 统一刷新逻辑，按尺寸渲染今日计数、首条待办、方形列表或完整列表。

#### 其他

- 桌面新增 `app:version` 与 `ui:set-zoom` IPC，设置页显示版本并支持界面缩放。
- 默认隐藏「搜索」导航项，可在设置中重新开启。
- 新增 `memo-sync.test.ts`（12 项用例），核心包测试共 43 项。

### 修复内容

- Gitee base64 编码改为纯 JS UTF-8 实现，避免 React Native/Hermes 缺少 `TextEncoder`、`btoa`、`atob` 时运行时崩溃。
- Gitee contents 路径改为按路径段编码并用 `/` 连接，避免 `%2F` 被服务端误判为字面量。
- 签名默认 keystore 路径修正为 `focusnotes-release.jks`，避免解析到 `app/app/...`。
- Android APK 改为内嵌 v1 / v2 / v3 签名并禁用 v4，不再单独发布 `.idsig`；单 APK 即可完成签名校验与覆盖安装。签名证书与 0.1.0 一致（SHA-256 `7a85…`）。

### 兼容性

- **数据格式**：`extras` 新增 `memos` 字段，旧数据可正常读取；0.1.0 读取新备份时会忽略备忘录。
- **Android**：`versionCode` 为 4，可从 0.1.0 覆盖安装；从 2.x 版本升级仍需卸载重装。
- **Android 签名**：APK 内嵌 v1 / v2 / v3 签名，证书 SHA-256 为 `7a851890d7d62edf66d08f7183846517cdcb98f6fc24fc23bfa87b2f2aa39c2b`，与 0.1.0 相同；不再提供 `.idsig`。Release 附件提供公钥证书 `FocusNotes-0.1.1-cert.pem` 与校验文件 `FocusNotes-0.1.1.apk.sha256`（APK SHA-256 `4da05deb…`），私钥 keystore 不公开。
- **Gitee**：同步文件格式版本为 1，仅写入用户自己的仓库。
- **容量限制**：备忘录最多 500 条、单条 5 万字符；Gitee 以整文件提交，多设备并发可能冲突。

### 升级注意事项

1. 升级前导出 JSON 备份。
2. Android 0.1.0 → 0.1.1 使用相同证书且 `versionCode` 更高，可直接覆盖；若系统仍提示签名冲突，说明设备上的安装包不是同证书版本（如旧 2.x 或第三方重签包），需先卸载再安装。
3. Gitee 私人令牌需要仓库 contents 读写权限；桌面端加密保存，移动端保存在应用私有存储。
4. 多设备同步前先拉取最新数据，避免同时提交造成冲突。
5. Windows 覆盖安装保留本地数据。

### 已知限制

- Android 习惯提醒时间当前仅保存，不发送本地通知。
- Gitee 同步为整文件覆盖，冲突时需要重新拉取后再提交。
- Windows 安装包未做代码签名。
- R8 代码混淆与资源压缩尚未启用。

### 验证记录

本次发布前已执行：

```powershell
npm run typecheck   # core / desktop / mobile 均通过
npm test            # 3 个测试文件，43 项用例通过
npm run build       # core 与 desktop 构建通过
npm run dist -w @focusnotes/desktop  # 生成 Setup 0.1.1
gradlew assembleRelease  # APK 0.1.1，v1/v2/v3 内嵌签名，无 .idsig
```

## 0.1.0（Windows / Android）

发布日期：2026-11-19

| 平台 | 版本号 | 说明 |
| --- | --- | --- |
| Windows | 0.1.0 | 安装包目录 `apps/desktop/release-010` |
| Android | 0.1.0（versionCode 1） | `versionCode` 重置为 1 |
| 核心包 `@focusnotes/core` | 0.1.0 | 版本号与项目统一 |

### 版本号重置说明

- 此前版本使用 2.x 版本号，迭代节奏过快。自本版本起统一为 **0.1.0**，作为重新规划后的首个版本。
- 旧版本号不再使用，此前的 Release 将清理，仅保留 0.1.0。
- 功能上 0.1.0 包含此前 2.6.0 / 2.9.0 的全部能力，没有功能删减。

### 主要功能

- **待办与清单**：按清单整理任务，用重要/紧急象限安排优先级，并为任务设置截止时间。
- **日历与提醒**：按日期查看待办；任务到期提醒；Android 支持单任务提前提醒并添加到系统日历；桌面支持习惯每日提醒。
- **习惯追踪**：按每天/工作日/周末排期，记录打卡与连续天数，支持目标次数与提醒时间。
- **专注计时**：番茄倒计时或正计时，关联任务并记录专注会话；桌面展示「今日完成」聚合。
- **环境音**：程序合成环境音，桌面 12 种场景、最多 4 种混音与睡眠定时；Android 支持最多 4 种混音与睡眠定时。
- **桌面小组件**：Windows 悬浮小组件与 Android 主屏幕小组件，支持深色外观和今日完成汇总。
- **本地数据与备份**：两端支持 JSON 导入/导出与合并，桌面另支持 CSV；Android 支持系统文件选择器访问云盘 JSON。
- **外观与导航**：浅色/深色/跟随系统；Android 滑块调整字号与留白，支持左右滑动分页。

### 本版本包含的修复

- 白噪音混音后停止或切换场景时，统一清理 `interval` 与递归 `timeout`，避免继续操作已关闭的 `AudioContext`。
- 睡眠定时进入淡出阶段后，关闭定时或重新设定时恢复主音量，避免环境音保持静音。
- 混音时按场景数量均摊子增益，降低叠加爆音风险。
- 修复设置页打开期间被 PagerView 分页事件切走的问题。
- 修复「记录档案」锚定弹窗缺少定位与遮罩样式的问题。
- 提醒分钟数统一钳制为 0–10080 整数；移动端读取旧设置时增加数值校验。
- Android 签名凭据从入库的 `gradle.properties` 移出，改为读取 `local.properties`。
- Android APK 显式启用 APK Signature Scheme v2 / v3 / v4，并生成 v4 的 `.idsig` 附属文件；发布包已重新签名构建。

### 兼容性

- **数据格式**：本地数据与 JSON 备份结构未变，旧版数据可直接导入。
- **Windows**：Windows 10/11 x64；覆盖安装保留本地数据。
- **Android**：Android 7.0（API 24）及以上，编译/目标 SDK 35。
- **Android 签名**：发布 APK 使用 v2 / v3 / v4 签名方案，证书 RSA-2048、有效期至 2054 年；v4 增量安装需要随包提供 `.idsig`。
- **环境音偏好**：音量与睡眠定时会持久化；当前混音场景集合不持久化，启动后需重新选择。
- **混音上限**：最多 4 种，选择第 5 种时会自动移除最早选择的场景。

### 升级注意事项

1. **先备份**：升级前在「设置 → 导出完整备份」保存 JSON 文件。
2. **Android 必须卸载重装**：0.1.0 的 `versionCode` 为 1，低于此前 2.x 版本的 9，Android 会拒绝覆盖安装。请先导出备份，卸载旧版，再安装 0.1.0 并导入备份。
3. **Windows 覆盖安装**：可直接覆盖安装并保留数据；如遇异常，先导出备份。
4. **签名要求**：Android 安装包仍需使用与发布流程一致的签名；重装后首次启动需重新授予通知与自启动权限。
5. **通知权限**：Windows 与 Android 均需允许通知；桌面习惯提醒依赖系统通知。
6. **Windows 安装包未做代码签名**：SmartScreen 可能提示「未知发布者」。

### 已知限制

- Android 版的习惯提醒时间目前仅保存，不参与本地通知；桌面版已支持习惯每日提醒。
- Android 自定义提醒输入超过 10080 分钟时，状态值会被钳制，但输入框仍显示原始文本。
- 桌面端深色模式的日出日落功能仍依赖内置的 OpenWeatherMap Key。

### 验证记录

本次发布前已执行：

```powershell
npm run typecheck   # core / desktop / mobile 均通过
npm test            # 2 个测试文件，31 项用例通过
npm run build       # core 与 desktop 构建通过
npm run dist -w @focusnotes/desktop  # 生成 Setup 0.1.0
```