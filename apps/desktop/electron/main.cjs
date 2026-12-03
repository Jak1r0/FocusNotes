const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, Notification, dialog, shell, net, screen, safeStorage } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const { execFile, execFileSync } = require('node:child_process')
const maintenance = require('./maintenance.cjs')
const { glassWallpaper } = require('./wallpaper.cjs')
const { initBackground, getBackground, setBackgroundMode, pickBackground, clearBackground, applyBackground } = require('./background.cjs')

const development = !app.isPackaged
const launchHidden = process.argv.includes('--hidden')
app.setName(development ? 'FocusNotes Dev' : 'FocusNotes')
app.setPath('userData', path.join(app.getPath('appData'), app.getName()))
app.setAppUserModelId(development ? 'com.focusnotes.desktop.dev' : 'com.focusnotes.desktop')

if (development) {
  app.on('browser-window-created', (_event, window) => {
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12' && !input.isAutoRepeat) {
        event.preventDefault()
        window.webContents.toggleDevTools()
      }
    })
  })
}

/* 只允许一个实例：第二个进程直接退出，并把已有窗口唤到前台。 */
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
    // 恢复被隐藏的小部件（例如用户从登录项再次启动时）。
    if (widgetShouldShow && widgetWindow && !widgetWindow.isDestroyed() && !widgetWindow.isVisible()) {
      widgetWindow.showInactive()
      if (widgetDisplayMode === 'desktop') startDesktopWatch()
    }
  })
}

let mainWindow = null
let widgetWindow = null
let widgetSettingsWindow = null
let tray = null
let isQuitting = false
let trayHintShown = false

/* ── 数据目录：优先放在安装位置，写不进去时回退 Roaming ───── */

let dataDir = ''
let dataDirFallback = false

function resolveDataDir() {
  if (!app.isPackaged) return path.join(__dirname, '..', 'data-dev')
  const candidate = maintenance.resolveDesktopDataDir({
    packaged: app.isPackaged,
    appData: app.getPath('appData'),
    installDir: path.dirname(app.getPath('exe')),
    devDir: path.join(__dirname, '..', 'data-dev'),
  })
  try {
    fs.mkdirSync(candidate, { recursive: true })
    const probe = path.join(candidate, '.write-probe')
    fs.writeFileSync(probe, String(Date.now()), 'utf8')
    fs.rmSync(probe, { force: true })
    return candidate
  } catch {
    dataDirFallback = true
    const fallback = path.join(app.getPath('temp'), 'FocusNotes', 'FocusNotesData')
    fs.mkdirSync(fallback, { recursive: true })
    return fallback
  }
}

/** 覆盖安装不会删 Roaming；这里只负责把旧安装目录里的数据搬过来。 */
function registeredInstallDirs() {
  if (process.platform !== 'win32') return []
  try {
    const output = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s'], {
      encoding: 'utf8', timeout: 3000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
    })
    const dirs = []
    let displayName = ''
    for (const line of output.split(/\r?\n/)) {
      const key = line.match(/^HKEY_CURRENT_USER\\\S+/)
      if (key) { displayName = ''; continue }
      const name = line.match(/DisplayName\s+REG_SZ\s+(.+)$/)
      if (name) displayName = name[1].trim()
      const location = line.match(/InstallLocation\s+REG_SZ\s+(.+)$/)
      if (location && /focusnotes/i.test(displayName)) dirs.push(location[1].trim())
    }
    return dirs
  } catch {
    return []
  }
}

function copyLegacyTree(source, target, stamp) {
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (entry.name.startsWith('.write-probe')) continue
    const from = path.join(source, entry.name)
    const to = path.join(target, entry.name)
    if (entry.isDirectory()) {
      copyLegacyTree(from, to, stamp)
      continue
    }
    const dest = maintenance.migrationTarget(to, true, fs.existsSync(to), stamp)
    if (!dest) continue
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(from, dest)
  }
}

function restoreLegacyDataDir() {
  if (!app.isPackaged) return
  try {
    const stamp = Date.now().toString(36)
    const regs = registeredInstallDirs()
    const localAppData = process.env.LOCALAPPDATA || path.join(path.dirname(app.getPath('appData')), 'Local')
    const candidates = maintenance.legacyDataDirs({
      target: dataDir,
      installDir: path.dirname(app.getPath('exe')),
      registered: regs[0] ?? '',
      defaultInstallDir: maintenance.defaultInstallDir(localAppData),
    })
    for (const source of candidates) {
      try {
        if (fs.existsSync(source)) copyLegacyTree(source, dataDir, stamp)
      } catch { /* 单个目录读取失败不影响启动 */ }
    }
  } catch { /* 迁移失败也必须允许应用正常启动 */ }
}

/* ── 记录档案：独立文件夹，一个档案一个 JSON ───────────────── */

const DEFAULT_PROFILE_ID = 'default'

function profileDir() { return path.join(dataDir, 'profiles') }
function metaPath() { return path.join(profileDir(), 'profiles.json') }

function ensureProfileDir() { fs.mkdirSync(profileDir(), { recursive: true }) }

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function writeJson(file, data) {
  ensureProfileDir()
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(tmp, file)
}

function profileDocs() {
  ensureProfileDir()
  return fs.readdirSync(profileDir())
    .filter((name) => name.endsWith('.json') && name !== 'profiles.json' && !name.startsWith('.'))
    .map((name) => readJson(path.join(profileDir(), name), null))
    .filter((doc) => doc && typeof doc.id === 'string' && Array.isArray(doc.todos))
}

function saveDoc(doc) { writeJson(path.join(profileDir(), `${doc.id}.json`), doc) }

const MAX_MEMO_LENGTH = 1_000_000

function uniqueName(base, docs) {
  const trimmed = String(base || '').trim().slice(0, 40) || '新记录'
  if (!docs.some((doc) => doc.name === trimmed)) return trimmed
  let index = 2
  while (docs.some((doc) => doc.name === `${trimmed} (${index})`)) index += 1
  return `${trimmed} (${index})`
}

function ensureProfiles() {
  let docs = profileDocs()
  if (!docs.length) {
    const now = new Date().toISOString()
    const doc = { id: DEFAULT_PROFILE_ID, name: '我的待办', createdAt: now, updatedAt: now, todos: [] }
    saveDoc(doc)
    docs = [doc]
  }
  const meta = readJson(metaPath(), {})
  if (!docs.some((doc) => doc.id === meta.activeId)) writeJson(metaPath(), { activeId: docs[0].id })
  return docs
}

function activeDoc() {
  const meta = readJson(metaPath(), {})
  return readProfileDoc(meta.activeId) || ensureProfiles()[0]
}

function readProfileDoc(id) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) return null
  const doc = readJson(path.join(profileDir(), `${id}.json`), null)
  return doc?.id === id && Array.isArray(doc.todos) ? doc : null
}

function setActive(id) { writeJson(metaPath(), { activeId: id }) }

function summary(doc) {
  const todos = doc.todos.filter((todo) => todo && !todo.deleted)
  return {
    id: doc.id,
    name: doc.name,
    count: todos.length,
    pending: todos.filter((todo) => !todo.completed).length,
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : '',
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : (doc.createdAt || ''),
  }
}

function payload() {
  const docs = ensureProfiles()
  const active = activeDoc()
  return {
    dir: profileDir(),
    fallback: dataDirFallback,
    activeId: active.id,
    activeName: active.name,
    profiles: docs.map(summary).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
  }
}

function normalizeTodos(value) {
  if (!Array.isArray(value)) return null
  return value
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string')
    .slice(0, 5000)
}

function newProfileId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

/* ── 到期提醒 ────────────────────────────────────────────── */

const reminder = { enabled: true, leadMinutes: 120, items: [] }
let firedMap = {}
let reminderTimer = null

function firedPath() { return path.join(dataDir, 'reminders.json') }

function migrateLegacyData() {
  try {
    const legacyRoot = path.join(app.getPath('appData'), 'FocusNotes')
    const legacyProfiles = path.join(legacyRoot, 'profiles')
    if (fs.existsSync(legacyProfiles) && !profileDocs().length) {
      ensureProfileDir()
      for (const name of fs.readdirSync(legacyProfiles)) {
        if (name.endsWith('.json')) fs.copyFileSync(path.join(legacyProfiles, name), path.join(profileDir(), name))
      }
    }
    const legacyFired = path.join(legacyRoot, 'reminders.json')
    if (fs.existsSync(legacyFired) && !fs.existsSync(firedPath())) fs.copyFileSync(legacyFired, firedPath())
  } catch { /* 迁移失败则从空档案开始 */ }
}

