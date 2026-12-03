import { normalizeMemos } from './memo'
import type {
  FocusSession,
  FontId,
  Habit,
  NavId,
  HabitFrequency,
  HabitPersistence,
  TodoItem,
  TodoList,
  WidgetKind,
  WidgetPreferences,
  QuadrantPaletteId,
  WidgetPreset,
  WidgetSnap,
  WorkspaceExtras,
  WorkspacePreferences,
  UiPreferences,
  HabitLog,
  HabitLogMap,
  LegacyHabitLogs,
} from './types'

export const WIDGET_KINDS: Array<{ kind: WidgetKind; label: string; description: string }> = [
  { kind: 'tasks', label: '任务', description: '直观聚焦任务列表' },
  { kind: 'calendar', label: '日历', description: '轻松查看所有日程' },
  { kind: 'quadrant', label: '四象限', description: '轻重缓急一目了然' },
  { kind: 'habits', label: '习惯', description: '轻松打卡养成好习惯' },
  { kind: 'countdown', label: '倒数纪念日', description: '记录每一个重要的日子' },
  { kind: 'assistant', label: 'AI 助手', description: '用自然语言管理任务' },
]

export const HABIT_GROUPS = ['其他', '健康', '学习', '工作', '生活'] as const
export const HABIT_EMOJIS = ['🌱', '💧', '📖', '🏃', '🧘', '☀️', '🌙', '🎯', '💪', '🍎', '✍️', '🎧'] as const

/** 小部件吸附位置与配色板的白名单，归一化与预设合并共用。 */
export const VALID_WIDGET_SNAPS: WidgetSnap[] = ['none', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'follow-app']
export const VALID_QUADRANT_PALETTES: QuadrantPaletteId[] = ['white', 'classic', 'klein', 'morandi', 'dusk']
export const LIST_COLORS = ['#5b8cff', '#30d158', '#ff9f0a', '#ff453a', '#bf5af2', '#64d2ff', '#ffd60a', '#8e8e93']

const DEFAULT_LIST_DEFS: Array<Pick<TodoList, 'id' | 'name' | 'color'>> = [
  { id: 'inbox', name: '收集箱', color: '#8e8e93' },
  { id: 'work', name: '工作', color: '#5b8cff' },
  { id: 'personal', name: '个人备忘', color: '#30d158' },
  { id: 'study', name: '学习安排', color: '#bf5af2' },
  { id: 'shopping', name: '购物清单', color: '#ff9f0a' },
  { id: 'fitness', name: '锻炼计划', color: '#ff453a' },
  { id: 'wish', name: '心愿清单', color: '#64d2ff' },
]

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  dailyGoal: 8,
  sound: true,
  font: 'system',
  widget: { material: 'liquid', opacity: 100, glassTransparency: 28, glassBlur: 14, glassStrength: 50, darkMode: 'system', alwaysOnTop: true, snap: 'top-right', fontSize: 100, locked: false, clickThrough: false, motto: 'Every Second Counts', quadrantPalette: 'white', pinnedWidget: null },
  navOrder: ['today', 'pomodoro', 'habits', 'calendar', 'quadrant', 'widgets', 'search', 'assistant'],
  navHidden: ['search'],
  railExpanded: false,
  ui: { themeMode: 'system', palette: 'tide', windowEffect: 'liquid', windowBlur: 14, windowOpacity: 100, alwaysOnTop: true, uiScale: 1, sidebarOpen: true, glassBackground: 'system', widgetEnabled: true, motion: 'full', liquidStrength: 50, windowBackgroundId: 'default', artworkBlur: 1, backgroundImage: '', widgetDisplayMode: 'desktop', remindersEnabled: true, reminderLeadMinutes: 15, aiEndpoint: '', aiModel: '', aiTemperature: 0.4, taskRecognition: 'local' },
}

export const NAV_ITEMS: Array<{ id: NavId; label: string }> = [
  { id: 'today', label: '今天' },
  { id: 'memos', label: '备忘录' },
  { id: 'pomodoro', label: '番茄专注' },
  { id: 'habits', label: '习惯' },
  { id: 'calendar', label: '日历' },
  { id: 'quadrant', label: '四象限' },
  { id: 'widgets', label: '概览小部件' },
  { id: 'search', label: '搜索' },
  { id: 'assistant', label: 'AI 助手' },
]

