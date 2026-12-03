import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Bot, CalendarDays, Check, Ellipsis, Flame, LayoutGrid, ListTodo, Lock, LockOpen, Palette, Pin, Plus, Power, RefreshCw, Settings2, Timer } from 'lucide-react'
import {
  QUADRANTS,
  addDays,
  dateKey,
  habitDayCount,
  habitStreak,
  isHabitScheduled,
  startOfDay,
  widgetMouseThrough,
  type Habit,
  type Quadrant,
  type WidgetKind,
} from '@focusnotes/core'
import type { WidgetData } from './desktop'
import { resolveMotion } from './motion'
import { applyPalette, clearPalette } from './palettes'
import { QUADRANT_GRID_ORDER, QUADRANT_ICONS } from './taskIcons'

const QUADRANT_PALETTES: Record<string, Record<Quadrant, string>> = {
  classic: { 'important-urgent': '#ff3b30', 'important-not-urgent': '#0a84ff', 'not-important-urgent': '#ff9f0a', 'not-important-not-urgent': '#8e8d93' },
  klein: { 'important-urgent': '#fb7185', 'important-not-urgent': '#002fa7', 'not-important-urgent': '#f59e0b', 'not-important-not-urgent': '#94a3b8' },
  morandi: { 'important-urgent': '#b5838d', 'important-not-urgent': '#6d8b74', 'not-important-urgent': '#d9a066', 'not-important-not-urgent': '#9ca3af' },
  dusk: { 'important-urgent': '#e85d75', 'important-not-urgent': '#3d5a80', 'not-important-urgent': '#ee964b', 'not-important-not-urgent': '#8d99ae' },
}

const META: Record<WidgetKind, { title: string; icon: typeof ListTodo; view: string }> = {
  tasks: { title: '任务', icon: ListTodo, view: 'today' },
  calendar: { title: '日历', icon: CalendarDays, view: 'calendar' },
  quadrant: { title: '四象限', icon: LayoutGrid, view: 'quadrant' },
  habits: { title: '习惯', icon: Flame, view: 'habits' },
  countdown: { title: '倒数纪念日', icon: Timer, view: 'today' },
  assistant: { title: 'AI 助手', icon: Bot, view: 'assistant' },
}

