import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Easing, NativeModules, PermissionsAndroid, Platform, RefreshControl, StatusBar, StyleSheet, Switch, TextInput, Vibration, useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Clipboard from '@react-native-clipboard/clipboard'
import Slider from '@react-native-community/slider'
import PagerView, { type PagerViewOnPageScrollEvent, type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import { CalendarDays, CalendarHeart, Check, ChevronDown, Cloud, Database, Flame, ListTodo, NotebookPen, Plus, Upload, Download, Pencil, Settings, Timer, ClipboardPaste, Eye, EyeOff } from 'lucide-react-native'
import {
  assistantEndpoint,
  MODEL_PRESETS,
  buildSyncPayload,
  clampReminderMinutes,
  createDefaultExtras,
  createGiteeSync,
  mergeSyncPayload,
  type GiteeConfig,
  dateKey,
  checkInHabit,
  habitCount,
  habitDayCount,
  habitStreak,
  isAnniversary,
  isTaskTodo,
  isDateKey,
  isHabitScheduled,
  mergeSyncedTodos,
  normalizeExtras,
  normalizeTodos,
  pageIndex,
  pageKey,
  refreshIndicator,
  PAGE_KEYS,
  resolvePageFromPager,
  QUADRANTS,
  TodoStore,
  markHabitCount,
  type FocusSession,
  type Quadrant,
  type TodoItem,
  type TodoList,
  type WorkspaceExtras,
} from '@focusnotes/core'
import { SmartComposer } from './src/components/SmartComposer'
import { MemosView } from './src/components/MemosView'
import { TodoItemCard } from './src/components/TodoItemCard'
import { EditTodoModal } from './src/components/EditTodoModal'
import { CountdownView } from './src/components/CountdownView'
import { CalendarView } from './src/components/CalendarView'
import { HabitsView } from './src/components/HabitsView'
import { PomodoroView } from './src/components/PomodoroView'
import { TodoListDialog } from './src/components/TodoListDialog'
import { usePomodoroTimer } from './src/usePomodoroTimer'
import {
  ThemeProvider,
  ThemedKeyboardAvoidingView as KeyboardAvoidingView,
  ThemedPressable as Pressable,
  ThemedSafeAreaView as SafeAreaView,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
} from './src/theme'

const storage = {
  getItem: (key: string) => AsyncStorage.getItem(key),
  setItem: async (key: string, value: string) => { await AsyncStorage.setItem(key, value) },
}

type Filter = 'all' | Quadrant
type Page = 'tasks' | 'calendar' | 'habits' | 'pomodoro' | 'memos' | 'data'
type LayoutDensity = 'compact' | 'standard' | 'spacious'
interface WidgetModule {
  updateTodos(json: string): void
  updateHabits(json: string): void
  updatePrefs(json: string): void
  syncTimer(json: string): void
  startNoise(scenes: string, volume: number): void
  setNoiseScenes(scenes: string): void
  setNoiseVolume(volume: number): void
  setNoiseSleepTimer(minutes: number): void
  stopNoise(): void
  syncReminders(json: string): void
  addToCalendar(title: string, notes: string, dueAt: string): Promise<boolean>
  exportData(json: string): Promise<boolean>
  importData(): Promise<{ contents: string } | null>
  openSyncFile(): Promise<{ contents: string; uri: string } | null>
  saveSyncFile(uri: string, json: string): Promise<boolean>
}
interface DataDocument { todos: unknown[]; extras?: unknown }

function quadrantOf(todo: TodoItem): Quadrant {
  return todo.important ? (todo.urgent ? 'important-urgent' : 'important-not-urgent') : (todo.urgent ? 'not-important-urgent' : 'not-important-not-urgent')
}

function mergeExtras(local: WorkspaceExtras, incoming: unknown): WorkspaceExtras {
  const remote = normalizeExtras(incoming)
  const lists = new Map(local.lists.map((item) => [item.id, item]))
  for (const item of remote.lists) lists.set(item.id, item)
  const habits = new Map(local.habits.map((item) => [item.id, item]))
  for (const item of remote.habits) habits.set(item.id, item)
  const habitLogs: Record<string, Record<string, number>> = {}
  for (const habit of habits.values()) {
    const days = new Set([...Object.keys(local.habitLogs[habit.id] ?? {}), ...Object.keys(remote.habitLogs[habit.id] ?? {})])
    const merged: Record<string, number> = {}
    for (const day of days) merged[day] = Math.max(habitCount(local.habitLogs[habit.id], day), habitCount(remote.habitLogs[habit.id], day))
    habitLogs[habit.id] = merged
  }
  const sessions = new Map(local.focusSessions.map((item) => [item.id, item]))
  for (const item of remote.focusSessions) sessions.set(item.id, item)
  const hasPreferences = Boolean(incoming && typeof incoming === 'object' && !Array.isArray(incoming) && 'preferences' in incoming)
  return normalizeExtras({
    ...local,
    lists: [...lists.values()],
    habits: [...habits.values()],
    habitLogs,
    focusSessions: [...sessions.values()],
    preferences: hasPreferences ? remote.preferences : local.preferences,
    widgets: [...new Set([...local.widgets, ...remote.widgets])],
  })
}

function documentFromJson(raw: string): DataDocument {
  const parsed: unknown = JSON.parse(raw)
  if (Array.isArray(parsed)) return { todos: parsed }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { todos?: unknown }).todos)) {
    throw new Error('文件格式不正确，找不到待办数据。')
  }
  return parsed as DataDocument
}

const TAB_COUNT = 5
const TAB_PADDING = 12

