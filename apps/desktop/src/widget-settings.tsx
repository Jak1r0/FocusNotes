import React, { useCallback, useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { X } from 'lucide-react'
import { MAX_WIDGET_PRESETS, MAX_WIDGET_PRESET_TOMBSTONES, type WidgetPreset } from '@focusnotes/core'
import { useWorkspace } from './useWorkspace'
import { WidgetSettingsPanel } from './components/WidgetSettingsPanel'
import type { WidgetDisplayMode } from './desktop'
import { resolveMotion } from './motion'
import './styles.css'
import './widget-settings.css'

function WidgetSettingsApp() {
  const ws = useWorkspace()
  const [displayMode, setDisplayMode] = useState<WidgetDisplayMode>(ws.extras.preferences.ui.widgetDisplayMode)
  const [modeError, setModeError] = useState('')
  const [modePending, setModePending] = useState(false)

  useEffect(() => {
    void window.focusDesktop?.getWidgetDisplayMode?.().then((result) => setDisplayMode(result.mode)).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!ws.ready) return
    const prefs = ws.extras.preferences
    window.focusDesktop?.widget.appearance({ ...prefs.widget, motion: resolveMotion(prefs.ui.motion) })
    window.focusDesktop?.widget.setLocked?.(prefs.widget.locked)
  }, [ws.ready, ws.extras.preferences])

  const changeMode = useCallback(async (mode: WidgetDisplayMode) => {
    setModePending(true)
    setModeError('')
    try {
      const result = await window.focusDesktop?.setWidgetDisplayMode?.(mode)
      if (result?.ok) setDisplayMode(mode)
      else setModeError(result?.error ?? '切换展示方式失败。')
    } catch {
      setModeError('切换展示方式失败。')
    } finally {
      setModePending(false)
    }
  }, [])

  const savePreset = useCallback((name: string) => {
    const clean = name.trim()
    if (!clean) return
    const preset: WidgetPreset = {
      id: crypto.randomUUID(),
      name: clean.slice(0, 24),
      displayMode,
      motion: resolveMotion(ws.extras.preferences.ui.motion),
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
  }, [displayMode, ws])

  const applyPreset = useCallback((id: string) => {
    const preset = ws.extras.widgetPresets.find((item) => item.id === id)
    if (!preset) return
    ws.updateExtras((current) => ({
      ...current,
      preferences: { ...current.preferences, widget: { ...current.preferences.widget, ...preset.widget }, ui: { ...current.preferences.ui, motion: preset.motion } },
    }))
    void changeMode(preset.displayMode)
  }, [ws, changeMode])

  const deletePreset = useCallback((id: string) => {
    // 墓碑：只标删除不真删，合并时靠 updatedAt 让删除传播到云端。
    const removedAt = new Date().toISOString()
    ws.updateExtras((current) => ({
      ...current,
      widgetPresets: current.widgetPresets.map((item) => (
        item.id === id ? { ...item, deleted: true, updatedAt: removedAt } : item
      )),
    }))
  }, [ws])

  const enabled = ws.extras.preferences.ui.widgetEnabled
  const setEnabled = (value: boolean) => {
    ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ui: { ...current.preferences.ui, widgetEnabled: value } } }))
    window.focusDesktop?.setWidgetEnabled?.(value)
  }

  return <div className="widget-settings-window">
    <header className="widget-settings-titlebar">
      <span>FocusNotes · 小部件设置</span>
      <button onClick={() => window.focusDesktop?.closeWidgetSettings?.()} aria-label="关闭小部件设置"><X size={14} /></button>
    </header>
    <div className="widget-settings-scroll">
      <WidgetSettingsPanel
        widgetEnabled={enabled}
        widgetDisplayMode={displayMode}
        widgetModePending={modePending}
        widgetModeError={modeError}
        widget={ws.extras.preferences.widget}
        widgets={ws.extras.widgets}
        widgetPresets={ws.extras.widgetPresets.filter((item) => !item.deleted)}
        motion={resolveMotion(ws.extras.preferences.ui.motion)}
        onWidgetEnabled={setEnabled}
        onWidgetDisplayMode={(mode) => void changeMode(mode)}
        onWidgetPreferences={(patch) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, widget: { ...current.preferences.widget, ...patch } } }))}
        onWidgets={(widgets) => ws.updateExtras((current) => ({ ...current, widgets }))}
        onSavePreset={savePreset}
        onApplyPreset={applyPreset}
        onDeletePreset={deletePreset}
        onMotion={(motion) => ws.updateExtras((current) => ({ ...current, preferences: { ...current.preferences, ui: { ...current.preferences.ui, motion: motion as typeof current.preferences.ui.motion } } }))}
      />
    </div>
  </div>
}

ReactDOM.createRoot(document.getElementById('widget-settings-root')!).render(
  <React.StrictMode><WidgetSettingsApp /></React.StrictMode>,
)
