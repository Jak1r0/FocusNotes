import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')

describe('桌面设置页分区契约', () => {
  it('主窗口设置页保留独立的 widgets 分区，而不是塞进通用', () => {
    const source = read('apps/desktop/src/components/SettingsDialog.tsx')
    expect(source).toMatch(/type Section = [^\n]*'widgets'/)
    expect(source).toMatch(/id: 'widgets'/)
    expect(source).toMatch(/section === 'widgets'/)
  })

  it('小部件 ··· 菜单仍然打开独立设置窗口', () => {
    const source = read('apps/desktop/electron/main.cjs')
    expect(source).toMatch(/ipcMain\.on\('widget:open-settings', \(\) => createWidgetSettingsWindow\(\)\)/)
  })

  it('启动迁移不得调用 Electron 不存在的 localAppData 路径名，且失败不能阻断启动', () => {
    const source = read('apps/desktop/electron/main.cjs')
    expect(source).not.toMatch(/app\.getPath\('localAppData'\)/)
    expect(source).toMatch(/function restoreLegacyDataDir\(\) \{[\s\S]*?try \{[\s\S]*?\} catch \{/ )
  })
})

describe('手机端待办页刷新契约', () => {
  it('待办页挂载 RefreshControl 并接远端拉取', () => {
    const source = read('apps/mobile/App.tsx')
    expect(source).toMatch(/refreshControl=/)
    expect(source).toMatch(/onRefresh=\{\(\) => void refreshTodos\(\)\}/)
    expect(source).toMatch(/未配置同步/)
  })
})