function loadFired() {
  const raw = readJson(firedPath(), {})
  firedMap = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

function pruneFired(now) {
  for (const key of Object.keys(firedMap)) {
    const stamp = Number(firedMap[key])
    if (!Number.isFinite(stamp) || now - stamp > 7 * 24 * 3600 * 1000) delete firedMap[key]
  }
}

function saveFired() {
  try { writeJson(firedPath(), firedMap) } catch { /* 忽略持久化失败，不影响提醒本身 */ }
}

function formatSpan(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000))
  if (minutes >= 1440) {
    const days = Math.floor(minutes / 1440)
    const hours = Math.round((minutes % 1440) / 60)
    return hours ? `${days} 天 ${hours} 小时` : `${days} 天`
  }
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`
  }
  return `${minutes} 分钟`
}

function showReminder(item, delta) {
  if (!Notification.isSupported()) return
  const due = new Date(Date.parse(item.dueAt))
  const time = `${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`
  const notification = new Notification({
    title: delta >= 0 ? `${item.title} · 还有 ${formatSpan(delta)}` : `${item.title} · 已逾期 ${formatSpan(-delta)}`,
    body: delta >= 0 ? `截止时间 ${time}，现在开始处理还来得及。` : `原定 ${time} 截止，点击查看并调整计划。`,
    silent: false,
  })
  notification.on('click', () => { showWindow() })
  notification.show()
}

function checkReminders() {
  if (!reminder.enabled) return
  const now = Date.now()
  const lead = Math.max(1, Number(reminder.leadMinutes) || 120) * 60000
  let dirty = false
  for (const item of reminder.items) {
    if (!item || item.completed || !item.dueAt) continue
    const due = Date.parse(item.dueAt)
    if (!Number.isFinite(due)) continue
    const delta = due - now
    if (delta > lead) continue
    if (delta < -3 * 24 * 3600 * 1000) continue
    const key = `${item.id}@${item.dueAt}`
    if (firedMap[key]) continue
    firedMap[key] = now
    dirty = true
    showReminder(item, delta)
  }
  if (dirty) { pruneFired(now); saveFired() }
}

/* ── 深色模式：跟随系统 / 日出日落（OpenWeatherMap）───────── */

const OWM_KEY = process.env.FOCUSNOTES_OPENWEATHER_API_KEY?.trim()
const SUN_REFRESH_MS = 30 * 60 * 1000
const theme = { mode: 'system', resolved: null, city: '', sun: null }
let sunTimer = null
let sunFetchedAt = 0

function sunCachePath() { return path.join(dataDir, 'theme.json') }

function pushTheme(error) {
  mainWindow?.webContents.send('theme:apply', {
    resolved: theme.resolved,
    mode: theme.mode,
    city: theme.city,
    sun: theme.sun,
    error: Boolean(error),
  })
}

async function fetchJson(url) {
  const response = await net.fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function locate() {
  const cache = readJson(sunCachePath(), null)
  if (cache && typeof cache.lat === 'number' && typeof cache.lon === 'number') return cache
  for (const url of ['https://ipapi.co/json/', 'https://get.geojs.io/v1/ip/geo.json']) {
    try {
      const geo = await fetchJson(url)
      const lat = Number(geo.latitude ?? geo.lat)
      const lon = Number(geo.longitude ?? geo.lon)
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const located = { lat, lon, city: String(geo.city || ''), fetchedAt: Date.now() }
        writeJson(sunCachePath(), located)
        return located
      }
    } catch { /* 换下一个定位源 */ }
  }
  throw new Error('定位失败')
}

async function refreshSun() {
  const geo = await locate()
  const data = await fetchJson(`https://api.openweathermap.org/data/2.5/weather?lat=${geo.lat}&lon=${geo.lon}&appid=${OWM_KEY}&units=metric`)
  const sunrise = Number(data.sys?.sunrise) * 1000
  const sunset = Number(data.sys?.sunset) * 1000
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset)) throw new Error('未返回日出日落数据')
  theme.city = geo.city || ''
  theme.sun = { sunrise, sunset }
  sunFetchedAt = Date.now()
  try { writeJson(sunCachePath(), { ...geo, sunrise, sunset, fetchedAt: sunFetchedAt }) } catch { /* 缓存失败不影响 */ }
}

function evaluateSun() {
  if (!theme.sun) return
  const now = Date.now()
  const resolved = (now < theme.sun.sunrise || now >= theme.sun.sunset) ? 'dark' : 'light'
  // 仅在结果真正变化时推送 IPC，避免 60s 定时器每分钟触发一次无谓的渲染。
  if (theme.resolved === resolved) return
  theme.resolved = resolved
  pushTheme(false)
}

function stopSunSchedule() {
  if (sunTimer) { clearInterval(sunTimer); sunTimer = null }
}

function startSunSchedule() {
  stopSunSchedule()
  const cached = readJson(sunCachePath(), null)
  theme.sun = null
  // 重置结果，保证切到「日出日落」模式时首次 evaluateSun 必定推送新的 mode。
  theme.resolved = null
  if (cached && Number.isFinite(Number(cached.sunrise)) && Number.isFinite(Number(cached.sunset))
    && localDay(new Date(Number(cached.sunrise))) === localDay(new Date())) {
    theme.city = String(cached.city || '')
    theme.sun = { sunrise: Number(cached.sunrise), sunset: Number(cached.sunset) }
    evaluateSun()
  }
  if (!OWM_KEY && !theme.sun) {
    pushTheme(true)
    return
  }
  if (OWM_KEY) refreshSun().then(() => evaluateSun()).catch(() => { if (!theme.sun) pushTheme(true) })
  sunTimer = setInterval(() => {
    if (!OWM_KEY) {
      if (localDay(new Date(theme.sun.sunrise)) === localDay(new Date())) evaluateSun()
      else {
        theme.sun = null
        pushTheme(true)
        stopSunSchedule()
      }
      return
    }
    const task = Date.now() - sunFetchedAt > SUN_REFRESH_MS
      ? refreshSun().then(() => evaluateSun())
      : Promise.resolve(evaluateSun())
    task.catch(() => { /* 网络失败时沿用上次结果 */ })
  }, 60000)
}



/* ── 窗口与托盘 ──────────────────────────────────────────── */

function appIcon() {
  return nativeImage.createFromPath(path.join(__dirname, 'icon.png'))
}

function showWindow() {
  if (!mainWindow) { createWindow(); return }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function hideToTray(withHint) {
  if (!mainWindow) return
  mainWindow.hide()
  if (withHint && !trayHintShown) {
    trayHintShown = true
    if (Notification.isSupported()) {
      new Notification({ title: 'FocusNotes 已在后台运行', body: '点击任务栏右下角的托盘图标即可恢复窗口。' }).show()
    }
  }
}

const FULL_WINDOW = { width: 1180, height: 800 }
const MINI_WINDOW = { width: 340, height: 520 }
// Match the renderer's .app-shell and .widget-window border radii in CSS pixels.
const MAIN_CORNER_RADIUS = 16
const WIDGET_CORNER_RADIUS = 12
const roundedWindowShapes = new WeakMap()

/** 大屏保持 1180×800，小屏按工作区收缩，避免窗口超出屏幕。 */
function fullBounds() {
  const area = screen.getPrimaryDisplay().workAreaSize
  return {
    width: Math.min(FULL_WINDOW.width, Math.max(920, area.width - 60)),
    height: Math.min(FULL_WINDOW.height, Math.max(620, area.height - 60)),
  }
}

function createWindow() {
  const bounds = fullBounds()
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    icon: appIcon(),
    backgroundMaterial: 'none',
    alwaysOnTop: true,
    resizable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  trackRoundedWindow(mainWindow, MAIN_CORNER_RADIUS)
  if (process.env.VITE_DEV_SERVER_URL) mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))

  mainWindow.once('ready-to-show', () => { if (!launchHidden) { mainWindow.center(); mainWindow.show() } })
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      hideToTray(false)
    }
  })
  mainWindow.on('closed', () => { mainWindow = null })
}

/* ── 独立桌面小部件：滴答清单式悬浮窗 ─────────────────────── */

function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// 与 core 的 todayCompletion 口径一致：待办完成 + 习惯打卡 + 番茄。
// main.cjs 为 CommonJS，无法直接 import ESM core，故此处镜像实现；core 侧有对应单测锁定口径。
function todayCompletionMain({ todos, extras, now }) {
  const today = localDay(now)
  const tasks = todos.filter((item) => item.completed && !item.deleted && item.completedAt && localDay(new Date(item.completedAt)) === today).length
  const habits = Array.isArray(extras.habits)
    ? extras.habits.filter((habit) => {
        if (habit.archived) return false
        const start = habit.startDate ? Date.parse(habit.startDate) : Number.NaN
        if (Number.isFinite(start) && startOfDayLocal(new Date(start)) > startOfDayLocal(now)) return false
        if (habit.frequency === 'weekdays' && [0, 6].includes(now.getDay())) return false
        if (habit.frequency === 'weekends' && ![0, 6].includes(now.getDay())) return false
        const raw = extras.habitLogs && extras.habitLogs[habit.id]
        const count = Array.isArray(raw) ? (raw.includes(today) ? 1 : 0) : Number(raw && raw[today]) || 0
        return count >= Math.max(1, Number(habit.goal) || 1)
      }).length
    : 0
  const sessions = Array.isArray(extras.focusSessions)
    ? extras.focusSessions.filter((item) => item.mode === 'focus' && item.startedAt && localDay(new Date(item.startedAt)) === today).length
    : 0
  return { tasks, habits, pomodoros: sessions, total: tasks + habits + sessions }
}

