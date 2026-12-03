export type Quadrant = 'important-urgent' | 'important-not-urgent' | 'not-important-urgent' | 'not-important-not-urgent'

export interface TodoItem {
  id: string
  title: string
  notes: string
  dueAt: string | null
  reminderMinutesBefore?: number | null
  important: boolean
  urgent: boolean
  completed: boolean
  completedAt: string | null
  listId: string
  tags: string[]
  createdAt: string
  updatedAt: string
  revision: number
  deleted: boolean
}

export interface TodoDraft {
  title: string
  notes?: string
  dueAt?: string | null
  reminderMinutesBefore?: number | null
  important?: boolean
  urgent?: boolean
  listId?: string
  tags?: string[]
}

export interface ParsedTodoDraft extends TodoDraft {
  confidence: number
  recognizedTerms: string[]
  warnings: string[]
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  /** Capture destination and other write context before a snapshot enters the queue. */
  prepareWrite?(key: string, value: string): () => Promise<void>
}

export interface UserSession {
  userId: string
  displayName: string
  accessToken: string
  expiresAt: string
}

export type IntegrationState = 'unconfigured' | 'ready' | 'connected' | 'error'

/** 清单：任务的一级归属，内置「收集箱」。 */
export interface TodoList {
  id: string
  name: string
  color: string
  createdAt: string
}

export type HabitFrequency = 'daily' | 'weekdays' | 'weekends'
export type HabitPersistence = 'forever' | '30' | '60' | '90'

/** 习惯定义。打卡记录单独存放在 WorkspaceExtras.habitLogs。 */
export interface Habit {
  id: string
  name: string
  emoji: string
  color: string
  frequency: HabitFrequency
  /** 每天目标次数，1 表示当日完成打卡。 */
  goal: number
  unit: string
  startDate: string
  persistence: HabitPersistence
  group: string
  reminder: string | null
  autoLog: boolean
  archived: boolean
  createdAt: string
  /** 当前连续打卡天数（由 habitLogs 重算后缓存，随 JSON 保存）。 */
  streak: number
  /** 历史最长连续打卡天数。 */
  bestStreak: number
}

export interface FocusSession {
  id: string
  startedAt: string
  endedAt: string
  seconds: number
  mode: 'focus' | 'break'
  taskId: string | null
}

export type WidgetKind = 'tasks' | 'calendar' | 'quadrant' | 'habits' | 'countdown' | 'assistant'

/** 小部件吸附方式：桌面四角/边缘，或依附前台应用窗口。 */
export type WidgetSnap = 'none' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'follow-app'

/** 内置字体方案：系统 / 无衬线（思源黑体等）/ 衬线（思源宋体等）。 */
export type FontId = 'system' | 'source-han-sans' | 'source-han-serif' | 'pingfang' | 'microsoft-yahei' | 'georgia'

/** 左侧功能栏可排序/隐藏的视图。 */
export type NavId = 'today' | 'memos' | 'pomodoro' | 'habits' | 'calendar' | 'quadrant' | 'widgets' | 'search' | 'assistant'

export type QuadrantPaletteId = 'white' | 'classic' | 'klein' | 'morandi' | 'dusk'

export interface WidgetPreferences {
  material: 'classic' | 'liquid'
  /** Background density percentage. */
  opacity: number
  /** Transparency of the desktop widget glass background. */
  glassTransparency: number
  glassBlur: number
  glassStrength: number
  darkMode: 'system' | 'light' | 'dark'
  alwaysOnTop: boolean
  snap: WidgetSnap
  /** UI 文字缩放百分比：80 – 140。 */
  fontSize: number
  /** 锁定小组件位置，禁止拖动。 */
  locked: boolean
  /** 桌面模式下鼠标点击穿透到下层窗口。 */
  clickThrough: boolean
  /** 小组件顶部格言，默认 Every Second Counts。 */
  motto: string
  /** 四象限图标配色方案。 */
  quadrantPalette: QuadrantPaletteId
  /** 固定在小部件最上方的模块。 */
  pinnedWidget: WidgetKind | null
}

