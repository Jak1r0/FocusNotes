import { Minus, PanelLeftClose, PanelLeftOpen, Search, Settings2, X } from 'lucide-react'
import { updateGlassPointer } from '../glassInteraction'
import { useToolbarGlass } from './useToolbarGlass'

interface TopBarProps {
  title: string
  subtitle: string
  sidebarVisible: boolean
  sidebarAvailable: boolean
  liquid: boolean
  dark: boolean
  glassBackdrop: string
  liquidStrength: number
  glassMotion: boolean
  onToggleSidebar: () => void
  onSearch: () => void
  onSettings: () => void
  onMinimize: () => void
  onClose: () => void
}

export function TopBar({ title, subtitle, sidebarVisible, sidebarAvailable, liquid, dark, glassBackdrop, liquidStrength, glassMotion, onToggleSidebar, onSearch, onSettings, onMinimize, onClose }: TopBarProps) {
  const toolbar = useToolbarGlass(liquid, {
    appearance: dark ? 'dark' : 'light',
    backdrop: glassBackdrop,
    tintAmount: 1 - liquidStrength / 100,
    specular: glassMotion,
  })
  const SidebarIcon = sidebarVisible ? PanelLeftClose : PanelLeftOpen
  const sidebarLabel = sidebarVisible ? '收起清单栏' : '展开清单栏'
  const hint = (label: string) => liquid
    ? { 'data-tooltip': label, onPointerMove: updateGlassPointer }
    : { title: label }
  return (
    <header className="topbar">
      <div className="topbar-leading">
        {sidebarAvailable && <button className="icon-button sidebar-toggle" onClick={onToggleSidebar} title={sidebarLabel}
          aria-label={sidebarLabel} aria-expanded={sidebarVisible} aria-controls="workspace-sidebar">
          <SidebarIcon size={18} />
        </button>}
        <div className="topbar-title">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="topbar-actions" ref={toolbar}>
        <button className="icon-button" onClick={onSearch} {...hint('搜索（Ctrl+K）')} aria-label="搜索" aria-keyshortcuts="Control+K">
          <Search size={17} />
        </button>
        <button className="icon-button" onClick={onSettings} {...hint('设置')} aria-label="设置">
          <Settings2 size={17} />
        </button>
        <span className="topbar-divider" />
        <button className="icon-button" onClick={onMinimize} {...hint('最小化到托盘')} aria-label="最小化到托盘">
          <Minus size={17} />
        </button>
        <button className="icon-button danger-hover" onClick={onClose} {...hint('关闭')} aria-label="关闭">
          <X size={17} />
        </button>
      </div>
    </header>
  )
}