function startOfDayLocal(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function isAnniversaryMain(todo) {
  return Array.isArray(todo.tags) && todo.tags.some((tag) => typeof tag === 'string' && tag.trim() === '纪念日')
}

function widgetData(doc = activeDoc()) {
  const todos = (doc.todos || []).filter((todo) => todo && !todo.deleted)
  const taskTodos = todos.filter((todo) => !isAnniversaryMain(todo))
  const open = taskTodos.filter((todo) => !todo.completed)
    .map((todo) => ({ todo, dueTime: todo.dueAt ? Date.parse(todo.dueAt) : Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.dueTime - b.dueTime)
  const extras = doc.extras && typeof doc.extras === 'object' ? doc.extras : {}
  const fontFamily = FONT_FAMILIES[extras.preferences?.font] || FONT_FAMILIES.system
  const material = extras.preferences?.widget?.material === 'classic' ? 'classic' : 'liquid'
  const now = new Date()
  const today = localDay(now)
  const displayItems = (items) => items.slice(0, 12).map(({ todo, dueTime }) => ({
    id: todo.id,
    title: todo.title,
    dueAt: todo.dueAt || null,
    important: Boolean(todo.important),
    urgent: Boolean(todo.urgent),
    tags: Array.isArray(todo.tags) ? todo.tags : [],
    overdue: dueTime < +now,
  }))
  const agendaCounts = Object.fromEntries(Array.from({ length: 4 }, (_, offset) => {
    const day = new Date(now)
    day.setDate(day.getDate() + offset)
    return [localDay(day), 0]
  }))
  const quadrantCounts = { 'important-urgent': 0, 'important-not-urgent': 0, 'not-important-urgent': 0, 'not-important-not-urgent': 0 }
  const todayItems = []
  for (const entry of open) {
    const { todo } = entry
    const quadrant = `${todo.important ? 'important' : 'not-important'}-${todo.urgent ? 'urgent' : 'not-urgent'}`
    quadrantCounts[quadrant]++
    if (!todo.dueAt) continue
    const day = localDay(new Date(todo.dueAt))
    if (Object.hasOwn(agendaCounts, day)) agendaCounts[day]++
    if (day === today && todayItems.length < 12) todayItems.push(entry)
  }
  const completion = todayCompletionMain({ todos: taskTodos, extras, now })
  return {
    today,
    appearance: { ...widgetPrefs, pinnedWidget: extras.preferences?.widget?.pinnedWidget ?? null, fontFamily, material, palette: extras.preferences?.ui?.palette ?? 'tide' },
    agendaCounts,
    quadrantCounts,
    items: displayItems(open),
    todayItems: displayItems(todayItems),
    widgets: Array.isArray(extras.widgets) ? extras.widgets : ['tasks'],
    habits: Array.isArray(extras.habits) ? extras.habits : [],
    habitLogs: extras.habitLogs && typeof extras.habitLogs === 'object' ? extras.habitLogs : {},
    openCount: open.length,
    doneToday: completion.total,
    completion,
    countdowns: todos.filter((todo) => isAnniversaryMain(todo) && todo.dueAt)
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
      .slice(0, 3)
      .map((todo) => ({ id: todo.id, title: todo.title, dueAt: todo.dueAt })),
  }
}

function pushWidgetData(doc) {
  if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.webContents.send('widget:data', widgetData(doc))
}

/**
 * 小部件的写操作直接把变更后的 doc 随事件带给渲染端，避免主窗口再走一整轮
 * 「读盘 → 全量 normalize → 全量 setState」。不带 doc 的调用点回退到 activeDoc()。
 */
function notifyWorkspaceChanged(doc) {
  const current = doc || activeDoc()
  const profileId = current.id
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('workspace:changed', {
    profileId,
    profile: { id: profileId, name: current.name },
    todos: current.todos,
    extras: current.extras ?? null,
    updatedAt: current.updatedAt,
  })
  pushWidgetData(current)
}

/* 字体方案（与 core 的 FONT_OPTIONS 保持一致） */
const FONT_FAMILIES = {
  system: '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
  'source-han-sans': '"Source Han Sans SC", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
  'source-han-serif': '"Source Han Serif SC", "Noto Serif CJK SC", "Noto Serif SC", "SimSun", serif',
  pingfang: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  'microsoft-yahei': '"Microsoft YaHei", "微软雅黑", sans-serif',
  georgia: 'Georgia, "Times New Roman", "Songti SC", SimSun, serif',
}

/* ── 小部件磁吸：桌面边角 / 跟随前台应用窗口 ─────────────── */

const widgetPrefs = { opacity: 100, glassTransparency: 28, glassStrength: 50, snap: 'top-right', fontSize: 100, motion: 'full', locked: false, alwaysOnTop: true, clickThrough: false, motto: 'Every Second Counts', quadrantPalette: 'white' }
const initialWidgetSize = { width: 168, height: 216 }
let widgetSize = initialWidgetSize
let snapTimer = null
// 由 widget-state.json 恢复；开机自启时主进程必须权威掌握该状态，不能等 renderer 回报。
let savedWidgetEnabled = undefined
let widgetDisplayMode = 'desktop'
let widgetModeChange = Promise.resolve()
let widgetStatePath = ''
let widgetState = { positions: {}, lastDisplayId: null }
let savedWidgetDisplayMode = 'desktop'
let desktopWatchTimer = null
let desktopWatchBusy = false
let widgetBoundsTimer = null
let lastWidgetModeError = ''

function changeWidgetDesktopParent(window, attach) {
  const handle = window.getNativeWindowHandle()
  const value = handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE())
  const script = fs.readFileSync(path.join(__dirname, 'widget-desktop.ps1'), 'utf8')
  const command = `$widgetHandle = [long]${value}; $attachToDesktop = $${attach};\n${script}`
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(command, 'utf16le').toString('base64')], { timeout: 10000, windowsHide: true },
    (error) => error ? reject(error) : resolve())
  })
}

function loadWidgetState() {
  widgetStatePath = path.join(app.getPath('userData'), 'widget-state.json')
  try {
    const raw = JSON.parse(fs.readFileSync(widgetStatePath, 'utf8'))
    if (raw && typeof raw === 'object') {
      if (raw.displayMode === 'desktop' || raw.displayMode === 'floating' || raw.displayMode === 'normal') {
        savedWidgetDisplayMode = raw.displayMode
      }
      if (raw.positions && typeof raw.positions === 'object') widgetState.positions = raw.positions
      if (typeof raw.lastDisplayId === 'number' || typeof raw.lastDisplayId === 'string') widgetState.lastDisplayId = raw.lastDisplayId
      savedWidgetEnabled = maintenance.normalizeWidgetEnabled(raw)
    }
  } catch {
    // 首次启动或状态文件损坏时使用默认值。
  }
}

function saveWidgetState() {
  if (!widgetStatePath) return
  try {
    fs.writeFileSync(widgetStatePath, JSON.stringify(maintenance.widgetStatePayload({
      displayMode: savedWidgetDisplayMode,
      positions: widgetState.positions,
      lastDisplayId: widgetState.lastDisplayId,
      widgetEnabled: savedWidgetEnabled,
    }), null, 2))
  } catch (error) {
    console.warn('Could not save widget state', error.message)
  }
}

function clampWidgetBounds(bounds) {
  const display = screen.getDisplayMatching(bounds)
  const area = display.workArea
  const width = Math.min(520, Math.max(150, Math.round(Number(bounds.width) || initialWidgetSize.width)))
  const height = Math.min(720, Math.max(160, Math.round(Number(bounds.height) || initialWidgetSize.height)))
  const x = Math.min(area.x + area.width - width, Math.max(area.x, Math.round(Number(bounds.x) || area.x + 12)))
  const y = Math.min(area.y + area.height - height, Math.max(area.y, Math.round(Number(bounds.y) || area.y + 12)))
  return { x, y, width, height, displayId: display.id }
}

function preferredWidgetBounds() {
  const last = widgetState.lastDisplayId
  const saved = last != null ? widgetState.positions[last] : null
  if (saved) return clampWidgetBounds(saved)
  const display = mainWindow && !mainWindow.isDestroyed()
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : screen.getPrimaryDisplay()
  return clampWidgetBounds({ x: display.workArea.x + 12, y: display.workArea.y + 12, ...initialWidgetSize })
}

function restoreWidgetBounds(window) {
  if (!window || window.isDestroyed()) return
  const bounds = preferredWidgetBounds()
  widgetSize = { width: bounds.width, height: bounds.height }
  window.setBounds({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height })
}

function rememberWidgetBounds(window) {
  if (!window || window.isDestroyed()) return
  if (widgetDisplayMode !== 'desktop' && widgetPrefs.snap !== 'none') return
  const bounds = window.getBounds()
  const display = screen.getDisplayMatching(bounds)
  widgetState.positions[display.id] = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
  widgetState.lastDisplayId = display.id
  saveWidgetState()
}

function scheduleRememberWidgetBounds(window) {
  clearTimeout(widgetBoundsTimer)
  widgetBoundsTimer = setTimeout(() => rememberWidgetBounds(window), 400)
}

function stopDesktopWatch() {
  clearInterval(desktopWatchTimer)
  desktopWatchTimer = null
  desktopWatchBusy = false
}

function notifyWidgetError(message) {
  lastWidgetModeError = message
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('widget:display-error', message)
  }
}

function startDesktopWatch() {
  stopDesktopWatch()
  if (process.platform !== 'win32' || widgetDisplayMode !== 'desktop') return
  desktopWatchTimer = setInterval(() => {
    if (desktopWatchBusy) return
    // 登录瞬间窗口可能还没显示；不能因 isVisible()=false 永久放弃自愈。
    if (!widgetWindow || widgetWindow.isDestroyed() || widgetDisplayMode !== 'desktop') return
    desktopWatchBusy = true
    changeWidgetDesktopParent(widgetWindow, true)
      .then(() => {
        if (lastWidgetModeError) notifyWidgetError('')
      })
      .catch((error) => notifyWidgetError(`桌面模式连接已断开：${error.message || '未知错误'}`))
      .finally(() => { desktopWatchBusy = false })
  }, 15000)
}