export default function App() {
  const store = useMemo(() => new TodoStore(storage), [])
  const [todos, setTodos] = useState<TodoItem[]>([])
  const [extras, setExtras] = useState<WorkspaceExtras>(() => createDefaultExtras())
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [showCompleted, setShowCompleted] = useState(false)
  const [countdownOpen, setCountdownOpen] = useState(false)
  const [page, setPage] = useState<Page>('tasks')
  const [selectedListId, setSelectedListId] = useState('all')
  const [editingList, setEditingList] = useState<TodoList | 'new' | null>(null)
  const [editing, setEditing] = useState<TodoItem | 'new' | null>(null)
  const [defaultDueAt, setDefaultDueAt] = useState<string | null>(null)
  const [layoutDensity, setLayoutDensity] = useState<LayoutDensity>('standard')
  const [layoutScale, setLayoutScale] = useState(1)
  const [defaultReminderMinutesBefore, setDefaultReminderMinutesBefore] = useState(10)
  const [gitee, setGitee] = useState<GiteeConfig | null>(null)
  const [aiDraft, setAiDraft] = useState({ endpoint: '', model: '', apiKey: '', temperature: '0.4' })
  const [aiNote, setAiNote] = useState('')
  const [aiProvider, setAiProvider] = useState('custom')
  const [showAiKey, setShowAiKey] = useState(false)
  const [giteeDraft, setGiteeDraft] = useState({ owner: '', repo: '', branch: 'master', path: 'focusnotes/data.json', token: '' })
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'ok' | 'error'>('idle')
  const [syncNote, setSyncNote] = useState('')
  const [pulling, setPulling] = useState(false)
  const [refreshNote, setRefreshNote] = useState('')
  const [calendarPrompt, setCalendarPrompt] = useState(true)
  const [calendarImport, setCalendarImport] = useState(false)
  const [calendarNote, setCalendarNote] = useState('')
  const calendarPromptRef = useRef(true)
  const calendarImportRef = useRef(false)
  calendarPromptRef.current = calendarPrompt
  calendarImportRef.current = calendarImport
  const CalendarBridge = NativeModules.FocusNotesCalendar as {
    addEvent(title: string, dueAt: string, notes: string): Promise<string>
    listEvents(start: number, end: number): Promise<Array<{ id: string; title: string; start: number; end: number; allDay: boolean }>>
  } | undefined
  const systemColorScheme = useColorScheme()
  const extrasRef = useRef(extras)
  extrasRef.current = extras
  const pagerRef = useRef<PagerView>(null)
  const pillX = useRef(new Animated.Value(0)).current
  const [tabBarWidth, setTabBarWidth] = useState(0)
  const darkMode = extras.preferences.widget.darkMode
  const isDark = darkMode === 'dark' || (darkMode === 'system' && systemColorScheme === 'dark')
  const pageBg = isDark ? '#171a20' : '#f5f5f7'
  const tabBorder = isDark ? '#2c3038' : '#e5e5ea'
  const fontScale = extras.preferences.widget.fontSize / 100

  const updateExtras = useCallback(async (update: (current: WorkspaceExtras) => WorkspaceExtras) => {
    const currentExtras = extrasRef.current
    const patched = update(currentExtras)
    // 偏好、小部件栏位或预设变了才打设置时间戳，供两端同步时整体比较新。
    const touchesSettings = patched.preferences !== currentExtras.preferences
      || patched.widgets !== currentExtras.widgets
      || patched.widgetPresets !== currentExtras.widgetPresets
    const withStamp = touchesSettings ? { ...patched, settingsUpdatedAt: new Date().toISOString() } : patched
    const next = normalizeExtras(withStamp)
    extrasRef.current = next
    setExtras(next)
    await AsyncStorage.setItem('focusnotes.extras.v1', JSON.stringify(next))
  }, [])

  const saveFocusSession = useCallback((session: FocusSession) => updateExtras((current) => ({
    ...current,
    focusSessions: [...current.focusSessions, session].slice(-3000),
  })), [updateExtras])
  const timer = usePomodoroTimer(extras.preferences, saveFocusSession, (phase) => {
    const title = phase === 'focus' ? '🍅 完成一个番茄' : '🌿 休息结束'
    const body = phase === 'focus'
      ? '做得漂亮！起身活动一下，喝口水再继续。'
      : '准备好开始下一个专注了吗？保持节奏。'
    Vibration.vibrate(300)
    Alert.alert(title, body)
  })

  useEffect(() => {
    const unsubscribe = store.subscribe(() => setTodos(store.all))
    Promise.all([store.load(), AsyncStorage.getItem('focusnotes.extras.v1')])
      .then(([, raw]) => setExtras(normalizeExtras(raw ? JSON.parse(raw) : null)))
      .catch((reason) => Alert.alert('读取失败', reason instanceof Error ? reason.message : '本地数据读取失败。'))
      .finally(() => setLoading(false))
    return unsubscribe
  }, [store])

  useEffect(() => {
    void AsyncStorage.getItem('focusnotes.mobileDensity')
      .then((value) => {
        if (value === 'compact' || value === 'standard' || value === 'spacious') setLayoutDensity(value)
        const scale = Number(value)
        if (Number.isFinite(scale) && scale >= 0.8 && scale <= 1.3) setLayoutScale(scale)
      })
      .catch((reason) => Alert.alert('读取失败', reason instanceof Error ? reason.message : '无法读取界面布局设置。'))
  }, [])

  useEffect(() => {
    void AsyncStorage.getItem('focusnotes.mobileDefaultReminder')
      .then((value) => {
        const minutes = Number(value)
        const clamped = clampReminderMinutes(value, 120)
        if (clamped !== null) setDefaultReminderMinutesBefore(clamped)
      })
      .catch((reason) => Alert.alert('读取失败', reason instanceof Error ? reason.message : '无法读取提醒设置。'))
  }, [])

  useEffect(() => {
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    const payload = todos.filter((todo) => !todo.completed && !todo.deleted && isTaskTodo(todo)).slice(0, 12).map((todo) => ({ id: todo.id, title: todo.title, dueAt: todo.dueAt, tags: todo.tags, color: QUADRANTS[quadrantOf(todo)].color }))
    widget?.updateTodos(JSON.stringify(payload))
  }, [todos])

  useEffect(() => {
    if (loading) return
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    const reminders = todos
      .filter((todo) => !todo.completed && !todo.deleted && Boolean(todo.dueAt))
      .map((todo) => ({
        id: todo.id,
        title: todo.title,
        dueAt: todo.dueAt,
        reminderMinutesBefore: todo.reminderMinutesBefore === undefined
          ? defaultReminderMinutesBefore
          : todo.reminderMinutesBefore ?? 0,
      }))
      .filter((todo) => todo.reminderMinutesBefore > 0)
    widget?.syncReminders(JSON.stringify(reminders))
  }, [todos, loading, defaultReminderMinutesBefore])

  useEffect(() => {
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    const now = new Date()
    const today = dateKey(now)
    const habits = extras.habits.filter((habit) => !habit.archived).slice(0, 3).map((habit) => {
      const logs = extras.habitLogs[habit.id] ?? {}
      return { name: habit.name, emoji: habit.emoji, color: habit.color, streak: habitStreak(habit, logs, now), done: habitDayCount(extras.habitLogs, habit.id, today) >= Math.max(1, habit.goal), scheduled: isHabitScheduled(habit, now) }
    })
    widget?.updateHabits(JSON.stringify(habits))
    widget?.updatePrefs(JSON.stringify(extras.preferences.widget))
  }, [extras, systemColorScheme])

  useEffect(() => {
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    if (!widget) return
    if (!timer.running) {
      widget.syncTimer(JSON.stringify({ running: false }))
      return
    }
    widget.syncTimer(JSON.stringify({
      running: true,
      mode: timer.mode,
      phase: timer.phase,
      remaining: timer.remaining,
      elapsed: timer.elapsed,
    }))
  }, [timer.running, timer.mode, timer.phase])

  useEffect(() => () => {
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    widget?.syncTimer(JSON.stringify({ running: false }))
    widget?.stopNoise()
  }, [])

  function run(action: Promise<unknown>) {
    action.catch((reason) => Alert.alert('操作失败', reason instanceof Error ? reason.message : '请稍后重试。'))
  }

  function saveExtras(next: WorkspaceExtras) {
    return updateExtras(() => next)
  }

  async function requestNotificationPermission() {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return
    try {
      const permission = 'android.permission.POST_NOTIFICATIONS'
      const status = await PermissionsAndroid.request(permission)
      if (status !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('通知权限未开启', '提醒和计时通知无法显示。可在系统设置中为 FocusNotes 开启通知权限。')
      }
    } catch (reason) {
      Alert.alert('通知权限请求失败', reason instanceof Error ? reason.message : '请在系统设置中允许 FocusNotes 显示通知。')
    }
  }

  async function toggleTimer() {
    if (!timer.running) await requestNotificationPermission()
    timer.toggle()
  }

  function changeLayoutScale(value: number) {
    const scale = Math.round(Math.min(1.3, Math.max(0.8, value)) * 20) / 20
    setLayoutScale(scale)
    setLayoutDensity(scale < 0.92 ? 'compact' : scale > 1.12 ? 'spacious' : 'standard')
    void AsyncStorage.setItem('focusnotes.mobileDensity', String(scale))
      .catch((reason) => Alert.alert('保存失败', reason instanceof Error ? reason.message : '无法保存界面布局设置。'))
  }

  function changeDefaultReminder(minutes: number) {
    const value = clampReminderMinutes(minutes, 120) ?? 0
    setDefaultReminderMinutesBefore(value)
    void AsyncStorage.setItem('focusnotes.mobileDefaultReminder', String(value))
      .catch((reason) => Alert.alert('保存失败', reason instanceof Error ? reason.message : '无法保存提醒设置。'))
  }

  function changeAppearance(mode: 'system' | 'light' | 'dark') {
    run(updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, widget: { ...current.preferences.widget, darkMode: mode } },
    })))
  }

  function changeFontSize(size: number) {
    run(updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, widget: { ...current.preferences.widget, fontSize: size } },
    })))
  }

  /** 指示条按槽位宽度做原生驱动的补位动画（不逐帧走 JS，滑动结束才动，避免掉帧）。 */
  function movePill(index: number) {
    const slot = tabBarWidth > 0 ? (tabBarWidth - TAB_PADDING * 2) / TAB_COUNT : 0
    if (!slot) return
    Animated.timing(pillX, {
      toValue: index * slot,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }

  function goToPage(next: Page) {
    const wasSettings = page === 'data'
    setPage(next)
    if (next === 'data') return
    const target = pageIndex(next)
    movePill(target)
    if (wasSettings) {
      // 从设置页返回时 PagerView 刚从 display:none 恢复，等一帧布局完成后再切页。
      requestAnimationFrame(() => pagerRef.current?.setPage(target))
    } else {
      pagerRef.current?.setPage(target)
    }
  }

  function onPageSelected(event: PagerViewOnPageSelectedEvent) {
    const position = event.nativeEvent.position
    movePill(position)
    // 设置页打开时忽略分页事件，避免设置页被切走。
    setPage((current) => resolvePageFromPager(current, position))
  }

  useEffect(() => {
    if (tabBarWidth <= 0) return
    const slot = (tabBarWidth - TAB_PADDING * 2) / TAB_COUNT
    pillX.setValue(pageIndex(page) * slot)
    // 只在第一次测量到宽度时定位，后续由 movePill 动画驱动
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabBarWidth])

  const giteeRef = useRef<GiteeConfig | null>(null)
  const syncingRef = useRef(false)
  const skipPushRef = useRef(false)
  const loadedRef = useRef(false)

  /** 读取已保存的 Gitee 配置。 */
  useEffect(() => {
    void AsyncStorage.getItem('focusnotes.gitee')
      .then((raw) => {
        if (!raw) return
        const parsed = JSON.parse(raw) as GiteeConfig
        if (parsed?.owner && parsed?.repo && parsed?.token) {
          setGitee(parsed)
          giteeRef.current = parsed
          setGiteeDraft({ owner: parsed.owner, repo: parsed.repo, branch: parsed.branch || 'master', path: parsed.path || 'focusnotes/data.json', token: parsed.token })
        }
      })
      .catch(() => undefined)
  }, [])

  /** 读取 AI 助手配置：端点与模型随档案同步，密钥仅存本机。 */
  useEffect(() => {
    void AsyncStorage.getItem('focusnotes.ai.key')
      .then((key) => {
        setAiDraft((current) => ({
          endpoint: extrasRef.current.preferences.ui.aiEndpoint || current.endpoint,
          model: extrasRef.current.preferences.ui.aiModel || current.model,
          temperature: String(extrasRef.current.preferences.ui.aiTemperature || 0.4),
          apiKey: key || '',
        }))
        const matched = MODEL_PRESETS.find((item) => item.id !== 'custom' && extrasRef.current.preferences.ui.aiEndpoint.startsWith(item.endpoint))
        setAiProvider(matched?.id ?? 'custom')
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    void AsyncStorage.getItem('focusnotes.showCompleted').then((value) => setShowCompleted(value === 'true')).catch(() => undefined)
  }, [])

  /** 进入应用先 pull 一次，把远端合并进本地。 */
  useEffect(() => {
    if (!gitee || loadedRef.current) return
    loadedRef.current = true
    void pullFromGitee()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gitee?.owner, gitee?.repo, gitee?.token])

  useEffect(() => {
    void AsyncStorage.multiGet(['focusnotes.calendarPrompt', 'focusnotes.calendarImport']).then((pairs) => {
      setCalendarPrompt(pairs[0]?.[1] !== 'false')
      setCalendarImport(pairs[1]?.[1] === 'true')
    }).catch(() => undefined)
  }, [])

  async function requestCalendarAccess(write: boolean): Promise<boolean> {
    if (Platform.OS !== 'android') return false
    const permissions = write
      ? ['android.permission.READ_CALENDAR', 'android.permission.WRITE_CALENDAR']
      : ['android.permission.READ_CALENDAR']
    const result = await PermissionsAndroid.requestMultiple(permissions as Parameters<typeof PermissionsAndroid.requestMultiple>[0])
    return Object.values(result).every((status) => status === PermissionsAndroid.RESULTS.GRANTED)
  }

  async function addTodosToCalendar(items: TodoItem[]) {
    if (!CalendarBridge?.addEvent) return
    const targets = items.filter((item) => item.dueAt)
    if (!targets.length) return
    if (!(await requestCalendarAccess(true))) {
      Alert.alert('未获得日历权限', '请在系统设置中允许 FocusNotes 写入日历。')
      return
    }
    const raw = await AsyncStorage.getItem('focusnotes.calendarAdded').catch(() => null)
    const added = new Set<string>(raw ? JSON.parse(raw) as string[] : [])
    for (const item of targets) {
      if (added.has(item.id)) continue
      try {
        await CalendarBridge.addEvent(item.title, item.dueAt as string, item.notes || '')
        added.add(item.id)
      } catch { /* 单个失败继续 */ }
    }
    await AsyncStorage.setItem('focusnotes.calendarAdded', JSON.stringify([...added])).catch(() => undefined)
  }

  async function importCalendarEvents() {
    if (!CalendarBridge?.listEvents) return
    if (!(await requestCalendarAccess(false))) return
    const raw = await AsyncStorage.getItem('focusnotes.calendarImported').catch(() => null)
    const imported = new Set<string>(raw ? JSON.parse(raw) as string[] : [])
    const start = Date.now()
    const end = start + 30 * 24 * 60 * 60 * 1000
    try {
      const events = await CalendarBridge.listEvents(start, end)
      let count = 0
      for (const event of events) {
        const key = `${event.id}:${event.start}`
        if (imported.has(key) || !event.title) continue
        imported.add(key)
        await store.add({ title: event.title, dueAt: new Date(event.start).toISOString(), listId: 'inbox', tags: ['日历'], notes: '来自系统日历' })
        count += 1
      }
      await AsyncStorage.setItem('focusnotes.calendarImported', JSON.stringify([...imported])).catch(() => undefined)
      if (count) setCalendarNote(`已从系统日历导入 ${count} 项`)
    } catch (reason) {
      setCalendarNote(reason instanceof Error ? reason.message : '读取系统日历失败')
    }
  }

  useEffect(() => {
    if (!calendarImport || loading) return
    void importCalendarEvents()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarImport, loading])

  async function pullFromGitee() {
    const config = giteeRef.current
    if (!config || syncingRef.current) return
    syncingRef.current = true
    setSyncState('syncing')
    try {
      const api = createGiteeSync(config, fetch)
      const remote = await api.pull()
      if (remote) {
        skipPushRef.current = true
        const localIds = new Set(store.all.map((item) => item.id))
        const merged = mergeSyncPayload(buildSyncPayload(store.all, extrasRef.current), remote)
        const newIncomplete = merged.todos.filter((item) => !localIds.has(item.id) && !item.completed && !item.deleted && item.dueAt)
        await store.replace(merged.todos)
        await saveExtras(merged.extras)
        setSyncNote(`已合并远端数据（${new Date().toLocaleTimeString('zh-CN')}）`)
        if (calendarPromptRef.current && newIncomplete.length > 0) {
          Alert.alert('发现新的待办', `是否将 ${newIncomplete.length} 个未完成待办加入系统日历？`, [
            { text: '暂不', style: 'cancel' },
            { text: '加入日历', onPress: () => void addTodosToCalendar(newIncomplete) },
          ])
        }
      } else {
        setSyncNote('远端还没有数据，首次保存后会自动上传')
      }
      setSyncState('ok')
    } catch (reason) {
      setSyncState('error')
      setSyncNote(reason instanceof Error ? reason.message : '拉取失败')
    } finally {
      syncingRef.current = false
    }
  }

  /** 下拉刷新：有同步配置时拉远端，未配置时重新读取本机数据。 */
  async function refreshTodos() {
    if (pulling || syncingRef.current) return
    setPulling(true)
    setRefreshNote('')
    try {
      if (!giteeRef.current) {
        await store.load()
        setRefreshNote('未配置同步，已重新读取本地数据')
        return
      }
      await pullFromGitee()
      setRefreshNote(`刷新完成（${new Date().toLocaleTimeString('zh-CN')}）`)
    } catch (error) {
      setRefreshNote(error instanceof Error ? error.message : '刷新失败')
    } finally {
      setPulling(false)
    }
  }

  /** 把当前状态提交到 Gitee（一次 commit）。 */
  async function pushToGitee() {
    const config = giteeRef.current
    if (!config || syncingRef.current) return
    syncingRef.current = true
    setSyncState('syncing')
    try {
      const api = createGiteeSync(config, fetch)
      await api.push(buildSyncPayload(store.all, extrasRef.current))
      setSyncState('ok')
      setSyncNote(`已上传（${new Date().toLocaleTimeString('zh-CN')}）`)
    } catch (reason) {
      setSyncState('error')
      setSyncNote(reason instanceof Error ? reason.message : '上传失败')
    } finally {
      syncingRef.current = false
    }
  }

  /** 修改后 3 秒防抖提交，短时间连续改动合并成一次 commit。 */
  useEffect(() => {
    const config = giteeRef.current
    if (!config || loading) return
    if (skipPushRef.current) { skipPushRef.current = false; return }
    const timer = setTimeout(() => { void pushToGitee() }, 3000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos, extras, loading])

  async function saveAiConfig() {
    const endpoint = aiDraft.endpoint.trim()
    const model = aiDraft.model.trim()
    if (!endpoint || !model) { setAiNote('请填写接口地址与模型名称。'); return }
    try {
      await updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ui: { ...current.preferences.ui, aiEndpoint: endpoint, aiModel: model, aiTemperature: Number(aiDraft.temperature) || 0.4 } } }))
      if (aiDraft.apiKey.trim()) await AsyncStorage.setItem('focusnotes.ai.key', aiDraft.apiKey.trim())
      setAiDraft((current) => ({ ...current, apiKey: '' }))
      setAiNote(`已保存：${assistantEndpoint(endpoint)} · ${model}。密钥仅存本机。`)
    } catch { setAiNote('保存失败，请重试。') }
  }

  async function saveGiteeConfig() {
    const owner = giteeDraft.owner.trim()
    const repo = giteeDraft.repo.trim()
    const token = giteeDraft.token.trim()
    if (!owner || !repo || !token) { Alert.alert('配置不完整', '填写 Gitee 用户名、仓库名和私人令牌。'); return }
    const config: GiteeConfig = { owner, repo, branch: giteeDraft.branch.trim() || 'master', token, path: giteeDraft.path.trim() || 'focusnotes/data.json' }
    setGitee(config)
    giteeRef.current = config
    loadedRef.current = false
    skipPushRef.current = true
    await AsyncStorage.setItem('focusnotes.gitee', JSON.stringify(config)).catch(() => undefined)
    try {
      const ok = await createGiteeSync(config, fetch).test()
      Alert.alert(ok ? '连接成功' : '连接失败', ok ? '配置已保存，正在同步。' : '请检查用户名、仓库名与令牌权限。')
    } catch {
      Alert.alert('连接失败', '无法访问 Gitee，请检查网络。')
    }
  }

  async function saveList(name: string, color: string) {
    const selected = editingList !== 'new' ? editingList : null
    if (extras.lists.some((list) => list.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase() && list.id !== selected?.id)) {
      Alert.alert('清单名称已存在', '请使用一个尚未被占用的名称。')
      return
    }
    if (selected) {
      await updateExtras((current) => ({ ...current, lists: current.lists.map((list) => list.id === selected.id ? { ...list, name, color } : list) }))
    } else {
      const list: TodoList = {
        id: `list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        color,
        createdAt: new Date().toISOString(),
      }
      await updateExtras((current) => ({ ...current, lists: [...current.lists, list] }))
      setSelectedListId(list.id)
    }
    setEditingList(null)
  }

  function deleteList(list: TodoList) {
    if (list.id === 'inbox') return
    Alert.alert('删除这个清单？', `“${list.name}”中的待办会移到“收集箱”。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => run((async () => {
        await Promise.all(store.all.filter((todo) => todo.listId === list.id).map((todo) => store.update(todo.id, { listId: 'inbox' })))
        await updateExtras((current) => ({ ...current, lists: current.lists.filter((item) => item.id !== list.id) }))
        if (selectedListId === list.id) setSelectedListId('inbox')
        setEditingList(null)
      })()) },
    ])
  }

  function confirmDelete(todo: TodoItem) {
    Alert.alert('删除这条待办？', `“${todo.title}”将从本机移除。`, [{ text: '取消', style: 'cancel' }, { text: '删除', style: 'destructive', onPress: () => run(store.remove(todo.id)) }])
  }

  function openNew(dueAt: string | null = null) {
    setDefaultDueAt(dueAt)
    setEditing('new')
  }

  function withWidget(): WidgetModule {
    const widget = NativeModules.FocusNotesWidget as WidgetModule | undefined
    if (!widget) throw new Error('当前平台不支持文件操作，请在 Android 版本中使用。')
    return widget
  }

  async function exportData() {
    const doc = JSON.stringify({ app: 'FocusNotes', version: 2, exportedAt: new Date().toISOString(), todos: store.all, extras }, null, 2)
    const saved = await withWidget().exportData(doc)
    if (saved) Alert.alert('导出完成', '完整备份已保存到你选择的位置。')
  }

  async function importData() {
    const picked = await withWidget().importData()
    if (!picked) return
    const incoming = documentFromJson(picked.contents)
    const mergedTodos = mergeSyncedTodos(store.all, normalizeTodos(incoming.todos))
    await store.replace(mergedTodos)
    await saveExtras(mergeExtras(extrasRef.current, incoming.extras))
    Alert.alert('导入完成', '文件中的待办、习惯记录和专注历史已合并到本机。')
  }

  async function syncFile() {
    const picked = await withWidget().openSyncFile()
    if (!picked) return
    const incoming = documentFromJson(picked.contents)
    const mergedTodos = mergeSyncedTodos(store.all, normalizeTodos(incoming.todos))
    const mergedExtras = mergeExtras(extrasRef.current, incoming.extras)
    await store.replace(mergedTodos)
    await saveExtras(mergedExtras)
    const updated = JSON.stringify({ version: 1, syncedAt: new Date().toISOString(), todos: mergedTodos, extras: mergedExtras }, null, 2)
    await withWidget().saveSyncFile(picked.uri, updated)
    Alert.alert('同步完成', '本机与所选 JSON 文件已合并。选择云盘中的同一文件即可在设备间同步。')
  }

  const taskTodos = todos.filter((todo) => !isAnniversary(todo))
  const anniversaries = todos.filter((todo) => !todo.deleted && isAnniversary(todo) && todo.dueAt)
  const visible = taskTodos.filter((todo) => !todo.deleted && (filter === 'all' || quadrantOf(todo) === filter))
  const activeCount = taskTodos.filter((todo) => !todo.completed && !todo.deleted && (selectedListId === 'all' || todo.listId === selectedListId)).length
  const activeLists = extras.lists
  const selectedList = activeLists.find((list) => list.id === selectedListId)

  return <ThemeProvider dark={isDark} fontScale={fontScale}>
  <SafeAreaView style={styles.safe}>
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? '#171a20' : '#f5f5f7'} />
    <KeyboardAvoidingView style={styles.safe}>
      <View style={styles.header}>
        <Pressable style={styles.brand} onPress={() => setPage('data')} accessibilityLabel="打开设置" accessibilityRole="button">
          <View style={styles.brandMark}><Check size={14} color="#fff" strokeWidth={3} /><View style={styles.brandGear}><Settings size={8} color="#fff" strokeWidth={3} /></View></View>
          <Text style={styles.brandText}>FocusNotes</Text>
        </Pressable>
      </View>
      <View style={[styles.tabsBar, { backgroundColor: pageBg, borderBottomColor: tabBorder }]} onLayout={(event) => setTabBarWidth(event.nativeEvent.layout.width)}>
        {tabBarWidth > 0 && <Animated.View pointerEvents="none" style={[styles.tabPill, {
          width: (tabBarWidth - TAB_PADDING * 2) / TAB_COUNT - 8,
          backgroundColor: isDark ? '#1e3a5c' : '#d8eaff',
          transform: [{ translateX: pillX }],
        }]} />}
        {([
          ['tasks', ListTodo, '待办'], ['calendar', CalendarDays, '日历'], ['habits', Flame, '习惯'], ['pomodoro', Timer, '专注'], ['memos', NotebookPen, '备忘'],
        ] as const).map(([key, Icon, label]) => <Pressable key={key} style={styles.tabSlot} onPress={() => goToPage(key)}>
          <View style={[styles.tabInner, page === key && styles.tabInnerActive]}>
            <Icon size={15} color={page === key ? '#0071e3' : '#6e6e73'} />
            <Text style={[styles.tabText, page === key && styles.tabTextSelected]}>{label}</Text>
          </View>
        </Pressable>)}
      </View>
      <PagerView ref={pagerRef} style={[styles.pager, page === 'data' && styles.pagerHidden]} initialPage={pageIndex(page)} onPageSelected={onPageSelected} keyboardDismissMode="on-drag" overdrag={false}>
        <View style={[styles.pagerPage, { backgroundColor: pageBg }]} collapsable={false} key="tasks">
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.round(110 * layoutScale) }]} keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={refreshIndicator(pulling, syncState === 'syncing')} onRefresh={() => void refreshTodos()} tintColor="#0071e3" title="正在刷新…" />}>
            <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>此刻，专注。</Text><Text style={styles.subtitle}>{activeCount ? `${activeCount} 项待办，按截止时间有序推进。` : '一切安排妥当，保持从容。'}</Text></View></View>
          <Pressable style={styles.countdownEntry} onPress={() => setCountdownOpen(true)} accessibilityLabel="打开倒数纪念日">
            <CalendarHeart size={18} color="#0071e3" />
            <View style={styles.countdownEntryText}><Text style={styles.countdownEntryTitle}>倒数纪念日</Text><Text style={styles.countdownEntryHint}>{anniversaries.length ? `${anniversaries.length} 个重要的日子正在靠近` : '记录下一个重要的日子'}</Text></View>
            <Text style={styles.countdownEntryArrow}>→</Text>
          </Pressable>
          <View style={[styles.listPickerHeader, { marginBottom: Math.round(8 * layoutScale) }]}>
            <Text style={styles.listPickerTitle}>清单</Text>
            {selectedList && <Pressable style={styles.manageList} onPress={() => setEditingList(selectedList)}><Pencil size={12} color="#6e6e73" /><Text style={styles.manageListText}>管理</Text></Pressable>}
            <Pressable style={styles.manageList} onPress={() => setEditingList('new')}><Plus size={14} color="#0071e3" /><Text style={styles.addListText}>新清单</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.listPills, { paddingBottom: Math.round(14 * layoutScale) }]}>
            <Pressable style={[styles.listPill, selectedListId === 'all' && styles.listPillSelected]} onPress={() => setSelectedListId('all')}>
              <Text style={[styles.listPillText, selectedListId === 'all' && styles.listPillTextSelected]}>全部</Text>
            </Pressable>
            {activeLists.map((list) => <Pressable key={list.id} style={[styles.listPill, selectedListId === list.id && styles.listPillSelected]} onPress={() => setSelectedListId(list.id)} onLongPress={() => setEditingList(list)}>
              <View style={[styles.listPillDot, { backgroundColor: list.color }]} />
              <Text numberOfLines={1} style={[styles.listPillText, selectedListId === list.id && styles.listPillTextSelected]}>{list.name}</Text>
              <Text style={styles.listPillCount}>{todos.filter((todo) => todo.listId === list.id && !todo.completed && !todo.deleted).length}</Text>
            </Pressable>)}
          </ScrollView>
          <SmartComposer preferences={extras.preferences} onRecognition={(mode) => run(updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ui: { ...current.preferences.ui, taskRecognition: mode } } })))} onAdd={async (draft) => {
            if (draft.dueAt && defaultReminderMinutesBefore > 0) await requestNotificationPermission()
            await store.add({ ...draft, listId: selectedListId === 'all' ? (draft.listId ?? 'inbox') : selectedListId })
          }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {(['all', ...Object.keys(QUADRANTS)] as Filter[]).map((key) => <Pressable key={key} style={[styles.filter, filter === key && styles.filterSelected]} onPress={() => setFilter(key)}>{key !== 'all' && <View style={[styles.filterDot, { backgroundColor: QUADRANTS[key].color }]} />}<Text style={[styles.filterText, filter === key && styles.filterTextSelected]}>{key === 'all' ? '全部' : key === 'important-urgent' ? '紧急重要' : key === 'not-important-urgent' ? '紧急' : key === 'important-not-urgent' ? '重要' : '其他'}</Text></Pressable>)}
          </ScrollView>
          <View style={[styles.list, { gap: Math.round(9 * layoutScale) }]}>
            {loading ? <View style={styles.empty}><ListTodo size={30} color="#8e8d93" /><Text style={styles.emptyTitle}>正在读取待办…</Text></View> : (() => {
              const listTodos = visible.filter((todo) => selectedListId === 'all' || todo.listId === selectedListId)
              const pending = listTodos.filter((todo) => !todo.completed)
              const done = listTodos.filter((todo) => todo.completed)
                .sort((a, b) => Date.parse(b.completedAt ?? b.updatedAt) - Date.parse(a.completedAt ?? a.updatedAt))
              const todayKey = dateKey(new Date())
              const doneGroups = [
                { label: '今天完成', items: done.filter((todo) => !todo.completedAt || dateKey(todo.completedAt) === todayKey) },
                { label: '近 7 天完成', items: done.filter((todo) => !!todo.completedAt && dateKey(todo.completedAt) !== todayKey && Date.now() - Date.parse(todo.completedAt) <= 7 * 86_400_000) },
                { label: '更早完成', items: done.filter((todo) => !!todo.completedAt && Date.now() - Date.parse(todo.completedAt) > 7 * 86_400_000) },
              ].filter((group) => group.items.length > 0)
              return <>
                {pending.length ? pending.map((todo) => <TodoItemCard key={todo.id} todo={todo} onToggle={(id) => run(store.toggle(id))} onEdit={setEditing} onDelete={confirmDelete} />) : null}
                {done.length > 0 && <Pressable style={styles.completedHeader} onPress={() => { const next = !showCompleted; setShowCompleted(next); void AsyncStorage.setItem('focusnotes.showCompleted', String(next)) }} accessibilityLabel={showCompleted ? '收起已完成' : '展开已完成'}>
                  <Text style={styles.completedHeaderText}>已完成（{done.length}）</Text>
                  <ChevronDown size={16} color="#6e6e73" style={showCompleted ? styles.chevronOpen : undefined} />
                </Pressable>}
                {showCompleted && doneGroups.map((group) => <View key={group.label} style={styles.completedGroup}>
                  <Text style={styles.completedGroupTitle}>{group.label}</Text>
                  {group.items.map((todo) => <TodoItemCard key={todo.id} todo={todo} onToggle={(id) => run(store.toggle(id))} onEdit={setEditing} onDelete={confirmDelete} />)}
                </View>)}
                {!pending.length && !done.length && <View style={styles.empty}><ListTodo size={32} color="#8e8d93" /><Text style={styles.emptyTitle}>{selectedList ? `“${selectedList.name}”还没有待办` : filter === 'all' ? '暂无待办' : '此象限暂无待办'}</Text><Text style={styles.emptyText}>用一句话，轻松安排下一件事。</Text></View>}
              </>
            })()}
          </View>
          {!!refreshNote && <Text style={styles.refreshNote}>{refreshNote}</Text>}
          <Text style={styles.localStatus}><Text style={styles.savedDot}>●</Text> 已保存在本机</Text>
          </ScrollView>
          <Pressable style={styles.fab} onPress={() => openNew()} accessibilityLabel="新建待办"><Plus size={27} color="#fff" /></Pressable>
        </View>
        <View style={[styles.pagerPage, { backgroundColor: pageBg }]} collapsable={false} key="calendar">
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.round(100 * layoutScale) }]} keyboardShouldPersistTaps="handled">
            <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>安排每一天。</Text><Text style={styles.subtitle}>按日期查看和安排待办。</Text></View></View>
            <CalendarView tasks={taskTodos} onCreate={(day) => openNew(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9).toISOString())} onEdit={setEditing} onToggle={(id) => run(store.toggle(id))} />
          </ScrollView>
        </View>
        <View style={[styles.pagerPage, { backgroundColor: pageBg }]} collapsable={false} key="habits">
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.round(100 * layoutScale) }]} keyboardShouldPersistTaps="handled">
            <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>每天进步一点。</Text><Text style={styles.subtitle}>记录习惯，坚持看得见。</Text></View></View>
            <HabitsView
              habits={extras.habits}
              habitLogs={extras.habitLogs}
              onToggle={(habitId, day) => run(updateExtras((current) => {
                const habit = current.habits.find((item) => item.id === habitId)
                const next = checkInHabit(current.habitLogs, habitId, day, habit?.goal ?? 1)
                const logs = next[habitId] ?? {}
                const streak = habit ? habitStreak(habit, logs, new Date()) : 0
                return {
                  ...current,
                  habits: current.habits.map((item) => item.id === habitId ? { ...item, streak, bestStreak: Math.max(item.bestStreak || 0, streak) } : item),
                  habitLogs: next,
                }
              }))}
              onMark={(habitId, day) => run(updateExtras((current) => {
                if (!isDateKey(day) || day > dateKey(new Date())) return current
                const habit = current.habits.find((item) => item.id === habitId)
                if (!habit || !isHabitScheduled(habit, new Date(`${day}T00:00:00`))) return current
                const nextLogs = markHabitCount(current.habitLogs, habitId, day, 1, habit.goal)
                if (nextLogs === current.habitLogs) return current
                const logs = nextLogs[habitId] ?? {}
                const streak = habitStreak(habit, logs, new Date())
                return {
                  ...current,
                  habits: current.habits.map((item) => item.id === habitId ? { ...item, streak, bestStreak: Math.max(item.bestStreak || 0, streak) } : item),
                  habitLogs: nextLogs,
                }
              }))}
              onAdd={(habit) => run(updateExtras((current) => ({ ...current, habits: [...current.habits, habit], habitLogs: { ...current.habitLogs, [habit.id]: {} } })))}
              onUpdate={(habit) => run(updateExtras((current) => ({ ...current, habits: current.habits.map((item) => item.id === habit.id ? habit : item) })))}
              onDelete={(habitId) => { run(updateExtras((current) => { const habitLogs = { ...current.habitLogs }; delete habitLogs[habitId]; return { ...current, habits: current.habits.filter((habit) => habit.id !== habitId), habitLogs } })) }}
            />
          </ScrollView>
        </View>
        <View style={[styles.pagerPage, { backgroundColor: pageBg }]} collapsable={false} key="pomodoro">
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.round(100 * layoutScale) }]} keyboardShouldPersistTaps="handled">
            <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>专注一件事。</Text><Text style={styles.subtitle}>番茄时钟与可混搭的沉浸环境音。</Text></View></View>
            <PomodoroView
              preferences={extras.preferences}
              sessions={extras.focusSessions}
              tasks={todos}
              timer={timer}
              onAdjustFocusMinutes={(minutes) => run(updateExtras((current) => ({ ...current, preferences: { ...current.preferences, pomodoroMinutes: minutes } })))}
              onToggleTimer={() => run(toggleTimer())}
              onRequestNotification={() => requestNotificationPermission()}
            />
          </ScrollView>
        </View>
        <View style={[styles.pagerPage, { backgroundColor: pageBg }]} collapsable={false} key="memos">
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.round(110 * layoutScale) }]} keyboardShouldPersistTaps="handled">
            <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>随手记下。</Text><Text style={styles.subtitle}>长文字备忘录，随时回看。</Text></View></View>
            <MemosView
              memos={extras.memos}
              onSave={(memo) => run(updateExtras((current) => ({ ...current, memos: [memo, ...(current.memos ?? []).filter((item) => item.id !== memo.id)] })))}
              onDelete={(id) => run(updateExtras((current) => ({ ...current, memos: (current.memos ?? []).filter((item) => item.id !== id) })))}
            />
          </ScrollView>
        </View>
      </PagerView>
      {page === 'data' && <ScrollView style={styles.settingsOverlay} contentContainerStyle={[styles.content, { paddingBottom: Math.round(100 * layoutScale) }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.intro, { marginVertical: Math.round(22 * layoutScale) }]}><View style={styles.introText}><Text style={styles.eyebrow}>MY FOCUS</Text><Text style={styles.title}>设置，按你的习惯。</Text><Text style={styles.subtitle}>外观、提醒、存储和同步。</Text></View></View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>Gitee 云同步</Text><Text style={styles.actionHint}>{gitee ? `${gitee.owner}/${gitee.repo} · ${syncState === 'syncing' ? '同步中…' : syncState === 'ok' ? '已连接' : syncState === 'error' ? '同步失败' : '未同步'}` : '填写后自动上传下载，数据存在你自己的 Gitee 私有仓库'}</Text></View>
            {(['owner', 'repo', 'branch', 'path', 'token'] as const).map((field) => <View key={field} style={styles.giteeRow}>
              <Text style={styles.giteeLabel}>{field === 'owner' ? '用户名' : field === 'repo' ? '仓库' : field === 'branch' ? '分支' : field === 'path' ? '路径' : '令牌'}</Text>
              <TextInput style={styles.giteeInput} value={giteeDraft[field]} autoCapitalize="none" autoCorrect={false}
                secureTextEntry={field === 'token'} placeholder={field === 'token' ? '在 Gitee 设置里生成，仅本机保存' : field === 'branch' ? 'master' : field === 'path' ? 'focusnotes/data.json' : ''}
                placeholderTextColor="#8e8d93"
                onChangeText={(value) => setGiteeDraft((current) => ({ ...current, [field]: value }))} />
            </View>)}
            <View style={styles.giteeActions}>
              <Pressable style={styles.giteeSave} onPress={() => void saveGiteeConfig()}><Text style={styles.giteeSaveText}>保存并连接</Text></Pressable>
              {gitee && <Pressable style={styles.giteeAction} onPress={() => void pullFromGitee()}><Text style={styles.giteeActionText}>立即拉取</Text></Pressable>}
              {gitee && <Pressable style={styles.giteeAction} onPress={() => void pushToGitee()}><Text style={styles.giteeActionText}>立即上传</Text></Pressable>}
            </View>
            {!!syncNote && <Text style={styles.giteeNote}>{syncNote}</Text>}
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.settingsCardTitle}>AI 助手</Text><Text style={styles.actionHint}>选择服务商或自定义接口；端点与模型随档案同步，密钥仅存本机</Text></View>
            <View style={styles.providerRow}>
              {MODEL_PRESETS.map((item) => <Pressable key={item.id}
                style={[styles.providerChip, aiProvider === item.id && styles.providerChipActive]}
                onPress={() => {
                  setAiProvider(item.id)
                  if (item.id !== 'custom' || !aiDraft.endpoint) setAiDraft((current) => ({ ...current, endpoint: item.endpoint, model: item.model }))
                }}>
                <Text style={[styles.providerText, aiProvider === item.id && styles.providerTextActive]}>{item.label}</Text>
              </Pressable>)}
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>接口地址</Text>
              <TextInput style={styles.fieldInput} value={aiDraft.endpoint} autoCapitalize="none" autoCorrect={false}
                placeholder="https://api.deepseek.com" placeholderTextColor="#8e8d93" aria-label="模型接口地址"
                onChangeText={(value) => setAiDraft((current) => ({ ...current, endpoint: value }))} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>模型名称</Text>
              <TextInput style={styles.fieldInput} value={aiDraft.model} autoCapitalize="none" autoCorrect={false}
                placeholder="deepseek-chat" placeholderTextColor="#8e8d93" aria-label="模型名称"
                onChangeText={(value) => setAiDraft((current) => ({ ...current, model: value }))} />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>API 密钥</Text>
              <View style={styles.secretRow}>
                <TextInput style={[styles.fieldInput, styles.secretInput]} value={aiDraft.apiKey} autoCapitalize="none" autoCorrect={false}
                  secureTextEntry={!showAiKey} placeholder={aiDraft.endpoint ? '留空表示不修改' : '粘贴或输入 API 密钥'} placeholderTextColor="#8e8d93" aria-label="API 密钥"
                  onChangeText={(value) => setAiDraft((current) => ({ ...current, apiKey: value }))} />
                <Pressable style={styles.secretAction} onPress={() => void Clipboard.getString().then((text) => { if (text) { setAiDraft((current) => ({ ...current, apiKey: text.trim() })); setAiNote('已从剪贴板粘贴密钥，请核对后保存。') } }).catch(() => setAiNote('读取剪贴板失败，请长按输入框粘贴。'))} aria-label="粘贴密钥"><ClipboardPaste size={17} color="#0071e3" /></Pressable>
                <Pressable style={styles.secretAction} onPress={() => setShowAiKey((value) => !value)} aria-label={showAiKey ? '隐藏密钥' : '显示密钥'}>{showAiKey ? <EyeOff size={17} color="#0071e3" /> : <Eye size={17} color="#0071e3" />}</Pressable>
              </View>
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>创造性 temperature</Text>
              <TextInput style={styles.fieldInput} value={aiDraft.temperature} keyboardType="decimal-pad"
                placeholder="0.4" placeholderTextColor="#8e8d93" aria-label="temperature"
                onChangeText={(value) => setAiDraft((current) => ({ ...current, temperature: value }))} />
            </View>
            <Pressable style={styles.primaryAction} onPress={() => void saveAiConfig()}><Text style={styles.primaryActionText}>保存模型配置</Text></Pressable>
            {!!aiNote && <Text style={styles.fieldNote}>{aiNote}</Text>}
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.settingsCardTitle}>桌面小部件</Text><Text style={styles.actionHint}>可添加到启动器桌面或最左页；内容包含待办、习惯与倒数纪念日</Text></View>
            <Text style={styles.fieldNote}>1. 在桌面空白处长按，进入编辑模式。{`\n`}2. 选择「小部件」→「FocusNotes」，挑选 1×1 / 2×1 / 2×2 / 4×4 尺寸。{`\n`}3. 拖到桌面最左页即可作为负一屏使用。部分启动器需要在桌面编辑页手动添加。</Text>
            <Text style={styles.fieldNote}>数据每 15 分钟自动刷新；应用在前台时实时更新。倒数纪念日按日期由近到远显示。</Text>
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>外观模式</Text><Text style={styles.actionHint}>跟随系统，或手动选择明暗主题</Text></View>
            <View style={styles.optionRow}>{([
              ['system', '跟随系统'], ['light', '浅色'], ['dark', '深色'],
            ] as const).map(([value, label]) => <Pressable key={value} style={[styles.densityButton, darkMode === value && styles.densityButtonSelected]} onPress={() => changeAppearance(value)}><Text style={[styles.densityText, darkMode === value && styles.densityTextSelected]}>{label}</Text></Pressable>)}</View>
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>字体大小</Text><Text style={styles.actionHint}>当前 {extras.preferences.widget.fontSize}% · 线性调整</Text></View>
            <Slider style={styles.settingSlider} minimumValue={80} maximumValue={140} step={5}
              value={extras.preferences.widget.fontSize} onSlidingComplete={(value) => changeFontSize(Math.round(value))}
              minimumTrackTintColor="#0071e3" maximumTrackTintColor="#d1d1d6" thumbTintColor="#0071e3" />
            <Text style={styles.sliderScale}><Text>80%</Text><Text>140%</Text></Text>
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>默认提前提醒</Text><Text style={styles.actionHint}>{defaultReminderMinutesBefore === 0 ? '关闭' : `当前 ${defaultReminderMinutesBefore} 分钟前`} · 可拖动调整</Text></View>
            <Slider style={styles.settingSlider} minimumValue={0} maximumValue={120} step={5}
              value={defaultReminderMinutesBefore} onSlidingComplete={(value) => changeDefaultReminder(Math.round(value))}
              minimumTrackTintColor="#0071e3" maximumTrackTintColor="#d1d1d6" thumbTintColor="#0071e3" />
            <Text style={styles.sliderScale}><Text>关闭</Text><Text>120 分钟</Text></Text>
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>界面高度</Text><Text style={styles.actionHint}>当前 {Math.round(layoutScale * 100)}% · 紧凑 / 标准 / 宽松</Text></View>
            <Slider style={styles.settingSlider} minimumValue={0.8} maximumValue={1.3} step={0.05}
              value={layoutScale} onSlidingComplete={changeLayoutScale}
              minimumTrackTintColor="#0071e3" maximumTrackTintColor="#d1d1d6" thumbTintColor="#0071e3" />
            <Text style={styles.sliderScale}><Text>紧凑</Text><Text>标准</Text><Text>宽松</Text></Text>
          </View>
          <View style={styles.settingsCard}>
            <View><Text style={styles.actionTitle}>日历联动</Text><Text style={styles.actionHint}>与系统日历双向配合，权限可随时关闭</Text></View>
            <View style={styles.calendarOption}>
              <View style={styles.calendarOptionText}><Text style={styles.actionTitle}>同步新待办时提示</Text><Text style={styles.actionHint}>发现远端新未完成待办时，询问是否写入系统日历</Text></View>
              <Switch value={calendarPrompt} onValueChange={(value) => { setCalendarPrompt(value); void AsyncStorage.setItem('focusnotes.calendarPrompt', String(value)).catch(() => undefined) }} trackColor={{ true: '#0071e3', false: '#d1d1d6' }} />
            </View>
            <View style={styles.calendarOption}>
              <View style={styles.calendarOptionText}><Text style={styles.actionTitle}>读取系统日历</Text><Text style={styles.actionHint}>开启后将未来 30 天日程转换为待办</Text></View>
              <Switch value={calendarImport} onValueChange={(value) => {
                if (!value) {
                  setCalendarImport(false)
                  void AsyncStorage.setItem('focusnotes.calendarImport', 'false').catch(() => undefined)
                  return
                }
                void requestCalendarAccess(false).then((granted) => {
                  if (!granted) { Alert.alert('未获得日历权限', '请在系统设置中允许 FocusNotes 读取日历。'); return }
                  setCalendarImport(true)
                  void AsyncStorage.setItem('focusnotes.calendarImport', 'true').catch(() => undefined)
                })
              }} trackColor={{ true: '#0071e3', false: '#d1d1d6' }} />
            </View>
            <Pressable style={styles.giteeAction} onPress={() => void importCalendarEvents()}><Text style={styles.giteeActionText}>立即导入日历</Text></Pressable>
            {!!calendarNote && <Text style={styles.giteeNote}>{calendarNote}</Text>}
          </View>
          <View style={styles.dataInfo}><Database size={20} color="#0071e3" /><View style={styles.dataInfoText}><Text style={styles.dataTitle}>本地数据存储</Text><Text style={styles.dataHint}>待办、习惯和专注记录保存在此设备的应用存储中。</Text></View></View>
          <Pressable style={styles.dataAction} onPress={() => run(exportData())}><Download size={17} color="#0071e3" /><View style={styles.actionText}><Text style={styles.actionTitle}>导出完整备份</Text><Text style={styles.actionHint}>保存为 JSON 文件，可用于迁移或恢复</Text></View></Pressable>
          <Pressable style={styles.dataAction} onPress={() => run(importData())}><Upload size={17} color="#0071e3" /><View style={styles.actionText}><Text style={styles.actionTitle}>导入并合并</Text><Text style={styles.actionHint}>选择备份文件，合并待办、习惯和历史</Text></View></Pressable>
          <Pressable style={styles.dataAction} onPress={() => run(syncFile())}><Cloud size={17} color="#0071e3" /><View style={styles.actionText}><Text style={styles.actionTitle}>同步云盘文件</Text><Text style={styles.actionHint}>选择云盘中的同一 JSON 文件，双向合并数据</Text></View></Pressable>
          <Text style={styles.syncNote}>云盘同步通过 Android 文件选择器访问你授权的云盘，不会把数据上传到 FocusNotes 服务器。</Text>
      </ScrollView>}
    </KeyboardAvoidingView>
    <CountdownView visible={countdownOpen} todos={todos} onClose={() => setCountdownOpen(false)} onEdit={(todo) => { setCountdownOpen(false); setEditing(todo) }} onComplete={(id) => run(store.toggle(id))} onDelete={(todo) => confirmDelete(todo)} />
    {editing && <EditTodoModal
      todo={editing === 'new' ? undefined : editing}
      lists={activeLists}
      defaultListId={selectedListId === 'all' ? 'inbox' : selectedListId}
      defaultDueAt={defaultDueAt}
      defaultReminderMinutesBefore={defaultReminderMinutesBefore}
      onClose={() => { setEditing(null); setDefaultDueAt(null) }}
      onSave={async (draft) => {
        if (draft.dueAt && (draft.reminderMinutesBefore ?? 0) > 0) await requestNotificationPermission()
        if (editing === 'new') await store.add(draft)
        else await store.update(editing.id, draft)
      }}
      onAddToCalendar={(title, notes, dueAt) => withWidget().addToCalendar(title, notes, dueAt)}
    />}
    {editingList && <TodoListDialog
      list={editingList === 'new' ? undefined : editingList}
      onClose={() => setEditingList(null)}
      onSave={(name, color) => { run(saveList(name, color)) }}
      onDelete={editingList !== 'new' && editingList.id !== 'inbox' ? () => deleteList(editingList) : undefined}
    />}
  </SafeAreaView>
  </ThemeProvider>
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f5f7' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandGear: { position: 'absolute', right: -3, bottom: -3, width: 13, height: 13, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: '#1d1d1f' },
  brandMark: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#0071e3' },
  brandText: { color: '#1d1d1f', fontSize: 14, fontWeight: '600', letterSpacing: -.2 },
  cloudButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6 },
  cloudText: { color: '#6e6e73', fontSize: 11 },
  content: { paddingHorizontal: 18, paddingBottom: 100 },
  settingSlider: { width: '100%', height: 40, marginTop: 6 },
  giteeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  giteeLabel: { width: 48, color: '#8e8d93', fontSize: 11 },
  giteeInput: { flex: 1, minHeight: 40, paddingHorizontal: 12, color: '#1d1d1f', fontSize: 13, borderRadius: 9, backgroundColor: '#f5f5f7' },
  giteeActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  giteeSave: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#0071e3' },
  giteeSaveText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  giteeAction: { minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#f5f5f7' },
  giteeActionText: { color: '#0071e3', fontSize: 12 },
  giteeNote: { marginTop: 8, color: '#6e6e73', fontSize: 12 },
  sliderScale: { flexDirection: 'row', justifyContent: 'space-between', color: '#8e8d93', fontSize: 10 },
  contentCompact: { paddingBottom: 76 },
  contentSpacious: { paddingBottom: 120 },
  intro: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 22 },
  introCompact: { marginVertical: 14 },
  introSpacious: { marginVertical: 30 },
  introText: { flex: 1 },
  eyebrow: { color: '#0071e3', fontSize: 10, fontWeight: '700', letterSpacing: 1.6 },
  title: { marginTop: 5, color: '#1d1d1f', fontSize: 32, fontWeight: '600', lineHeight: 38, letterSpacing: -1.1 },
  subtitle: { marginTop: 7, color: '#6e6e73', fontSize: 13, lineHeight: 19 },
  filters: { gap: 6, paddingVertical: 18 },
  tabsBar: { flexDirection: 'row', position: 'relative', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  tabSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabPill: { position: 'absolute', left: 16, top: 10, bottom: 10, borderRadius: 14 },
  tabInner: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 8, borderRadius: 14 },
  tabInnerActive: {},
  tabsLayer: { flexGrow: 0 },
  pager: { flex: 1 },
  pagerHidden: { display: 'none' },
  settingsOverlay: { flex: 1 },
  pagerPage: { flex: 1 },
  tabsCompact: { paddingVertical: 6 },
  tabsSpacious: { paddingVertical: 18 },
  tabSelected: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: .05, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tabText: { color: '#6e6e73', fontSize: 12 },
  tabTextSelected: { color: '#0071e3', fontWeight: '600' },
  listPickerHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 1, marginBottom: 8 },
  listPickerHeaderCompact: { marginBottom: 3 },
  listPickerTitle: { color: '#6e6e73', fontSize: 12, fontWeight: '600', letterSpacing: .5 },
  manageList: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7 },
  manageListText: { color: '#6e6e73', fontSize: 12 },
  addListText: { color: '#0071e3', fontSize: 12, fontWeight: '600' },
  listPills: { gap: 7, paddingBottom: 14 },
  listPillsCompact: { paddingBottom: 8 },
  listPill: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderWidth: 1, borderColor: '#e5e5ea', borderRadius: 18, backgroundColor: '#fff' },
  listPillSelected: { borderColor: '#a8ceff', backgroundColor: '#eef6ff' },
  listPillDot: { width: 7, height: 7, borderRadius: 4 },
  listPillText: { maxWidth: 112, color: '#6e6e73', fontSize: 12 },
  listPillTextSelected: { color: '#0071e3', fontWeight: '600' },
  listPillCount: { color: '#6e6e73', fontSize: 11 },
  filter: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 14, borderRadius: 19 },
  filterSelected: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: .06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  filterDot: { width: 6, height: 6, borderRadius: 3 },
  filterText: { color: '#6e6e73', fontSize: 13 },
  filterTextSelected: { color: '#1d1d1f', fontWeight: '600' },
  list: { gap: 9 },
  listSpacious: { gap: 14 },
  empty: { minHeight: 180, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: 12, color: '#48484a', fontSize: 15, fontWeight: '600' },
  emptyText: { marginTop: 7, color: '#8e8d93', fontSize: 12 },
  refreshNote: { marginTop: 12, color: '#0071e3', fontSize: 12, textAlign: 'center' },
  localStatus: { marginTop: 22, color: '#6e6e73', fontSize: 12, textAlign: 'center' },
  savedDot: { color: '#30a46c' },
  dataCard: { gap: 4, padding: 16, borderRadius: 16, backgroundColor: '#fff' },
  settingsCard: { gap: 12, marginBottom: 14, padding: 16, borderRadius: 16, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: .04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  settingsCardTitle: { color: '#1d1d1f', fontSize: 15, fontWeight: '600' },
  providerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  providerChip: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: '#d1d1d6', borderRadius: 19, backgroundColor: '#fff' },
  providerChipActive: { borderColor: '#0071e3', backgroundColor: '#eaf3ff' },
  providerText: { color: '#6e6e73', fontSize: 12, fontWeight: '600' },
  providerTextActive: { color: '#0071e3' },
  fieldGroup: { gap: 6 },
  fieldLabel: { color: '#6e6e73', fontSize: 11, fontWeight: '600' },
  fieldInput: { minHeight: 44, paddingHorizontal: 12, color: '#1d1d1f', fontSize: 14, borderRadius: 10, backgroundColor: '#f5f5f7' },
  secretRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secretInput: { flex: 1 },
  secretAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#f5f5f7' },
  primaryAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#0071e3' },
  primaryActionText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  fieldNote: { color: '#6e6e73', fontSize: 11, lineHeight: 16 },
  layoutSettings: { gap: 11, paddingBottom: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e5ea' },
  densityOptions: { flexDirection: 'row', gap: 8 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  densityButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#f5f5f7' },
  densityButtonSelected: { backgroundColor: '#eaf3ff' },
  densityText: { color: '#6e6e73', fontSize: 11 },
  densityTextSelected: { color: '#0071e3', fontWeight: '600' },
  dataInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e5ea' },
  dataInfoText: { flex: 1 },
  dataTitle: { color: '#1d1d1f', fontSize: 14, fontWeight: '600' },
  dataHint: { marginTop: 4, color: '#8e8d93', fontSize: 11, lineHeight: 16 },
  dataAction: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#f0f0f2' },
  actionText: { flex: 1 },
  actionTitle: { color: '#1d1d1f', fontSize: 13, fontWeight: '600' },
  actionHint: { marginTop: 4, color: '#6e6e73', fontSize: 12, lineHeight: 17 },
  calendarOption: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  calendarOptionText: { flex: 1 },
  syncNote: { marginTop: 12, color: '#8e8d93', fontSize: 10, lineHeight: 15 },
  countdownEntry: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: '#eef6ff' },
  countdownEntryText: { flex: 1, minWidth: 0 },
  countdownEntryTitle: { color: '#1d1d1f', fontSize: 14, fontWeight: '600' },
  countdownEntryHint: { marginTop: 3, color: '#6e6e73', fontSize: 12 },
  countdownEntryArrow: { color: '#0071e3', fontSize: 18, fontWeight: '600' },
  completedHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingHorizontal: 4 },
  completedHeaderText: { color: '#6e6e73', fontSize: 14, fontWeight: '600' },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  completedGroup: { gap: 8, marginTop: 8, padding: 12, borderRadius: 16, backgroundColor: '#f5f5f7' },
  completedGroupTitle: { color: '#6e6e73', fontSize: 12, fontWeight: '600', letterSpacing: .3 },
  fab: { position: 'absolute', right: 22, bottom: 28, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: '#0071e3', shadowColor: '#0071e3', shadowOpacity: .3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
})