function shortDue(dueAt: string | null, overdue: boolean, today: string): string {
  if (!dueAt) return ''
  const date = new Date(dueAt)
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  if (key === today) return overdue ? `逾 ${date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  return `${date.getMonth() + 1}/${date.getDate()}`
}

function daysUntil(dueAt: string, today: string): number {
  const target = startOfDay(new Date(dueAt)).getTime()
  const base = startOfDay(new Date(`${today}T00:00:00`)).getTime()
  return Math.ceil((target - base) / 86_400_000)
}

function Section({ kind, children, onOpen, tools, onOrder, onPin, pinned, first, last }: {
  kind: WidgetKind; children: ReactNode; onOpen: (kind: WidgetKind) => void; tools?: ReactNode
  onOrder?: (kind: WidgetKind, direction: -1 | 1) => void
  onPin?: (kind: WidgetKind) => void
  pinned?: boolean; first?: boolean; last?: boolean
}) {
  const meta = META[kind]
  const Icon = meta.icon
  return <section className={`widget-section${pinned ? ' pinned' : ''}`}>
    <header>
      <button className="widget-section-title" onClick={() => onOpen(kind)} title={`打开${meta.title}`}>
        <Icon size={10} /> {meta.title}
      </button>
      <div className="widget-section-tools">
        {tools}
        <span className="widget-section-actions">
          <button className="widget-section-icon" disabled={first} onClick={() => onOrder?.(kind, -1)} aria-label={`上移${META[kind].title}`} title="上移"><ArrowUp size={9} /></button>
          <button className="widget-section-icon" disabled={last} onClick={() => onOrder?.(kind, 1)} aria-label={`下移${META[kind].title}`} title="下移"><ArrowDown size={9} /></button>
          <button className={`widget-section-icon${pinned ? ' active' : ''}`} onClick={() => onPin?.(kind)} aria-label={`${pinned ? '取消置顶' : '置顶'}${META[kind].title}`} title={pinned ? '取消置顶' : '置顶'}><Pin size={9} /></button>
        </span>
        <button className="widget-section-open" onClick={() => onOpen(kind)} aria-label={`打开${META[kind].title}`}>↗</button>
      </div>
    </header>
    <div className="widget-section-body">{children}</div>
  </section>
}

export function WidgetWindow() {
  const [data, setData] = useState<WidgetData | null>(null)
  const [todayOnly, setTodayOnly] = useState(() => localStorage.getItem('focusnotes.widget.todayOnly') === 'true')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [syncStatus, setSyncStatus] = useState('')
  const [syncing, setSyncing] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const material = data?.appearance.material === 'classic' ? 'classic' : 'liquid'

  useEffect(() => {
    const api = window.focusDesktop?.widget
    let alive = true
    let displayedDay: string | undefined
    const receive = (value: WidgetData) => {
      if (!alive) return
      displayedDay = value.today
      setData(value)
    }
    const refresh = () => { void api?.read().then(receive).catch(() => undefined) }
    const off = api?.onData(receive)
    refresh()
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(() => {
      if (dateKey(new Date()) !== displayedDay) refresh()
    }, 30_000)
    return () => {
      alive = false
      off?.()
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('focusnotes.widget.todayOnly', String(todayOnly))
  }, [todayOnly])

  useEffect(() => window.focusDesktop?.widget.onSyncStatus?.((status) => {
    setSyncStatus(status)
    setSyncing(false)
  }), [])

  useEffect(() => {
    if (!syncStatus || syncing) return
    const timeout = window.setTimeout(() => setSyncStatus(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [syncStatus, syncing])

  useEffect(() => {
    if (!menuOpen) return
    menuRef.current?.querySelector<HTMLButtonElement>('.widget-menu button:enabled')?.focus()
    const close = () => setMenuOpen(false)
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('blur', close)
    }
  }, [menuOpen])

  useEffect(() => {
    const appearance = data?.appearance
    document.documentElement.dataset.motion = resolveMotion(appearance?.motion)
    const root = document.documentElement
    root.style.setProperty('--app-font', appearance?.fontFamily || '')
    root.style.setProperty('--w-scale', String((appearance?.fontSize || 100) / 100))
    root.style.setProperty('--w-density', `${appearance?.opacity ?? 100}%`)
    root.style.setProperty('--w-glass-transparency', `${appearance?.glassTransparency ?? 28}%`)
    root.style.setProperty('--w-glass-strength', String((appearance?.glassStrength ?? 50) / 100))
    // 主题令牌同步到小部件：root 属性 + --palette-* 变量与 settings.css 的映射一致。
    if (appearance?.palette) applyPalette(appearance.palette, root)
    else clearPalette(root)
  }, [data?.appearance])

  const pinned = (data?.appearance as { pinnedWidget?: WidgetKind | null } | undefined)?.pinnedWidget ?? null
  const kinds = useMemo(() => {
    const base = data?.widgets?.length ? [...data.widgets] : (['tasks'] as WidgetKind[])
    return pinned && base.includes(pinned) ? [pinned, ...base.filter((item) => item !== pinned)] : base
  }, [data, pinned])
  const order = async (kind: WidgetKind, direction: -1 | 1) => {
    const result = await window.focusDesktop?.widget.order?.({ kind, direction })
    if (!result?.ok && result?.error) setMessage(result.error)
  }
  const togglePin = async (kind: WidgetKind) => {
    const result = await window.focusDesktop?.widget.pin?.(kind)
    if (result?.ok) setMessage(result.pinnedWidget === kind ? `已置顶 ${META[kind].title}` : `已取消置顶 ${META[kind].title}`)
    else setMessage('置顶失败')
  }

  // 模块数量变化时调整窗口高度：单模块保持紧凑，多模块增高但始终小于完整窗口。
  useEffect(() => {
    const height = Math.min(560, Math.max(246, 150 + kinds.length * 88))
    window.focusDesktop?.widget.resize?.(260, height)
  }, [kinds.length])

  const openView = useCallback((kind: WidgetKind) => window.focusDesktop?.widget.openMain(META[kind].view), [])

  const add = useCallback(async () => {
    const clean = title.trim()
    if (!clean || busy) return
    setBusy(true)
    try {
      const result = await window.focusDesktop?.widget.add(clean, todayOnly)
      if (result?.ok) { setTitle(''); setMessage('') }
      else setMessage(result?.error ?? '添加失败')
    } catch {
      setMessage('添加失败')
    } finally {
      setBusy(false)
    }
  }, [title, busy, todayOnly])

  const toggle = useCallback(async (id: string) => {
    try { await window.focusDesktop?.widget.toggle(id) } catch { setMessage('同步失败') }
  }, [])

  const toggleHabit = useCallback(async (habitId: string, day: string) => {
    try { await window.focusDesktop?.widget.toggleHabit(habitId, day) } catch { setMessage('同步失败') }
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 2000)
    return () => window.clearTimeout(timer)
  }, [message])

  const motto = data?.appearance.motto?.trim() || 'Every Second Counts'

  useEffect(() => {
    const clickThrough = Boolean(data?.appearance.clickThrough)
    if (!clickThrough) {
      window.focusDesktop?.setIgnoreMouseEvents(false)
      return
    }
    const interactive = (target: EventTarget | null) => target instanceof Element
      && Boolean(target.closest('button, input, textarea, select, a, [role="button"], [data-interactive]'))
    const onMove = (event: MouseEvent) => {
      const ignore = menuOpen ? false : widgetMouseThrough(clickThrough, interactive(event.target))
      window.focusDesktop?.setIgnoreMouseEvents(ignore, true)
    }
    const onLeave = () => window.focusDesktop?.setIgnoreMouseEvents(true, true)
    window.focusDesktop?.setIgnoreMouseEvents(menuOpen ? false : true, true)
    window.addEventListener('mousemove', onMove)
    document.addEventListener('mouseleave', onLeave)
    return () => {
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseleave', onLeave)
      window.focusDesktop?.setIgnoreMouseEvents(false)
    }
  }, [data?.appearance.clickThrough, menuOpen])

  const todayDate = useMemo(() => (data ? startOfDay(new Date(`${data.today}T00:00:00`)) : startOfDay(new Date())), [data])

  const locked = Boolean(data?.appearance.locked)
  const LockIcon = locked ? LockOpen : Lock
  const dismissMenu = () => {
    setMenuOpen(false)
    triggerRef.current?.focus()
  }

  const sync = () => {
    dismissMenu()
    const request = window.focusDesktop?.widget.command
    if (!request) return
    setSyncing(true)
    setSyncStatus('正在同步…')
    request('sync')
  }

  return <div className="widget-window" data-material={material}>
    <header className="widget-grip">
      <span className="widget-motto" title={motto}>{motto}</span>
      <div className="widget-menu-anchor" ref={menuRef} data-interactive onKeyDown={(event) => {
        if (!menuOpen) return
        if (event.key === 'Escape') {
          event.preventDefault()
          dismissMenu()
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.widget-menu button:enabled'))
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : event.key === 'ArrowDown' ? (index + 1) % buttons.length
          : index <= 0 ? buttons.length - 1 : index - 1
        event.preventDefault()
        buttons[next]?.focus()
      }} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
      }}>
        <button type="button" className="widget-menu-trigger" ref={triggerRef}
          onClick={() => setMenuOpen((open) => !open)} aria-label="小部件操作"
          aria-expanded={menuOpen} aria-controls="widget-commands">
          <Ellipsis size={16} aria-hidden="true" />
        </button>
        <div className="widget-menu" id="widget-commands" role="group" aria-label="小部件操作" hidden={!menuOpen}>
          <button type="button" onClick={sync} disabled={syncing}><RefreshCw size={14} aria-hidden="true" />同步</button>
          <button type="button" onClick={() => { dismissMenu(); window.focusDesktop?.widget.command?.('palette') }} title="切换主题">
            <Palette size={14} aria-hidden="true" />主题
          </button>
          <button type="button" onClick={() => { dismissMenu(); window.focusDesktop?.widget.command?.('settings') }}>
            <Settings2 size={14} aria-hidden="true" />选项
          </button>
          <button type="button" disabled={!data} onClick={() => { dismissMenu(); window.focusDesktop?.widget.command?.('toggle-lock') }}>
            <LockIcon size={14} aria-hidden="true" />{locked ? '解锁' : '锁定'}
          </button>
          <button type="button" onClick={() => { dismissMenu(); window.focusDesktop?.widget.close() }}>
            <Power size={14} aria-hidden="true" />关闭
          </button>
        </div>
      </div>
    </header>

    <div className="widget-scroll">
      {data?.completion && <div className="widget-completion-bar">
        <span className="widget-completion-total">今日完成 <strong>{data.completion.total}</strong></span>
        <div className="widget-completion-detail">
          <span>待办 <b>{data.completion.tasks}</b></span>
          <span>习惯 <b>{data.completion.habits}</b></span>
          <span>番茄 <b>{data.completion.pomodoros}</b></span>
        </div>
      </div>}
      {kinds.map((kind, index) => {
        if (kind === 'tasks') {
          const items = (todayOnly ? data?.todayItems : data?.items) ?? []
          return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1} tools={
            <div className="widget-task-filter" role="group" aria-label="任务范围">
              <button type="button" aria-pressed={!todayOnly} onClick={() => setTodayOnly(false)}>全部</button>
              <button type="button" aria-pressed={todayOnly} onClick={() => setTodayOnly(true)}>今天</button>
            </div>
          }>
            {items.length ? items.slice(0, 4).map((item) => (
              <div key={item.id} className="widget-task">
                <button className="widget-check" onClick={() => void toggle(item.id)} aria-label={`完成 ${item.title}`}><Check size={8} strokeWidth={3} /></button>
                <span className="widget-task-title" title={item.title}>{item.title}</span>
                <span className={`widget-task-time${item.overdue ? ' overdue' : ''}`}>{shortDue(item.dueAt, item.overdue, data?.today ?? dateKey(todayDate))}</span>
              </div>
            )) : <p className="widget-empty">{todayOnly ? '今天暂无待办' : '暂无任务'}</p>}
            <div className="widget-composer">
              <input value={title} placeholder={todayOnly ? undefined : '添加任务…'}
                aria-label={todayOnly ? '添加今天的任务' : '添加任务'} onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') void add() }} />
              <button onClick={() => void add()} disabled={busy || !title.trim()} aria-label="添加">
                <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </Section>
        }

        if (kind === 'calendar') return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
          <div className="widget-agenda">
            {Array.from({ length: 4 }, (_, index) => {
              const day = addDays(todayDate, index)
              const key = dateKey(day)
              const count = data?.agendaCounts?.[key] ?? 0
              return <div key={key} className={`widget-agenda-row${index === 0 ? ' today' : ''}`}>
                <span>{index === 0 ? '今天' : `${day.getMonth() + 1}/${day.getDate()}`}</span>
                <strong>{count ? `${count} 项` : '空闲'}</strong>
              </div>
            })}
          </div>
        </Section>

        if (kind === 'quadrant') return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
          <div className="widget-quadrants">
            {QUADRANT_GRID_ORDER.map((quadrant) => {
              const Icon = QUADRANT_ICONS[quadrant]
              const count = data?.quadrantCounts?.[quadrant] ?? 0
              const meta = QUADRANTS[quadrant]
              const palette = QUADRANT_PALETTES[data?.appearance.quadrantPalette ?? 'white']
              const color = palette?.[quadrant]
              return <div key={quadrant} className="widget-quadrant" role="img" aria-label={`${meta.label}，${count} 项`} title={meta.label}>
                <Icon size={19} color={color} aria-hidden="true" focusable="false" />
                <strong style={{ color }}>{count}</strong>
              </div>
            })}
          </div>
        </Section>

        if (kind === 'habits') {
          const habits = (data?.habits ?? []).filter((habit: Habit) => !habit.archived).slice(0, 3)
          return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
            {habits.length ? habits.map((habit) => {
              const raw = data?.habitLogs[habit.id] ?? {}
              const logs = Array.isArray(raw) ? raw.filter((day: string) => day === data?.today) : raw
              const count = habitDayCount(data?.habitLogs ?? {}, habit.id, data?.today ?? '')
              const done = count >= Math.max(1, habit.goal)
              const scheduled = isHabitScheduled(habit, todayDate)
              return <div key={habit.id} className="widget-habit">
                <span>{habit.name}</span>
                <span className="widget-habit-streak">{habitStreak(habit, logs, todayDate)}天</span>
                <button className={`habit-check${done ? ' done' : ''}`} disabled={!scheduled}
                  onClick={() => void toggleHabit(habit.id, data?.today ?? '')}
                  title={`今日 ${count}/${Math.max(1, habit.goal)}`}
                >{done ? '✓' : scheduled ? (habit.goal > 1 ? `${count}/${habit.goal}` : '打卡') : '休'}</button>
              </div>
            }) : <p className="widget-empty">暂无习惯</p>}
          </Section>
        }

        if (kind === 'countdown') return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
          {(data?.countdowns ?? []).length ? (data?.countdowns ?? []).map((item) => {
            const days = daysUntil(item.dueAt, data?.today ?? '')
            return <div key={item.id} className="widget-countdown">
              <strong>{days >= 0 ? days : Math.abs(days)}</strong>
              <span className="widget-countdown-unit">{days >= 0 ? '天后' : '天前'}</span>
              <span className="widget-countdown-title" title={item.title}>{item.title}</span>
            </div>
          }) : <p className="widget-empty">给任务加「纪念日」标签</p>}
        </Section>

        if (kind === 'assistant') return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
          <p className="widget-assistant">今天想先做什么？让我帮你排优先级。</p>
          <button className="widget-assistant-btn" onClick={() => openView('assistant')}>问问助手 →</button>
        </Section>

        return null
      })}
    </div>
    {message && <p className="widget-message" role="alert">{message}</p>}
    {syncStatus && !message && <p className="widget-message" role="status">{syncStatus}</p>}
  </div>
}
