import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { refreshIndicator } from '../src/index'

const require = createRequire(import.meta.url)
const maintenance = require('../../../apps/desktop/electron/maintenance.cjs')

describe('开机自启登录项参数', () => {
  it('读取登录项时使用与写入完全一致的 args，否则 Electron 精确比较会永远返回关闭', () => {
    const writeArgs = maintenance.loginItemArgs()
    const readOptions = maintenance.loginItemReadOptions(writeArgs)
    expect(writeArgs).toEqual(['--hidden'])
    expect(readOptions).toEqual({ args: ['--hidden'] })
    expect(readOptions.args).not.toBe(writeArgs)
  })
})

describe('桌面数据目录解析', () => {
  it('正式版固定使用 Roaming 下的数据目录，避免覆盖安装被卸载器删掉', () => {
    expect(maintenance.resolveDesktopDataDir({
      packaged: true,
      appData: 'C:/Users/me/AppData/Roaming',
      installDir: 'C:/Users/me/AppData/Local/Programs/FocusNotes',
      devDir: 'D:/repo/apps/desktop/data-dev',
    })).toBe('C:/Users/me/AppData/Roaming/FocusNotes/FocusNotesData')
  })

  it('开发版仍使用项目内数据目录', () => {
    expect(maintenance.resolveDesktopDataDir({
      packaged: false,
      appData: 'C:/Users/me/AppData/Roaming',
      installDir: 'C:/Programs/FocusNotes',
      devDir: 'D:/repo/apps/desktop/data-dev',
    })).toBe('D:/repo/apps/desktop/data-dev')
  })
})

describe('旧目录迁移决策', () => {
  it('目标不存在时直接复制', () => {
    expect(maintenance.migrationTarget('C:/new/ai.json', true, false, 'stamp')).toBe('C:/new/ai.json')
  })

  it('目标已存在时另存带时间戳的备份，绝不覆盖新数据', () => {
    expect(maintenance.migrationTarget('C:/new/ai.json', true, true, 'stamp')).toBe('C:/new/ai.json.migrated-stamp')
  })

  it('源不存在时不迁移', () => {
    expect(maintenance.migrationTarget('C:/new/ai.json', false, false, 'stamp')).toBeNull()
  })

  it('默认安装目录由 LOCALAPPDATA 推导，而不是 Electron 不存在的 path 名', () => {
    expect(maintenance.defaultInstallDir('C:/Users/me/AppData/Local')).toBe('C:/Users/me/AppData/Local/Programs/FocusNotes')
  })

  it('候选目录去重并排除目标本身', () => {
    expect(maintenance.legacyDataDirs({
      target: 'C:/new/FocusNotesData',
      installDir: 'C:/old/FocusNotesData',
      registered: 'C:/old/FocusNotesData',
      defaultInstallDir: 'C:/Programs/FocusNotes/FocusNotesData',
    })).toEqual(['C:/old/FocusNotesData', 'C:/Programs/FocusNotes/FocusNotesData'])
  })
})

describe('桌面小部件开机自启状态', () => {
  it('只有显式的布尔值才作为权威；旧版本没有该字段或字段损坏时返回 undefined 交给渲染端对账', () => {
    expect(maintenance.normalizeWidgetEnabled({ widgetEnabled: false })).toBe(false)
    expect(maintenance.normalizeWidgetEnabled({ widgetEnabled: true })).toBe(true)
    expect(maintenance.normalizeWidgetEnabled({ displayMode: 'desktop' })).toBeUndefined()
    expect(maintenance.normalizeWidgetEnabled({ widgetEnabled: 'no' })).toBeUndefined()
    expect(maintenance.normalizeWidgetEnabled(null)).toBeUndefined()
  })

  it('写盘载荷只在有权威值时携带 widgetEnabled，不擅自把关闭的小部件打开', () => {
    const payload = maintenance.widgetStatePayload({
      displayMode: 'desktop', positions: {}, lastDisplayId: 1, widgetEnabled: false,
    })
    expect(payload.widgetEnabled).toBe(false)
    expect(payload.displayMode).toBe('desktop')
    expect(maintenance.widgetStatePayload({
      displayMode: 'floating', positions: {}, lastDisplayId: 1, widgetEnabled: undefined,
    }).widgetEnabled).toBeUndefined()
  })
})

describe('手机端刷新指示', () => {
  it('只有主动拉取才显示刷新动画，自动上传不应触发', () => {
    expect(refreshIndicator(true, false)).toBe(true)
    expect(refreshIndicator(false, false)).toBe(false)
    expect(refreshIndicator(false, true)).toBe(false)
  })
})
