import type { WidgetKind } from './types'

/** 小组件布局尺寸。命名按「列 x 行」理解，但判定以 span 面积/形状为准。 */
export type WidgetLayout = '1x1' | '1x2' | '2x2' | '2x4'

/**
 * 根据桌面上小组件占用的格数（spanX 列、spanY 行）选择最合适的布局。
 * 规则：单格 → 1x1；单行（矮）→ 1x2；不超过 2x2 → 2x2；其余 → 2x4。
 */
export function pickWidgetLayout(spanX: number, spanY: number): WidgetLayout {
  const x = Number.isFinite(spanX) ? Math.max(1, Math.round(spanX)) : 1
  const y = Number.isFinite(spanY) ? Math.max(1, Math.round(spanY)) : 1
  if (x <= 1 && y <= 1) return '1x1'
  if (y <= 1) return '1x2'
  if (x <= 2 && y <= 2) return '2x2'
  return '2x4'
}

/** 小部件模块上移/下移；越界时返回原数组，便于安全reducer使用。 */
export function reorderWidget(kinds: readonly WidgetKind[], kind: WidgetKind, direction: -1 | 1): WidgetKind[] {
  const index = kinds.indexOf(kind)
  const target = index + direction
  if (index < 0 || target < 0 || target >= kinds.length) return [...kinds]
  const next = [...kinds]
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  return next
}

/** 置顶模块排在最前，其余保持原顺序。 */
export function pinnedWidgetOrder(kinds: readonly WidgetKind[], pinned: WidgetKind | null): WidgetKind[] {
  if (!pinned || !kinds.includes(pinned)) return [...kinds]
  return [pinned, ...kinds.filter((item) => item !== pinned)]
}

/** Electron drag 区内按钮必须声明 no-drag，否则点击被当作拖动吞掉。返回缺失声明的选择器。 */
export function widgetDragRegionViolations(css: string, selectors: readonly string[]): string[] {
  return selectors.filter((selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const rule = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))
    return !rule || !/-webkit-app-region\s*:\s*no-drag/.test(rule[1] ?? '')
  })
}

/** clickThrough 开启时，只有未悬停在可交互元素上才让鼠标穿透，避免首点被吞。 */
export function widgetMouseThrough(clickThrough: boolean, hoveringInteractive: boolean): boolean {
  return clickThrough && !hoveringInteractive
}

/** 弹出菜单需带高度上限和内部滚动，防止被窗口的 overflow:hidden 裁剪。 */
export function widgetMenuHasBounds(css: string): boolean {
  const rule = css.match(/\.widget-menu\s*\{([^}]*)\}/)
  if (!rule) return false
  return /max-height\s*:/.test(rule[1] ?? '') && /overflow-y\s*:/.test(rule[1] ?? '')
}
