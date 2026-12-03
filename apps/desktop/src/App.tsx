import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { buildSyncPayload, createGiteeSync, mergeSyncPayload, type GiteeConfig } from '@focusnotes/core'
import { ListTodo, X } from 'lucide-react'
import {
  dateKey,
  FONT_OPTIONS,
  isAnniversary,
  LIST_COLORS,
  MAX_WIDGET_PRESETS,
  MAX_WIDGET_PRESET_TOMBSTONES,
  sortTodos,
  todayCompletion,
  type TodoDraft,
  type TodoItem,
  type UiPreferences,
  type WidgetPreset,
} from '@focusnotes/core'
import { IconRail } from './components/IconRail'
import { MemosView } from './components/MemosView'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { TaskListView } from './components/TaskListView'
import { TaskDialog } from './components/TaskDialog'
import { TaskRow } from './components/TaskRow'

import { PomodoroView } from './components/PomodoroView'
import { HabitsView } from './components/HabitsView'
import { QuadrantView } from './components/QuadrantView'
import { CalendarView } from './components/CalendarView'
import { AssistantView } from './components/AssistantView'
import { WidgetView } from './components/WidgetView'
import { applyPalette, paletteFontFamily, palettePageColor, resolvePalette } from './palettes'
import { resolveMotion } from './motion'

import { SearchDialog } from './components/SearchDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { GlassBackdrop } from './components/GlassBackdrop'
import { LiquidGlassLens } from './components/LiquidGlassLens'
import { resolveWindowBackground, type WindowBackgroundId } from './windowBackgrounds'
import { ProfileDialog, type ActionResult } from './components/ProfileDialog'
import { useWorkspace } from './useWorkspace'
import { usePomodoroTimer } from './usePomodoroTimer'
import { activeListId, activeTag, isTaskView, listViewId } from './navigation'
import type { ViewId } from './navigation'
import type { ProfileResult, ThemeMode, WidgetDisplayMode, WindowEffect } from './desktop'

interface EditorState {
  todo?: TodoItem
  defaultDueAt?: string | null
  defaultListId?: string
}

function loadThemeMode(): ThemeMode {
  const saved = window.localStorage.getItem('focusnotes.theme')
  return saved === 'light' || saved === 'dark' || saved === 'sun' ? saved : 'system'
}

function loadBool(key: string, fallback: boolean): boolean {
  const value = window.localStorage.getItem(key)
  return value === null ? fallback : value !== 'false'
}

