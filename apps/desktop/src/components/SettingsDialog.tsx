import { useEffect, useState } from 'react'
import {
  Check,
  Cloud,
  Database,
  Download,
  Droplets,
  FileSpreadsheet,
  FolderOpen,
  History,
  LayoutGrid,
  Monitor,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Moon,
  NotebookPen,
  Palette,
  Settings2,
  Sparkles,
  Sun,
  Sunrise,
  Timer,
  Type,
  Upload,
  X,
} from 'lucide-react'
import {
  FONT_OPTIONS,
  NAV_ITEMS,
  type FontId,
  type NavId,
  type WidgetKind,
  type WidgetPreferences,
  type WidgetPreset,
  type WorkspacePreferences,
} from '@focusnotes/core'
import type { ThemeMode, WidgetDisplayMode, WindowEffect } from '../desktop'
import { WINDOW_BACKGROUNDS, WINDOW_BACKGROUND_GROUPS, type WindowBackgroundId } from '../windowBackgrounds'
import { PALETTES, type PaletteId } from '../palettes'
import { MOTION_OPTIONS, resolveMotion, type MotionMode } from '../motion'
import { GiteePanel } from './GiteePanel'
import { AiPanel } from './AiPanel'
import { WidgetSettingsPanel } from './WidgetSettingsPanel'

interface SettingsDialogProps {
  initialSection?: Section
  theme: ThemeMode
  palette: PaletteId
  dark: boolean
  onPalette: (palette: PaletteId) => void
  motion: MotionMode
  onMotion: (motion: MotionMode) => void
  alwaysOnTop: boolean
  opacity: number
  windowEffect: WindowEffect
  liquidStrength: number
  windowBackground: WindowBackgroundId
  windowBlur: number
  glassBackground: 'system' | 'image'
  glassImage: string | null
  backgroundBusy: boolean
  backgroundError: string
  remindersEnabled: boolean
  launchAtLogin: boolean
  launchError: string
  onLaunchAtLogin: (value: boolean) => void
  widgetEnabled: boolean
  widgetDisplayMode: WidgetDisplayMode
  widgetModePending: boolean
  widgetModeError: string
  widgetPresets: WidgetPreset[]
  widgets: WidgetKind[]
  onWidgetEnabled: (enabled: boolean) => void
  onWidgetDisplayMode: (mode: WidgetDisplayMode) => void
  onSaveWidgetPreset: (name: string) => void
  onApplyWidgetPreset: (id: string) => void
  onDeleteWidgetPreset: (id: string) => void
  onWidgets: (widgets: WidgetKind[]) => void
  onWidgetPreferences: (patch: Partial<WidgetPreferences>) => void
  onWidgetMotion: (motion: MotionMode) => void
  leadMinutes: number
  preferences: WorkspacePreferences
  profileName: string
  dataDir: string
  onTheme: (theme: ThemeMode) => void
  onAlwaysOnTop: (value: boolean) => void
  onOpacity: (value: number) => void
  onWindowEffect: (effect: WindowEffect) => void
  onLiquidStrength: (strength: number) => void
  onWindowBackground: (background: WindowBackgroundId) => void
  onWindowBlur: (blur: number) => void
  onGlassBackground: (mode: 'system' | 'image') => void
  onPickGlassBackground: () => void
  onClearGlassBackground: () => void
  railExpanded: boolean
  onRailExpanded: (expanded: boolean) => void
  onReminders: (enabled: boolean, leadMinutes: number) => void
  onPreferences: (patch: Partial<WorkspacePreferences>) => void
  onNavigation: (patch: { navOrder?: NavId[]; navHidden?: NavId[] }) => void
  onExportPersonal: (kind: 'lists' | 'habits' | 'history' | 'all') => void
  onImportPersonal: () => void
  onOpenProfile: () => void
  onGiteeChanged?: () => void
  onAiSaved?: () => void
  onReveal: () => void
  onClose: () => void
}

type Section = 'general' | 'focus' | 'widgets' | 'data' | 'ai'

const THEMES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'system', label: '跟随系统', icon: Monitor },
  { id: 'light', label: '浅色', icon: Sun },
  { id: 'dark', label: '深色', icon: Moon },
  { id: 'sun', label: '日出日落', icon: Sunrise },
]

const EFFECTS: { id: WindowEffect; label: string; hint: string; icon: typeof Sparkles }[] = [
  { id: 'solid', label: '纯色', hint: '清晰稳定', icon: Sparkles },
  { id: 'liquid', label: '液态玻璃', hint: '半透明渐层与边缘高光', icon: Droplets },
]

