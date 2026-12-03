import type { WorkspaceExtras } from '@focusnotes/core'

export {}

export interface ProfileSummary {
  id: string
  name: string
  count: number
  pending: number
  createdAt: string
  updatedAt: string
}

export interface ProfileList {
  dir: string
  fallback?: boolean
  activeId: string
  activeName: string
  profiles: ProfileSummary[]
}

export interface ProfileResult extends Partial<ProfileList> {
  ok: boolean
  error?: string
  message?: string
  canceled?: boolean
}

export interface WorkspaceDocument {
  profile: { id: string; name: string }
  todos: unknown[]
  extras: WorkspaceExtras | null
  dir: string
  fallback?: boolean
}

/** 小部件写操作后主进程随 workspace:changed 直接带来的快照，渲染端据此增量 hydrate。 */
export interface WorkspaceChangedPayload {
  profileId: string
  profile: { id: string; name: string }
  todos: unknown[]
  extras: WorkspaceExtras | null
  updatedAt?: string
}

export interface ReminderPayload {
  enabled: boolean
  leadMinutes: number
  items: Array<{ id: string; title: string; dueAt: string | null; completed: boolean }>
}

export type ThemeMode = 'system' | 'light' | 'dark' | 'sun'
export type WindowEffect = import('@focusnotes/core').UiPreferences['windowEffect']
export type WidgetDisplayMode = 'floating' | 'normal' | 'desktop'

export type WidgetCommand = 'sync' | 'settings' | 'toggle-lock' | 'palette'

export interface WidgetItem {
  id: string
  title: string
  dueAt: string | null
  important: boolean
  urgent: boolean
  tags: string[]
  overdue: boolean
}

export interface WidgetAppearance extends Pick<import('@focusnotes/core').WidgetPreferences, 'material' | 'opacity' | 'glassTransparency' | 'glassStrength' | 'snap' | 'fontSize' | 'motto' | 'locked' | 'clickThrough' | 'quadrantPalette'> {
  motion?: import('./motion').MotionMode
  pinnedWidget?: import('@focusnotes/core').WidgetKind | null
  fontFamily: string
  /** 当前主题 id，用于把令牌同步到小部件窗口 */
  palette?: string
}

export interface WidgetData {
  today: string
  appearance: WidgetAppearance
  items: WidgetItem[]
  todayItems: WidgetItem[]
  agendaCounts: Record<string, number>
  quadrantCounts: Record<import('@focusnotes/core').Quadrant, number>
  widgets: import('@focusnotes/core').WidgetKind[]
  habits: import('@focusnotes/core').Habit[]
  habitLogs: Record<string, Record<string, number>>
  openCount: number
  doneToday: number
  completion: import('@focusnotes/core').TodayCompletion
  countdowns: Array<{ id: string; title: string; dueAt: string }>
}

export interface ThemeApplyPayload {
  resolved: 'dark' | 'light' | null
  mode: ThemeMode
  city: string
  sun: { sunrise: number; sunset: number } | null
  error: boolean
}

