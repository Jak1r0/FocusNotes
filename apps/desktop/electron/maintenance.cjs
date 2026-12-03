const path = require('node:path')

const normalize = (value) => String(value).replace(/\\/g, '/')

/** Electron 在 Windows 上用整串命令比较登录项，读写必须用同一组参数。 */
function loginItemArgs() {
  return ['--hidden']
}

function loginItemReadOptions(args) {
  return { args: Array.from(args ?? []) }
}

/** 正式版数据固定在 Roaming，覆盖安装时 NSIS 只删安装目录，不会碰这里。 */
function resolveDesktopDataDir({ packaged, appData, installDir, devDir }) {
  if (!packaged) return normalize(devDir)
  return normalize(path.join(appData, 'FocusNotes', 'FocusNotesData'))
}

function toDataDir(candidate) {
  if (!candidate) return null
  const clean = normalize(candidate).replace(/\/$/, '')
  return clean.endsWith('/FocusNotesData') ? clean : normalize(path.join(clean, 'FocusNotesData'))
}

/** 旧安装目录候选：当前安装目录、注册表记录的目录、默认安装目录。 */
function defaultInstallDir(localAppData) {
  return normalize(path.join(localAppData, 'Programs', 'FocusNotes'))
}

function legacyDataDirs({ target, installDir, registered, defaultInstallDir }) {
  const normalizedTarget = toDataDir(target)
  const seen = new Set()
  return [installDir, registered, defaultInstallDir]
    .map(toDataDir)
    .filter((dir) => dir && dir !== normalizedTarget && !seen.has(dir) && (seen.add(dir), true))
}

/** 只复制不覆盖：目标存在时把旧文件另存为带时间戳的备份。 */
function migrationTarget(dest, sourceExists, destExists, stamp) {
  if (!sourceExists) return null
  return destExists ? `${dest}.migrated-${stamp}` : dest
}

/**
 * 从 widget-state.json 解析小部件启用状态。
 * 只有明确的布尔值才作为权威；缺少字段（旧版文件）返回 undefined，
 * 让渲染进程用自己的 localStorage/preferences 值补齐后再写回。
 */
function normalizeWidgetEnabled(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.widgetEnabled !== 'boolean') return undefined
  return raw.widgetEnabled
}

/** 组装写入 widget-state.json 的载荷；没有权威值时保留旧文件结构，不擅自开启小部件。 */
function widgetStatePayload({ displayMode, positions, lastDisplayId, widgetEnabled }) {
  const payload = { displayMode, positions, lastDisplayId }
  if (typeof widgetEnabled === 'boolean') payload.widgetEnabled = widgetEnabled
  return payload
}

module.exports = {
  loginItemArgs,
  loginItemReadOptions,
  resolveDesktopDataDir,
  defaultInstallDir,
  legacyDataDirs,
  migrationTarget,
  normalizeWidgetEnabled,
  widgetStatePayload,
}
