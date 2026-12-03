import type { HabitLog, HabitLogMap, Memo, TodoItem, WidgetPreset, WorkspaceExtras } from './types'
import { MAX_WIDGET_PRESETS, MAX_WIDGET_PRESET_TOMBSTONES, habitCount, normalizeExtras } from './workspace'
import { normalizeMemos } from './memo'
import { mergeSyncedTodos } from './sync'

export const SYNC_PAYLOAD_VERSION = 1

/** 递归按 key 排序，生成与属性插入顺序无关的规范化值。 */
function stableValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(stableValue)
  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const key of Object.keys(source).sort()) {
    if (source[key] === undefined) continue
    result[key] = stableValue(source[key])
  }
  return result
}

/** FNV-1a 32 位散列（Math.imul 避免精度问题，Hermes 可用）。 */
function fnv1a32(text: string, seed: number): number {
  let hash = seed >>> 0
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/**
 * 生成同步内容的稳定指纹，仅用于跳过「内容未变」的推送。
 * - 排除 syncedAt：每次打包都会更新，纳入会导致永远不相等；
 * - 其余字段全部纳入（含派生 streak），宁可多推一次也不漏推；
 * - 键顺序无关、数组顺序保留。
 */
export function syncContentHash(payload: SyncPayload): string {
  const normalized = stableValue({ todos: payload.todos, extras: payload.extras })
  const json = JSON.stringify(normalized)
  const first = fnv1a32(json, 0x811c9dc5).toString(16).padStart(8, '0')
  const second = fnv1a32(json, 0x9e3779b9).toString(16).padStart(8, '0')
  return first + second
}

/** 一次同步的完整数据快照：待办 + 工作区附属数据（含备忘录）。 */
export interface SyncPayload {
  version: number
  syncedAt: string
  todos: TodoItem[]
  extras: WorkspaceExtras
}

/** 把本地状态打包成可上传的同步载荷。 */
export function buildSyncPayload(todos: readonly TodoItem[], extras: WorkspaceExtras, syncedAt = new Date()): SyncPayload {
  return {
    version: SYNC_PAYLOAD_VERSION,
    syncedAt: syncedAt.toISOString(),
    todos: [...todos],
    extras,
  }
}

function mergeById<T extends { id: string }>(local: readonly T[], remote: readonly T[]): T[] {
  const map = new Map<string, T>()
  for (const item of local) map.set(item.id, item)
  for (const item of remote) {
    const current = map.get(item.id)
    if (!current) { map.set(item.id, item); continue }
    // 两端都有时才比较版本；无版本字段的实体以远端为准（与既有行为一致）。
    const localRev = (current as { revision?: number }).revision
    const remoteRev = (item as { revision?: number }).revision
    if (typeof localRev === 'number' && typeof remoteRev === 'number') {
      if (remoteRev > localRev) map.set(item.id, item)
      else if (remoteRev === localRev) {
        const localAt = Date.parse((current as { updatedAt?: string }).updatedAt ?? '')
        const remoteAt = Date.parse((item as { updatedAt?: string }).updatedAt ?? '')
        if (Number.isFinite(remoteAt) && (!Number.isFinite(localAt) || remoteAt > localAt)) map.set(item.id, item)
      }
    } else {
      map.set(item.id, item)
    }
  }
  return [...map.values()]
}

function mergeMemos(local: readonly Memo[], remote: readonly Memo[]): Memo[] {
  return normalizeMemos(mergeById(local, remote))
}

/** 预设时间戳：优先 updatedAt，旧数据回退 savedAt。 */
function presetStamp(preset: WidgetPreset): number {
  const updated = Date.parse(preset.updatedAt ?? '')
  if (Number.isFinite(updated)) return updated
  const saved = Date.parse(preset.savedAt ?? '')
  return Number.isFinite(saved) ? saved : 0
}

/**
 * 合并小部件预设：先按 id 取较新的一份，再应用删除墓碑与同名去重。
 * - 墓碑 id 取较新的一方，所以一端删除后另一端不会把它并集复活；
 * - 同名只保留最近更新的一个，云端堆积的同名历史数据会被清掉；
 * - 可用预设最多 8 个，墓碑单独最多保留 16 个用于继续传播删除。
 */
export function mergeWidgetPresets(local: readonly WidgetPreset[], remote: readonly WidgetPreset[]): WidgetPreset[] {
  const byId = new Map<string, WidgetPreset>()
  for (const preset of [...local, ...remote]) {
    if (!preset || typeof preset.id !== 'string' || !preset.id) continue
    const current = byId.get(preset.id)
    if (!current || presetStamp(preset) >= presetStamp(current)) byId.set(preset.id, preset)
  }
  const deletedAt = new Map<string, number>()
  for (const preset of byId.values()) {
    if (preset.deleted !== true || !preset.name) continue
    deletedAt.set(preset.name, Math.max(deletedAt.get(preset.name) ?? 0, presetStamp(preset)))
  }
  const live: WidgetPreset[] = []
  const tombstones: WidgetPreset[] = []
  for (const preset of byId.values()) {
    if (preset.deleted === true) { tombstones.push(preset); continue }
    const removedAt = preset.name ? deletedAt.get(preset.name) : undefined
    if (removedAt !== undefined && presetStamp(preset) <= removedAt) continue
    live.push(preset)
  }
  const byName = new Map<string, WidgetPreset>()
  for (const preset of live) {
    const current = byName.get(preset.name)
    if (!current || presetStamp(preset) > presetStamp(current)) byName.set(preset.name, preset)
  }
  const kept = [...byName.values()].sort((a, b) => presetStamp(b) - presetStamp(a)).slice(0, MAX_WIDGET_PRESETS)
  const keptTombstones = tombstones.sort((a, b) => presetStamp(b) - presetStamp(a)).slice(0, MAX_WIDGET_PRESET_TOMBSTONES)
  return [...kept, ...keptTombstones]
}

/**
 * 合并本地与远端的同步载荷。
 * 待办按 revision/updatedAt 取新；附属数据按 id 取并集，打卡日志取并集；
 * 界面设置（偏好与小部件栏位）按载荷时间戳整体取较新的一方；
 * 小部件预设按墓碑 + 同名去重合并，让删除也能同步。
 */
export function mergeSyncPayload(local: SyncPayload, remote: SyncPayload): SyncPayload {
  const localExtras = normalizeExtras(local.extras)
  const remoteExtras = normalizeExtras(remote.extras)

  // 设置类数据不能取并集：并集会复活已删除的栏位，固定取远端又会让本地改动上传不出去。
  // 时间戳取自 settingsUpdatedAt（偏好/栏位真正被改动时打点）；旧数据没有该字段时按 0 处理，
  // 并列保留本地，这样升级后第一次拉取不会把本地设置直接覆盖掉。
  const localSettingsAt = Date.parse(localExtras.settingsUpdatedAt ?? '')
  const remoteSettingsAt = Date.parse(remoteExtras.settingsUpdatedAt ?? '')
  const hasLocalStamp = Number.isFinite(localSettingsAt)
  const hasRemoteStamp = Number.isFinite(remoteSettingsAt)
  // 旧载荷没有时间戳（0.2.6 之前）：一端栏位更多时以它为准，升级后第一次拉取就能拿到
  // 另一台设备已添加的小部件栏；两端栏位一样多时仍保留本地。
  const legacyRicherRemote = !hasLocalStamp && !hasRemoteStamp
    && remoteExtras.widgets.length > localExtras.widgets.length
  const useRemoteSettings = legacyRicherRemote
    || (hasRemoteStamp && (!hasLocalStamp || remoteSettingsAt > localSettingsAt))
  const settings = useRemoteSettings ? remoteExtras : localExtras

  const habitLogs: HabitLogMap = {}
  const habitIds = new Set([...Object.keys(localExtras.habitLogs), ...Object.keys(remoteExtras.habitLogs)])
  for (const habitId of habitIds) {
    const localDays = localExtras.habitLogs[habitId] ?? {}
    const remoteDays = remoteExtras.habitLogs[habitId] ?? {}
    const days = new Set([...Object.keys(localDays), ...Object.keys(remoteDays)])
    const merged: HabitLog = {}
    // 同一天两端都有记录时取较大次数，避免一端覆盖另一端的多次打卡。
    for (const day of days) {
      const count = Math.max(habitCount(localDays, day), habitCount(remoteDays, day))
      if (count > 0) merged[day] = count
    }
    habitLogs[habitId] = merged
  }

  const mergedExtras: WorkspaceExtras = {
    version: Math.max(localExtras.version, remoteExtras.version),
    lists: mergeById(localExtras.lists, remoteExtras.lists),
    habits: mergeById(localExtras.habits, remoteExtras.habits),
    habitLogs,
    focusSessions: mergeById(localExtras.focusSessions, remoteExtras.focusSessions),
    memos: mergeMemos(localExtras.memos, remoteExtras.memos),
    preferences: settings.preferences,
    widgets: [...settings.widgets],
    widgetPresets: mergeWidgetPresets(localExtras.widgetPresets, remoteExtras.widgetPresets),
    // 设置时间戳跟随胜出的一方，合并结果重新落盘后才能继续参与下一次比较。
    settingsUpdatedAt: settings.settingsUpdatedAt,
  }

  return {
    version: Math.max(local.version, remote.version),
    // 取两端较晚的时间，保证合并是纯函数（同输入必同输出，便于测试与幂等）。
    syncedAt: local.syncedAt > remote.syncedAt ? local.syncedAt : remote.syncedAt,
    todos: mergeSyncedTodos([...local.todos], [...remote.todos]),
    extras: mergedExtras,
  }
}

/** 把任意来源的 JSON 解析成同步载荷；结构不合法返回 null。 */
export function parseSyncPayload(value: unknown): SyncPayload | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.todos)) return null
  return {
    version: typeof record.version === 'number' ? record.version : SYNC_PAYLOAD_VERSION,
    syncedAt: typeof record.syncedAt === 'string' ? record.syncedAt : new Date(0).toISOString(),
    todos: record.todos as TodoItem[],
    extras: normalizeExtras(record.extras),
  }
}