async function applyWidgetDisplayMode(mode) {
  if (!['floating', 'normal', 'desktop'].includes(mode)) return { ok: false, error: '无效的小部件展示方式。', mode: widgetDisplayMode }
  if (mode === 'desktop' && process.platform !== 'win32') return { ok: false, error: '桌面模式仅支持 Windows。', mode: widgetDisplayMode }
  if (!widgetWindow || widgetWindow.isDestroyed()) createWidgetWindow()
  const window = widgetWindow
  const previous = widgetDisplayMode
  if (mode === previous) {
    if (!window.isDestroyed()) {
      window.setAlwaysOnTop(mode === 'floating', 'floating')
      window.setSkipTaskbar(true)
    }
    savedWidgetDisplayMode = mode
    saveWidgetState()
    startDesktopWatch()
    return { ok: true, mode }
  }
  try {
    if (previous === 'desktop' || mode === 'desktop') {
      window.setAlwaysOnTop(false)
      await changeWidgetDesktopParent(window, mode === 'desktop')
    }
    if (window.isDestroyed()) throw new Error('小部件窗口已关闭。')
    window.setAlwaysOnTop(mode === 'floating', 'floating')
    widgetDisplayMode = mode
    savedWidgetDisplayMode = mode
    notifyWidgetError('')
    saveWidgetState()
    startDesktopWatch()
    startSnapTimer()
    applyWidgetAppearance()
    if (mode === 'desktop' || widgetPrefs.snap === 'none') restoreWidgetBounds(window)
    else void applySnap()
    return { ok: true, mode }
  } catch (error) {
    // 回滚到切换前的父级与置顶状态，避免窗口停在“半嵌入”状态。
    if (!window.isDestroyed()) {
      try {
        await changeWidgetDesktopParent(window, previous === 'desktop')
      } catch {
        // 父级恢复失败时仍继续恢复置顶状态。
      }
      window.setAlwaysOnTop(previous === 'floating', 'floating')
    }
    widgetDisplayMode = previous
    savedWidgetDisplayMode = previous
    startDesktopWatch()
    const message = error instanceof Error ? error.message : String(error)
    notifyWidgetError(message)
    console.warn('Could not apply widget display mode', message)
    return { ok: false, error: message, mode: previous }
  }
}

function applyWidgetAppearance(prefs) {
  if (prefs && typeof prefs === 'object') {
    if (Number.isFinite(Number(prefs.opacity))) widgetPrefs.opacity = Math.min(100, Math.max(20, Number(prefs.opacity)))
    if (typeof prefs.glassTransparency === 'number' && Number.isFinite(prefs.glassTransparency)) {
      widgetPrefs.glassTransparency = Math.min(100, Math.max(0, Math.round(prefs.glassTransparency)))
    }
    if (typeof prefs.glassStrength === 'number' && Number.isFinite(prefs.glassStrength)) {
      widgetPrefs.glassStrength = Math.min(100, Math.max(0, Math.round(prefs.glassStrength)))
    }
    if (typeof prefs.snap === 'string') widgetPrefs.snap = prefs.snap
    if (['full', 'light', 'off'].includes(prefs.motion)) widgetPrefs.motion = prefs.motion
    if (Number.isFinite(Number(prefs.fontSize))) widgetPrefs.fontSize = Math.min(140, Math.max(80, Number(prefs.fontSize)))
    if (typeof prefs.locked === 'boolean') widgetPrefs.locked = prefs.locked
    if (typeof prefs.alwaysOnTop === 'boolean') widgetPrefs.alwaysOnTop = prefs.alwaysOnTop
    if (typeof prefs.clickThrough === 'boolean') widgetPrefs.clickThrough = prefs.clickThrough
    if (typeof prefs.motto === 'string') widgetPrefs.motto = prefs.motto.slice(0, 80)
    if (['white', 'classic', 'klein', 'morandi', 'dusk'].includes(prefs.quadrantPalette)) widgetPrefs.quadrantPalette = prefs.quadrantPalette
  }
  if (!widgetWindow || widgetWindow.isDestroyed()) return
  widgetWindow.setTitle(widgetPrefs.motto || 'Every Second Counts')
  widgetWindow.setSkipTaskbar(true)
  try {
    widgetWindow.setMovable(!widgetPrefs.locked)
    widgetWindow.setAlwaysOnTop(widgetDisplayMode === 'floating' && widgetPrefs.alwaysOnTop, 'floating')

    if (widgetPrefs.clickThrough) widgetWindow.setIgnoreMouseEvents(true, { forward: true })
    else widgetWindow.setIgnoreMouseEvents(false)
  } catch (error) {
    console.warn('Could not apply widget input preferences', error.message)
  }
  pushWidgetData()
}

/** Windows 下通过 PowerShell 读取前台窗口矩形；结果形如 "x,y,w,h"。 */
function foregroundRect() {
  return new Promise((resolve) => {
    const script = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public struct R{public int L;public int T;public int Rr;public int B;}public class W{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);}' -ErrorAction SilentlyContinue; $r=New-Object R; $h=[W]::GetForegroundWindow(); if([W]::GetWindowRect($h,[ref]$r)){"$($r.L),$($r.T),$($r.Rr-$r.L),$($r.B-$r.T)"}`
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 2000, windowsHide: true }, (error, stdout) => {
      if (error) return resolve(null)
      const parts = String(stdout || '').trim().split(',').map(Number)
      if (parts.length === 4 && parts.every(Number.isFinite)) resolve({ x: parts[0], y: parts[1], width: parts[2], height: parts[3] })
      else resolve(null)
    })
  })
}

let snapProbePending = false

async function applySnap() {
  if (!widgetWindow || widgetWindow.isDestroyed() || widgetPrefs.snap === 'none' || widgetDisplayMode === 'desktop') return
  const window = widgetWindow
  const snap = widgetPrefs.snap
  const display = screen.getDisplayNearestPoint(window.getBounds())
  const area = display.workArea
  const gap = 12
  let x = area.x + gap
  let y = area.y + gap
  let foreground = null

  if (snap === 'follow-app') {
    if (!window.isVisible() || snapProbePending) return
    snapProbePending = true
    try {
      foreground = await foregroundRect()
    } finally {
      snapProbePending = false
    }
    if (window !== widgetWindow || window.isDestroyed() || !window.isVisible() || widgetPrefs.snap !== snap || widgetDisplayMode === 'desktop') return
  }

  // At fractional Windows display scales, feeding getSize() back into setBounds can grow the window.
  const { width, height } = widgetSize
  if (foreground && foreground.width > 100 && foreground.height > 100 && foreground.x > -30000) {
    x = foreground.x + foreground.width - width - gap
    y = foreground.y + 4
  } else {
    if (['top-right', 'top', 'bottom-right', 'follow-app'].includes(snap)) x = area.x + area.width - width - gap
    if (snap === 'bottom-left' || snap === 'bottom-right') y = area.y + area.height - height - gap
  }
  x = Math.round(x)
  y = Math.round(y)
  if (snap === 'follow-app') {
    const current = window.getBounds()
    if (current.x === x && current.y === y) return
  }
  window.setBounds({ x, y, width, height })
}

function startSnapTimer() {
  clearInterval(snapTimer)
  const shouldFollow = widgetPrefs.snap === 'follow-app' && widgetDisplayMode !== 'desktop'
    && widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()
  snapTimer = shouldFollow ? setInterval(() => void applySnap(), 1200) : null
}

function roundedWindowShape(width, height, radius) {
  const rects = [{ x: 0, y: radius, width, height: height - 2 * radius }]
  for (let y = 0; y < radius; y++) {
    // Round outwards so the native region keeps the CSS antialiased edge.
    const inset = Math.floor(radius - Math.sqrt(radius ** 2 - (radius - y - 0.5) ** 2))
    const row = { x: inset, y, width: width - 2 * inset, height: 1 }
    rects.push(row, { ...row, y: height - 1 - y })
  }
  return rects
}

function trackRoundedWindow(window, cssRadius) {
  if (process.platform !== 'win32') return
  let lastShape = ''
  const update = () => {
    const bounds = window.getBounds()
    const { width, height } = bounds
    const { scaleFactor } = screen.getDisplayMatching(bounds)
    const radius = Math.min(Math.round(cssRadius * window.webContents.getZoomFactor()), Math.floor(Math.min(width, height) / 2))
    if (radius < 1) return
    const shape = `${width}:${height}:${scaleFactor}:${radius}`
    if (lastShape === shape) return
    window.setShape(roundedWindowShape(width, height, radius))
    lastShape = shape
  }
  roundedWindowShapes.set(window, update)
  update()
  window.on('resize', update)
  window.on('move', update)
}

