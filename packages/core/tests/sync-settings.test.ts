import { describe, expect, it } from 'vitest'
import {
  assistantWorkspaceContext,
  buildSyncPayload,
  createDefaultExtras,
  MAX_WIDGET_PRESETS,
  mergeSyncPayload,
  mergeWidgetPresets,
  normalizeExtras,
  type FocusSession,
  type Habit,
  type Memo,
  type TodoItem,
  type TodoList,
  type WidgetPreset,
} from '../src/index'

function todo(patch: Partial<TodoItem> = {}): TodoItem {
  return {
    id: 't1', title: '任务', notes: '', dueAt: null, important: false, urgent: false,
    completed: false, completedAt: null, listId: 'inbox', tags: [],
    createdAt: '2026-11-19T00:00:00.000Z', updatedAt: '2026-11-19T00:00:00.000Z',
    revision: 1, deleted: false, ...patch,
  }
}

function habit(patch: Partial<Habit> = {}): Habit {
  return {
    id: 'h1', name: '晨读', emoji: '📚', color: 'blue', frequency: 'daily', goal: 1,
    unit: '次', startDate: '2026-11-01', persistence: 'forever', group: '', reminder: null,
    autoLog: false, archived: false, createdAt: '2026-11-01T00:00:00.000Z', streak: 0, bestStreak: 0,
    ...patch,
  }
}

function memo(patch: Partial<Memo> = {}): Memo {
  return {
    id: 'm1', title: '灵感', content: '记一段想法', pinned: false,
    createdAt: '2026-11-19T00:00:00.000Z', updatedAt: '2026-11-19T00:00:00.000Z',
    revision: 1, deleted: false, ...patch,
  }
}

function preset(patch: Partial<WidgetPreset> = {}): WidgetPreset {
  const base: WidgetPreset = {
    id: 'p1', name: '写作模式', displayMode: 'floating', motion: 'full',
    widget: createDefaultExtras().preferences.widget, savedAt: '2026-11-19T00:00:00.000Z',
  }
  return { ...base, ...patch }
}

describe('偏好与小部件栏位的同步', () => {
  it('远端设置更新时整体采用远端，不把已删除的栏位并集回来', () => {
    const local = createDefaultExtras()
    local.widgets = ['tasks']
    local.settingsUpdatedAt = '2026-11-19T00:00:00.000Z'
    local.preferences.ui.glassBackground = 'system'
    const remote = createDefaultExtras()
    remote.widgets = ['tasks', 'calendar', 'habits']
    remote.settingsUpdatedAt = '2026-11-20T00:00:00.000Z'
    remote.preferences.ui.glassBackground = 'image'
    remote.preferences.ui.backgroundImage = 'data:image/jpeg;base64,AAAA'

    const merged = mergeSyncPayload(
      buildSyncPayload([todo()], local, new Date('2026-11-21T00:00:00.000Z')),
      buildSyncPayload([todo()], remote, new Date('2026-11-20T00:00:00.000Z')),
    )
    expect(merged.extras.widgets).toEqual(['tasks', 'calendar', 'habits'])
    expect(merged.extras.preferences.ui.glassBackground).toBe('image')
    expect(merged.extras.preferences.ui.backgroundImage).toContain('data:image/jpeg')
  })

  it('本地设置更新时保留本地，上传后另一端才会拿到', () => {
    const local = createDefaultExtras()
    local.widgets = ['tasks', 'assistant']
    local.settingsUpdatedAt = '2026-11-21T00:00:00.000Z'
    const remote = createDefaultExtras()
    remote.widgets = ['tasks', 'calendar']
    remote.settingsUpdatedAt = '2026-11-20T00:00:00.000Z'

    const merged = mergeSyncPayload(
      buildSyncPayload([todo()], local, new Date('2026-11-21T01:00:00.000Z')),
      buildSyncPayload([todo()], remote, new Date('2026-11-20T00:00:00.000Z')),
    )
    expect(merged.extras.widgets).toEqual(['tasks', 'assistant'])
  })

  it('两端都没有时间戳并集时保留本地，避免升级后首次拉取覆盖本地设置', () => {
    const local = createDefaultExtras()
    local.widgets = ['tasks', 'habits']
    const remote = createDefaultExtras()
    remote.widgets = ['tasks', 'calendar']
    const merged = mergeSyncPayload(
      buildSyncPayload([todo()], local),
      buildSyncPayload([todo()], remote),
    )
    expect(merged.extras.widgets).toEqual(['tasks', 'habits'])
  })

  it('旧载荷没有时间戳时，栏位更多的一端胜出，升级后第一次拉取就能补齐小部件', () => {
    const local = createDefaultExtras()
    local.widgets = ['tasks']
    const remote = createDefaultExtras()
    remote.widgets = ['tasks', 'calendar', 'quadrant']
    remote.preferences.ui.glassBackground = 'image'
    const merged = mergeSyncPayload(
      buildSyncPayload([todo()], local),
      buildSyncPayload([todo()], remote),
    )
    expect(merged.extras.widgets).toEqual(['tasks', 'calendar', 'quadrant'])
    expect(merged.extras.preferences.ui.glassBackground).toBe('image')
  })

  it('normalizeExtras 保留时间戳与背景图，非法背景图会被丢弃', () => {
    const extras = normalizeExtras({
      ...createDefaultExtras(),
      settingsUpdatedAt: '2026-11-20T08:00:00.000Z',
      preferences: {
        ...createDefaultExtras().preferences,
        ui: { ...createDefaultExtras().preferences.ui, backgroundImage: 'data:image/jpeg;base64,AAAA' },
      },
    })
    expect(extras.settingsUpdatedAt).toBe('2026-11-20T08:00:00.000Z')
    expect(extras.preferences.ui.backgroundImage).toBe('data:image/jpeg;base64,AAAA')
    const broken = normalizeExtras({
      ...createDefaultExtras(),
      preferences: {
        ...createDefaultExtras().preferences,
        ui: { ...createDefaultExtras().preferences.ui, backgroundImage: 'https://example.com/a.png' },
      },
    })
    expect(broken.preferences.ui.backgroundImage).toBe('')
  })
})

