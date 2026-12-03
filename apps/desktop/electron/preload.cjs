const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('focusDesktop', {
  minimize: () => ipcRenderer.send('window:minimize'),
  close: () => ipcRenderer.send('window:close'),
  glassWallpaper: () => ipcRenderer.invoke('window:glass-wallpaper'),
  background: {
    get: () => ipcRenderer.invoke('background:get'),
    pick: () => ipcRenderer.invoke('background:pick'),
    clear: () => ipcRenderer.invoke('background:clear'),
    setMode: (mode) => ipcRenderer.invoke('background:set-mode', mode),
    apply: (payload) => ipcRenderer.invoke('background:apply', payload),
  },
  getLaunchAtLogin: () => ipcRenderer.invoke('app:get-launch'),
  setLaunchAtLogin: (value) => ipcRenderer.invoke('app:set-launch', value),
  setAlwaysOnTop: (value) => ipcRenderer.send('window:set-always-on-top', value),
  setOpacity: (value) => ipcRenderer.send('window:set-opacity', value),
  setIgnoreMouseEvents: (ignore, forward = true) => ipcRenderer.send('widget:set-ignore-mouse', { ignore, forward }),
  onNavigateView: (callback) => {
    const listener = (_event, view) => callback(view)
    ipcRenderer.on('navigate:view', listener)
    return () => ipcRenderer.removeListener('navigate:view', listener)
  },
  onSettingsOpen: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('navigate:settings', listener)
    return () => ipcRenderer.removeListener('navigate:settings', listener)
  },
  onWorkspaceChanged: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('workspace:changed', listener)
    return () => ipcRenderer.removeListener('workspace:changed', listener)
  },
  setTheme: (mode) => ipcRenderer.send('theme:set', mode),
  onTheme: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('theme:apply', listener)
    return () => ipcRenderer.removeListener('theme:apply', listener)
  },
  syncReminders: (payload) => ipcRenderer.send('reminders:sync', payload),
  testReminder: () => ipcRenderer.send('reminders:test'),
  notify: (payload) => ipcRenderer.send('app:notify', payload),
  setWidgetEnabled: (enabled) => ipcRenderer.send('widget:set-enabled', enabled),
  getWidgetDisplayMode: () => ipcRenderer.invoke('widget:get-display-mode'),
  setWidgetDisplayMode: (mode) => ipcRenderer.invoke('widget:set-display-mode', mode),
  closeWidgetSettings: () => ipcRenderer.send('widget-settings:close'),
  onWidgetDisplayError: (callback) => {
    const listener = (_event, message) => callback(message)
    ipcRenderer.on('widget:display-error', listener)
    return () => ipcRenderer.removeListener('widget:display-error', listener)
  },
  exportPersonal: (kind) => ipcRenderer.invoke('personal:export', kind),
  importPersonal: () => ipcRenderer.invoke('personal:import'),
  widget: {
    command: (command) => ipcRenderer.send('widget:command', command),
    syncStatus: (message) => ipcRenderer.send('widget:sync-status', message),
    onCommand: (callback) => {
      const listener = (_event, command) => callback(command)
      ipcRenderer.on('widget:command', listener)
      return () => ipcRenderer.removeListener('widget:command', listener)
    },
    onSyncStatus: (callback) => {
      const listener = (_event, message) => callback(message)
      ipcRenderer.on('widget:sync-status', listener)
      return () => ipcRenderer.removeListener('widget:sync-status', listener)
    },
    read: () => ipcRenderer.invoke('widget:read'),
    getEnabled: () => ipcRenderer.invoke('widget:get-enabled'),
    toggle: (id) => ipcRenderer.invoke('widget:toggle', id),
    toggleHabit: (habitId, day) => ipcRenderer.invoke('widget:toggle-habit', { habitId, day }),
    resize: (width, height) => ipcRenderer.send('widget:resize', { width, height }),
    appearance: (prefs) => ipcRenderer.send('widget:appearance', prefs),
    add: (title, todayOnly) => ipcRenderer.invoke('widget:add', title, todayOnly),
    openMain: (view) => ipcRenderer.send('widget:open-main', view),
    openSettings: () => ipcRenderer.send('widget:open-settings'),
    sync: () => ipcRenderer.invoke('widget:sync'),
    order: (payload) => ipcRenderer.invoke('widget:order', payload),
    pin: (kind) => ipcRenderer.invoke('widget:pin', kind),
    setLocked: (locked) => ipcRenderer.send('widget:set-locked', locked),
    close: () => ipcRenderer.send('widget:close'),
    onData: (callback) => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('widget:data', listener)
      return () => ipcRenderer.removeListener('widget:data', listener)
    },
  },
  workspace: {
    read: () => ipcRenderer.invoke('workspace:read'),
    write: (data) => ipcRenderer.invoke('workspace:write', data),
  },
  appVersion: () => ipcRenderer.invoke('app:version'),
  setZoom: (value) => ipcRenderer.invoke('ui:set-zoom', value),
  gitee: {
    get: () => ipcRenderer.invoke('gitee:get'),
    set: (config) => ipcRenderer.invoke('gitee:set', config),
  },
  ai: {
    get: () => ipcRenderer.invoke('ai:get'),
    set: (config) => ipcRenderer.invoke('ai:set', config),
    chat: (messages) => ipcRenderer.invoke('ai:chat', { messages }),
  },
  profile: {
    read: () => ipcRenderer.invoke('profile:read'),
    write: (raw) => ipcRenderer.invoke('profile:write', raw),
    list: () => ipcRenderer.invoke('profile:list'),
    create: (name) => ipcRenderer.invoke('profile:create', name),
    switchTo: (id) => ipcRenderer.invoke('profile:switch', id),
    rename: (id, name) => ipcRenderer.invoke('profile:rename', { id, name }),
    remove: (id) => ipcRenderer.invoke('profile:delete', id),
    exportFile: (id) => ipcRenderer.invoke('profile:export', id),
    importFile: () => ipcRenderer.invoke('profile:import'),
    reveal: () => ipcRenderer.invoke('profile:reveal'),
  },
})
