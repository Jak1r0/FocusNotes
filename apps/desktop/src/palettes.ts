const COLOR_ROLES = ['page', 'rail', 'surface', 'text', 'muted', 'accent', 'on-accent', 'danger'] as const

type PaletteStyle = {
  /** 主题字体栈（仅在用户字体为「系统默认」时生效） */
  font?: string
  /** 圆角令牌：sm / base / lg / xl */
  radius?: readonly string[]
  /** 阴影令牌：sm / md / lg */
  shadow?: readonly string[]
}

type PaletteEntry = {
  id: string
  label: string
  light: readonly string[]
  dark: readonly string[]
  style?: PaletteStyle
}

// 顺序即回退顺序；首项 tide 为默认。前 7 项保持原样以确保老用户升级后观感不变。
// 用 satisfies 而非注解，保留 as const 的非空元组推断（PALETTES[0] 必定存在）。
export const PALETTES = [
  { id: 'tide', label: '潮汐', light: ['#ECF4F5', '#DEEDEF', '#FAFDFD', '#182B30', '#4D6268', '#126A73', '#FFFFFF', '#A23749'], dark: ['#101C20', '#101A1E', '#1B2C32', '#E9F6F7', '#A9C0C6', '#8ADCE1', '#12282C', '#FFA7AD'] },
  { id: 'classic', label: '经典蓝', light: ['#F4F5F7', '#E5E8ED', '#FFFFFF', '#171A20', '#6B7280', '#2F6FED', '#FFFFFF', '#DC2626'], dark: ['#15171B', '#101216', '#1E2127', '#F1F4F9', '#9098A5', '#5B9DFF', '#08111F', '#F87171'] },
  { id: 'mist', label: '雾蓝', light: ['#F4F7FB', '#E9EFF6', '#FFFFFF', '#172437', '#526174', '#275DBC', '#FFFFFF', '#A82A40'], dark: ['#121A27', '#182232', '#1C293A', '#EAF1FA', '#AEC0D4', '#8BB8FF', '#12233F', '#FFA6AD'] },
  { id: 'pine', label: '松绿', light: ['#F5F6F0', '#E9EDE3', '#FFFEFA', '#213129', '#4C6154', '#246954', '#FFFFFF', '#9B3434'], dark: ['#151E19', '#1C2821', '#243229', '#EDF5EC', '#B3C5B8', '#84C6A7', '#14291F', '#F2A5A0'] },
  { id: 'amber', label: '石墨琥珀', light: ['#F4F1EA', '#E9E4DA', '#FFFCF6', '#292724', '#62594E', '#8A530C', '#FFFFFF', '#A03336'], dark: ['#171715', '#22211E', '#2C2A25', '#F2EEE6', '#C5BCAF', '#FFC471', '#2D1B03', '#FFA39F'] },
  { id: 'teal', label: '海盐青', light: ['#F0F6F6', '#E0EEEE', '#FCFFFF', '#133033', '#486467', '#116971', '#FFFFFF', '#A12F44'], dark: ['#101E21', '#172B2E', '#1D363A', '#E7F6F5', '#A6C3C4', '#73D2CA', '#10292A', '#FFA7B1'] },
  { id: 'clay', label: '暖陶', light: ['#FBF4EE', '#F3E5DA', '#FFFBF7', '#392A24', '#6A5146', '#924827', '#FFFFFF', '#A02D46'], dark: ['#211815', '#2B201B', '#362820', '#F9EEE5', '#CEB6A7', '#F0AC85', '#311B11', '#FFA7AE'] },

  // —— 以下 12 项为新增主题（令牌级：颜色 / 字体 / 圆角 / 阴影）——
  {
    id: 'apple', label: 'Apple',
    light: ['#F5F5F7', '#E8E8ED', '#FFFFFF', '#1D1D1F', '#6E6E73', '#0071E3', '#FFFFFF', '#D70015'],
    dark: ['#000000', '#1D1D1F', '#1D1D1F', '#F5F5F7', '#A1A1A6', '#0A84FF', '#FFFFFF', '#FF453A'],
    style: { font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "PingFang SC", sans-serif', radius: ['10px', '14px', '18px', '24px'], shadow: ['0 1px 3px rgba(0,0,0,.08)', '0 6px 20px rgba(0,0,0,.10)', '0 16px 40px rgba(0,0,0,.14)'] },
  },
  {
    id: 'linear', label: 'Linear',
    light: ['#FFFFFF', '#F7F8F8', '#FFFFFF', '#08090A', '#62666D', '#5E6AD2', '#FFFFFF', '#E5484D'],
    dark: ['#08090A', '#0F1011', '#1C1C1F', '#F7F8F8', '#8A8F98', '#7170FF', '#FFFFFF', '#FF6369'],
    style: { font: 'Inter, "Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', radius: ['6px', '8px', '10px', '14px'], shadow: ['0 1px 2px rgba(0,0,0,.12)', '0 4px 14px rgba(0,0,0,.18)', '0 12px 32px rgba(0,0,0,.28)'] },
  },
  {
    id: 'raycast', label: 'Raycast',
    light: ['#FFFFFF', '#F5F5F5', '#FFFFFF', '#1A1A1A', '#6B6B6B', '#E64040', '#FFFFFF', '#D90000'],
    dark: ['#07080A', '#101111', '#1B1C1E', '#FFFFFF', '#9C9C9D', '#FF6363', '#FFFFFF', '#FF5C5C'],
    style: { font: 'Inter, "Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', radius: ['8px', '10px', '12px', '16px'], shadow: ['0 1px 3px rgba(0,0,0,.15)', '0 8px 24px rgba(0,0,0,.22)', '0 18px 48px rgba(0,0,0,.32)'] },
  },
  {
    id: 'vercel', label: 'Vercel',
    light: ['#FFFFFF', '#FAFAFA', '#FFFFFF', '#171717', '#666666', '#0072F5', '#FFFFFF', '#E00000'],
    dark: ['#000000', '#0A0A0A', '#111111', '#EDEDED', '#A1A1A1', '#3291FF', '#FFFFFF', '#FF3333'],
    style: { font: 'Geist, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', radius: ['6px', '8px', '10px', '12px'], shadow: ['0 1px 2px rgba(0,0,0,.10)', '0 4px 16px rgba(0,0,0,.12)', '0 12px 36px rgba(0,0,0,.18)'] },
  },
  {
    id: 'stripe', label: 'Stripe',
    light: ['#FFFFFF', '#F6F9FC', '#FFFFFF', '#061B31', '#64748D', '#533AFD', '#FFFFFF', '#DF1B41'],
    dark: ['#0D253D', '#112A45', '#1A3250', '#F6F9FC', '#A3B1C2', '#8B7CFF', '#FFFFFF', '#FF799C'],
    style: { font: '"sohne-var", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', radius: ['6px', '8px', '12px', '16px'], shadow: ['0 1px 3px rgba(10,37,64,.10)', '0 6px 20px rgba(10,37,64,.14)', '0 16px 44px rgba(10,37,64,.20)'] },
  },
  {
    id: 'notion', label: 'Notion',
    light: ['#FFFFFF', '#F7F7F5', '#FFFFFF', '#37352F', '#787774', '#0075DE', '#FFFFFF', '#E03E3E'],
    dark: ['#191919', '#202020', '#252525', '#D4D4D4', '#9B9B9B', '#529CCA', '#FFFFFF', '#FF7369'],
    style: { font: '"NotionInter", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif', radius: ['4px', '6px', '8px', '10px'], shadow: ['0 1px 2px rgba(15,15,15,.08)', '0 3px 12px rgba(15,15,15,.10)', '0 10px 30px rgba(15,15,15,.14)'] },
  },
  {
    id: 'claude', label: 'Claude 暖纸',
    light: ['#F5F4ED', '#EBEAE2', '#FFFFFF', '#141413', '#5E5D59', '#C96442', '#FFFFFF', '#B4342C'],
    dark: ['#141413', '#1F1E1D', '#262524', '#F5F4ED', '#B0AEA5', '#D97757', '#141413', '#FF8A7A'],
    style: { font: '"Anthropic Serif", "Iowan Old Style", Georgia, "Songti SC", serif', radius: ['8px', '10px', '14px', '18px'], shadow: ['0 1px 2px rgba(90,60,40,.08)', '0 4px 14px rgba(90,60,40,.10)', '0 12px 34px rgba(90,60,40,.14)'] },
  },
  {
    id: 'pixel', label: '像素风',
    light: ['#F4F4F0', '#E4E4DC', '#FFFFFF', '#1A1A1A', '#5A5A5A', '#2B6CB0', '#FFFFFF', '#C53030'],
    dark: ['#1A1A1A', '#242424', '#2D2D2D', '#F4F4F0', '#AAAAAA', '#63B3ED', '#1A1A1A', '#FC8181'],
    style: { font: '"Courier New", Consolas, "SFMono-Regular", monospace', radius: ['0px', '0px', '0px', '0px'], shadow: ['2px 2px 0 rgba(0,0,0,.25)', '4px 4px 0 rgba(0,0,0,.22)', '6px 6px 0 rgba(0,0,0,.20)'] },
  },
  {
    id: 'nord', label: 'Nord',
    light: ['#ECEFF4', '#E5E9F0', '#FFFFFF', '#2E3440', '#4C566A', '#5E81AC', '#FFFFFF', '#BF616A'],
    dark: ['#2E3440', '#3B4252', '#434C5E', '#ECEFF4', '#D8DEE9', '#88C0D0', '#2E3440', '#BF616A'],
    style: { font: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif', radius: ['6px', '8px', '10px', '14px'], shadow: ['0 1px 3px rgba(46,52,64,.12)', '0 5px 18px rgba(46,52,64,.16)', '0 14px 38px rgba(46,52,64,.22)'] },
  },
  {
    id: 'solarized', label: 'Solarized',
    light: ['#FDF6E3', '#EEE8D5', '#FFFFFF', '#073642', '#586E75', '#268BD2', '#FFFFFF', '#DC322F'],
    dark: ['#002B36', '#073642', '#073642', '#EEE8D5', '#93A1A1', '#268BD2', '#002B36', '#DC322F'],
    style: { font: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif', radius: ['5px', '7px', '10px', '14px'], shadow: ['0 1px 2px rgba(7,54,66,.12)', '0 4px 16px rgba(7,54,66,.16)', '0 12px 34px rgba(7,54,66,.20)'] },
  },
  {
    id: 'terminal', label: '终端绿',
    light: ['#F0F5F0', '#E3ECE3', '#FFFFFF', '#0A2E0A', '#3D6B3D', '#008000', '#FFFFFF', '#C00000'],
    dark: ['#0A0F0A', '#0F1A0F', '#111D11', '#33FF33', '#7AC37A', '#00FF41', '#0A0F0A', '#FF4444'],
    style: { font: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace', radius: ['2px', '3px', '4px', '6px'], shadow: ['0 0 0 1px rgba(0,255,65,.25)', '0 0 12px rgba(0,255,65,.18)', '0 0 24px rgba(0,255,65,.16)'] },
  },
  {
    id: 'gruvbox', label: 'Gruvbox',
    light: ['#FBF1C7', '#EBDBB2', '#FFFBF0', '#3C3836', '#7C6F64', '#458588', '#FBF1C7', '#CC241D'],
    dark: ['#282828', '#3C3836', '#32302F', '#EBDBB2', '#A89984', '#83A598', '#282828', '#FB4934'],
    style: { font: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif', radius: ['6px', '8px', '12px', '16px'], shadow: ['0 1px 3px rgba(60,56,54,.18)', '0 5px 18px rgba(60,56,54,.22)', '0 14px 40px rgba(60,56,54,.28)'] },
  },
] as const satisfies readonly PaletteEntry[]

export type PaletteId = typeof PALETTES[number]['id']

export function resolvePalette(value: unknown) {
  return PALETTES.find((palette) => palette.id === value) ?? PALETTES[0]
}

export function palettePageColor(id: PaletteId, appearance: 'light' | 'dark') {
  const [page] = resolvePalette(id)[appearance]
  return page
}

/** 主题的字体栈；仅在用户字体偏好为「系统默认」时才应生效。 */
export function paletteFontFamily(id: PaletteId): string | undefined {
  const palette = resolvePalette(id)
  return 'style' in palette ? palette.style?.font : undefined
}

const RADIUS_KEYS = ['--radius-sm', '--radius', '--radius-lg', '--radius-xl'] as const
const SHADOW_KEYS = ['--shadow-sm', '--shadow-md', '--shadow-lg'] as const

/** 把主题的圆角/阴影令牌写到根元素；无覆盖时清除以恢复 CSS 默认值。 */
export function applyPaletteTokens(root: HTMLElement, id: PaletteId) {
  const palette = resolvePalette(id)
  const style = 'style' in palette ? palette.style : undefined
  if (style?.radius) {
    style.radius.forEach((value, index) => {
      const key = RADIUS_KEYS[index]
      if (key) root.style.setProperty(key, value)
    })
  } else {
    RADIUS_KEYS.forEach((key) => root.style.removeProperty(key))
  }
  if (style?.shadow) {
    style.shadow.forEach((value, index) => {
      const key = SHADOW_KEYS[index]
      if (key) root.style.setProperty(key, value)
    })
  } else {
    SHADOW_KEYS.forEach((key) => root.style.removeProperty(key))
  }
}

/** 清除主题令牌（用于没有 palette 的窗口，回退到基础外观）。 */
export function clearPalette(root: HTMLElement = document.documentElement) {
  delete root.dataset.palette
  for (const role of COLOR_ROLES) root.style.removeProperty(`--palette-${role}`)
  applyPaletteTokens(root, 'tide')
}

export function applyPalette(value: unknown, root: HTMLElement = document.documentElement) {
  const palette = resolvePalette(value)
  if (palette.id === 'classic') {
    delete root.dataset.palette
    for (const role of COLOR_ROLES) root.style.removeProperty(`--palette-${role}`)
    applyPaletteTokens(root, palette.id)
    return
  }
  root.dataset.palette = palette.id
  for (const [index, role] of COLOR_ROLES.entries()) {
    root.style.setProperty(`--palette-${role}`, `light-dark(${palette.light[index]}, ${palette.dark[index]})`)
  }
  applyPaletteTokens(root, palette.id)
}