declare global {
  interface Window {
    focusDesktop?: {
      minimize(): void
      glassWallpaper(): Promise<string | null>
      background: {
        get(): Promise<{ image: string | null; mode: 'system' | 'image' }>
        pick(): Promise<{ ok: boolean; image?: string; error?: string; canceled?: boolean }>
        clear(): Promise<{ ok: boolean }>
        setMode(mode: 'system' | 'image'): Promise<{ ok: boolean; mode?: 'system' | 'image' }>
        apply(payload: { mode: 'system' | 'image'; image: string }): Promise<{ ok: boolean; image?: string; error?: string }>
      }
      close(): void
      getLaunchAtLogin(): Promise<{ ok?: boolean; enabled: boolean; error?: string }>
      setLaunchAtLogin(value: boolean): Promise<{ ok: boolean; enabled: boolean; error?: string }>
      setAlwaysOnTop(value: boolean): void
      setOpacity(value: number): void
      setIgnoreMouseEvents(ignore: boolean, forward?: boolean): void
      onWorkspaceChanged(callback: (payload?: WorkspaceChangedPayload) => void): () => void
      onNavigateView(callback: (view: string) => void): () => void
      onSettingsOpen(callback: () => void): () => void
      setTheme(mode: ThemeMode): void
      onTheme(callback: (payload: ThemeApplyPayload) => void): () => void
      syncReminders(payload: ReminderPayload): void
      testReminder(): void
      notify(payload: { title: string; body: string; silent?: boolean }): void
      setWidgetEnabled(enabled: boolean): void
      getWidgetDisplayMode(): Promise<{ mode: WidgetDisplayMode }>
      setWidgetDisplayMode(mode: WidgetDisplayMode): Promise<{ ok: boolean; error?: string; mode?: WidgetDisplayMode }>
      closeWidgetSettings(): void
      onWidgetDisplayError(callback: (message: string) => void): () => void
      exportPersonal(kind: 'lists' | 'habits' | 'history' | 'all'): Promise<{ ok: boolean; message?: string; canceled?: boolean }>
      importPersonal(): Promise<{ ok: boolean; message?: string; canceled?: boolean }>
      widget: {
        command(command: WidgetCommand): void
        syncStatus(message: string): void
        onCommand(callback: (command: WidgetCommand) => void): () => void
        onSyncStatus(callback: (message: string) => void): () => void
        read(): Promise<WidgetData>
        /** 主进程权威状态；旧版 widget-state.json 无此字段时返回 undefined，由渲染进程用本地值补齐。 */
        getEnabled(): Promise<boolean | undefined>
        toggle(id: string): Promise<{ ok: boolean; error?: string }>
        toggleHabit(habitId: string, day: string): Promise<{ ok: boolean; error?: string }>
        resize(width: number, height: number): void
        appearance(prefs: import('@focusnotes/core').WidgetPreferences & { motion?: import('./motion').MotionMode; palette?: string }): void
        add(title: string, todayOnly?: boolean): Promise<{ ok: boolean; id?: string; error?: string }>
        openMain(view?: string): void
        close(): void
        onData(callback: (data: WidgetData) => void): () => void
        openSettings(): void
        sync(): Promise<{ ok: boolean; error?: string }>
        order(payload: { kind: string; direction: -1 | 1 }): Promise<{ ok: boolean; widgets?: string[]; error?: string }>
        pin(kind: string): Promise<{ ok: boolean; pinnedWidget?: string | null }>
        setLocked(locked: boolean): void
      }
      workspace: {
        read(): Promise<WorkspaceDocument>
        write(data: { profileId: string; todos?: unknown[]; extras?: WorkspaceExtras; requireActive?: boolean }): Promise<{ ok: boolean; error?: string; count?: number }>
      }
      appVersion(): Promise<string>
  setZoom(value: number): Promise<number>
  gitee: {
    get(): Promise<{ owner: string; repo: string; branch: string; path: string; token: string; profileId: string | null } | null>
    set(config: { owner: string; repo: string; branch: string; path?: string; token: string }): Promise<{ ok: boolean; encrypted?: boolean; message?: string }>
  }
  ai: {
    get(): Promise<{ endpoint: string; model: string; hasKey: boolean; temperature: number; encrypted: boolean } | null>
    set(config: { endpoint: string; model: string; apiKey?: string; temperature?: number }): Promise<{ ok: boolean; encrypted?: boolean; hasKey?: boolean; message?: string }>
    chat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>): Promise<{ ok: boolean; text?: string; model?: string; error?: string }>
  }
  profile: {
        read(): Promise<{ profile: { id: string; name: string }; todos: unknown[]; extras?: WorkspaceExtras | null }>
        write(raw: string): Promise<{ ok: boolean; error?: string; count?: number }>
        list(): Promise<ProfileList>
        create(name: string): Promise<ProfileResult>
        switchTo(id: string): Promise<ProfileResult>
        rename(id: string, name: string): Promise<ProfileResult>
        remove(id: string): Promise<ProfileResult>
        exportFile(id: string): Promise<ProfileResult>
        importFile(): Promise<ProfileResult>
        reveal(): Promise<ProfileResult>
      }
    }
  }
}
