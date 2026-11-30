import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { widgetDragRegionViolations, widgetMenuHasBounds, widgetMouseThrough } from '../src/index'

const css = readFileSync(new URL('../../../apps/desktop/src/widget.css', import.meta.url), 'utf8')

describe('小部件点击交互契约', () => {
  it('drag 区内所有可点元素必须声明 no-drag', () => {
    // .widget-grip 带 -webkit-app-region: drag，落在其中的按钮若不声明 no-drag，Electron 会把点击当拖动吞掉
    expect(widgetDragRegionViolations(css, ['.widget-more', '.widget-menu', '.widget-menu button'])).toEqual([])
  })

  it('clickThrough 下悬停可交互元素时不能穿透鼠标，否则首点被吞', () => {
    expect(widgetMouseThrough(true, false)).toBe(true)
    expect(widgetMouseThrough(true, true)).toBe(false)
    expect(widgetMouseThrough(false, true)).toBe(false)
  })

  it('弹出菜单必须有高度上限与内部滚动，避免被窗口 overflow 裁剪', () => {
    expect(widgetMenuHasBounds(css)).toBe(true)
  })
})