describe('mergeWidgetPresets 墓碑与同名去重', () => {
  it('删除墓碑会压掉同名旧预设，并跟随同步传播', () => {
    const local = [preset({ id: 'p1', name: '写作模式', deleted: true, updatedAt: '2026-11-20T00:00:00.000Z' })]
    const remote = [preset({ id: 'p2', name: '写作模式', savedAt: '2026-11-19T00:00:00.000Z' })]
    const merged = mergeWidgetPresets(local, remote)
    expect(merged.filter((item) => !item.deleted)).toHaveLength(0)
    expect(merged.some((item) => item.id === 'p1' && item.deleted)).toBe(true)
  })

  it('删除之后新建的同名预设不会被旧墓碑吃掉', () => {
    const local = [preset({ id: 'p3', name: '写作模式', updatedAt: '2026-11-21T00:00:00.000Z' })]
    const remote = [preset({ id: 'p1', name: '写作模式', deleted: true, updatedAt: '2026-11-20T00:00:00.000Z' })]
    const merged = mergeWidgetPresets(local, remote)
    expect(merged.some((item) => item.id === 'p3' && !item.deleted)).toBe(true)
  })

  it('同名历史数据只保留最新一个，可用预设上限 8 个', () => {
    const local = Array.from({ length: 12 }, (_, index) => preset({
      id: `old-${index}`, name: '同款', savedAt: `2026-11-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
    }))
    const merged = mergeWidgetPresets(local, [])
    expect(merged).toHaveLength(1)
    expect(merged[0].id).toBe('old-11')

    const many = Array.from({ length: 12 }, (_, index) => preset({
      id: `mix-${index}`, name: `模式 ${index}`, savedAt: `2026-11-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
    }))
    expect(mergeWidgetPresets(many, [])).toHaveLength(MAX_WIDGET_PRESETS)
  })
})

describe('AI 助手完整工作区上下文', () => {
  const lists: TodoList[] = [{ id: 'work', name: '工作', color: 'blue' }]
  const habits = [habit({ bestStreak: 6 })]
  const habitLogs = { h1: { '2026-11-26': 1, '2026-11-25': 1, '2026-11-24': 1 } }
  const memos = [memo({ content: '周五前把季度复盘写完' })]
  const focusSessions: FocusSession[] = [
    { id: 'f1', startedAt: '2026-11-26T09:00:00.000Z', endedAt: '2026-11-26T09:25:00.000Z', seconds: 1500, mode: 'focus', taskId: null },
  ]

  it('已完成任务、习惯打卡、备忘录、清单和专注记录都进入上下文', () => {
    const context = assistantWorkspaceContext({
      todos: [
        todo({ id: 't1', title: '写周报' }),
        todo({ id: 't2', title: '整理会议纪要', completed: true, completedAt: '2026-11-26T02:00:00.000Z', notes: '已发给组长' }),
      ],
      habits, habitLogs, memos, lists, focusSessions,
    }, new Date(2026, 10, 26, 18, 0))

    expect(context).toContain('未完成待办 1 条')
    expect(context).toContain('已完成待办 1 条')
    expect(context).toContain('整理会议纪要')
    expect(context).toContain('完成于')
    expect(context).toContain('已发给组长')
    expect(context).toContain('晨读')
    expect(context).toContain('今天 1/1 次')
    expect(context).toContain('周五前把季度复盘写完')
    expect(context).toContain('工作')
    expect(context).toContain('累计专注 25 分钟')
    expect(context).not.toContain('undefined')
  })

  it('没有数据时也返回可读的占位说明', () => {
    const context = assistantWorkspaceContext({ todos: [] })
    expect(context).toContain('未完成待办：无。')
    expect(context).toContain('还没有创建习惯。')
    expect(context).toContain('还没有专注记录。')
  })
})