function createWidgetWindow() {
  const bounds = preferredWidgetBounds()
  widgetSize = { width: bounds.width, height: bounds.height }
  widgetWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 150,
    minHeight: 160,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    icon: appIcon(),
    // Windows draws native acrylic outside the renderer's rounded clipping region.
    backgroundMaterial: 'none',
    resizable: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  trackRoundedWindow(widgetWindow, WIDGET_CORNER_RADIUS)
  if (process.env.VITE_DEV_SERVER_URL) widgetWindow.loadURL(new URL('widget.html', process.env.VITE_DEV_SERVER_URL).href)
  else widgetWindow.loadFile(path.join(__dirname, '../dist/widget.html'))
  widgetWindow.setSkipTaskbar(true)

  widgetWindow.once('ready-to-show', () => {
    applyWidgetAppearance()
    // 等嵌桌面的父级切换完成后再显示，避免登录瞬间 Explorer 尚未就绪导致窗口闪一下/错位。
    const reveal = () => { if (widgetShouldShow && widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.showInactive() }
    if (savedWidgetDisplayMode === 'desktop') {
      void applyWidgetDisplayMode('desktop').then(reveal, reveal)
    } else {
      void applyWidgetDisplayMode(savedWidgetDisplayMode).then(reveal, reveal)
      if (widgetPrefs.snap === 'none') restoreWidgetBounds(widgetWindow)
      else setTimeout(() => void applySnap(), 60)
    }
  })
  widgetWindow.on('show', () => {
    startSnapTimer()
    if (snapTimer) void applySnap()
  })
  widgetWindow.on('hide', startSnapTimer)
  widgetWindow.on('will-resize', (_event, { width, height }) => { widgetSize = { width, height } })
  widgetWindow.on('moved', () => scheduleRememberWidgetBounds(widgetWindow))
  widgetWindow.on('resized', () => scheduleRememberWidgetBounds(widgetWindow))
  widgetWindow.on('closed', () => {
    stopDesktopWatch()
    widgetWindow = null
    widgetDisplayMode = 'desktop'
    startSnapTimer()
  })
}

let widgetShouldShow = false

const WIDGET_SETTINGS_CORNER_RADIUS = 14

function createWidgetSettingsWindow() {
  if (widgetSettingsWindow && !widgetSettingsWindow.isDestroyed()) {
    if (widgetSettingsWindow.isMinimized()) widgetSettingsWindow.restore()
    widgetSettingsWindow.show()
    widgetSettingsWindow.focus()
    return
  }
  widgetSettingsWindow = new BrowserWindow({
    width: 460,
    height: 640,
    minWidth: 380,
    minHeight: 480,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    // 原生 acrylic 会画在 CSS 圆角之外的矩形区域，导致四角黑边；改用无材质 + 窗口形状裁剪。
    backgroundMaterial: 'none',
    icon: appIcon(),
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  trackRoundedWindow(widgetSettingsWindow, WIDGET_SETTINGS_CORNER_RADIUS)
  if (process.env.VITE_DEV_SERVER_URL) widgetSettingsWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}widget-settings.html`)
  else widgetSettingsWindow.loadFile(path.join(__dirname, '../dist/widget-settings.html'))
  widgetSettingsWindow.once('ready-to-show', () => { widgetSettingsWindow.show(); widgetSettingsWindow.focus() })
  widgetSettingsWindow.on('closed', () => { widgetSettingsWindow = null })
}

function setWidgetVisible(visible) {
  widgetShouldShow = Boolean(visible)
  savedWidgetEnabled = widgetShouldShow
  saveWidgetState()
  if (visible) {
    if (!widgetWindow || widgetWindow.isDestroyed()) createWidgetWindow()
    else { pushWidgetData(); widgetWindow.showInactive() }
    if (widgetDisplayMode === 'desktop') startDesktopWatch()
  } else if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.hide()
    stopDesktopWatch()
  }
}

function createTray() {
  const iconPath = path.join(__dirname, 'tray.png')
  if (!fs.existsSync(iconPath)) return
  tray = new Tray(nativeImage.createFromPath(iconPath))
  tray.setToolTip('FocusNotes 桌面待办')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 FocusNotes', click: () => showWindow() },
    { label: '显示/隐藏桌面小部件', click: () => {
      const visible = widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()
      setWidgetVisible(!visible)
    } },
    { label: '隐藏到托盘', click: () => hideToTray(false) },
    { type: 'separator' },
    { label: '退出 FocusNotes', click: () => { isQuitting = true; app.quit() } },
  ]))
  tray.on('click', () => {
    if (!mainWindow) return
    if (mainWindow.isVisible()) mainWindow.hide()
    else showWindow()
  })
  tray.on('double-click', () => showWindow())
}

function registerIpc() {
  ipcMain.handle('window:glass-wallpaper', (event) => {
    if (event.sender !== mainWindow?.webContents) return null
    return glassWallpaper()
  })
  ipcMain.handle('background:get', (event) => {
    if (event.sender !== mainWindow?.webContents) return { image: null, mode: 'system' }
    return getBackground()
  })
  ipcMain.handle('background:pick', async (event) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, canceled: true }
    return pickBackground(mainWindow)
  })
  ipcMain.handle('background:clear', (event) => {
    if (event.sender !== mainWindow?.webContents && event.sender !== widgetSettingsWindow?.webContents) return { ok: false }
    return clearBackground()
  })
  ipcMain.handle('background:set-mode', (event, mode) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false }
    return setBackgroundMode(mode)
  })
  // 同步下来的背景图由主进程落盘，再回给渲染层使用，避免每台设备各存一份。
  ipcMain.handle('background:apply', (event, payload) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, error: '无权修改背景图片。' }
    return applyBackground(payload)
  })
  ipcMain.on('window:minimize', () => hideToTray(true))
  ipcMain.on('window:close', () => hideToTray(false))
  ipcMain.on('window:set-always-on-top', (_event, value) => mainWindow?.setAlwaysOnTop(Boolean(value), 'screen-saver'))
  ipcMain.on('window:set-opacity', (_event, value) => {
    const opacity = Math.min(1, Math.max(0.2, Number(value)))
    if (Number.isFinite(opacity)) mainWindow?.setOpacity(opacity)
  })
  ipcMain.on('widget:set-ignore-mouse', (event, payload) => {
    if (event.sender !== widgetWindow?.webContents) return
    if (!widgetWindow || widgetWindow.isDestroyed()) return
    const ignore = widgetPrefs.clickThrough ? Boolean(payload?.ignore) : false
    try { widgetWindow.setIgnoreMouseEvents(ignore, payload?.forward ? { forward: true } : undefined) } catch { /* 忽略 */ }
  })

  ipcMain.on('theme:set', (_event, mode) => {
    theme.mode = ['system', 'light', 'dark', 'sun'].includes(mode) ? mode : 'system'
    stopSunSchedule()
    if (theme.mode === 'sun') { startSunSchedule(); return }
    theme.sun = null
    theme.city = ''
    if (theme.mode === 'dark' || theme.mode === 'light') {
      theme.resolved = theme.mode
      pushTheme(false)
    } else {
      theme.resolved = null
      pushTheme(false)
    }
  })

  ipcMain.on('reminders:sync', (_event, data) => {
    if (data && typeof data === 'object') {
      reminder.enabled = data.enabled !== false
      const lead = Number(data.leadMinutes)
      if (Number.isFinite(lead)) reminder.leadMinutes = Math.min(7 * 24 * 60, Math.max(1, lead))
      reminder.items = Array.isArray(data.items) ? data.items.slice(0, 500) : []
      const pending = reminder.items.filter((item) => item && !item.completed).length
      tray?.setToolTip(pending ? `FocusNotes · ${pending} 项待办` : 'FocusNotes 桌面待办')
    }
    checkReminders()
  })

  ipcMain.on('reminders:test', () => {
    if (!Notification.isSupported()) return
    const notification = new Notification({
      title: '提醒已开启',
      body: `将在待办截止前 ${formatSpan(Math.max(1, reminder.leadMinutes) * 60000)} 通知你。`,
    })
    notification.on('click', () => showWindow())
    notification.show()
  })

  ipcMain.handle('profile:read', () => {
    const doc = activeDoc()
    return { profile: { id: doc.id, name: doc.name }, todos: doc.todos, extras: doc.extras ?? null }
  })

  ipcMain.handle('profile:write', (_event, raw) => {
    try {
      const parsed = normalizeTodos(JSON.parse(String(raw ?? '[]')))
      if (!parsed) return { ok: false, error: '待办数据格式无效。' }
      const doc = activeDoc()
      doc.todos = parsed
      doc.updatedAt = new Date().toISOString()
      saveDoc(doc)
      notifyWorkspaceChanged(doc)
      return { ok: true, count: doc.todos.length }
    } catch (reason) {
      return { ok: false, error: reason instanceof Error ? reason.message : '写入档案失败。' }
    }
  })

  ipcMain.handle('workspace:read', () => {
    const doc = activeDoc()
    return {
      profile: { id: doc.id, name: doc.name },
      todos: doc.todos,
      extras: doc.extras ?? null,
      dir: profileDir(),
      fallback: dataDirFallback,
    }
  })

  ipcMain.handle('workspace:write', (_event, data) => {
    try {
      const doc = readProfileDoc(data?.profileId)
      if (!doc) return { ok: false, error: '找不到要保存的记录档案。' }
      const isActive = doc.id === readJson(metaPath(), {}).activeId
      if (data.requireActive && !isActive) return { ok: false, error: '档案已切换，本次同步未应用。' }
      const todos = data.todos === undefined ? undefined : normalizeTodos(data.todos)
      if (todos === null) return { ok: false, error: '待办数据格式无效。' }
      const extras = data && data.extras && typeof data.extras === 'object' ? data.extras : null
      if (extras && JSON.stringify(extras).length > 8 * 1024 * 1024) {
        return { ok: false, error: '扩展数据过大，已拒绝写入。' }
      }
      if (todos) doc.todos = todos
      if (extras) doc.extras = extras
      doc.updatedAt = new Date().toISOString()
      saveDoc(doc)
      if (isActive) pushWidgetData(doc)
      return { ok: true, count: doc.todos.length }
    } catch (reason) {
      return { ok: false, error: reason instanceof Error ? reason.message : '写入工作区失败。' }
    }
  })

  ipcMain.on('app:notify', (_event, data) => {
    if (!Notification.isSupported() || !data) return
    const title = String(data.title || 'FocusNotes').slice(0, 80)
    const body = String(data.body || '').slice(0, 240)
    const notification = new Notification({ title, body, silent: data.silent === true })
    notification.on('click', () => showWindow())
    notification.show()
  })

  ipcMain.handle('widget:read', () => widgetData())

  ipcMain.on('widget:command', (event, command) => {
    if (event.sender !== widgetWindow?.webContents || !['sync', 'settings', 'toggle-lock', 'palette'].includes(command)) return
    if (command === 'settings') { createWidgetSettingsWindow(); return }
    const target = mainWindow?.webContents
    if (!target || target.isDestroyed()) return
    const send = () => { if (!target.isDestroyed()) target.send('widget:command', command) }
    if (target.isLoading()) target.once('did-finish-load', send)
    else send()
  })

  ipcMain.on('widget:sync-status', (event, message) => {
    if (event.sender === mainWindow?.webContents && typeof message === 'string' && !widgetWindow?.isDestroyed()) {
      widgetWindow?.webContents.send('widget:sync-status', message)
    }
  })

  ipcMain.on('widget:open-main', (_event, view) => {
    showWindow()
    if (view) {
      const send = () => mainWindow?.webContents.send('navigate:view', view)
      if (mainWindow?.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', send)
      else setTimeout(send, 30)
    }
  })
  ipcMain.on('widget:close', () => { if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.hide() })
  ipcMain.on('widget:set-enabled', (_event, enabled) => setWidgetVisible(Boolean(enabled)))
  // 渲染进程启动时读取主进程权威状态（widget-state.json），避免 localStorage/档案水合覆盖它。
  ipcMain.handle('widget:get-enabled', () => savedWidgetEnabled)
  ipcMain.handle('widget:set-display-mode', (event, mode) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false }
    widgetModeChange = widgetModeChange.then(() => applyWidgetDisplayMode(mode))
    return widgetModeChange
  })

  ipcMain.handle('widget:toggle', (_event, id) => {
    const doc = activeDoc()
    const todo = (doc.todos || []).find((item) => item && item.id === id && !item.deleted)
    if (!todo) return { ok: false, error: '任务不存在。' }
    todo.completed = !todo.completed
    todo.completedAt = todo.completed ? new Date().toISOString() : null
    todo.updatedAt = new Date().toISOString()
    todo.revision = (Number(todo.revision) || 1) + 1
    saveDoc(doc)
    notifyWorkspaceChanged(doc)
    return { ok: true }
  })

  ipcMain.on('widget:resize', (_event, size) => {
    if (!widgetWindow || widgetWindow.isDestroyed()) return
    const width = Math.min(520, Math.max(200, Number(size?.width) || 260))
    const height = Math.min(720, Math.max(180, Number(size?.height) || 216))
    widgetSize = { width, height }
    widgetWindow.setSize(width, height)
    void applySnap()
  })

  ipcMain.on('widget:open-settings', () => createWidgetSettingsWindow())
  ipcMain.handle('widget:get-display-mode', () => ({ mode: savedWidgetDisplayMode }))
  ipcMain.on('widget-settings:close', () => {
    if (widgetSettingsWindow && !widgetSettingsWindow.isDestroyed()) widgetSettingsWindow.close()
  })

  ipcMain.handle('widget:sync', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, error: '主窗口不可用。' }
    mainWindow.webContents.send('workspace:changed')
    pushWidgetData(activeDoc())
    return { ok: true }
  })

  ipcMain.on('widget:set-locked', (_event, locked) => {
    widgetPrefs.locked = Boolean(locked)
    if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.setMovable(!widgetPrefs.locked)
    pushWidgetData()
  })

  ipcMain.handle('widget:order', (_event, payload) => {
    const kind = payload?.kind
    const direction = payload?.direction === -1 ? -1 : payload?.direction === 1 ? 1 : 0
    if (!kind || !direction) return { ok: false, error: '无效排序参数。' }
    const doc = activeDoc()
    const extras = doc.extras && typeof doc.extras === 'object' ? doc.extras : {}
    const kinds = Array.isArray(extras.widgets) ? extras.widgets : []
    const index = kinds.indexOf(kind)
    const target = index + direction
    if (index < 0 || target < 0 || target >= kinds.length) return { ok: false, error: '模块已在边界。' }
    const next = [...kinds]
    ;[next[index], next[target]] = [next[target], next[index]]
    doc.extras = { ...extras, widgets: next }
    doc.updatedAt = new Date().toISOString()
    saveDoc(doc)
    notifyWorkspaceChanged(doc)
    return { ok: true, widgets: next }
  })

  ipcMain.handle('widget:pin', (_event, kind) => {
    const doc = activeDoc()
    const extras = doc.extras && typeof doc.extras === 'object' ? doc.extras : {}
    const preferences = extras.preferences && typeof extras.preferences === 'object' ? extras.preferences : {}
    const widget = preferences.widget && typeof preferences.widget === 'object' ? preferences.widget : {}
    const nextPinned = widget.pinnedWidget === kind ? null : kind
    doc.extras = { ...extras, preferences: { ...preferences, widget: { ...widget, pinnedWidget: nextPinned } } }
    doc.updatedAt = new Date().toISOString()
    saveDoc(doc)
    notifyWorkspaceChanged(doc)
    return { ok: true, pinnedWidget: nextPinned }
  })

  ipcMain.on('widget:appearance', (_event, prefs) => {
    const previousSnap = widgetPrefs.snap
    applyWidgetAppearance(prefs)
    if (widgetPrefs.snap !== previousSnap) {
      startSnapTimer()
      void applySnap()
    }
  })

  ipcMain.handle('widget:toggle-habit', (_event, data) => {
    const habitId = data && data.habitId
    const day = data && data.day
    if (!habitId || !/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return { ok: false, error: '日期格式无效。' }
    const doc = activeDoc()
    const extras = doc.extras && typeof doc.extras === 'object' ? doc.extras : {}
    const logs = extras.habitLogs && typeof extras.habitLogs === 'object' ? { ...extras.habitLogs } : {}
    const raw = logs[habitId]
    // 新版是「日期 -> 次数」；旧版数组日志先迁移为次数 1。
    const daily = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw }
      : Array.isArray(raw) ? Object.fromEntries(raw.filter((value) => typeof value === 'string').map((value) => [value, 1])) : {}
    const habit = Array.isArray(extras.habits) ? extras.habits.find((item) => item && item.id === habitId) : null
    const goal = Math.max(1, Math.min(Number(habit?.goal) || 1, 20))
    const count = Math.floor(Number(daily[day]) || 0)
    if (count >= goal) delete daily[day]
    else daily[day] = count + 1
    logs[habitId] = daily
    doc.extras = { ...extras, habitLogs: logs }
    doc.updatedAt = new Date().toISOString()
    saveDoc(doc)
    notifyWorkspaceChanged(doc)
    return { ok: true }
  })

  ipcMain.handle('widget:add', (_event, title, todayOnly) => {
    const clean = String(title || '').trim().slice(0, 200)
    if (!clean) return { ok: false, error: '请输入任务内容。' }
    const doc = activeDoc()
    const localNow = new Date()
    const now = localNow.toISOString()
    localNow.setHours(23, 59, 59, 999)
    const todo = {
      id: randomUUID(), title: clean, notes: '', dueAt: todayOnly === true ? localNow.toISOString() : null,
      important: false, urgent: false, completed: false, completedAt: null,
      listId: 'inbox', tags: [], createdAt: now, updatedAt: now, revision: 1, deleted: false,
    }
    doc.todos = [...(doc.todos || []), todo]
    doc.updatedAt = now
    saveDoc(doc)
    notifyWorkspaceChanged(doc)
    return { ok: true, id: todo.id }
  })

  ipcMain.handle('profile:list', () => payload())

  ipcMain.handle('profile:create', (_event, name) => {
    const docs = ensureProfiles()
    const now = new Date().toISOString()
    const doc = { id: newProfileId(), name: uniqueName(name, docs), createdAt: now, updatedAt: now, todos: [] }
    saveDoc(doc)
    setActive(doc.id)
    return { ok: true, ...payload() }
  })

  ipcMain.handle('profile:switch', (_event, id) => {
    const docs = ensureProfiles()
    const doc = docs.find((item) => item.id === id)
  if (!doc) return { ok: false, error: '记录档案不存在。' }
  setActive(doc.id)
  notifyWorkspaceChanged(doc)
  return { ok: true, ...payload() }
})

  ipcMain.handle('profile:rename', (_event, data) => {
    const id = data && data.id
    const name = String((data && data.name) || '').trim()
    if (!name) return { ok: false, error: '档案名称不能为空。' }
    const docs = ensureProfiles()
    const doc = docs.find((item) => item.id === id)
    if (!doc) return { ok: false, error: '记录档案不存在。' }
    doc.name = uniqueName(name, docs.filter((item) => item.id !== id))
    doc.updatedAt = new Date().toISOString()
    saveDoc(doc)
    return { ok: true, ...payload() }
  })

  ipcMain.handle('profile:delete', (_event, id) => {
    const docs = ensureProfiles()
    const doc = docs.find((item) => item.id === id)
    if (!doc) return { ok: false, error: '记录档案不存在。' }
    if (docs.length <= 1) return { ok: false, error: '至少保留一个记录档案。' }
    const trashDir = path.join(profileDir(), '_trash')
    fs.mkdirSync(trashDir, { recursive: true })
    fs.renameSync(path.join(profileDir(), `${doc.id}.json`), path.join(trashDir, `${doc.id}-${Date.now()}.json`))
    const meta = readJson(metaPath(), {})
    if (meta.activeId === doc.id) setActive(docs.filter((item) => item.id !== doc.id)[0].id)
    return { ok: true, ...payload() }
  })

  ipcMain.handle('profile:export', async (event, id) => {
    const docs = ensureProfiles()
    const doc = docs.find((item) => item.id === id) || activeDoc()
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const safeName = doc.name.replace(/[\\/:*?"<>|]/g, '') || 'record'
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const target = await dialog.showSaveDialog(owner, {
      title: '导出待办记录',
      defaultPath: path.join(app.getPath('documents'), `FocusNotes-${safeName}-${stamp}.json`),
      filters: [{ name: 'FocusNotes 记录', extensions: ['json'] }],
    })
    if (target.canceled || !target.filePath) return { ok: false, canceled: true, message: '已取消导出。' }
    fs.writeFileSync(target.filePath, JSON.stringify({
      app: 'FocusNotes', version: 2, exportedAt: new Date().toISOString(), profile: doc.name,
      todos: doc.todos, extras: doc.extras ?? null,
      ...(typeof doc.memo === 'string' && doc.memo ? { memo: doc.memo } : {}),
    }, null, 2), 'utf8')
    return { ok: true, message: `已导出到 ${target.filePath}` }
  })

  ipcMain.handle('profile:import', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const picked = await dialog.showOpenDialog(owner, {
      title: '导入待办记录',
      properties: ['openFile'],
      filters: [{ name: 'FocusNotes 记录', extensions: ['json'] }],
    })
    if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true, message: '已取消导入。' }
    try {
      const raw = JSON.parse(fs.readFileSync(picked.filePaths[0], 'utf8'))
      const todos = normalizeTodos(Array.isArray(raw) ? raw : raw && raw.todos)
      const memo = typeof raw?.memo === 'string' ? raw.memo : ''
      if (memo.length > MAX_MEMO_LENGTH) return { ok: false, message: '备忘录不能超过 100 万字符。' }
      if (!todos || (!todos.length && !memo)) return { ok: false, message: '文件中没有可导入的待办或备忘录。' }
      const docs = ensureProfiles()
      const baseName = path.basename(picked.filePaths[0], '.json').replace(/^FocusNotes-/, '').replace(/-\d{8}$/, '')
      const now = new Date().toISOString()
      const doc = {
        id: newProfileId(), name: uniqueName(baseName || '导入的记录', docs), createdAt: now, updatedAt: now,
        todos, ...(memo ? { memo } : {}), extras: raw && typeof raw === 'object' && raw.extras && typeof raw.extras === 'object' ? raw.extras : null,
      }
      saveDoc(doc)
      setActive(doc.id)
      return { ok: true, message: memo ? `已导入备忘录和 ${todos.length} 项待办。` : `已导入 ${todos.length} 项待办。`, ...payload() }
    } catch {
      return { ok: false, message: '文件无法解析，请选择 FocusNotes 导出的 JSON 记录。' }
    }
  })

  /* 个人文件：清单表格、习惯与历史记录导出为 CSV / JSON */
  ipcMain.handle('personal:export', async (event, kind) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const doc = activeDoc()
    const extras = doc.extras && typeof doc.extras === 'object' ? doc.extras : {}
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const labels = { lists: '清单表格', habits: '习惯记录', history: '历史信息' }
    const label = labels[kind] || '个人数据'
    const target = await dialog.showSaveDialog(owner, {
      title: `导出${label}`,
      defaultPath: path.join(app.getPath('documents'), `FocusNotes-${label}-${stamp}.${kind === 'all' ? 'json' : 'csv'}`),
      filters: kind === 'all' ? [{ name: 'JSON', extensions: ['json'] }] : [{ name: 'CSV 表格', extensions: ['csv'] }],
    })
    if (target.canceled || !target.filePath) return { ok: false, canceled: true, message: '已取消导出。' }

    const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const toCsv = (head, rows) => [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    let content = ''
    try {
      if (kind === 'all') {
        content = JSON.stringify({
          app: 'FocusNotes', version: 2, exportedAt: new Date().toISOString(), profile: doc.name,
          todos: doc.todos,
          // 完整工作区：偏好、小部件、预设、习惯、打卡、番茄、备忘录都在同一个个人文件里。
          extras,
          // 小部件位置与展示方式（散落在 userData 的状态文件里，这里一并收拢）。
          widgetState: {
            displayMode: savedWidgetDisplayMode,
            positions: widgetState.positions,
            lastDisplayId: widgetState.lastDisplayId,
          },
          // Gitee 只导出非凭据配置，令牌永不写入个人 JSON。
          gitee: (() => {
            const config = readJson(giteeConfigPath(), {})
            const { token: _token, ...safe } = config
            return safe
          })(),
        }, null, 2)
      } else if (kind === 'lists') {
        const lists = Array.isArray(extras.lists) ? extras.lists : []
        const rows = []
        for (const list of lists) {
          const items = (doc.todos || []).filter((todo) => todo.listId === list.id && !todo.deleted)
          if (!items.length) rows.push([list.name, '（空清单）', '', '', ''])
          for (const todo of items) rows.push([list.name, todo.title, todo.completed ? '已完成' : '待办', todo.dueAt || '', (todo.tags || []).join(' ')])
        }
        content = '\uFEFF' + toCsv(['清单', '事项', '状态', '截止时间', '标签'], rows)
      } else if (kind === 'habits') {
        const habits = Array.isArray(extras.habits) ? extras.habits : []
        const logs = extras.habitLogs || {}
        const rows = habits.map((habit) => [
          habit.name, habit.emoji, habit.frequency, habit.goal, habit.unit,
          (logs[habit.id] || []).join(';'), habit.archived ? '已归档' : '进行中',
        ])
        content = '\uFEFF' + toCsv(['习惯', '图标', '频率', '每日目标', '单位', '打卡日期', '状态'], rows)
      } else if (kind === 'history') {
        const sessions = Array.isArray(extras.focusSessions) ? extras.focusSessions : []
        const rows = sessions.slice(-1000).map((session) => [
          session.startedAt, session.endedAt || '', session.seconds, session.mode,
          (doc.todos || []).find((todo) => todo.id === session.taskId)?.title || '',
        ])
        const logs = extras.habitLogs || {}
        for (const [habitId, days] of Object.entries(logs)) {
          for (const day of days) rows.push([day, '', '', 'habit', (extras.habits || []).find((habit) => habit.id === habitId)?.name || habitId])
        }
        content = '\uFEFF' + toCsv(['时间', '结束时间', '时长(秒)', '类型', '关联对象'], rows)
      }
      fs.writeFileSync(target.filePath, content, 'utf8')
      return { ok: true, message: `已导出到 ${target.filePath}` }
    } catch (reason) {
      return { ok: false, message: reason instanceof Error ? reason.message : '导出失败。' }
    }
  })

  ipcMain.handle('personal:import', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const picked = await dialog.showOpenDialog(owner, {
      title: '导入个人数据', properties: ['openFile'],
      filters: [{ name: '数据文件', extensions: ['json', 'csv'] }],
    })
    if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true, message: '已取消导入。' }
    try {
      const raw = fs.readFileSync(picked.filePaths[0], 'utf8')
      const doc = activeDoc()
      const extras = doc.extras && typeof doc.extras === 'object' ? { ...doc.extras } : {}
      if (picked.filePaths[0].toLowerCase().endsWith('.json')) {
        const data = JSON.parse(raw)
        if (!data || !Array.isArray(data.todos) && !Array.isArray(data.habits) && !Array.isArray(data.lists)) {
          return { ok: false, message: '文件中没有可导入的数据。' }
        }
        if (Array.isArray(data.todos)) doc.todos = normalizeTodos(data.todos) || []
        if (data.extras && typeof data.extras === 'object') {
          // v2 个人文件：完整偏好 / 小部件 / 预设 / 备忘录 / 打卡记录。
          extras = { ...extras, ...data.extras }
        } else {
          if (Array.isArray(data.lists)) extras.lists = data.lists.slice(0, 80)
          if (Array.isArray(data.habits)) extras.habits = data.habits.slice(0, 200)
          if (data.habitLogs && typeof data.habitLogs === 'object') extras.habitLogs = data.habitLogs
          if (Array.isArray(data.focusSessions)) extras.focusSessions = data.focusSessions.slice(-3000)
          if (Array.isArray(data.widgets)) extras.widgets = data.widgets
          if (Array.isArray(data.widgetPresets)) extras.widgetPresets = data.widgetPresets
          if (data.preferences && typeof data.preferences === 'object') extras.preferences = data.preferences
          if (data.memos !== undefined) extras.memos = data.memos
        }
        if (data.widgetState && typeof data.widgetState === 'object') {
          if (['desktop', 'floating', 'normal'].includes(data.widgetState.displayMode)) {
            savedWidgetDisplayMode = data.widgetState.displayMode
            widgetDisplayMode = savedWidgetDisplayMode
          }
          if (data.widgetState.positions && typeof data.widgetState.positions === 'object') widgetState.positions = data.widgetState.positions
          if (data.widgetState.lastDisplayId !== undefined) widgetState.lastDisplayId = data.widgetState.lastDisplayId
          saveWidgetState()
        }
        if (data.gitee && typeof data.gitee === 'object') {
          const previous = readJson(giteeConfigPath(), {})
          // 保留本机已有令牌，只恢复非凭据项。
          writeJson(giteeConfigPath(), { ...previous, ...data.gitee, token: previous.token || '' })
        }
      } else {
        const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
        const parse = (line) => (line.match(/("([^"]|"")*"|[^,]*)/g) || []).map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"'))
        const rows = lines.slice(1).map(parse)
        if (!rows.length) return { ok: false, message: '文件中没有可导入的数据。' }
        const head = parse(lines[0])
        if (head.includes('事项') && head.includes('状态')) {
          const listMap = new Map((extras.lists || []).map((list) => [list.name, list.id]))
          const todos = rows.map((row, index) => ({
            id: randomUUID(), title: String(row[1] || '').trim() || `导入事项 ${index + 1}`,
            notes: '', dueAt: null, important: false, urgent: false, completed: String(row[2]) === '已完成',
            completedAt: null, listId: listMap.get(String(row[0])) || 'inbox', tags: [],
            createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), revision: 1, deleted: false,
          })).filter((todo) => todo.title)
          doc.todos = [...(doc.todos || []), ...todos]
        } else {
          const byName = new Map((extras.habits || []).map((habit) => [habit.name, habit]))
          const logs = { ...(extras.habitLogs || {}) }
          for (const row of rows) {
            const habit = byName.get(String(row[0]))
            if (habit && String(row[5])) logs[habit.id] = String(row[5]).split(';').filter(Boolean)
          }
          extras.habitLogs = logs
        }
      }
      doc.extras = extras
      doc.updatedAt = new Date().toISOString()
      saveDoc(doc)
      notifyWorkspaceChanged(doc)
      return { ok: true, message: '个人数据已导入，设置与小部件偏好已恢复。' }
    } catch {
      return { ok: false, message: '文件无法解析，请选择 FocusNotes 导出的数据文件。' }
    }
  })

/* ── Gitee 同步配置：令牌用 safeStorage 加密后落盘 ────────────── */
function giteeConfigPath() { return path.join(dataDir, 'gitee.json') }

/* ── AI 助手：OpenAI 兼容端点配置，密钥用 safeStorage 加密 ────── */
function aiConfigPath() { return path.join(dataDir, 'ai.json') }

function readAiConfig() {
  const raw = readJson(aiConfigPath(), {})
  let apiKey = ''
  if (raw.apiKey && safeStorage.isEncryptionAvailable()) {
    try { apiKey = safeStorage.decryptString(Buffer.from(raw.apiKey, 'base64')) } catch { apiKey = '' }
  }
  return { endpoint: raw.endpoint || '', model: raw.model || '', apiKey, temperature: Number(raw.temperature) || 0.4 }
}

ipcMain.handle('ai:get', () => {
  const config = readAiConfig()
  return { endpoint: config.endpoint, model: config.model, hasKey: Boolean(config.apiKey), temperature: config.temperature, encrypted: safeStorage.isEncryptionAvailable() }
})

ipcMain.handle('ai:set', (_event, config) => {
  try {
    const current = readJson(aiConfigPath(), {})
    const nextKey = typeof config?.apiKey === 'string' && config.apiKey.trim() ? config.apiKey.trim() : null
    const record = {
      endpoint: String(config?.endpoint || '').trim(),
      model: String(config?.model || '').trim(),
      temperature: Math.min(2, Math.max(0, Number(config?.temperature) || 0.4)),
      // 留空表示沿用旧密钥；明文永不落盘。
      apiKey: nextKey && safeStorage.isEncryptionAvailable()
        ? safeStorage.encryptString(nextKey).toString('base64')
        : nextKey ? '' : current.apiKey || '',
    }
    writeJson(aiConfigPath(), record)
    return { ok: true, encrypted: safeStorage.isEncryptionAvailable(), hasKey: Boolean(nextKey || current.apiKey) }
  } catch (error) { return { ok: false, message: String(error) } }
})

ipcMain.handle('ai:chat', async (_event, payload) => {
  const config = readAiConfig()
  if (!config.endpoint || !config.model || !config.apiKey) {
    return { ok: false, error: '请先在设置里填写模型接口地址、模型名称与 API 密钥。' }
  }
  const endpoint = config.endpoint.trim().replace(/\/+$/, '')
  const url = /\/chat\/completions$/.test(endpoint)
    ? endpoint
    : `${endpoint.replace(/\/v1$/, '')}/v1/chat/completions`
  const incoming = Array.isArray(payload?.messages)
    ? payload.messages.filter((item) => item && typeof item.content === 'string' && ['system', 'user', 'assistant'].includes(item.role))
    : []
  // 系统提示词永远保留，只截断对话历史，否则长上下文会把工作区数据裁掉。
  const system = incoming.filter((item) => item.role === 'system').slice(0, 1)
  const messages = [...system, ...incoming.filter((item) => item.role !== 'system').slice(-23)]
  if (!messages.length) return { ok: false, error: '没有可发送的消息。' }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, messages, temperature: config.temperature, stream: false }),
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, error: `模型接口返回 ${response.status}，请检查配置。` }
    const data = await response.json()
    const text = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: '模型没有返回内容。' }
    return { ok: true, text: text.trim(), model: config.model }
  } catch (error) {
    return { ok: false, error: error instanceof Error && error.name === 'AbortError' ? '模型响应超时。' : `连接模型失败：${String(error)}` }
  } finally { clearTimeout(timeout) }
})

const launchArgs = maintenance.loginItemArgs()
const readLaunchSettings = () => app.getLoginItemSettings(maintenance.loginItemReadOptions(launchArgs))

ipcMain.handle('app:get-launch', () => {
  try {
    return { ok: true, enabled: readLaunchSettings().openAtLogin, error: '' }
  } catch (error) {
    return { ok: false, enabled: false, error: `读取开机自启状态失败：${String(error)}` }
  }
})

ipcMain.handle('app:set-launch', (_event, enabled) => {
  if (!app.isPackaged) return { ok: false, enabled: false, error: '开发环境不支持开机自启，请使用已安装版本。' }
  try {
    const wanted = Boolean(enabled)
    app.setLoginItemSettings({ openAtLogin: wanted, args: launchArgs })
    const actual = readLaunchSettings().openAtLogin
    return {
      ok: true,
      enabled: actual,
      error: actual === wanted ? '' : '系统未确认开机自启，可能被安全软件拦截。',
    }
  } catch (error) {
    return { ok: false, enabled: false, error: `设置开机自启失败：${String(error)}` }
  }
})

ipcMain.handle('app:version', () => app.getVersion())

ipcMain.handle('ui:set-zoom', (event, value) => {
  const zoom = Math.min(1.4, Math.max(0.8, Number(value) || 1))
  const target = BrowserWindow.fromWebContents(event.sender)
  if (target && !target.isDestroyed()) {
    target.webContents.setZoomFactor(zoom)
    roundedWindowShapes.get(target)?.()
  }
  return zoom
})

ipcMain.handle('gitee:get', () => {
  try {
    const raw = JSON.parse(fs.readFileSync(giteeConfigPath(), 'utf8'))
    let token = ''
    if (raw.token && safeStorage.isEncryptionAvailable()) {
      try { token = safeStorage.decryptString(Buffer.from(raw.token, 'base64')) } catch { token = '' }
    }
    return { owner: raw.owner || '', repo: raw.repo || '', branch: raw.branch || 'master', path: raw.path || 'focusnotes/data.json', profileId: raw.profileId || null, token }
  } catch { return null }
})

ipcMain.handle('gitee:set', (_event, config) => {
  try {
    const record = {
      owner: String(config?.owner || '').trim(),
      repo: String(config?.repo || '').trim(),
      branch: String(config?.branch || 'master').trim() || 'master',
      path: String(config?.path || 'focusnotes/data.json').trim() || 'focusnotes/data.json',
      profileId: activeDoc().id,
      token: safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(String(config?.token || '')).toString('base64') : '',
    }
    const previous = readJson(giteeConfigPath(), null)
    if (previous?.profileId && previous.profileId !== record.profileId &&
      previous.owner === record.owner && previous.repo === record.repo && previous.branch === record.branch && previous.path === record.path) {
      return { ok: false, message: '这个远端文件已绑定另一份本地档案，请为当前档案使用不同的文件路径。' }
    }
    writeJson(giteeConfigPath(), record)
    return { ok: true, encrypted: safeStorage.isEncryptionAvailable() }
  } catch (error) { return { ok: false, message: String(error) } }
})

  ipcMain.handle('profile:reveal', async () => {
    ensureProfileDir()
    const error = await shell.openPath(profileDir())
    return error ? { ok: false, message: error } : { ok: true, message: profileDir() }
  })
}

if (gotLock) {
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
        dataDir = resolveDataDir()
    ensureProfileDir()
    restoreLegacyDataDir()
    migrateLegacyData()
    registerIpc()
    loadFired()
    ensureProfiles()
    loadWidgetState()
    // 旧的 widget-state.json 没有 enabled 字段时，保留默认显示，
    // 等渲染进程从 localStorage/preferences 对账后再写回权威值；不要再等 renderer 回报。
    if (savedWidgetEnabled !== undefined) widgetShouldShow = savedWidgetEnabled
    initBackground()
    createWindow()
    createWidgetWindow()
    createTray()
    reminderTimer = setInterval(checkReminders, 30000)
    app.on('activate', () => { if (!mainWindow || mainWindow.isDestroyed()) createWindow() })
  })
}

app.on('before-quit', () => { isQuitting = true })
app.on('will-quit', () => {
  if (reminderTimer) clearInterval(reminderTimer)
  clearInterval(snapTimer)
  clearInterval(desktopWatchTimer)
  clearTimeout(widgetBoundsTimer)
  stopSunSchedule()
})
app.on('window-all-closed', () => { /* 保留托盘运行。 */ })