function EffectPicker({ value, onChange }: { value: WindowEffect; onChange: (effect: WindowEffect) => void }) {
  return (
    <div className="effect-grid" role="group" aria-label="窗口质感">
      {EFFECTS.map(({ id, label, hint, icon: Icon }) => (
        <button type="button" key={id} className={`effect-card effect-${id}${id === value ? ' active' : ''}`}
          aria-pressed={id === value} onClick={() => onChange(id)}>
          <Icon size={16} aria-hidden="true" />
          <span><strong>{label}</strong><small>{hint}</small></span>
        </button>
      ))}
    </div>
  )
}

function BlurControl({ value, onChange }: { value: number; onChange: (blur: number) => void }) {
  return <label className="settings-row">
    <span><strong>模糊强度</strong><small>调整壁纸图层的模糊程度</small></span>
    <div className="range-wrap">
      <input type="range" min={0} max={32} step={1} value={value} aria-label="模糊强度"
        onChange={(event) => onChange(Number(event.target.value))} />
      <output>{value} px</output>
    </div>
  </label>
}

const SECTIONS: { id: Section; label: string; icon: typeof Palette }[] = [
  { id: 'general', label: '通用', icon: Settings2 },
  { id: 'focus', label: '专注设置', icon: Timer },
  { id: 'widgets', label: '桌面小部件', icon: LayoutGrid },
  { id: 'data', label: '数据与档案', icon: Database },
  { id: 'ai', label: 'AI 助手', icon: Sparkles },
]