export const FONT_OPTIONS: Array<{ id: FontId; label: string; family: string; category: '无衬线' | '衬线' | '系统' }> = [
  { id: 'system', label: '系统默认', family: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif', category: '系统' },
  { id: 'source-han-sans', label: '思源黑体', family: '"Source Han Sans SC", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", sans-serif', category: '无衬线' },
  { id: 'source-han-serif', label: '思源宋体', family: '"Source Han Serif SC", "Noto Serif CJK SC", "Noto Serif SC", "SimSun", serif', category: '衬线' },
  { id: 'pingfang', label: '苹方', family: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif', category: '无衬线' },
  { id: 'microsoft-yahei', label: '微软雅黑', family: '"Microsoft YaHei", "微软雅黑", sans-serif', category: '无衬线' },
  { id: 'georgia', label: 'Georgia 衬线', family: 'Georgia, "Times New Roman", "Songti SC", SimSun, serif', category: '衬线' },
]

export function createDefaultLists(now = new Date()): TodoList[] {
  const createdAt = now.toISOString()
  return DEFAULT_LIST_DEFS.map((list) => ({ ...list, createdAt }))
}

export function createDefaultExtras(now = new Date()): WorkspaceExtras {
  return {
    version: 2,
    lists: createDefaultLists(now),
    habits: [],
    habitLogs: {},
    focusSessions: [],
    memos: [],
    preferences: { ...DEFAULT_PREFERENCES },
    widgets: ['tasks'],
    widgetPresets: [],
  }
}

/* ── 日期工具：全部使用本地时区，避免跨时区把任务分到错误的一天 ── */

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

export function addDays(value: Date, days: number): Date {
  const next = new Date(value)
  next.setDate(next.getDate() + days)
  return next
}

export function dateKey(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function isDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

export function parseDateKey(value: string): Date | null {
  if (!isDateKey(value)) return null
  const [year, month, day] = value.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, day)
}

export function isSameDay(a: Date | string, b: Date | string): boolean {
  return dateKey(a) === dateKey(b) && dateKey(a) !== ''
}

/* ── 习惯 ─────────────────────────────────────────────────── */

export function isHabitScheduled(habit: Habit, date: Date): boolean {
  if (habit.archived) return false
  const start = parseDateKey(habit.startDate)
  if (start && startOfDay(date).getTime() < start.getTime()) return false
  const day = date.getDay()
  if (habit.frequency === 'weekdays') return day >= 1 && day <= 5
  if (habit.frequency === 'weekends') return day === 0 || day === 6
  return true
}

/** 单日次数：0 表示没打卡，旧版日期数组里出现一次即算 1 次。 */
export function habitCount(logs: HabitLog | readonly string[] | undefined, day: string): number {
  if (!logs) return 0
  if (Array.isArray(logs)) return logs.filter((value) => value === day).length
  const value = Number((logs as HabitLog)[day])
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

/** 习惯当天的次数（跨全部习惯的日志表）。 */
export function habitDayCount(logs: LegacyHabitLogs | HabitLogMap | undefined, habitId: string, day: string): number {
  if (!logs) return 0
  return habitCount(logs[habitId] as HabitLog | readonly string[] | undefined, day)
}

function habitCountValue(logs: HabitLog | readonly string[] | undefined, day: string, goal: number): number {
  return Math.min(Math.max(1, goal), habitCount(logs, day))
}

export function habitStreak(habit: Habit, logs: HabitLog | readonly string[], now = new Date()): number {
  let cursor = startOfDay(now)
  let streak = 0
  const today = dateKey(now)
  const goal = Math.max(1, habit.goal)
  for (let guard = 0; guard < 730; guard += 1) {
    if (isHabitScheduled(habit, cursor)) {
      const key = dateKey(cursor)
      if (habitCountValue(logs, key, goal) >= goal) streak += 1
      else if (key !== today) break
    }
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function habitLogsInRange(habit: Habit, logs: HabitLog | readonly string[], from: Date, days: number): boolean[] {
  const goal = Math.max(1, habit.goal)
  const result: boolean[] = []
  for (let index = 0; index < days; index += 1) {
    const day = addDays(from, index)
    result.push(isHabitScheduled(habit, day) && habitCountValue(logs, dateKey(day), goal) >= goal)
  }
  return result
}

/** 点击一次加一次；达到每日目标后再次点击清空当天记录，方便误操作回退。 */
export function checkInHabit(logs: HabitLogMap, habitId: string, day: string, goal = 1): HabitLogMap {
  if (!isDateKey(day)) return logs
  const limit = Math.max(1, Math.min(goal, 20))
  const current = habitCount(logs[habitId], day)
  const next: HabitLog = { ...(logs[habitId] as HabitLog | undefined) }
  const count = current >= limit ? 0 : current + 1
  if (count === 0) delete next[day]
  else next[day] = count
  return { ...logs, [habitId]: next }
}

/** 补卡或纠正时直接设定某天次数；0 表示删除当天记录。 */
export function markHabitCount(logs: HabitLogMap, habitId: string, day: string, count: number, goal = 1): HabitLogMap {
  if (!isDateKey(day)) return logs
  const limit = Math.max(1, Math.min(goal, 20))
  const value = Math.min(limit, Math.max(0, Math.floor(Number(count) || 0)))
  const next: HabitLog = { ...(logs[habitId] as HabitLog | undefined) }
  if (value === 0) delete next[day]
  else next[day] = value
  return { ...logs, [habitId]: next }
}

/** 旧版数组日志的切换语义，兼容既有调用；新代码请使用 checkInHabit。 */
export function toggleHabitLog(logs: readonly string[], day: string): string[] {
  if (!isDateKey(day)) return [...logs]
  const set = new Set(logs)
  if (set.has(day)) set.delete(day)
  else set.add(day)
  return [...set].sort()
}

/* ── 任务查询 ─────────────────────────────────────────────── */

export function dueDayKey(todo: Pick<TodoItem, 'dueAt'>): string | null {
  return todo.dueAt ? dateKey(todo.dueAt) || null : null
}

export function isDueOn(todo: Pick<TodoItem, 'dueAt'>, day: string): boolean {
  return dueDayKey(todo) === day
}

export function collectTags(todos: readonly TodoItem[]): string[] {
  const tags = new Set<string>()
  for (const todo of todos) {
    if (todo.deleted) continue
    for (const tag of todo.tags) tags.add(tag)
  }
  return [...tags].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

export function matchesTodo(todo: TodoItem, query: string): boolean {
  const term = query.trim().toLowerCase()
  if (!term) return true
  return [todo.title, todo.notes, ...todo.tags].some((value) => value.toLowerCase().includes(term))
}

export function normalizeTags(tags: unknown, max = 12): string[] {
  if (!Array.isArray(tags)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of tags) {
    if (typeof value !== 'string') continue
    const tag = value.trim().replace(/^#/, '').slice(0, 24)
    if (!tag || seen.has(tag.toLowerCase())) continue
    seen.add(tag.toLowerCase())
    result.push(tag)
    if (result.length >= max) break
  }
  return result
}

/* ── 专注统计 ─────────────────────────────────────────────── */

export interface FocusStats {
  todayCount: number
  todayMinutes: number
  totalCount: number
  totalMinutes: number
  weekMinutes: number
}

/** 今日完成计数：待办完成数 + 习惯打卡数 + 番茄数。 */
export interface TodayCompletion {
  tasks: number
  habits: number
  pomodoros: number
  total: number
}

/** 睡眠定时剩余毫秒；无效输入或已到期返回 <= 0。 */
export function sleepTimerRemaining(startedAt: string | number, durationMinutes: number, now: string | number | Date = new Date()): number {
  const start = typeof startedAt === 'number' ? startedAt : Date.parse(startedAt)
  const current = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.parse(now)
  if (!Number.isFinite(start) || !Number.isFinite(current) || !Number.isFinite(durationMinutes) || durationMinutes <= 0) return 0
  return start + durationMinutes * 60_000 - current
}

/** 提前提醒分钟数钳制：0–10080 整数，非法值返回 null。 */
export function clampReminderMinutes(value: unknown, max = 10080): number | null {
  if (value === null || value === undefined) return null
  const minutes = Number(value)
  if (!Number.isFinite(minutes)) return null
  return Math.max(0, Math.min(max, Math.round(minutes)))
}

/** 聚合今日完成：待办（当天完成且未删除）+ 习惯（当天安排且已打卡）+ 番茄（当天 focus 会话）。 */
export function todayCompletion(input: {
  todos: readonly Pick<TodoItem, 'completed' | 'completedAt' | 'deleted'>[]
  habits: readonly Habit[]
  habitLogs: LegacyHabitLogs | HabitLogMap
  sessions: readonly FocusSession[]
}, now: Date = new Date()): TodayCompletion {
  const today = dateKey(now)
  const tasks = input.todos.filter((item) => item.completed && !item.deleted && item.completedAt && dateKey(item.completedAt) === today).length
  const habits = input.habits.filter((item) => {
    if (item.archived || !isHabitScheduled(item, now)) return false
    return habitDayCount(input.habitLogs, item.id, today) >= Math.max(1, item.goal)
  }).length
  const pomodoros = input.sessions.filter((item) => item.mode === 'focus' && dateKey(item.startedAt) === today).length
  return { tasks, habits, pomodoros, total: tasks + habits + pomodoros }
}

export function focusStats(sessions: readonly FocusSession[], now = new Date()): FocusStats {
  const today = dateKey(now)
  const weekStart = startOfDay(addDays(now, -6)).getTime()
  let todayCount = 0
  let todaySeconds = 0
  let totalSeconds = 0
  let weekSeconds = 0
  for (const session of sessions) {
    if (session.mode !== 'focus') continue
    const started = Date.parse(session.startedAt)
    if (!Number.isFinite(started) || started < weekStart) {
      totalSeconds += session.seconds
      continue
    }
    totalSeconds += session.seconds
    weekSeconds += session.seconds
    if (dateKey(session.startedAt) === today) {
      todayCount += 1
      todaySeconds += session.seconds
    }
  }
  return {
    todayCount,
    todayMinutes: Math.round(todaySeconds / 60),
    totalCount: sessions.filter((session) => session.mode === 'focus').length,
    totalMinutes: Math.round(totalSeconds / 60),
    weekMinutes: Math.round(weekSeconds / 60),
  }
}

/* ── 数据归一化：所有外部数据都必须经过这里 ───────────────── */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function text(value: unknown, fallback = '', max = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : fallback
}

function numberIn(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.round(parsed)))
}

function colorOf(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

function normalizeList(value: unknown): TodoList | null {
  const record = asRecord(value)
  if (!record) return null
  const id = text(record.id, '', 64)
  const name = text(record.name, '', 40)
  if (!id || !name) return null
  return {
    id,
    name,
    color: colorOf(record.color, '#5b8cff'),
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
  }
}

function normalizeHabit(value: unknown): Habit | null {
  const record = asRecord(value)
  if (!record) return null
  const id = text(record.id, '', 64)
  const name = text(record.name, '', 60)
  if (!id || !name) return null
  const frequency: HabitFrequency = record.frequency === 'weekdays' || record.frequency === 'weekends' ? record.frequency : 'daily'
  const persistence: HabitPersistence = record.persistence === '30' || record.persistence === '60' || record.persistence === '90' ? record.persistence : 'forever'
  const startDate = typeof record.startDate === 'string' && isDateKey(record.startDate) ? record.startDate : dateKey(new Date())
  const reminder = typeof record.reminder === 'string' && /^\d{2}:\d{2}$/.test(record.reminder) ? record.reminder : null
  return {
    id,
    name,
    emoji: text(record.emoji, '🌱', 8) || '🌱',
    color: colorOf(record.color, '#30d158'),
    frequency,
    goal: numberIn(record.goal, 1, 1, 20),
    unit: text(record.unit, '次', 8) || '次',
    startDate,
    persistence,
    group: text(record.group, '其他', 20) || '其他',
    reminder,
    autoLog: Boolean(record.autoLog),
    archived: Boolean(record.archived),
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
    streak: numberIn(record.streak, 0, 0, 10000),
    bestStreak: numberIn(record.bestStreak, 0, 0, 10000),
  }
}

function normalizeSession(value: unknown): FocusSession | null {
  const record = asRecord(value)
  if (!record) return null
  const id = text(record.id, '', 64)
  const startedAt = text(record.startedAt, '', 40)
  const endedAt = text(record.endedAt, '', 40)
  const seconds = numberIn(record.seconds, 0, 0, 24 * 3600)
  if (!id || !startedAt || !endedAt || seconds <= 0) return null
  return {
    id,
    startedAt,
    endedAt,
    seconds,
    mode: record.mode === 'break' ? 'break' : 'focus',
    taskId: typeof record.taskId === 'string' ? record.taskId : null,
  }
}

/* ── 自定义背景图 ───────────────────────────── */
/** 同步载荷里允许的最大 data URL 长度（约 4.5MB 字符串，对应 32MB 原图压缩后的 JPEG）。 */
export const BACKGROUND_IMAGE_LIMIT = 4_500_000
const BACKGROUND_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|jpg|webp);base64,/i

/** 只接受图片 data URL，拒绝任意字符串，避免同步载荷被无关内容撑大。 */
function backgroundImageValue(value: unknown): string {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (raw.length > BACKGROUND_IMAGE_LIMIT) return ''
  return BACKGROUND_IMAGE_PATTERN.test(raw) ? raw : ''
}

/* ── 小部件预设 ─────────────────────────────── */
export const MAX_WIDGET_PRESETS = 8
export const MAX_WIDGET_PRESET_TOMBSTONES = 16

function presetTime(preset: Pick<WidgetPreset, 'updatedAt' | 'savedAt'>): number {
  const updated = Date.parse(preset.updatedAt ?? '')
  if (Number.isFinite(updated)) return updated
  const saved = Date.parse(preset.savedAt)
  return Number.isFinite(saved) ? saved : 0
}

/**
 * 归一化小部件预设：同 id 只留一份；同名只保留最近更新的一个；
 * 删除墓碑（deleted=true）单独保留，用来把删除传播到其他设备。
 */
function normalizeWidgetPresets(value: unknown, fallback: WidgetPreferences): WidgetPreset[] {
  if (!Array.isArray(value)) return []
  const live: WidgetPreset[] = []
  const tombstones: WidgetPreset[] = []
  const ids = new Set<string>()
  for (const item of value.slice(0, 64)) {
    const preset = asRecord(item)
    if (!preset) continue
    const id = text(preset.id, '', 64)
    if (!id || ids.has(id)) continue
    ids.add(id)
    const name = text(preset.name, '', 24)
    const savedAt = typeof preset.savedAt === 'string' ? preset.savedAt : new Date().toISOString()
    const updatedAt = typeof preset.updatedAt === 'string' ? preset.updatedAt : savedAt
    if (preset.deleted === true) {
      tombstones.push({ id, name, displayMode: 'floating', motion: 'full', widget: fallback, savedAt, updatedAt, deleted: true })
      continue
    }
    if (!name) continue
    const displayMode: WidgetPreset['displayMode'] = preset.displayMode === 'desktop' || preset.displayMode === 'normal' ? preset.displayMode : 'floating'
    const motion: WidgetPreset['motion'] = preset.motion === 'light' || preset.motion === 'off' ? preset.motion : 'full'
    const presetWidget = asRecord(preset.widget) ?? {}
    const widget: WidgetPreferences = {
      ...fallback,
      material: presetWidget.material === 'frosted' ? 'liquid'
        : presetWidget.material === 'classic' || presetWidget.material === 'liquid' ? presetWidget.material : fallback.material,
      opacity: numberIn(presetWidget.opacity, fallback.opacity, 20, 100),
      glassTransparency: numberIn(presetWidget.glassTransparency, fallback.glassTransparency, 0, 100),
      glassBlur: numberIn(presetWidget.glassBlur, fallback.glassBlur, 0, 32),
      glassStrength: numberIn(presetWidget.glassStrength ?? fallback.glassStrength, fallback.glassStrength, 0, 100),
      darkMode: presetWidget.darkMode === 'light' || presetWidget.darkMode === 'dark' ? presetWidget.darkMode : fallback.darkMode,
      alwaysOnTop: presetWidget.alwaysOnTop !== false,
      snap: typeof presetWidget.snap === 'string' && VALID_WIDGET_SNAPS.includes(presetWidget.snap as WidgetSnap) ? presetWidget.snap as WidgetSnap : fallback.snap,
      fontSize: numberIn(presetWidget.fontSize, fallback.fontSize, 80, 140),
      locked: presetWidget.locked === true,
      clickThrough: presetWidget.clickThrough === true,
      motto: text(presetWidget.motto, fallback.motto, 80) || fallback.motto,
      quadrantPalette: VALID_QUADRANT_PALETTES.includes(presetWidget.quadrantPalette as QuadrantPaletteId)
        ? presetWidget.quadrantPalette as QuadrantPaletteId
        : fallback.quadrantPalette,
      pinnedWidget: WIDGET_KINDS.some((entry) => entry.kind === presetWidget.pinnedWidget) ? presetWidget.pinnedWidget as WidgetKind : null,
    }
    live.push({ id, name, displayMode, motion, widget, savedAt, updatedAt })
  }
  // 同名只保留最近更新的一个，顺带清掉云端已堆积的同名历史数据。
  const byName = new Map<string, WidgetPreset>()
  for (const preset of live) {
    const current = byName.get(preset.name)
    if (!current || presetTime(preset) >= presetTime(current)) byName.set(preset.name, preset)
  }
  const kept = [...byName.values()].sort((a, b) => presetTime(b) - presetTime(a)).slice(0, MAX_WIDGET_PRESETS)
  const keptTombstones = tombstones.sort((a, b) => presetTime(b) - presetTime(a)).slice(0, MAX_WIDGET_PRESET_TOMBSTONES)
  return [...kept, ...keptTombstones]
}

export function normalizeExtras(value: unknown, now = new Date()): WorkspaceExtras {
  const fallback = createDefaultExtras(now)
  const record = asRecord(value)
  if (!record) return fallback

  const lists: TodoList[] = []
  const listIds = new Set<string>()
  if (Array.isArray(record.lists)) {
    for (const item of record.lists.slice(0, 80)) {
      const list = normalizeList(item)
      if (!list || listIds.has(list.id)) continue
      listIds.add(list.id)
      lists.push(list)
    }
  }
  if (!lists.length) lists.push(...fallback.lists)
  if (!lists.some((list) => list.id === 'inbox')) lists.unshift(fallback.lists[0]!)

  const habits: Habit[] = []
  const habitIds = new Set<string>()
  if (Array.isArray(record.habits)) {
    for (const item of record.habits.slice(0, 200)) {
      const habit = normalizeHabit(item)
      if (!habit || habitIds.has(habit.id)) continue
      habitIds.add(habit.id)
      habits.push(habit)
    }
  }

  const habitLogs: HabitLogMap = {}
  const logsRecord = asRecord(record.habitLogs)
  if (logsRecord) {
    for (const habit of habits) {
      const raw = logsRecord[habit.id]
      const limit = Math.max(1, Math.min(habit.goal, 20))
      const daily: HabitLog = {}
      if (Array.isArray(raw)) {
        // 旧版：同一天出现一次即 1 次；重复项会被收敛为 1。
        for (const day of raw.slice(0, 2000)) {
          if (typeof day === 'string' && isDateKey(day) && daily[day] === undefined) daily[day] = 1
        }
      } else {
        const days = asRecord(raw)
        if (days) {
          for (const [day, value] of Object.entries(days).slice(0, 2000)) {
            const count = Math.floor(Number(value))
            if (isDateKey(day) && Number.isFinite(count) && count > 0) daily[day] = Math.min(limit, count)
          }
        }
      }
      habitLogs[habit.id] = daily
    }
  }

  // 连续天数以每日打卡次数为权威来源重算；历史最佳值保留较大者。
  for (const habit of habits) {
    const current = habitStreak(habit, habitLogs[habit.id] ?? {}, now)
    habit.streak = current
    habit.bestStreak = Math.max(habit.bestStreak, current)
  }

  const focusSessions: FocusSession[] = []
  if (Array.isArray(record.focusSessions)) {
    for (const item of record.focusSessions.slice(-3000)) {
      const session = normalizeSession(item)
      if (session) focusSessions.push(session)
    }
  }

  const prefRecord = asRecord(record.preferences) ?? {}
  const uiRecord = asRecord(prefRecord.ui) ?? {}
  const widgetPref = asRecord(prefRecord.widget) ?? {}
  const widgetOpacity = numberIn(widgetPref.opacity, DEFAULT_PREFERENCES.widget.opacity, 20, 100)
  const previousGlassTransparency = Math.round(55 - widgetOpacity * .27)
  const validSnaps: WidgetSnap[] = ['none', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'follow-app']
  const validQuadrantPalettes: QuadrantPaletteId[] = ['white', 'classic', 'klein', 'morandi', 'dusk']
  const snap = widgetPref.snap
  const validNav = NAV_ITEMS.map((item) => item.id)
  const rawOrder = Array.isArray(prefRecord.navOrder) ? prefRecord.navOrder.filter((id): id is NavId => validNav.includes(id as NavId)) : []
  // 补齐新增导航项时插到「今天」之后，避免被追加到列表末尾而看不见。
  const missing = validNav.filter((id) => !rawOrder.includes(id))
  const navOrder = [...new Set([...rawOrder.slice(0, 1), ...missing, ...rawOrder.slice(1)])]
  // 搜索按钮默认隐藏：旧数据里 navHidden 为空时也套用此默认，用户可在设置里重新开启。
  const navHidden = Array.isArray(prefRecord.navHidden) && prefRecord.navHidden.length > 0
    ? [...new Set(prefRecord.navHidden.filter((id): id is NavId => validNav.includes(id as NavId)))]
    : ['search' as NavId]
  const preferences: WorkspacePreferences = {
    pomodoroMinutes: numberIn(prefRecord.pomodoroMinutes, DEFAULT_PREFERENCES.pomodoroMinutes, 1, 180),
    shortBreakMinutes: numberIn(prefRecord.shortBreakMinutes, DEFAULT_PREFERENCES.shortBreakMinutes, 1, 60),
    longBreakMinutes: numberIn(prefRecord.longBreakMinutes, DEFAULT_PREFERENCES.longBreakMinutes, 1, 120),
    dailyGoal: numberIn(prefRecord.dailyGoal, DEFAULT_PREFERENCES.dailyGoal, 1, 30),
    sound: prefRecord.sound !== false,
    font: FONT_OPTIONS.some((item) => item.id === prefRecord.font) ? prefRecord.font as FontId : 'system',
    widget: {
      material: widgetPref.material === 'classic' || widgetPref.material === 'liquid' ? widgetPref.material : DEFAULT_PREFERENCES.widget.material,
      opacity: widgetOpacity,
      glassTransparency: numberIn(widgetPref.glassTransparency ?? previousGlassTransparency, previousGlassTransparency, 0, 100),
      glassBlur: numberIn(widgetPref.glassBlur ?? DEFAULT_PREFERENCES.widget.glassBlur, DEFAULT_PREFERENCES.widget.glassBlur, 0, 32),
      glassStrength: numberIn(widgetPref.glassStrength ?? DEFAULT_PREFERENCES.widget.glassStrength, DEFAULT_PREFERENCES.widget.glassStrength, 0, 100),
      darkMode: widgetPref.darkMode === 'light' || widgetPref.darkMode === 'dark' ? widgetPref.darkMode : 'system',
      alwaysOnTop: widgetPref.alwaysOnTop !== false,
      snap: typeof snap === 'string' && validSnaps.includes(snap as WidgetSnap) ? snap as WidgetSnap : 'top-right',
      fontSize: numberIn(widgetPref.fontSize, 100, 80, 140),
      locked: widgetPref.locked === true,
      clickThrough: widgetPref.clickThrough === true,
      motto: text(widgetPref.motto, DEFAULT_PREFERENCES.widget.motto, 80) || DEFAULT_PREFERENCES.widget.motto,
      quadrantPalette: validQuadrantPalettes.includes(widgetPref.quadrantPalette as QuadrantPaletteId)
        ? widgetPref.quadrantPalette as QuadrantPaletteId
        : DEFAULT_PREFERENCES.widget.quadrantPalette,
      pinnedWidget: WIDGET_KINDS.some((item) => item.kind === widgetPref.pinnedWidget) ? widgetPref.pinnedWidget as WidgetKind : null,
    },
    navOrder,
    navHidden,
    railExpanded: prefRecord.railExpanded === true,
    ui: {
      themeMode: ['system', 'light', 'dark', 'sun'].includes(uiRecord.themeMode as string) ? uiRecord.themeMode as UiPreferences['themeMode'] : 'system',
      palette: text(uiRecord.palette, DEFAULT_PREFERENCES.ui.palette, 40) || DEFAULT_PREFERENCES.ui.palette,
      windowEffect: uiRecord.windowEffect === 'solid' ? 'solid' : DEFAULT_PREFERENCES.ui.windowEffect,
      windowBlur: numberIn(uiRecord.windowBlur, 14, 0, 32),
      windowOpacity: numberIn(uiRecord.windowOpacity, 100, 20, 100),
      alwaysOnTop: uiRecord.alwaysOnTop !== false,
      uiScale: numberIn(uiRecord.uiScale, 1, 0.8, 1.4),
      sidebarOpen: uiRecord.sidebarOpen !== false,
      glassBackground: uiRecord.glassBackground === 'image' ? 'image' : 'system',
      widgetEnabled: uiRecord.widgetEnabled !== false,
      motion: uiRecord.motion === 'light' || uiRecord.motion === 'off' ? uiRecord.motion : 'full',
      liquidStrength: numberIn(uiRecord.liquidStrength, DEFAULT_PREFERENCES.ui.liquidStrength, 0, 100),
      windowBackgroundId: text(uiRecord.windowBackgroundId, DEFAULT_PREFERENCES.ui.windowBackgroundId, 60) || DEFAULT_PREFERENCES.ui.windowBackgroundId,
      artworkBlur: numberIn(uiRecord.artworkBlur, DEFAULT_PREFERENCES.ui.artworkBlur, 0, 32),
      backgroundImage: backgroundImageValue(uiRecord.backgroundImage),
      widgetDisplayMode: uiRecord.widgetDisplayMode === 'floating' || uiRecord.widgetDisplayMode === 'normal' ? uiRecord.widgetDisplayMode : 'desktop',
      remindersEnabled: uiRecord.remindersEnabled !== false,
      reminderLeadMinutes: numberIn(uiRecord.reminderLeadMinutes, DEFAULT_PREFERENCES.ui.reminderLeadMinutes, 0, 10080),
      aiEndpoint: text(uiRecord.aiEndpoint, '', 240),
      aiModel: text(uiRecord.aiModel, '', 80),
      aiTemperature: numberIn(uiRecord.aiTemperature ?? 0.4, 0.4, 0, 2),
      taskRecognition: uiRecord.taskRecognition === 'ai' ? 'ai' : 'local',
    },
  }

  const widgets: WidgetKind[] = []
  if (Array.isArray(record.widgets)) {
    for (const item of record.widgets) {
      if (WIDGET_KINDS.some((widget) => widget.kind === item) && !widgets.includes(item as WidgetKind)) {
        widgets.push(item as WidgetKind)
      }
    }
  }
  if (!widgets.length) widgets.push('tasks')

  const widgetPresets = normalizeWidgetPresets(record.widgetPresets, preferences.widget)

  const memos = normalizeMemos(record.memos)

  return {
    version: 2, lists, habits, habitLogs, focusSessions, memos, preferences, widgets, widgetPresets,
    settingsUpdatedAt: text(record.settingsUpdatedAt, '', 40),
  }
}