export default function App() {
  useEffect(() => {
    const saved = Number(localStorage.getItem('focusnotes.uiScale') ?? 1)
    if (Number.isFinite(saved) && saved >= 0.8 && saved <= 1.4 && saved !== 1) void window.focusDesktop?.setZoom(saved)
  }, [])

  const ws = useWorkspace()
  const [pomodoroNotice, setPomodoroNotice] = useState('')
  useEffect(() => {
    if (!pomodoroNotice) return
    const timer = window.setTimeout(() => setPomodoroNotice(''), 7000)
    return () => window.clearTimeout(timer)
  }, [pomodoroNotice])
  const timer = usePomodoroTimer(ws.extras.preferences, ws.addFocusSession, (title, body) => {
    ws.notify(title, body)
    setPomodoroNotice(body)
  })
  const [view, setView] = useState<ViewId>('today')
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deleting, setDeleting] = useState<TodoItem | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [settingsPage, setSettingsPage] = useState<'general' | 'focus' | 'widgets' | 'data' | 'ai' | null>(null)
  const [widgetSettingsRequest, setWidgetSettingsRequest] = useState(0)
  const [profilesOpen, setProfilesOpen] = useState(false)
  const [error, setError] = useState('')
  const [compactWorkspace, setCompactWorkspace] = useState(() => window.matchMedia('(max-width: 940px)').matches)
  const [sidebarPreference, setSidebarPreference] = useState(() => window.localStorage.getItem('focusnotes.sidebar'))
  const [railExpandedPreference, setRailExpandedPreference] = useState(() => window.localStorage.getItem('focusnotes.railExpanded') === 'true')
  const railExpanded = ws.ready ? ws.extras.preferences.railExpanded : railExpandedPreference
  useEffect(() => {
    if (!ws.ready) return
    setRailExpandedPreference(ws.extras.preferences.railExpanded)
    window.localStorage.setItem('focusnotes.railExpanded', String(ws.extras.preferences.railExpanded))
  }, [ws.ready, ws.extras.preferences.railExpanded])
  const taskView = isTaskView(view)
  const sidebarVisible = taskView && (sidebarPreference === null ? !compactWorkspace : sidebarPreference === 'open')
  useEffect(() => { window.localStorage.setItem('focusnotes.railExpanded', String(railExpanded)) }, [railExpanded])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 940px)')
    const update = () => setCompactWorkspace(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [])

  function toggleSidebar() {
    const next = sidebarVisible ? 'closed' : 'open'
    setSidebarPreference(next)
    window.localStorage.setItem('focusnotes.sidebar', next)
  }


  const [opacity, setOpacity] = useState(() => {
    const stored = Number(window.localStorage.getItem('focusnotes.opacity') ?? 100)
    return Number.isFinite(stored) ? (stored <= 1 ? Math.round(stored * 100) : stored) : 100
  })
  const [alwaysOnTop, setAlwaysOnTop] = useState(() => loadBool('focusnotes.pin', true))
  const [windowEffect, setWindowEffect] = useState<WindowEffect>(() => {
    const saved = window.localStorage.getItem('focusnotes.effect')
    return saved === 'frosted' || saved === 'liquid' ? 'liquid' : 'solid'
  })
  const [liquidStrength, setLiquidStrength] = useState(() => {
    const value = Number(window.localStorage.getItem('focusnotes.liquidStrength') ?? 50)
    return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 50
  })
  const [windowBackgroundId, setWindowBackgroundId] = useState<WindowBackgroundId>(
    () => resolveWindowBackground(window.localStorage.getItem('focusnotes.windowBackground')).id,
  )
  const windowBackground = resolveWindowBackground(windowBackgroundId)
  const usingArtwork = Boolean(windowBackground.image)
  const [windowBlur, setWindowBlur] = useState(() => {
    const value = Number(localStorage.getItem('focusnotes.blur') ?? 14)
    return Number.isFinite(value) ? Math.min(32, Math.max(0, Math.round(value))) : 14
  })
  const [artworkBlur, setArtworkBlur] = useState(() => {
    const saved = localStorage.getItem('focusnotes.liquidArtworkBlur') ?? localStorage.getItem('focusnotes.artworkBlur')
    const value = Number(saved ?? 1)
    return Number.isFinite(value) ? Math.min(32, Math.max(0, Math.round(value))) : 1
  })
  const backgroundBlur = usingArtwork ? artworkBlur : windowBlur
  const [glassBackground, setGlassBackground] = useState<'system' | 'image'>(() => window.localStorage.getItem('focusnotes.glassBackground') === 'image' ? 'image' : 'system')
  const [glassImage, setGlassImage] = useState<string | null>(null)
  const [backgroundBusy, setBackgroundBusy] = useState(false)
  const [backgroundError, setBackgroundError] = useState('')
  const [widgetEnabled, setWidgetEnabled] = useState(() => loadBool('focusnotes.widget', true))
  // 启动时主进程（widget-state.json）是小部件显示状态的权威；读取完成前不回写、不被档案水合覆盖。
  const widgetAuthorityLoaded = useRef(false)
  const [launchAtLogin, setLaunchAtLogin] = useState(false)
  const [launchError, setLaunchError] = useState('')
  useEffect(() => {
    void window.focusDesktop?.getLaunchAtLogin?.()
      .then((result) => { setLaunchAtLogin(result.enabled); setLaunchError(result.error ?? '') })
      .catch((error) => setLaunchError(error instanceof Error ? error.message : '读取开机自启失败。'))
  }, [])
  // 开机自启时以主进程 widget-state.json 为权威，避免档案水合把已显示的小部件翻回隐藏。
  useEffect(() => {
    void window.focusDesktop?.widget.getEnabled?.().then((authoritative) => {
      // 旧版 widget-state.json 无权威字段：以本地偏好为准，写回主进程建立权威。
      const enabled = authoritative === undefined ? widgetEnabled : authoritative
      setWidgetEnabled(enabled)
      window.localStorage.setItem('focusnotes.widget', String(enabled))
      widgetAuthorityLoaded.current = true
      if (authoritative === undefined) window.focusDesktop?.setWidgetEnabled(enabled)
    }).catch(() => { widgetAuthorityLoaded.current = true })
  }, [])
  const [widgetDisplayMode, setWidgetDisplayMode] = useState<WidgetDisplayMode>('normal')
  const [widgetModePending, setWidgetModePending] = useState(false)
  const [widgetModeError, setWidgetModeError] = useState('')
  const changeWidgetMode = useCallback(async (mode: WidgetDisplayMode) => {
    setWidgetModePending(true)
    setWidgetModeError('')
    try {
      const result = await window.focusDesktop?.setWidgetDisplayMode(mode)
      if (!result?.ok) {
        setWidgetModeError(result?.error || '无法切换小部件展示方式，请重试。')
        return
      }
      setWidgetDisplayMode(mode)
      window.localStorage.setItem('focusnotes.widgetDisplayMode', mode)
    } catch (error) {
      setWidgetModeError(error instanceof Error ? error.message : '无法切换小部件展示方式，请重试。')
    } finally {
      setWidgetModePending(false)
    }
  }, [])
  useEffect(() => {
    const mode = window.localStorage.getItem('focusnotes.widgetDisplayMode')
    if (mode === 'normal' || mode === 'floating' || mode === 'desktop') void changeWidgetMode(mode)
  }, [changeWidgetMode])
  useEffect(() => window.focusDesktop?.onWidgetDisplayError?.((message) => setWidgetModeError(message)), [])
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadThemeMode)
  const [palette, setPalette] = useState(() => resolvePalette(window.localStorage.getItem('focusnotes.palette')).id)
  const [motion, setMotion] = useState(() => resolveMotion(window.localStorage.getItem('focusnotes.motion')))
  const [remindEnabled, setRemindEnabled] = useState(() => loadBool('focusnotes.remind', true))
  const [leadMinutes, setLeadMinutes] = useState(() => Number(window.localStorage.getItem('focusnotes.remindMinutes') ?? 15))
  const [hydratedUi, setHydratedUi] = useState<UiPreferences | null>(null)
  const [aiReady, setAiReady] = useState(false)
  const [aiStatus, setAiStatus] = useState<{ model: string; encrypted: boolean } | null>(null)
  const refreshAiStatus = useCallback(() => {
    void window.focusDesktop?.ai?.get?.().then((status) => {
      setAiStatus(status ? { model: status.model, encrypted: status.encrypted } : null)
      setAiReady(Boolean(status?.endpoint && status.model && status.hasKey))
    }).catch(() => { setAiStatus(null); setAiReady(false) })
  }, [])
  useEffect(() => { refreshAiStatus() }, [refreshAiStatus])
  const recognition = ws.ready ? ws.extras.preferences.ui.taskRecognition : 'local'
  const setRecognition = useCallback((mode: 'local' | 'ai') => {
    ws.updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, ui: { ...current.preferences.ui, taskRecognition: mode } },
    }))
  }, [ws.updateExtras])

  useEffect(() => {
    if (!ws.ready) return
    const ui = ws.extras.preferences.ui
    setThemeMode(ui.themeMode)
    setPalette(resolvePalette(ui.palette).id)
    setWindowEffect(ui.windowEffect)
    setWindowBlur(ui.windowBlur)
    setOpacity(ui.windowOpacity)
    setAlwaysOnTop(ui.alwaysOnTop)
    setSidebarPreference(ui.sidebarOpen ? 'open' : 'closed')
    setGlassBackground(ui.glassBackground)
    // 开机时主进程已据 widget-state.json 显示小部件；档案水合只能开启、不能把它翻回隐藏。
    setWidgetEnabled((current) => ui.widgetEnabled || current)
    setMotion(ui.motion)
    setLiquidStrength(ui.liquidStrength)
    setWindowBackgroundId(resolveWindowBackground(ui.windowBackgroundId).id)
    setArtworkBlur(ui.artworkBlur)
    setRemindEnabled(ui.remindersEnabled)
    setLeadMinutes(ui.reminderLeadMinutes)
    setHydratedUi(ui)
  }, [ws.ready, ws.extras.preferences.ui])

  useEffect(() => {
    const ui = ws.extras.preferences.ui
    if (!ws.ready || hydratedUi !== ui) return
    const next = {
      ...ui,
      themeMode,
      palette,
      windowEffect,
      windowBlur,
      windowOpacity: opacity,
      alwaysOnTop,
      sidebarOpen: sidebarPreference !== 'closed',
      glassBackground,
      widgetEnabled,
      motion,
      liquidStrength,
      windowBackgroundId,
      artworkBlur,
      widgetDisplayMode,
      remindersEnabled: remindEnabled,
      reminderLeadMinutes: leadMinutes,
    }
    if (next.themeMode === ui.themeMode && next.palette === ui.palette && next.windowEffect === ui.windowEffect
      && next.windowBlur === ui.windowBlur && next.windowOpacity === ui.windowOpacity && next.alwaysOnTop === ui.alwaysOnTop
      && next.sidebarOpen === ui.sidebarOpen && next.glassBackground === ui.glassBackground
      && next.widgetEnabled === ui.widgetEnabled && next.motion === ui.motion
      && next.liquidStrength === ui.liquidStrength && next.windowBackgroundId === ui.windowBackgroundId
      && next.artworkBlur === ui.artworkBlur && next.widgetDisplayMode === ui.widgetDisplayMode
      && next.remindersEnabled === ui.remindersEnabled && next.reminderLeadMinutes === ui.reminderLeadMinutes) return
    ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ui: next } }))
  }, [ws.ready, ws.extras.preferences.ui, hydratedUi, themeMode, palette, windowEffect, windowBlur, opacity, alwaysOnTop, sidebarPreference, glassBackground, widgetEnabled, motion, liquidStrength, windowBackgroundId, artworkBlur, widgetDisplayMode, remindEnabled, leadMinutes, ws.updateExtras])

  useEffect(() => {
    document.documentElement.dataset.motion = motion
    window.localStorage.setItem('focusnotes.motion', motion)
  }, [motion])
  const widgetPresets = ws.extras.widgetPresets
  const saveWidgetPreset = useCallback((name: string) => {
    const clean = name.trim()
    if (!clean) return
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const preset: WidgetPreset = {
      id,
      name: clean.slice(0, 24),
      displayMode: widgetDisplayMode,
      motion,
      widget: { ...ws.extras.preferences.widget },
      savedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    ws.updateExtras((current) => ({
      ...current,
      widgetPresets: [
        preset,
        ...current.widgetPresets.filter((item) => !item.deleted && item.name !== preset.name),
      ].slice(0, MAX_WIDGET_PRESETS).concat(
        current.widgetPresets.filter((item) => item.deleted).slice(-MAX_WIDGET_PRESET_TOMBSTONES),
      ),
    }))
  }, [widgetDisplayMode, motion, ws.extras.preferences.widget, ws.updateExtras])
  const applyWidgetPreset = useCallback((id: string) => {
    const preset = widgetPresets.find((item) => item.id === id)
    if (!preset) return
    ws.updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, widget: { ...current.preferences.widget, ...preset.widget } },
    }))
    setMotion(preset.motion)
    void changeWidgetMode(preset.displayMode)
  }, [widgetPresets, ws.updateExtras, changeWidgetMode])
  const deleteWidgetPreset = useCallback((id: string) => {
    // 墓碑：只标删除不真删，合并时靠 updatedAt 让删除传播到云端。
    const removedAt = new Date().toISOString()
    ws.updateExtras((current) => ({
      ...current,
      widgetPresets: current.widgetPresets.map((item) => (
        item.id === id ? { ...item, deleted: true, updatedAt: removedAt } : item
      )),
    }))
  }, [ws.updateExtras])
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [sunInfo, setSunInfo] = useState<{ city: string; sunrise: number; sunset: number } | null>(null)

  const todos = ws.todos
  // 倒数纪念日只在倒数卡片里出现，不进入任何待办视图与计数。
  const anniversaries = useMemo(
    () => todos.filter((todo) => !todo.deleted && isAnniversary(todo) && todo.dueAt)
      .sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!)),
    [todos],
  )
  const active = useMemo(() => todos.filter((todo) => !todo.deleted && !isAnniversary(todo)), [todos])
  const open = useMemo(() => sortTodos(active.filter((todo) => !todo.completed)), [active])
  const completed = useMemo(() => active.filter((todo) => todo.completed), [active])
  const trashed = useMemo(() => todos.filter((todo) => todo.deleted), [todos])
  const lists = ws.extras.lists
  const todayKey = dateKey(new Date())

  const activeList = activeListId(view)
  const activeTagName = activeTag(view)
  const listName = activeList ? lists.find((list) => list.id === activeList)?.name ?? '清单' : ''

  useEffect(() => { window.focusDesktop?.setAlwaysOnTop(alwaysOnTop); window.localStorage.setItem('focusnotes.pin', String(alwaysOnTop)) }, [alwaysOnTop])
  useEffect(() => {
    window.localStorage.setItem('focusnotes.effect', windowEffect)
  }, [windowEffect])
  useEffect(() => {
    window.localStorage.setItem('focusnotes.liquidStrength', String(liquidStrength))
  }, [liquidStrength])
  useEffect(() => {
    window.localStorage.setItem('focusnotes.windowBackground', windowBackgroundId)
  }, [windowBackgroundId])
  useEffect(() => { window.localStorage.setItem('focusnotes.blur', String(windowBlur)) }, [windowBlur])
  useEffect(() => { window.localStorage.setItem('focusnotes.liquidArtworkBlur', String(artworkBlur)) }, [artworkBlur])
  useEffect(() => {
    let alive = true
    const load = () => {
      void window.focusDesktop?.background.get().then((result) => {
        if (alive) {
          setGlassImage(result.image ?? null)
        }
      }).catch(() => undefined)
    }
    load()
    window.addEventListener('focus', load)
    return () => {
      alive = false
      window.removeEventListener('focus', load)
    }
  }, [])
  useEffect(() => {
    window.localStorage.setItem('focusnotes.glassBackground', glassBackground)
    if (!ws.ready || hydratedUi !== ws.extras.preferences.ui) return
    void window.focusDesktop?.background.setMode(glassBackground)
  }, [glassBackground, ws.ready, ws.extras.preferences.ui, hydratedUi])

  // 背景图跟着偏好一起同步：本地换了图会写进 ui.backgroundImage，
  // 云端拉下来的偏好则由这里应用到主进程，避免只在当前设备生效。
  const appliedBackgroundRef = useRef('')
  const syncedBackground = ws.extras.preferences.ui.backgroundImage
  useEffect(() => {
    if (!ws.ready) return
    let alive = true
    const syncBackground = async () => {
      if (syncedBackground) {
        if (appliedBackgroundRef.current === syncedBackground) return
        const applied = await window.focusDesktop?.background.apply?.({ mode: glassBackground, image: syncedBackground })
        if (!alive) return
        if (applied?.ok) {
          appliedBackgroundRef.current = syncedBackground
          setGlassImage(applied.image ?? syncedBackground)
        }
        return
      }
      if (glassBackground !== 'image') {
        appliedBackgroundRef.current = ''
        return
      }
      // 0.2.5 升级：本地已有图片但偏好里还没记录，写回偏好后就能随同步下发。
      const local = await window.focusDesktop?.background.get()
      if (!alive || !local?.image) return
      const image = local.image
      setGlassImage(image)
      ws.updateExtras((current) => (
        current.preferences.ui.backgroundImage === image
          ? current
          : { ...current, preferences: { ...current.preferences, ui: { ...current.preferences.ui, backgroundImage: image } } }
      ))
    }
    void syncBackground().catch(() => undefined)
    return () => { alive = false }
  }, [ws.ready, syncedBackground, glassBackground, ws.updateExtras])
  const pickGlassBackground = useCallback(async () => {
    setBackgroundBusy(true)
    setBackgroundError('')
    try {
      const result = await window.focusDesktop?.background.pick()
      if (result?.ok) {
        const image = result.image ?? ''
        appliedBackgroundRef.current = image
        setGlassImage(image || null)
        setWindowBackgroundId('default')
        setGlassBackground('image')
        ws.updateExtras((current) => ({
          ...current,
          preferences: { ...current.preferences, ui: { ...current.preferences.ui, backgroundImage: image } },
        }))
      } else if (!result?.canceled) {
        setBackgroundError(result?.error || '选择背景图片失败。')
      }
    } catch (error) {
      setBackgroundError(error instanceof Error ? error.message : '选择背景图片失败。')
    } finally {
      setBackgroundBusy(false)
    }
  }, [ws.updateExtras])
  const clearGlassBackground = useCallback(async () => {
    await window.focusDesktop?.background.clear()
    appliedBackgroundRef.current = ''
    setGlassImage(null)
    setGlassBackground('system')
    setBackgroundError('')
    ws.updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, ui: { ...current.preferences.ui, backgroundImage: '' } },
    }))
  }, [ws.updateExtras])
  useEffect(() => {
    window.localStorage.setItem('focusnotes.widget', String(widgetEnabled))
    // 读取主进程权威状态完成前不回写，避免开机时用 localStorage 的乐观值覆盖 widget-state.json。
    if (!widgetAuthorityLoaded.current) return
    window.focusDesktop?.setWidgetEnabled(widgetEnabled)
  }, [widgetEnabled])
  const refreshRef = useRef(ws.refreshProfile)
  refreshRef.current = ws.refreshProfile
  const hydrateRef = useRef(ws.hydrateFromPayload)
  hydrateRef.current = ws.hydrateFromPayload
  useEffect(() => window.focusDesktop?.onWorkspaceChanged((payload) => {
    // 主进程已在事件里带上变更后的 doc，直接增量 hydrate；老版本不带 payload 时回退到读盘。
    if (payload) hydrateRef.current(payload)
    else void refreshRef.current().catch(() => setError('无法刷新工作区，请重试。'))
  }), [])
  const refreshProfiles = ws.refreshProfiles
  useEffect(() => { if (profilesOpen) void refreshProfiles() }, [profilesOpen, refreshProfiles])

  // 工作区偏好变化时，把字体与小组件外观同步到主窗口与小部件。
  // 用户显式选择过字体时以其为最高优先级；仅当为「系统默认」时才让主题提供字体栈。
  useEffect(() => {
    const prefs = ws.extras.preferences
    const userFont = FONT_OPTIONS.find((item) => item.id === prefs.font)?.family || FONT_OPTIONS[0]!.family
    const themeFont = paletteFontFamily(palette)
    const family = prefs.font === 'system' && themeFont ? themeFont : userFont
    document.documentElement.style.setProperty('--app-font', family)
    window.focusDesktop?.widget.appearance({ ...prefs.widget, motion, palette })
  }, [ws.extras.preferences.font, ws.extras.preferences.widget, motion, palette])

  useEffect(() => {
    applyPalette(palette)
    window.localStorage.setItem('focusnotes.palette', palette)
  }, [palette])

  useEffect(() => window.focusDesktop?.onNavigateView((view) => setView(view as ViewId)), [])
  useEffect(() => {
    const handler = () => setSettingsPage('general')
    window.focusDesktop?.onSettingsOpen?.(handler)
    return undefined
  }, [])
  useEffect(() => { window.focusDesktop?.setOpacity(opacity / 100); window.localStorage.setItem('focusnotes.opacity', String(opacity)) }, [opacity])


  useEffect(() => {
    window.localStorage.setItem('focusnotes.remind', String(remindEnabled))
    window.localStorage.setItem('focusnotes.remindMinutes', String(leadMinutes))
    window.focusDesktop?.syncReminders({
      enabled: remindEnabled,
      leadMinutes,
      items: active.map(({ id, title, dueAt, completed }) => ({ id, title, dueAt, completed })),
    })
  }, [active, remindEnabled, leadMinutes])

  useEffect(() => {
    window.localStorage.setItem('focusnotes.theme', themeMode)
    window.focusDesktop?.setTheme(themeMode)

    if (themeMode === 'light' || themeMode === 'dark') { setDark(themeMode === 'dark'); return }
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    if (themeMode === 'system') setDark(query.matches)
    const onChange = (event: MediaQueryListEvent) => { if (themeMode === 'system') setDark(event.matches) }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [themeMode])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  useEffect(() => window.focusDesktop?.onTheme((payload) => {
    if (payload.error) {
      setSunInfo(null)
      setDark(window.matchMedia('(prefers-color-scheme: dark)').matches)
      return
    }
    if (payload.resolved) setDark(payload.resolved === 'dark')
    setSunInfo(payload.sun ? { city: payload.city || '', sunrise: payload.sun.sunrise, sunset: payload.sun.sunset } : null)
  }), [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const run = useCallback(async (action: Promise<unknown>) => {
    try { await action; setError('') }
    catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败，请重试。') }
  }, [])

  const openNew = (defaults?: Partial<EditorState>) => setEditor({ defaultListId: 'inbox', ...defaults })
  const openTask = (todo: TodoItem) => setEditor({ todo })

  const addList = (name: string) => {
    const colors = LIST_COLORS
    const id = crypto.randomUUID()
    ws.updateExtras((current) => ({
      ...current,
      lists: [...current.lists, { id, name, color: colors[current.lists.length % colors.length]!, createdAt: new Date().toISOString() }],
    }))
    setView(listViewId(id))
  }

  const applyProfileResult = (result: ProfileResult, success: string): ActionResult => {
    if (result.ok) void ws.refreshProfile()
    return { ok: result.ok, message: result.message || result.error || (result.ok ? success : '操作失败，请重试。') }
  }

  const profileHandlers = {
    async switch(id: string): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '记录切换需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.switchTo(id), '已切换记录档案。')
    },
    async create(name: string): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '新建档案需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.create(name), '已创建记录档案。')
    },
    async rename(id: string, name: string): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '重命名需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.rename(id, name), '已重命名。')
    },
    async remove(id: string): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '删除档案需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.remove(id), '已删除记录档案。')
    },
    async exportFile(id: string): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '导出需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.exportFile(id), '已导出记录。')
    },
    async importFile(): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '导入需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.importFile(), '已导入记录。')
    },
    async reveal(): Promise<ActionResult> {
      const api = window.focusDesktop?.profile
      if (!api) return { ok: false, message: '打开文件夹需在 Windows 桌面端使用。' }
      return applyProfileResult(await api.reveal(), '已打开档案文件夹。')
    },
  }

  const completion = useMemo(() => todayCompletion({
    todos: active,
    habits: ws.extras.habits,
    habitLogs: ws.extras.habitLogs,
    sessions: ws.extras.focusSessions,
  }), [active, ws.extras.habits, ws.extras.habitLogs, ws.extras.focusSessions])

  const counts = {
    today: open.filter((todo) => todo.dueAt && dateKey(todo.dueAt) <= todayKey).length,
    recent: open.filter((todo) => todo.updatedAt >= new Date(Date.now() - 6 * 86_400_000).toISOString()).length,
    inbox: open.filter((todo) => todo.listId === 'inbox').length,
    completed: completed.length,
    trash: trashed.length,
  }

  let title = '今天'
  let subtitle = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
  let content: ReactNode = null

  if (view === 'today') {
    const endOfToday = new Date()
    endOfToday.setHours(23, 59, 59, 999)
    const defaultDueAt = endOfToday.toISOString()
    const todayTasks = open.filter((todo) => todo.dueAt && dateKey(todo.dueAt) <= todayKey)
    const todayCompleted = completed.filter((todo) => todo.completedAt && dateKey(todo.completedAt) === todayKey)
    content = <TaskListView
      key="today"
      today
      tasks={todayTasks}
      completedTasks={todayCompleted}
      lists={lists}
      defaultListId="inbox"
      defaultDueAt={defaultDueAt}
      countdown={anniversaries.filter((todo) => !todo.completed).slice(0, 4)}
      emptyTitle="今天没有待办"
      onAdd={ws.addTask}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={(id) => setDeleting(todos.find((todo) => todo.id === id) ?? null)}
      onNewTask={() => openNew({ defaultDueAt })}
      recognition={recognition} onRecognition={setRecognition} aiReady={aiReady}
    />
  } else if (view === 'recent') {
    const weekAgo = new Date(Date.now() - 6 * 86_400_000).toISOString()
    const recentTasks = open.filter((todo) => todo.updatedAt >= weekAgo || (todo.dueAt && todo.dueAt >= weekAgo.slice(0, 10) && dateKey(todo.dueAt) <= todayKey))
    const recentDone = completed.filter((todo) => todo.completedAt && todo.completedAt >= weekAgo)
    content = <TaskListView
      tasks={recentTasks}
      completedTasks={recentDone}
      lists={lists}
      defaultListId="inbox"
      emptyTitle="最近 7 天很安静"
      emptyHint="这里会显示最近创建、修改和完成的任务。"
      onAdd={ws.addTask}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={(id) => setDeleting(todos.find((todo) => todo.id === id) ?? null)}
      onNewTask={() => openNew()}
      recognition={recognition} onRecognition={setRecognition} aiReady={aiReady}
    />
  } else if (view === 'inbox' || activeList || activeTagName) {
    const listId = activeList ?? (view === 'inbox' ? 'inbox' : null)
    const scoped = active.filter((todo) => (listId ? todo.listId === listId : todo.tags.includes(activeTagName!)))
    title = activeList ? listName : activeTagName ? `#${activeTagName}` : '收集箱'
    subtitle = `${scoped.filter((todo) => !todo.completed).length} 件待办`
    content = <TaskListView
      tasks={scoped.filter((todo) => !todo.completed)}
      completedTasks={scoped.filter((todo) => todo.completed)}
      lists={lists}
      defaultListId={listId ?? 'inbox'}
      showQuickAdd
      emptyTitle={activeList ? '这个清单还是空的' : activeTagName ? '还没有带这个标签的任务' : '收集箱已清空'}
      emptyHint="把脑子里的事情先放进来，稍后再整理。"
      onAdd={ws.addTask}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={(id) => setDeleting(todos.find((todo) => todo.id === id) ?? null)}
      onNewTask={() => openNew({ defaultListId: listId ?? 'inbox' })}
      recognition={recognition} onRecognition={setRecognition} aiReady={aiReady}
    />
  } else if (view === 'completed') {
    title = '已完成'
    subtitle = `共 ${completed.length} 件`
    content = <TaskListView
      tasks={[]}
      completedTasks={completed}
      lists={lists}
      defaultListId="inbox"
      emptyTitle="还没有完成的任务"
      emptyHint="完成第一件小事之后，它会出现在这里。"
      onAdd={ws.addTask}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={(id) => setDeleting(todos.find((todo) => todo.id === id) ?? null)}
      onNewTask={() => openNew()}
      recognition={recognition} onRecognition={setRecognition} aiReady={aiReady}
    />
  } else if (view === 'trash') {
    title = '垃圾桶'
    subtitle = `${trashed.length} 条记录`
    content = <TaskListView
      tasks={[]}
      completedTasks={[]}
      lists={lists}
      defaultListId="inbox"
      trash
      emptyTitle="垃圾桶是空的"
      emptyHint="删除的任务会先放在这里，可以恢复。"
      onAdd={ws.addTask}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={() => undefined}
      onRestore={(id) => void run(ws.restoreTask(id))}
      onPurge={(id) => void run(ws.purgeTask(id))}
      onPurgeAll={() => void run(ws.purgeTrash())}
      onNewTask={() => setView('today')}
      recognition={recognition} onRecognition={setRecognition} aiReady={aiReady}
    />
  } else if (view === 'pomodoro') {
    title = '番茄专注'
    subtitle = '一次只做一件事'
    content = <PomodoroView
      sessions={ws.extras.focusSessions}
      preferences={ws.extras.preferences}
      tasks={open}
      timer={timer}
      completion={completion}
      notice={pomodoroNotice}
    />
  } else if (view === 'memos') {
    title = '备忘录'
    subtitle = '记录长文字，随时回看'
    content = <MemosView
      memos={ws.extras.memos}
      onSave={(memo) => ws.updateExtras((current) => ({ ...current, memos: [memo, ...(current.memos ?? []).filter((item) => item.id !== memo.id)] }))}
      onDelete={(id) => ws.updateExtras((current) => ({
        ...current,
        memos: current.memos.map((memo) => memo.id === id
          ? { ...memo, deleted: true, updatedAt: new Date().toISOString(), revision: memo.revision + 1 }
          : memo),
      }))}
    />
  } else if (view === 'habits') {
    title = '习惯'
    subtitle = '每天一点点，长期看得见'
    content = <HabitsView
      habits={ws.extras.habits}
      habitLogs={ws.extras.habitLogs}
      onToggle={ws.toggleHabit}
      onMark={ws.markHabit}
      onAdd={ws.addHabit}
      onUpdate={ws.updateHabit}
      onDelete={ws.removeHabit}
    />
  } else if (view === 'calendar') {
    title = '日历'
    subtitle = '把时间放进格子里'
    content = <CalendarView
      tasks={active}
      lists={lists}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onDelete={(id) => setDeleting(todos.find((todo) => todo.id === id) ?? null)}
      onCreate={(day) => {
        const due = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0)
        openNew({ defaultDueAt: due.toISOString() })
      }}
    />
  } else if (view === 'quadrant') {
    title = '四象限'
    subtitle = '先做重要的事'
    content = <QuadrantView
      tasks={active}
      onToggle={(id) => void run(ws.toggleTask(id))}
      onEdit={openTask}
      onUpdate={(id, draft) => void run(ws.updateTask(id, draft))}
    />
  } else if (view === 'assistant') {
    title = 'AI 助手'
    subtitle = '本地运行，数据不出设备'
    content = <AssistantView
      tasks={active}
      habits={ws.extras.habits}
      habitLogs={ws.extras.habitLogs}
      memos={ws.extras.memos}
      lists={lists}
      focusSessions={ws.extras.focusSessions}
      onAddTask={(draft) => void run(ws.addTask(draft))}
      onNavigate={setView}
      onOpenSettings={() => setSettingsPage('ai')}
      recognition={recognition}
      aiReady={aiReady}
      aiStatus={aiStatus}
    />
  } else if (view === 'widgets') {
    title = '概览'
    subtitle = '一屏看到今天'
    content = <WidgetView
      tasks={active}
      widgets={ws.extras.widgets}
      anniversaries={anniversaries}
      lists={lists}
      habits={ws.extras.habits}
      habitLogs={ws.extras.habitLogs}
      completion={completion}
      onNavigate={setView}
      onToggleTask={(id) => void run(ws.toggleTask(id))}
      onToggleHabit={ws.toggleHabit}
    />
  }

  const searchDialog = searchOpen && <SearchDialog
    tasks={todos}
    lists={lists}
    onClose={() => setSearchOpen(false)}
    onOpenTask={openTask}
    onNavigate={setView}
  />

  const taskDialog = editor && <TaskDialog
    todo={editor.todo}
    lists={lists}
    defaultListId={editor.defaultListId ?? editor.todo?.listId ?? 'inbox'}
    defaultDueAt={editor.defaultDueAt ?? null}
    onClose={() => setEditor(null)}
    onSave={async (draft: TodoDraft, id?: string) => {
      if (id) await ws.updateTask(id, draft)
      else await ws.addTask(draft)
    }}
    onDelete={(id) => { setEditor(null); setDeleting(todos.find((todo) => todo.id === id) ?? null) }}
  />

  const [giteeReady, setGiteeReady] = useState(0)
  const [cloudTarget, setCloudTarget] = useState<{ profileId: string; config: GiteeConfig } | null>(null)
  const widgetSyncRequested = useRef<{ profileId: string; uploadTarget?: NonNullable<typeof cloudTarget> } | null>(null)
  const [uploading, setUploading] = useState(false)
  const latestWorkspace = useRef(ws)
  latestWorkspace.current = ws
  const lastUpload = useRef<{ target: typeof cloudTarget; todos: typeof ws.todos; extras: typeof ws.extras } | null>(null)
  const reportWidgetSync = useCallback((message: string) => {
    widgetSyncRequested.current = null
    window.focusDesktop?.widget.syncStatus(message)
  }, [])

  useEffect(() => window.focusDesktop?.widget.onCommand?.((command) => {
    if (command === 'settings' || command === 'palette') {
      setSettingsPage(command === 'palette' ? 'general' : 'widgets')
      setWidgetSettingsRequest((request) => request + 1)
    } else if (command === 'toggle-lock') {
      if (!latestWorkspace.current.ready) return
      latestWorkspace.current.updateExtras((current) => ({
        ...current,
        preferences: { ...current.preferences, widget: { ...current.preferences.widget, locked: !current.preferences.widget.locked } },
      }))
    } else if (!widgetSyncRequested.current) {
      const current = latestWorkspace.current
      if (!current.ready || current.saveError) {
        reportWidgetSync(current.saveError ? '本地保存异常，请先处理' : '档案正在加载，请稍后重试')
        return
      }
      widgetSyncRequested.current = { profileId: current.profile.id }
      setGiteeReady((value) => value + 1)
    }
  }), [reportWidgetSync])

  /** 读取加密保存的 Gitee 配置并首次拉取。 */
  useEffect(() => {
    if (!ws.ready) return
    const profileId = ws.profile.id
    if (widgetSyncRequested.current && widgetSyncRequested.current.profileId !== profileId) {
      reportWidgetSync('档案已切换，请重新同步')
    }
    const request = widgetSyncRequested.current
    setCloudTarget(null)
    let alive = true
    const reportWidget = (message: string) => {
      if (alive && request && widgetSyncRequested.current === request) reportWidgetSync(message)
    }
    void (async () => {
      const config = await window.focusDesktop?.gitee.get().catch(() => null)
      if (!alive) return
      if (!config?.owner || !config?.repo || !config?.token || config.profileId !== profileId) {
        reportWidget('当前档案未配置云同步')
        return
      }
      try {
        const remote = await createGiteeSync(config, fetch).pull()
        const current = latestWorkspace.current
        if (!alive || current.profile.id !== profileId) return
        if (remote && !current.saveError) {
          const merged = mergeSyncPayload(buildSyncPayload(current.todos, current.extras), remote)
          // 合并结果里的偏好与小部件栏必须整体落盘，否则只有任务栏会被同步进来。
          await current.replaceAll(merged.todos, merged.extras, profileId)
        }
        if (!alive) return
        const target = { profileId, config }
        if (request && widgetSyncRequested.current === request) {
          if (latestWorkspace.current.saveError) reportWidget('本地保存异常，请先处理')
          else request.uploadTarget = target
        }
        setCloudTarget(target)
      } catch {
        if (alive) setError('Gitee 拉取失败。可在设置中重新连接。')
        reportWidget('云同步失败')
      }
    })()
    return () => { alive = false }
  }, [giteeReady, ws.ready, ws.profile.id, reportWidgetSync])

  /** 本地变更后 3 秒防抖提交，避免连续编辑产生大量 commit。 */
  useEffect(() => {
    if (!cloudTarget || cloudTarget.profileId !== ws.profile.id) return
    const reportUpload = (message: string) => {
      if (widgetSyncRequested.current?.uploadTarget === cloudTarget) reportWidgetSync(message)
    }
    if (ws.saveError) {
      reportUpload('本地保存异常，请先处理')
      return
    }
    if (uploading) return
    const previous = lastUpload.current
    if (previous?.target === cloudTarget && previous.todos === ws.todos && previous.extras === ws.extras) return
    const payload = buildSyncPayload(ws.todos, ws.extras)
    const timer = setTimeout(() => {
      lastUpload.current = { target: cloudTarget, todos: ws.todos, extras: ws.extras }
      setUploading(true)
      void createGiteeSync(cloudTarget.config, fetch)
        .push(payload, { mergeRemote: true })
        .then(() => reportUpload('云同步完成'))
        .catch(() => {
          if (latestWorkspace.current.profile.id === cloudTarget.profileId) setError('Gitee 提交失败，修改已保留在本机。')
          reportUpload('提交失败，修改已保存在本机')
        })
        .finally(() => setUploading(false))
    }, 3000)
    return () => clearTimeout(timer)
  }, [cloudTarget, uploading, ws.todos, ws.extras, ws.profile.id, ws.saveError, reportWidgetSync])

  const confirmDialog = deleting && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleting(null) }}>
    <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-label="删除任务">
      <h2>移到垃圾桶？</h2>
      <p>“{deleting.title}”会先放进垃圾桶，可以随时恢复。</p>
      <div className="confirm-actions">
        <button className="ghost-button" onClick={() => setDeleting(null)}>取消</button>
        <button className="danger-button" onClick={() => { void run(ws.removeTask(deleting.id)); setDeleting(null) }}>删除</button>
      </div>
    </div>
  </div>

  const profilesDialog = profilesOpen && ws.profiles && <ProfileDialog
    anchored
    dir={ws.profiles.dir}
    activeId={ws.profiles.activeId}
    profiles={ws.profiles.profiles}
    fallback={ws.profiles.fallback}
    onClose={() => setProfilesOpen(false)}
    onSwitch={profileHandlers.switch}
    onCreate={profileHandlers.create}
    onRename={profileHandlers.rename}
    onDelete={profileHandlers.remove}
    onExport={profileHandlers.exportFile}
    onImport={profileHandlers.importFile}
    onReveal={profileHandlers.reveal}
  />

  const settings = settingsPage && <SettingsDialog key={`${settingsPage}:${widgetSettingsRequest}`} initialSection={settingsPage}
    preferences={ws.extras.preferences}
    theme={themeMode}
    palette={palette}
    dark={dark}
    onPalette={setPalette}
    motion={motion}
    onMotion={setMotion}
    alwaysOnTop={alwaysOnTop}
    opacity={opacity}
    windowEffect={windowEffect}
    liquidStrength={liquidStrength}
    onLiquidStrength={setLiquidStrength}
    windowBackground={windowBackgroundId}
    onWindowBackground={(background) => {
      setWindowBackgroundId(background)
      if (background === 'default') setGlassBackground('system')
    }}
    windowBlur={backgroundBlur}
    glassBackground={glassBackground}
    glassImage={glassImage}
    backgroundBusy={backgroundBusy}
    backgroundError={backgroundError}
    onGlassBackground={(mode) => { setWindowBackgroundId('default'); setGlassBackground(mode); setBackgroundError('') }}
    onPickGlassBackground={pickGlassBackground}
    onClearGlassBackground={clearGlassBackground}
    leadMinutes={leadMinutes}
    profileName={ws.profile.name}
    dataDir={ws.dir}
    onTheme={setThemeMode}
    onAlwaysOnTop={setAlwaysOnTop}
    onOpacity={setOpacity}
    onWindowEffect={setWindowEffect}
    onWindowBlur={usingArtwork ? setArtworkBlur : setWindowBlur}
    railExpanded={railExpanded}
    onRailExpanded={(expanded) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, railExpanded: expanded } }))}
    remindersEnabled={remindEnabled}
    launchAtLogin={launchAtLogin}
    widgetEnabled={widgetEnabled}
    widgetDisplayMode={widgetDisplayMode}
    widgetModePending={widgetModePending}
    widgetModeError={widgetModeError}
    widgetPresets={widgetPresets.filter((item) => !item.deleted)}
    widgets={ws.extras.widgets}
    onWidgetEnabled={(value) => { setWidgetEnabled(value); window.focusDesktop?.setWidgetEnabled?.(value) }}
    onWidgetDisplayMode={(mode) => void changeWidgetMode(mode)}
    onSaveWidgetPreset={saveWidgetPreset}
    onApplyWidgetPreset={applyWidgetPreset}
    onDeleteWidgetPreset={deleteWidgetPreset}
    onWidgets={(widgets) => ws.updateExtras((current) => ({ ...current, widgets }))}
    onWidgetPreferences={(patch) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, widget: { ...current.preferences.widget, ...patch } } }))}
    onWidgetMotion={setMotion}
    launchError={launchError}
    onLaunchAtLogin={(value) => {
      void window.focusDesktop?.setLaunchAtLogin?.(value)
        .then((result) => { setLaunchAtLogin(result.enabled); setLaunchError(result.error ?? '') })
        .catch((error) => setLaunchError(error instanceof Error ? error.message : '设置开机自启失败。'))
    }}
    onReminders={(enabled, minutes) => { setRemindEnabled(enabled); setLeadMinutes(minutes) }}
    onPreferences={(patch) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ...patch } }))}
    onNavigation={(patch) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ...patch } }))}
    onExportPersonal={(kind) => { void window.focusDesktop?.exportPersonal(kind).then((result) => { if (!result.canceled) setError(result.message || '') }) }}
    onImportPersonal={() => { void window.focusDesktop?.importPersonal().then((result) => { if (!result.canceled) setError(result.message || '') }) }}
    onOpenProfile={() => { setSettingsPage(null); setProfilesOpen(true) }}
    onGiteeChanged={() => setGiteeReady((value) => value + 1)}
    onAiSaved={refreshAiStatus}
    onReveal={() => { void profileHandlers.reveal() }}
    onClose={() => setSettingsPage(null)}
  />


  const customBackground = windowBackgroundId !== 'default'
  const liquid = windowEffect === 'liquid'
  const hasGlassImage = liquid && glassBackground === 'image' && Boolean(glassImage)
  const backgroundClass = customBackground ? ' has-window-background' : hasGlassImage ? '' : ' has-theme-background'
  const artworkClass = usingArtwork ? ' has-window-artwork' : ''
  const liquidStyle = liquid ? { '--liquid-strength': liquidStrength / 100 } as CSSProperties : undefined
  const backdrop = (customBackground || hasGlassImage) && (
    <GlassBackdrop blur={windowEffect === 'solid' ? 0 : backgroundBlur}
      mode={windowBackgroundId === 'desktop' ? 'wallpaper' : glassBackground}
      image={glassImage} artwork={windowBackground.image} />
  )

  return <div className={`app-shell effect-${windowEffect}${backgroundClass}${artworkClass}`}
    data-window-background={windowBackgroundId} style={liquidStyle}>
    {liquid && <LiquidGlassLens strength={liquidStrength} />}
    {!usingArtwork && backdrop}
    <IconRail
      view={view}
      theme={dark ? 'dark' : 'light'}
      profileName={ws.profile.name}
      onNavigate={setView}
      onSearch={() => setSearchOpen(true)}
      onSettings={() => setSettingsPage('general')}
      onProfile={() => setProfilesOpen(true)}
      onToggleTheme={() => setThemeMode(dark ? 'light' : 'dark')}
      expanded={railExpanded}
      navOrder={ws.extras.preferences.navOrder}
      navHidden={ws.extras.preferences.navHidden}
    />
    <Sidebar visible={sidebarVisible} view={view} todos={todos} lists={lists} onNavigate={setView} onAddList={addList} />
    <main className="workspace">
      {usingArtwork && backdrop}
      <TopBar
        title={title}
        subtitle={subtitle}
        liquid={liquid}
        dark={dark}
        glassBackdrop={palettePageColor(palette, dark ? 'dark' : 'light')}
        liquidStrength={liquidStrength}
        glassMotion={motion === 'full'}
        sidebarVisible={sidebarVisible}
        sidebarAvailable={taskView}
        onToggleSidebar={toggleSidebar}
        onSearch={() => setSearchOpen(true)}
        onSettings={() => setSettingsPage('general')}

        onMinimize={() => window.focusDesktop?.minimize()}
        onClose={() => window.focusDesktop?.close()}
      />
      <div className="workspace-scroll">
        {!ws.ready ? <div className="empty-state card"><ListTodo size={28} /><p>正在读取工作区…</p></div> : <div className="view-content" key={view}>{content}</div>}
      </div>
    </main>

    {searchDialog}
    {taskDialog}
    {confirmDialog}
    {settings}
    {profilesDialog}

    {(ws.saveError || error) && <div className="toast" role="alert">{ws.saveError || error}{ws.saveError
      ? <button onClick={ws.retrySave}>重试</button>
      : <button onClick={() => setError('')} aria-label="关闭提示"><X size={14} /></button>}</div>}
  </div>
}