export function SettingsDialog(props: SettingsDialogProps) {
  const [section, setSection] = useState<Section>(props.initialSection ?? 'general')
  const [version, setVersion] = useState('0.1.4')
  const [uiScale, setUiScale] = useState(() => {
    const saved = Number(localStorage.getItem('focusnotes.uiScale') ?? 1)
    return Number.isFinite(saved) && saved >= 0.8 && saved <= 1.4 ? saved : 1
  })

  useEffect(() => {
    void window.focusDesktop?.appVersion().then((value) => { if (value) setVersion(value) }).catch(() => undefined)
  }, [])

  function changeUiScale(value: number) {
    const next = Math.round(Math.min(1.4, Math.max(0.8, value)) * 20) / 20
    setUiScale(next)
    localStorage.setItem('focusnotes.uiScale', String(next))
    void window.focusDesktop?.setZoom(next)
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className="settings-dialog" role="dialog" aria-modal="true" aria-label="设置">
        <aside className="settings-nav">
          <div className="settings-title"><Settings2 size={16} /><span>设置</span></div>
          {SECTIONS.map((item) => {
            const Icon = item.icon
            return (
              <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => setSection(item.id)}>
                <Icon size={15} /> {item.label}
              </button>
            )
          })}
          <div className="settings-nav-foot">
            <span className="brand-mark small"><NotebookPen size={12} /></span>
            <div><strong>FocusNotes</strong><small>v{version}</small></div>
          </div>
        </aside>

        <section className="settings-body">
          <button className="icon-button settings-close" onClick={props.onClose} aria-label="关闭"><X size={16} /></button>

          {section === 'general' && (
            <>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>开机自启</strong><small>登录 Windows 后在托盘启动，不显示主窗口</small></span>
                  <button className={`switch${props.launchAtLogin ? ' on' : ''}`} onClick={() => props.onLaunchAtLogin(!props.launchAtLogin)} aria-label="开机自启"><i /></button>
                </label>
                {props.launchError && <p className="form-error" role="alert">{props.launchError}</p>}
              </div>
              <header className="settings-head"><h2>外观与窗口</h2><p>让 FocusNotes 更符合你的桌面。</p></header>
              <div className="settings-group">
                <span className="settings-label">深浅模式</span>
                <div className="theme-grid">
                  {THEMES.map((theme) => {
                    const Icon = theme.icon
                    return (
                      <button key={theme.id} className={`theme-card${props.theme === theme.id ? ' active' : ''}`} onClick={() => props.onTheme(theme.id)}>
                        <span className={`theme-preview ${theme.id}`}><Icon size={16} /></span>
                        <span>{theme.label}</span>
                        {props.theme === theme.id && <Check size={13} className="theme-check" />}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="settings-group">
                <span className="settings-label"><Palette size={12} /> 配色方案</span>
                <div className="palette-grid" role="group" aria-label="配色方案">
                  {PALETTES.map((palette) => {
                    const colors = props.dark ? palette.dark : palette.light
                    const selected = props.palette === palette.id
                    return <button type="button" key={palette.id} className={`palette-card${selected ? ' active' : ''}`}
                      aria-pressed={selected} onClick={() => props.onPalette(palette.id)}>
                      <span className="palette-swatches" aria-hidden="true">
                        {[colors[0], colors[1], colors[2], colors[5]].map((color) => (
                          <i key={color} style={{ backgroundColor: color }} />
                        ))}
                      </span>
                      <span>{palette.label}</span>
                      {selected && <Check size={13} className="palette-check" aria-hidden="true" />}
                    </button>
                  })}
                </div>
              </div>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>动效强度</strong><small>同时跟随系统的减少动画设置</small></span>
                  <select aria-label="动效强度" value={props.motion}
                    onChange={(event) => props.onMotion(resolveMotion(event.target.value))}>
                    {MOTION_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="settings-group">
                <span className="settings-label"><Type size={12} /> 显示字体</span>
                <div className="font-grid">
                  {FONT_OPTIONS.map((font) => (
                    <button key={font.id} className={`font-card${props.preferences.font === font.id ? ' active' : ''}`}
                      style={{ fontFamily: font.family }}
                      onClick={() => props.onPreferences({ font: font.id as FontId })}>
                      <span className="font-sample">Aa 文字</span>
                      <strong>{font.label}</strong>
                      <small>{font.category}</small>
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>窗口透明度</strong><small>20% – 100% 线性调节</small></span>
                  <div className="range-wrap">
                    <input type="range" min={20} max={100} step={1} value={props.opacity} onChange={(event) => props.onOpacity(Number(event.target.value))} />
                    <output>{Math.round(props.opacity)}%</output>
                  </div>
                </label>
              </div>
              <div className="settings-group">
                <span className="settings-label"><Palette size={12} /> 界面文字大小</span>
                <p className="settings-hint">整体缩放界面文字与控件，当前 {Math.round(uiScale * 100)}%。</p>
                <input type="range" min={0.8} max={1.4} step={0.05} value={uiScale}
                  onChange={(event) => changeUiScale(Number(event.target.value))} aria-label="界面文字大小" />
                <div className="scale-legend"><span>80%</span><span>100%</span><span>140%</span></div>
              </div>
              <div className="settings-group">
                <span className="settings-label" id="window-background-label">主窗口背景</span>
                <div role="group" aria-labelledby="window-background-label">
                  {WINDOW_BACKGROUND_GROUPS.map((group) => (
                    <div key={group.id}>
                      {group.label && <span className="background-category">{group.label}</span>}
                      <div className={`background-grid${group.id === 'system' ? ' background-grid-system' : ''}`}>
                        {WINDOW_BACKGROUNDS.filter((background) => background.group === group.id).map(({ id, label, image }) => {
                          const selected = props.windowBackground === id
                          return (
                            <button key={id} type="button" className={`theme-card${selected ? ' active' : ''}`}
                              aria-pressed={selected} onClick={() => props.onWindowBackground(id)}>
                              {image ? <span className="background-card-preview" aria-hidden="true"><img src={image} alt="" /></span>
                                : id === 'desktop' ? <Monitor size={15} aria-hidden="true" /> : <LayoutGrid size={15} aria-hidden="true" />}
                              <span>{label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="settings-group">
                <span className="settings-label">窗口质感</span>
                <EffectPicker value={props.windowEffect} onChange={props.onWindowEffect} />
                {props.windowEffect === 'liquid' && (
                  <label className="settings-row">
                    <span><strong>玻璃强度</strong><small>从柔和雾面到明亮玻璃，调节通透度、折射和高光</small></span>
                    <div className="range-wrap">
                      <input type="range" min={0} max={100} step={1} value={props.liquidStrength}
                        onChange={(event) => props.onLiquidStrength(event.currentTarget.valueAsNumber)}
                        aria-label="玻璃强度" aria-valuetext={`${props.liquidStrength}%`} />
                      <output>{props.liquidStrength}%</output>
                    </div>
                  </label>
                )}
              </div>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>玻璃背景</strong><small>使用主题底色或自定义图片</small></span>
                  <select value={props.glassBackground} onChange={(event) => props.onGlassBackground(event.target.value as 'system' | 'image')}>
                    <option value="system">主题底色</option>
                    <option value="image">自定义图片</option>
                  </select>
                </label>
                {props.glassBackground === 'image' && (
                  <div className="background-actions">
                    <button className="secondary-button" disabled={props.backgroundBusy} onClick={props.onPickGlassBackground}>
                      {props.glassImage ? '更换图片' : '选择图片'}
                    </button>
                    {props.glassImage && <button className="secondary-button" onClick={props.onClearGlassBackground}>清除</button>}
                    {props.backgroundError && <p className="form-error" role="alert">{props.backgroundError}</p>}
                    {props.glassImage && <img className="background-preview" src={props.glassImage} alt="自定义玻璃背景预览" />}
                  </div>
                )}
                {props.windowEffect === 'liquid' && (props.windowBackground !== 'default' || (props.glassBackground === 'image' && props.glassImage)) &&
                  <BlurControl value={props.windowBlur} onChange={props.onWindowBlur} />}
              </div>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>窗口置顶</strong><small>始终显示在其他应用之上</small></span>
                  <button className={`switch${props.alwaysOnTop ? ' on' : ''}`} onClick={() => props.onAlwaysOnTop(!props.alwaysOnTop)} aria-label="窗口置顶"><i /></button>
                </label>
              </div>
              <div className="settings-group">
                <span className="settings-label"><LayoutGrid size={12} /> 左侧功能栏</span>
                <label className="settings-row">
                  <span><strong>导航展开方式</strong><small>仅图标时悬停显示名称</small></span>
                  <select value={props.railExpanded ? 'expanded' : 'compact'} onChange={(event) => props.onRailExpanded(event.target.value === 'expanded')}>
                    <option value="compact">仅图标</option>
                    <option value="expanded">常展开</option>
                  </select>
                </label>
                <div className="nav-list">
                  {(() => {
                    const full = NAV_ITEMS.map((item) => item.id)
                    const ordered = [...props.preferences.navOrder.filter((id) => full.includes(id)), ...full.filter((id) => !props.preferences.navOrder.includes(id))]
                    return ordered
                  })().map((id, index, list) => {
                    const meta = NAV_ITEMS.find((item) => item.id === id)
                    const hidden = props.preferences.navHidden.includes(id)
                    return <div key={id} className={`nav-row${hidden ? ' hidden' : ''}`}>
                      <button className="mini-action" disabled={index === 0}
                        onClick={() => {
                          const next = [...list]
                          ;[next[index - 1], next[index]] = [next[index]!, next[index - 1]!]
                          props.onNavigation({ navOrder: next })
                        }} aria-label="上移"><ArrowUp size={11} /></button>
                      <button className="mini-action" disabled={index === list.length - 1}
                        onClick={() => {
                          const next = [...list]
                          ;[next[index], next[index + 1]] = [next[index + 1]!, next[index]!]
                          props.onNavigation({ navOrder: next })
                        }} aria-label="下移"><ArrowDown size={11} /></button>
                      <span className="nav-label">{meta?.label ?? id}</span>
                      <button className="mini-action" onClick={() => props.onNavigation({
                        navHidden: hidden ? props.preferences.navHidden.filter((item) => item !== id) : [...props.preferences.navHidden, id],
                      })} aria-label={hidden ? '显示' : '隐藏'}>{hidden ? <EyeOff size={11} /> : <Eye size={11} />}</button>
                    </div>
                  })}
                </div>
                <p className="settings-hint">用箭头调整顺序，点击眼睛图标显示或隐藏功能项。</p>
              </div>
            </>
          )}

          {section === 'general' && (
            <>
              <header className="settings-head"><h2>提醒与通知</h2><p>在合适的时间提醒你，而不是打断你。</p></header>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>启用提醒</strong><small>到期任务会通过系统通知提醒</small></span>
                  <button className={`switch${props.remindersEnabled ? ' on' : ''}`} onClick={() => props.onReminders(!props.remindersEnabled, props.leadMinutes)} aria-label="启用提醒"><i /></button>
                </label>
                <label className="settings-row">
                  <span><strong>提前提醒</strong><small>在截止时间之前多久提醒</small></span>
                  <select value={props.leadMinutes} onChange={(event) => props.onReminders(props.remindersEnabled, Number(event.target.value))} disabled={!props.remindersEnabled}>
                    {[0, 5, 10, 15, 30, 60].map((minute) => <option key={minute} value={minute}>{minute === 0 ? '准时' : `${minute} 分钟`}</option>)}
                  </select>
                </label>
              </div>
            </>
          )}

          {section === 'focus' && (
            <>
              <header className="settings-head"><h2>专注设置</h2><p>配置番茄钟和每日目标。</p></header>
              <div className="settings-group two-col">
                <label className="settings-field"><span>专注时长（分钟）</span><input type="number" min={1} max={180} value={props.preferences.pomodoroMinutes} onChange={(event) => props.onPreferences({ pomodoroMinutes: Number(event.target.value) })} /></label>
                <label className="settings-field"><span>短休息（分钟）</span><input type="number" min={1} max={60} value={props.preferences.shortBreakMinutes} onChange={(event) => props.onPreferences({ shortBreakMinutes: Number(event.target.value) })} /></label>
                <label className="settings-field"><span>长休息（分钟）</span><input type="number" min={1} max={120} value={props.preferences.longBreakMinutes} onChange={(event) => props.onPreferences({ longBreakMinutes: Number(event.target.value) })} /></label>
                <label className="settings-field"><span>每日目标（个番茄）</span><input type="number" min={1} max={24} value={props.preferences.dailyGoal} onChange={(event) => props.onPreferences({ dailyGoal: Number(event.target.value) })} /></label>
              </div>
              <div className="settings-group">
                <label className="settings-row">
                  <span><strong>完成提示音</strong><small>每段专注结束时播放轻提示</small></span>
                  <button className={`switch${props.preferences.sound ? ' on' : ''}`} onClick={() => props.onPreferences({ sound: !props.preferences.sound })} aria-label="提示音"><i /></button>
                </label>
              </div>
            </>
          )}

          {section === 'widgets' && (
            <WidgetSettingsPanel
              widgetEnabled={props.widgetEnabled}
              widgetDisplayMode={props.widgetDisplayMode}
              widgetModePending={props.widgetModePending}
              widgetModeError={props.widgetModeError}
              widget={props.preferences.widget}
              widgets={props.widgets}
              widgetPresets={props.widgetPresets}
              motion={props.motion}
              onWidgetEnabled={props.onWidgetEnabled}
              onWidgetDisplayMode={props.onWidgetDisplayMode}
              onWidgetPreferences={props.onWidgetPreferences}
              onWidgets={props.onWidgets}
              onSavePreset={props.onSaveWidgetPreset}
              onApplyPreset={props.onApplyWidgetPreset}
              onDeletePreset={props.onDeleteWidgetPreset}
              onMotion={(motion) => props.onWidgetMotion(motion as MotionMode)}
            />
          )}

          {section === 'data' && (
            <>
              <header className="settings-head"><h2>数据与档案</h2><p>所有数据都保存在本机。</p></header>
              <GiteePanel onChanged={() => props.onGiteeChanged?.()} />
              <div className="settings-group">
                <button className="settings-row clickable" onClick={props.onOpenProfile}>
                  <span><strong>当前档案</strong><small>{props.profileName}</small></span>
                  <span className="row-arrow">切换 / 管理 →</span>
                </button>
                <div className="settings-row">
                  <span><strong>数据目录</strong><small className="path-text">{props.dataDir || '浏览器本地存储'}</small></span>
                  <button className="ghost-button small" onClick={props.onReveal}>打开目录</button>
                </div>
              </div>
              <div className="settings-group">
                <span className="settings-label"><FileSpreadsheet size={12} /> 个人文件</span>
                <div className="personal-grid">
                  <button className="personal-item" onClick={() => props.onExportPersonal('lists')}><Download size={13} /><span><strong>清单表格</strong><small>导出 CSV</small></span></button>
                  <button className="personal-item" onClick={() => props.onExportPersonal('habits')}><Download size={13} /><span><strong>习惯记录</strong><small>导出 CSV</small></span></button>
                  <button className="personal-item" onClick={() => props.onExportPersonal('history')}><History size={13} /><span><strong>历史信息</strong><small>打卡与专注</small></span></button>
                  <button className="personal-item" onClick={() => props.onExportPersonal('all')}><FolderOpen size={13} /><span><strong>完整备份</strong><small>导出 JSON</small></span></button>
                  <button className="personal-item wide" onClick={props.onImportPersonal}><Upload size={13} /><span><strong>导入个人文件</strong><small>支持 CSV / JSON，合并到当前档案</small></span></button>
                </div>
              </div>
              <div className="settings-note">
                <Cloud size={15} />
                <p>FocusNotes 不上传任务内容。档案以 JSON 保存在本机，清单与习惯可导出为 CSV 表格。</p>
              </div>
            </>
          )}

          {section === 'ai' && (
            <>
              <header className="settings-head"><h2>AI 助手</h2><p>接入 OpenAI 兼容大模型，助手即可理解自然语言。</p></header>
              <AiPanel onSaved={() => props.onAiSaved?.()} onPreferences={(patch) => props.onPreferences({ ui: { ...props.preferences.ui, ...patch } })} />
            </>
          )}
        </section>
      </div>
    </div>
  )
}
