import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Bot, CalendarDays, Check, Flame, LayoutGrid, ListTodo, Lock, MoreHorizontal, Pin, Plus, RefreshCw, Settings2, Timer, Unlock, X } from 'lucide-react'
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

function Section({ kind, children, onOpen, onOrder, onPin, pinned, first, last }: {
  kind: WidgetKind; children: ReactNode; onOpen: (kind: WidgetKind) => void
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
      <span className="widget-section-actions">
        <button className="widget-section-icon" disabled={first} onClick={() => onOrder?.(kind, -1)} aria-label={`上移${meta.title}`} title="上移"><ArrowUp size={9} /></button>
        <button className="widget-section-icon" disabled={last} onClick={() => onOrder?.(kind, 1)} aria-label={`下移${meta.title}`} title="下移"><ArrowDown size={9} /></button>
        <button className={`widget-section-icon${pinned ? ' active' : ''}`} onClick={() => onPin?.(kind)} aria-label={`${pinned ? '取消置顶' : '置顶'}${meta.title}`} title={pinned ? '取消置顶' : '置顶'}><Pin size={9} /></button>
        <button className="widget-section-open" onClick={() => onOpen(kind)} aria-label={`打开${meta.title}`}>↗</button>
      </span>
    </header>
    <div className="widget-section-body">{children}</div>
  </section>
}

export function WidgetWindow() {
  const [data, setData] = useState<WidgetData | null>(null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [locked, setLocked] = useState(Boolean(data?.appearance.locked))
  const material = data?.appearance.material === 'classic' ? 'classic' : 'liquid'

  useEffect(() => {
    const off = window.focusDesktop?.widget.onData(setData)
    window.focusDesktop?.widget.read().then(setData).catch(() => undefined)
    return off
  }, [])

  useEffect(() => {
    const appearance = data?.appearance
    document.documentElement.dataset.motion = resolveMotion(appearance?.motion)
    const root = document.documentElement
    root.style.setProperty('--app-font', appearance?.fontFamily || '')
    root.style.setProperty('--w-scale', String((appearance?.fontSize || 100) / 100))
    root.style.setProperty('--w-density', `${appearance?.opacity ?? 100}%`)
    root.style.setProperty('--w-glass-transparency', `${appearance?.glassTransparency ?? 28}%`)
    root.style.setProperty('--w-glass-strength', String((appearance?.glassStrength ?? 50) / 100))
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
    const height = Math.min(560, Math.max(216, 120 + kinds.length * 88))
    window.focusDesktop?.widget.resize?.(260, height)
  }, [kinds.length])

  const openView = useCallback((kind: WidgetKind) => window.focusDesktop?.widget.openMain(META[kind].view), [])

  const add = useCallback(async () => {
    const clean = title.trim()
    if (!clean || busy) return
    setBusy(true)
    try {
      const result = await window.focusDesktop?.widget.add(clean)
      if (result?.ok) { setTitle(''); setMessage('') }
      else setMessage(result?.error ?? '添加失败')
    } catch {
      setMessage('添加失败')
    } finally {
      setBusy(false)
    }
  }, [title, busy])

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

  return <div className="widget-window" data-material={material}>
    <header className="widget-grip">
      <span className="widget-motto" title={motto}>{motto}</span>
      <button className="widget-more" onClick={() => setMenuOpen((value) => !value)} aria-label="小部件菜单" aria-expanded={menuOpen}><MoreHorizontal size={12} /></button>
      {menuOpen && <div className="widget-menu" role="menu">
        <button role="menuitem" onClick={() => { setMenuOpen(false); void window.focusDesktop?.widget.sync?.() }}><RefreshCw size={11} /> 同步</button>
        <button role="menuitem" onClick={() => { setMenuOpen(false); window.focusDesktop?.widget.openSettings?.() }}><Settings2 size={11} /> 选项</button>
        <button role="menuitem" onClick={() => { const next = !locked; setLocked(next); window.focusDesktop?.widget.setLocked?.(next); setMenuOpen(false) }}>{locked ? <Lock size={11} /> : <Unlock size={11} />} {locked ? '解锁' : '锁定'}</button>
        <button role="menuitem" onClick={() => window.focusDesktop?.widget.close()}><X size={11} /> 关闭</button>
      </div>}
    </header>

    <div className="widget-scroll">
      {data?.completion && <div className="widget-completion-bar">
        <span>今日完成 <strong>{data.completion.total}</strong></span>
        <small>待办 {data.completion.tasks} · 习惯 {data.completion.habits} · 番茄 {data.completion.pomodoros}</small>
      </div>}
      {kinds.map((kind, index) => {
        if (kind === 'tasks') return <Section key={kind} kind={kind} onOpen={openView} onOrder={(kind, direction) => void order(kind, direction)} onPin={(kind) => void togglePin(kind)} pinned={pinned === kind} first={index === 0} last={index === kinds.length - 1}>
          {data?.items.length ? data.items.slice(0, 4).map((item) => (
            <div key={item.id} className="widget-task">
              <button className="widget-check" onClick={() => void toggle(item.id)} aria-label={`完成 ${item.title}`}><Check size={8} strokeWidth={3} /></button>
              <span className="widget-task-title" title={item.title}>{item.title}</span>
              <span className={`widget-task-time${item.overdue ? ' overdue' : ''}`}>{shortDue(item.dueAt, item.overdue, data.today)}</span>
            </div>
          )) : <p className="widget-empty">暂无任务</p>}
          <div className="widget-composer">
            <input value={title} placeholder="添加任务…" onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') void add() }} />
            <button onClick={() => void add()} disabled={busy || !title.trim()} aria-label="添加任务"><Plus size={11} /></button>
          </div>
        </Section>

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
  </div>
}
