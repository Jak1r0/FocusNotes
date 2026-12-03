import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Droplets,
  Layers,
  Magnet,
  Palette,
  Sparkles,
  Type,
} from 'lucide-react'
import {
  WIDGET_KINDS,
  reorderWidget,
  type WidgetKind,
  type WidgetPreferences,
  type WidgetSnap,
} from '@focusnotes/core'
import type { WidgetDisplayMode, WindowEffect } from '../desktop'

const EFFECTS: { id: WindowEffect; label: string; hint: string; icon: typeof Sparkles }[] = [
  { id: 'solid', label: '纯色', hint: '清晰稳定', icon: Sparkles },
  { id: 'liquid', label: '液态玻璃', hint: '半透明渐层与边缘高光', icon: Droplets },
]

const SNAP_OPTIONS: Array<{ id: WidgetSnap; label: string }> = [
  { id: 'none', label: '自由' },
  { id: 'top-left', label: '左上' },
  { id: 'top-right', label: '右上' },
  { id: 'bottom-left', label: '左下' },
  { id: 'bottom-right', label: '右下' },
  { id: 'top', label: '顶边' },
  { id: 'follow-app', label: '跟随应用' },
]

const WIDGET_LABELS: Record<WidgetKind, { title: string; hint: string }> = {
  tasks: { title: '任务', hint: '直观聚焦任务列表' },
  calendar: { title: '日历', hint: '轻松查看所有日程' },
  quadrant: { title: '四象限', hint: '轻重缓急一目了然' },
  habits: { title: '习惯', hint: '轻松打卡养成好习惯' },
  countdown: { title: '倒数纪念日', hint: '记录每一个重要的日子' },
  assistant: { title: 'AI 助手', hint: '用 AI 轻松管理任务' },
}

export interface WidgetSettingsPanelProps {
  widgetEnabled: boolean
  widgetDisplayMode: WidgetDisplayMode
  widgetModePending: boolean
  widgetModeError: string
  widget: WidgetPreferences
  widgets: WidgetKind[]
  widgetPresets: Array<{ id: string; name: string }>
  motion: string
  onWidgetEnabled: (enabled: boolean) => void
  onWidgetDisplayMode: (mode: WidgetDisplayMode) => void
  onWidgetPreferences: (patch: Partial<WidgetPreferences>) => void
  onWidgets: (widgets: WidgetKind[]) => void
  onSavePreset: (name: string) => void
  onApplyPreset: (id: string) => void
  onDeletePreset: (id: string) => void
  onMotion: (motion: string) => void
}