/** 桌面小组件布局预设，随个人档案 JSON 保存。 */
export interface WidgetPreset {
  id: string
  name: string
  displayMode: 'floating' | 'normal' | 'desktop'
  motion: 'full' | 'light' | 'off'
  widget: WidgetPreferences
  savedAt: string
  /** 最近一次保存或删除的时间，同步时按它判定同名预设的新旧。 */
  updatedAt?: string
  /** 删除墓碑：true 表示这个 id 已被删除，同步时用来传播删除而不是并集复活。 */
  deleted?: boolean
}

/** 与窗口/界面相关、需要随个人档案同步的设置。 */
export interface UiPreferences {
  themeMode: 'system' | 'light' | 'dark' | 'sun'
  palette: string
  windowEffect: 'solid' | 'liquid'
  windowBlur: number
  windowOpacity: number
  alwaysOnTop: boolean
  uiScale: number
  sidebarOpen: boolean
  glassBackground: 'system' | 'image'
  widgetEnabled: boolean
  motion: 'full' | 'light' | 'off'
  /** 液态玻璃强度百分比。 */
  liquidStrength: number
  /** 窗口背景方案 id。 */
  windowBackgroundId: string
  /** 图片背景模糊强度。 */
  artworkBlur: number
  /**
   * 自定义玻璃背景图（data URL）。会随档案一起同步到其他设备；
   * 空字符串表示本机没有上传背景图，使用预设背景色板。
   */
  backgroundImage: string
  /** 小部件展示方式。 */
  widgetDisplayMode: 'floating' | 'normal' | 'desktop'
  /** 全局提醒开关与提前分钟数。 */
  remindersEnabled: boolean
  reminderLeadMinutes: number
  /** AI 助手的非凭据配置；API 密钥由各端安全存储，不写入 JSON。 */
  aiEndpoint: string
  aiModel: string
  aiTemperature: number
  /** 添加任务时使用本地解析还是大模型识别。 */
  taskRecognition: 'local' | 'ai'
}

export interface WorkspacePreferences {
  pomodoroMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  dailyGoal: number
  sound: boolean
  font: FontId
  widget: WidgetPreferences
  navOrder: NavId[]
  navHidden: NavId[]
  /** 左侧导航栏常展开；false 时仅图标并在悬停时显示名称。 */
  railExpanded: boolean
  ui: UiPreferences
}

/** 备忘录：独立于待办的长文本记录。 */
export interface Memo {
  id: string
  title: string
  content: string
  pinned: boolean
  createdAt: string
  updatedAt: string
  revision: number
  deleted: boolean
}

/** 单个习惯的打卡日志：YYYY-MM-DD -> 当天实际次数。 */
export type HabitLog = Record<string, number>

/** 全部习惯的打卡日志：habitId -> HabitLog。 */
export type HabitLogMap = Record<string, HabitLog>

/** 兼容旧档案的松散日志形态：旧版为 habitId -> 日期数组。 */
export type LegacyHabitLogs = Record<string, string[] | HabitLog | undefined>

export interface WorkspaceExtras {
  version: number
  lists: TodoList[]
  habits: Habit[]
  /** habitId -> 每天打卡次数（YYYY-MM-DD，本地时区）。 */
  habitLogs: HabitLogMap
  focusSessions: FocusSession[]
  memos: Memo[]
  preferences: WorkspacePreferences
  /** 已添加到桌面小部件的类型。 */
  widgets: WidgetKind[]
  /** 小组件布局预设（随个人档案保存）。 */
  widgetPresets: WidgetPreset[]
  /**
   * 偏好与小部件栏位最后一次被改动的时间（ISO）。
   * 同步时用它判断哪一端设置更新，避免设置类数据取并集后复活旧栏位。
   */
  settingsUpdatedAt?: string
}