export function WidgetSettingsPanel(props: WidgetSettingsPanelProps) {
  const [presetName, setPresetName] = useState('')
  const [glassOpen, setGlassOpen] = useState(false)
  const widget = props.widget
  const widgetSnap = props.widgetDisplayMode === 'desktop' && widget.snap === 'follow-app' ? 'top-right' : widget.snap

  return <div className="widget-settings-panel">
    <header className="settings-head"><h2>桌面小部件</h2><p>独立悬浮小窗，随手完成今天的事。</p></header>

    <div className="settings-group">
      <label className="settings-row">
        <span><strong>显示桌面小部件</strong></span>
        <button className={`switch${props.widgetEnabled ? ' on' : ''}`} onClick={() => props.onWidgetEnabled(!props.widgetEnabled)} aria-label="显示桌面小部件"><i /></button>
      </label>
    </div>

    <div className="settings-group">
      <label className="settings-row">
        <span><strong>展示方式</strong></span>
        <select value={props.widgetDisplayMode} disabled={props.widgetModePending}
          onChange={(event) => props.onWidgetDisplayMode(event.target.value as WidgetDisplayMode)}>
          <option value="floating">浮动于其他 App 上方</option>
          <option value="normal">普通窗口</option>
          <option value="desktop">固定到桌面</option>
        </select>
      </label>
      {props.widgetModeError && <p className="form-error" role="alert">{props.widgetModeError}</p>}
    </div>

    <div className="settings-group">
      <label className="settings-row">
        <span><strong>锁定位置</strong><small>固定小组件，避免误拖动</small></span>
        <button className={`switch${widget.locked ? ' on' : ''}`} onClick={() => props.onWidgetPreferences({ locked: !widget.locked })} aria-label="锁定小组件位置"><i /></button>
      </label>
      <label className="settings-row">
        <span><strong>点击穿透</strong><small>鼠标点击下层窗口</small></span>
        <button className={`switch${widget.clickThrough ? ' on' : ''}`} onClick={() => props.onWidgetPreferences({ clickThrough: !widget.clickThrough })} aria-label="点击穿透"><i /></button>
      </label>
      <label className="settings-row">
        <span><strong>窗口置顶</strong><small>浮动模式下始终显示在其他窗口之上</small></span>
        <button className={`switch${widget.alwaysOnTop ? ' on' : ''}`} onClick={() => props.onWidgetPreferences({ alwaysOnTop: !widget.alwaysOnTop })} aria-label="小部件窗口置顶"><i /></button>
      </label>
    </div>

    <div className="settings-group">
      <span className="settings-label"><Palette size={12} /> 小组件外观</span>
      <label className="settings-row">
        <span><strong>小组件格言</strong><small>显示在小组件顶部</small></span>
        <input className="settings-input" value={widget.motto} maxLength={60} placeholder="Every Second Counts"
          onChange={(event) => props.onWidgetPreferences({ motto: event.target.value })} />
      </label>
      <label className="settings-row">
        <span><strong>四象限配色</strong></span>
        <select value={widget.quadrantPalette} onChange={(event) => props.onWidgetPreferences({ quadrantPalette: event.target.value as import('@focusnotes/core').QuadrantPaletteId })}>
          <option value="white">纯白</option>
          <option value="classic">经典</option>
          <option value="klein">克莱因蓝</option>
          <option value="morandi">莫兰迪</option>
          <option value="dusk">暮色</option>
        </select>
      </label>
      <div className="effect-grid" role="group" aria-label="小组件质感">
        {EFFECTS.map(({ id, label, hint, icon: Icon }) => (
          <button type="button" key={id} className={`effect-card effect-${id}${widget.material === (id === 'solid' ? 'classic' : 'liquid') ? ' active' : ''}`}
            aria-pressed={widget.material === (id === 'solid' ? 'classic' : 'liquid')}
            onClick={() => props.onWidgetPreferences({ material: id === 'solid' ? 'classic' : 'liquid' })}>
            <Icon size={16} aria-hidden="true" />
            <span><strong>{label}</strong><small>{hint}</small></span>
          </button>
        ))}
      </div>
      {widget.material !== 'classic' && <>
        <label className="settings-row">
          <span><strong>玻璃强度</strong></span>
          <div className="range-wrap">
            <input type="range" min={0} max={100} step={1} value={widget.glassStrength}
              onChange={(event) => props.onWidgetPreferences({ glassStrength: event.currentTarget.valueAsNumber })} />
            <output>{widget.glassStrength}%</output>
          </div>
        </label>
        <div className="settings-row">
          <span><strong>玻璃透明度</strong></span>
          <button type="button" className="secondary-button" aria-expanded={glassOpen} onClick={() => setGlassOpen((open) => !open)}>
            {glassOpen ? '收起' : '调整'} · {widget.glassTransparency}%
          </button>
        </div>
        {glassOpen && <label className="settings-row">
          <span><strong>透明度</strong></span>
          <div className="range-wrap">
            <input type="range" min={0} max={100} step={1} value={widget.glassTransparency}
              onChange={(event) => props.onWidgetPreferences({ glassTransparency: Number(event.target.value) })} />
            <output>{widget.glassTransparency}%</output>
          </div>
        </label>}
      </>}
      {widget.material === 'classic' && <label className="settings-row">
        <span><strong>底色浓度</strong></span>
        <div className="range-wrap">
          <input type="range" min={20} max={100} step={1} value={widget.opacity}
            onChange={(event) => props.onWidgetPreferences({ opacity: Number(event.target.value) })} />
          <output>{widget.opacity}%</output>
        </div>
      </label>}
      <label className="settings-row">
        <span><strong><Type size={12} /> 文字大小</strong></span>
        <div className="range-wrap">
          <input type="range" min={80} max={140} step={5} value={widget.fontSize}
            onChange={(event) => props.onWidgetPreferences({ fontSize: Number(event.target.value) })} />
          <output>{widget.fontSize}%</output>
        </div>
      </label>
      <label className="settings-row">
        <span><strong>动效</strong></span>
        <select value={props.motion} onChange={(event) => props.onMotion(event.target.value)}>
          <option value="full">完整</option>
          <option value="light">轻量</option>
          <option value="off">关闭</option>
        </select>
      </label>
    </div>

    <div className="settings-group">
      <span className="settings-label"><Magnet size={12} /> 磁吸位置</span>
      <div className="snap-grid">
        {SNAP_OPTIONS.map((option) => (
          <button key={option.id} disabled={option.id === 'follow-app' && props.widgetDisplayMode === 'desktop'}
            className={`snap-chip${widgetSnap === option.id ? ' active' : ''}`}
            onClick={() => props.onWidgetPreferences({ snap: option.id })}>{option.label}</button>
        ))}
      </div>
    </div>

    <div className="settings-group">
      <span className="settings-label"><Layers size={12} /> 布局预设</span>
      <div className="preset-save">
        <input className="preset-input" value={presetName} maxLength={24} placeholder="例如：写作模式"
          onChange={(event) => setPresetName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && presetName.trim()) { props.onSavePreset(presetName); setPresetName('') } }} />
        <button className="secondary-button" disabled={!presetName.trim()}
          onClick={() => { props.onSavePreset(presetName); setPresetName('') }}>保存当前</button>
      </div>
      {props.widgetPresets.length > 0 ? <div className="preset-list">
        {props.widgetPresets.map((preset) => (
          <div key={preset.id} className="preset-row">
            <span title={preset.name}>{preset.name}</span>
            <button className="preset-action" onClick={() => props.onApplyPreset(preset.id)}>应用</button>
            <button className="preset-action danger" onClick={() => props.onDeletePreset(preset.id)} aria-label={`删除预设 ${preset.name}`}>删除</button>
          </div>
        ))}
      </div> : <p className="settings-hint">保存显示方式、材质、动效和磁吸位置，之后一键切换。</p>}
    </div>

    <div className="settings-group widget-settings">
      {WIDGET_KINDS.map(({ kind }) => {
        const meta = WIDGET_LABELS[kind]
        const active = props.widgets.includes(kind)
        const index = props.widgets.indexOf(kind)
        return <div key={kind} className={`widget-setting-row${active ? ' active' : ''}`}>
          <button className={`widget-setting${active ? ' active' : ''}`} onClick={() => props.onWidgets(active ? props.widgets.filter((item) => item !== kind) : [...props.widgets, kind])}>
            <span className={`widget-setting-icon${active ? ' active' : ''}`}>{active ? <Check size={14} /> : '+'}</span>
            <span><strong>{meta.title}</strong><small>{meta.hint}</small></span>
          </button>
          {active && <span className="widget-order-buttons">
            <button disabled={index <= 0} onClick={() => props.onWidgets(reorderWidget(props.widgets, kind, -1))} aria-label={`上移${meta.title}`} title="上移"><ArrowUp size={12} /></button>
            <button disabled={index < 0 || index >= props.widgets.length - 1} onClick={() => props.onWidgets(reorderWidget(props.widgets, kind, 1))} aria-label={`下移${meta.title}`} title="下移"><ArrowDown size={12} /></button>
          </span>}
        </div>
      })}
    </div>
  </div>
}
